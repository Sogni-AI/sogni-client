/**
 * Checks the SDK side of stored passwords (accounts that made their first password change):
 * the one-way value of a password, the rules of a new password, the sign-in that asks how an
 * account signs in, the change, the reset, and the password as proof for two-factor changes.
 * Runs against compiled output, through the real RestClient, so it checks the exact bytes on the
 * wire. Every request, the leaked-password list included, goes to a stub here: an unexpected
 * request fails the check and nothing reaches a network.
 */

'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createHash, pbkdf2Sync } = require('node:crypto');
const path = require('node:path');
const ts = require('typescript');

const sdk = require('../dist/index.js');
const AccountApi = require('../dist/Account/index.js').default;
const RestClient = require('../dist/lib/RestClient.js').default;
const CookieAuthManager = require('../dist/lib/AuthManager/CookieAuthManager.js').default;
const TokenAuthManager = require('../dist/lib/AuthManager/TokenAuthManager.js').default;

const {
  ApiError,
  PASSWORD_ERROR_CODES,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PasswordRuleError,
  TwoFactorRequiredError,
  checkLeakedPassword,
  makePasswordProof,
  newPasswordProblems
} = sdk;

// The public surface compiles against the published declarations.
const program = ts.createProgram([path.join(__dirname, 'fixtures/account-password.ts')], {
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.Node16,
  moduleResolution: ts.ModuleResolutionKind.Node16
});
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(
  diagnostics.length,
  0,
  ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCurrentDirectory: () => process.cwd(),
    getCanonicalFileName: (name) => name,
    getNewLine: () => '\n'
  })
);

const API = 'https://api.example.test';
const LEAK_LIST = 'https://api.pwnedpasswords.com/range/';
const USERNAME = 'Moved-Artist';
const KDF = {
  algorithm: 'pbkdf2-sha256',
  iterations: 600000,
  salt: 'sogni-password-v1:moved-artist'
};
const NEWER_KDF = {
  algorithm: 'pbkdf2-sha256',
  iterations: 650000,
  salt: 'sogni-password-v2:moved-artist'
};
const NEW_WALLET = '0x00000000000000000000000000000000000000Aa';
const CURRENT = 'current password, stored since the move';
const NEW = 'a brand new password for the account';
// The same word typed with a combining accent (NFD) and precomposed (NFC).
const ACCENTED_NFC = 'Crème brûlée, à la carte';
const ACCENTED_NFD = ACCENTED_NFC.normalize('NFD');
const OLD = 'the old wallet password';
const logger = { info() {}, warn() {}, error() {}, debug() {} };

const proofs = new Map();
/** The value the device must send: PBKDF2-HMAC-SHA256 over the NFC bytes, by Node's own crypto. */
function expectedProof(password, kdf = KDF, normalize = true) {
  const typed = normalize ? password.normalize('NFC') : password;
  const key = `${typed}\n${kdf.salt}\n${kdf.iterations}`;
  if (!proofs.has(key)) {
    proofs.set(
      key,
      pbkdf2Sync(
        Buffer.from(typed, 'utf8'),
        Buffer.from(kdf.salt, 'utf8'),
        kdf.iterations,
        32,
        'sha256'
      ).toString('hex')
    );
  }
  return proofs.get(key);
}

function sha1(text) {
  return createHash('sha1').update(text.normalize('NFC'), 'utf8').digest('hex').toUpperCase();
}

function jwt(claims) {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return [part({ alg: 'HS256', typ: 'JWT' }), part(claims), 'sig'].join('.');
}
const sessionToken = (addr) => jwt({ addr, env: 'test', iat: 1, exp: 4102444800 });
const refreshToken = () => jwt({ type: 'refresh', env: 'test', iat: 1, exp: 4102444800 });

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}
const ok = (data) => json(200, { status: 'success', data });
const apiError = (status, errorCode, details, message = 'Refused') =>
  json(status, { status: 'error', errorCode, message, ...(details ? { details } : {}) });
const text = (status, body) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/plain' } });
const leakList =
  (...lines) =>
  () =>
    text(200, lines.map((line) => `${line}\r\n`).join(''));

// One stub for every request of the run. Handlers are keyed by API path, or 'leak-list'.
let handlers = null;
let requests = [];
globalThis.fetch = async (url, init = {}) => {
  const href = String(url);
  const { origin, pathname } = new URL(href);
  const key = href.startsWith(LEAK_LIST) ? 'leak-list' : origin === API ? pathname : href;
  requests.push({
    key,
    url: href,
    method: init.method ?? 'GET',
    body: init.body,
    signal: init.signal
  });
  const handler = handlers?.[key];
  if (!handler) throw new Error(`unexpected request to ${href}`);
  return handler(init.body ? JSON.parse(init.body) : undefined, init);
};

/** Runs `call` with these server answers. Returns its outcome and the requests it made. */
async function serve(routes, call) {
  handlers = routes;
  requests = [];
  try {
    const outcome = await call().then(
      (value) => ({ value }),
      (error) => ({ error })
    );
    // A new session reads /me in the background: let it land in this log, not the next one.
    await new Promise((resolve) => setImmediate(resolve));
    return { ...outcome, requests, keys: requests.map((request) => request.key) };
  } finally {
    handlers = null;
  }
}

function bodyOf(result, key, index = 0) {
  const matching = result.requests.filter((request) => request.key === key);
  assert.ok(matching[index], `a request to ${key}`);
  return matching[index].body;
}

function createAccount({ auth, account } = {}) {
  const sessionAuth =
    auth ??
    Object.assign(new EventEmitter(), {
      isAuthenticated: false,
      sessionVersion: 0,
      cleared: 0,
      clear() {
        this.cleared += 1;
      },
      async authenticateRequest(init) {
        return init;
      }
    });
  const socket = Object.assign(new EventEmitter(), { isConnected: false, supernetType: 'fast' });
  const rest = new RestClient(API, sessionAuth, logger);
  const client = Object.assign(new EventEmitter(), {
    auth: sessionAuth,
    socket,
    rest,
    logger,
    appSource: 'sdk-test'
  });
  const eip712 = {
    async signTypedData(_wallet, type, data) {
      return `signed:${type}:${data.walletAddress}:${data.nonce}`;
    }
  };
  const api = new AccountApi({ client, eip712 });
  if (account) api.currentAccount._update(account);
  return api;
}

const signsInWithPassword = {
  '/v1/account/login/method': () => ok({ method: 'password', kdf: KDF })
};
const signsInWithSignature = { '/v1/account/login/method': () => ok({ method: 'signature' }) };
const notLeaked = { 'leak-list': leakList('0018A45C4D1DEF81644B54AB7F969B88D65:1') };

// ── C1: the one-way value, the rules, the leaked-password list, the codes, the old address ──

async function checkProof() {
  const proof = await makePasswordProof(CURRENT, KDF);
  assert.match(proof, /^[0-9a-f]{64}$/, '64 lower-case hex characters');
  assert.equal(
    proof,
    expectedProof(CURRENT),
    'PBKDF2-HMAC-SHA256 of the password with the given numbers'
  );

  // NFC: a password typed with a combining accent gives the value of the precomposed one.
  assert.notEqual(ACCENTED_NFD, ACCENTED_NFC);
  const fromNfd = await makePasswordProof(ACCENTED_NFD, KDF);
  assert.equal(fromNfd, await makePasswordProof(ACCENTED_NFC, KDF), 'NFD and NFC make one value');
  assert.equal(fromNfd, expectedProof(ACCENTED_NFC), 'made over the NFC bytes');
  assert.notEqual(fromNfd, expectedProof(ACCENTED_NFD, KDF, false), 'never over the NFD bytes');

  // The old password is never normalized: its wallet comes from the bytes as typed, as today.
  const account = createAccount();
  assert.notEqual(
    account.getWallet(USERNAME, ACCENTED_NFD).address,
    account.getWallet(USERNAME, ACCENTED_NFC).address
  );

  for (const kdf of [
    { ...KDF, iterations: 599999 },
    // Rounds that would hold the device for minutes are refused, not run.
    { ...KDF, iterations: 2000001 },
    { ...KDF, iterations: '600000' },
    { ...KDF, algorithm: 'pbkdf2-sha1' },
    { ...KDF, salt: '' },
    undefined
  ]) {
    await assert.rejects(makePasswordProof(CURRENT, kdf), /not supported/, JSON.stringify(kdf));
  }
}

function checkRules() {
  assert.equal(PASSWORD_MIN_LENGTH, 12);
  assert.equal(PASSWORD_MAX_LENGTH, 128);
  assert.deepEqual(newPasswordProblems('a'.repeat(11), USERNAME), ['length']);
  assert.deepEqual(newPasswordProblems('a'.repeat(12), USERNAME), []);
  assert.deepEqual(newPasswordProblems('a'.repeat(128), USERNAME), []);
  assert.deepEqual(newPasswordProblems('a'.repeat(129), USERNAME), ['length']);
  // Characters are code points, counted as stored (NFC).
  assert.deepEqual(newPasswordProblems('😀'.repeat(12), USERNAME), []);
  assert.deepEqual(newPasswordProblems('😀'.repeat(11), USERNAME), ['length']);
  assert.deepEqual(newPasswordProblems('é'.normalize('NFD').repeat(6), USERNAME), ['length']);
  // No username inside, case ignored.
  assert.deepEqual(newPasswordProblems('my moved-ARTIST password', USERNAME), ['username']);
  assert.deepEqual(newPasswordProblems('moved-artis', USERNAME), ['length']);
  assert.deepEqual(newPasswordProblems('Moved-Artist', USERNAME), ['username']);
  assert.deepEqual(newPasswordProblems('Moved-Artis', 'moved-artis'), ['length', 'username']);
  const error = new PasswordRuleError('leaked');
  assert.ok(error instanceof Error);
  assert.equal(error.name, 'PasswordRuleError');
  assert.equal(error.rule, 'leaked');
  assert.match(error.message, /data leak/);
}

async function checkLeakList() {
  const hash = sha1(ACCENTED_NFC);
  const [prefix, suffix] = [hash.slice(0, 5), hash.slice(5)];
  let result = await serve(
    { 'leak-list': leakList('0018A45C4D1DEF81644B54AB7F969B88D65:1', `${suffix}:3`) },
    () => checkLeakedPassword(ACCENTED_NFD)
  );
  assert.equal(result.value, 'leaked', 'a listed password is leaked');
  assert.deepEqual(
    result.requests.map((request) => request.url),
    [LEAK_LIST + prefix],
    'only the first 5 characters of the NFC hash leave the device'
  );
  assert.ok(
    result.requests[0].signal instanceof AbortSignal,
    'the list is asked with a time limit'
  );

  result = await serve(
    { 'leak-list': leakList(`${suffix}:0`, '0018A45C4D1DEF81644B54AB7F969B88D65:2') },
    () => checkLeakedPassword(ACCENTED_NFC)
  );
  assert.equal(result.value, 'passed', 'an unlisted (or padded) password passes');
  result = await serve({ 'leak-list': leakList(`${suffix.toLowerCase()}:2`) }, () =>
    checkLeakedPassword(ACCENTED_NFC)
  );
  assert.equal(result.value, 'leaked', 'the list read in either case');

  // A 200 that is not the list (a captive portal's page, an empty or a mangled body) is no check.
  for (const body of [
    '<html><body>Sign in to the hotel Wi-Fi</body></html>',
    '',
    `0018A45C4D1DEF81644B54AB7F969B88D65:1\r\nnot a line of the list\r\n${suffix}:3\r\n`
  ]) {
    result = await serve({ 'leak-list': () => text(200, body) }, () =>
      checkLeakedPassword(ACCENTED_NFC)
    );
    assert.equal(result.value, 'unavailable', `not the list: ${JSON.stringify(body.slice(0, 20))}`);
  }

  // An outage of the list never blocks a new password: the rule is skipped, and the caller told.
  for (const answer of [
    () => Promise.reject(new DOMException('The operation timed out.', 'TimeoutError')),
    () => Promise.reject(new TypeError('fetch failed')),
    () => text(503, 'busy')
  ]) {
    result = await serve({ 'leak-list': answer }, () => checkLeakedPassword(ACCENTED_NFC));
    assert.equal(result.error, undefined, 'an outage is not an error');
    assert.equal(result.value, 'unavailable', 'an outage is reported as unavailable');
  }
  // A list that never answers is given up on at its time limit (10 seconds, waited for here).
  const silent = (_body, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(init.signal.reason));
    });
  const startedAt = Date.now();
  // The time limit's own timer does not hold a process open; this one does, for the wait.
  const keepAlive = setInterval(() => {}, 1000);
  try {
    result = await serve({ 'leak-list': silent }, () => checkLeakedPassword(ACCENTED_NFC));
  } finally {
    clearInterval(keepAlive);
  }
  assert.equal(result.value, 'unavailable', 'a silent list is unavailable after its time limit');
  assert.ok(Date.now() - startedAt < 15000, 'and it is not waited for much longer');
}

async function checkCodesAndOldAddress() {
  assert.deepEqual(PASSWORD_ERROR_CODES, {
    PASSWORD_SIGN_IN_REQUIRED: 240,
    ACCOUNT_BEING_MOVED: 241,
    PASSWORD_CHANGE_REFUSED: 242,
    PASSWORD_CHANGE_UNAVAILABLE: 243,
    PASSWORD_CHANGE_TICKET_INVALID: 244,
    PASSWORD_CHANGE_SIGNATURE_INVALID: 245,
    PASSWORD_CHANGE_STALE: 246,
    PASSWORD_CHANGE_NOT_DONE: 247
  });

  const old = createAccount().getWallet(USERNAME, OLD).address;
  const me = (extra) => ({
    '/v1/account/me': () =>
      ok({
        username: USERNAME,
        walletAddress: NEW_WALLET,
        currentEmail: 'a@example.test',
        ...extra
      })
  });
  let account = createAccount();
  assert.equal(account.currentAccount.oldWalletAddress, undefined, 'unknown until /me is read');
  let result = await serve(me({ oldWalletAddress: old }), () => account.me());
  assert.equal(result.error, undefined);
  assert.equal(account.currentAccount.oldWalletAddress, old);
  account = createAccount();
  await serve(me({ oldWalletAddress: null }), () => account.me());
  assert.equal(account.currentAccount.oldWalletAddress, null);
  account = createAccount();
  await serve(me({}), () => account.me());
  assert.equal(account.currentAccount.oldWalletAddress, null, 'an older API: no moved account');
  assert.equal(
    account.currentAccount.passwordKind,
    undefined,
    'an older API: how the password works is not known, so the app falls back'
  );

  // How the account's password works, as /me says it.
  account = createAccount();
  assert.equal(account.currentAccount.passwordKind, undefined, 'unknown until /me is read');
  for (const kind of ['stored', 'wallet', null]) {
    account = createAccount();
    result = await serve(me({ oldWalletAddress: null, passwordKind: kind }), () => account.me());
    assert.equal(result.error, undefined);
    assert.equal(account.currentAccount.passwordKind, kind, `passwordKind ${kind}`);
  }
}

// ── C2: sign-in ──

async function checkSignInMethod() {
  const auth = new CookieAuthManager(logger);
  const account = createAccount({ auth });
  const token = sessionToken(NEW_WALLET);
  const result = await serve(
    {
      ...signsInWithPassword,
      '/v1/account/login/password': () =>
        ok({ token, refreshToken: 'refresh-1', username: USERNAME }),
      '/v1/account/me': () =>
        ok({ username: USERNAME, walletAddress: NEW_WALLET, currentEmail: 'a@example.test' })
    },
    () => account.login(USERNAME, CURRENT, true, 'web-app')
  );
  assert.equal(result.error, undefined, 'a stored-password account signs in');
  assert.deepEqual(result.value, { token, refreshToken: 'refresh-1', username: USERNAME });
  assert.deepEqual(result.keys.slice(0, 2), [
    '/v1/account/login/method',
    '/v1/account/login/password'
  ]);
  assert.equal(bodyOf(result, '/v1/account/login/method'), JSON.stringify({ username: USERNAME }));
  assert.equal(
    bodyOf(result, '/v1/account/login/password'),
    JSON.stringify({
      username: USERNAME,
      passwordProof: expectedProof(CURRENT),
      appSource: 'web-app',
      rememberMe: true
    })
  );
  assert.equal(
    result.keys.some((key) => key === '/v1/account/nonce' || key === '/v1/account/login'),
    false,
    'no wallet is made from the password and nothing is signed'
  );
  assert.equal(
    auth._sessionIdentity,
    NEW_WALLET.toLowerCase(),
    "the cookie session is the token's account"
  );
  assert.equal(auth.isAuthenticated, true);

  // A client with tokens (Node.js, an app) signs in the same way and keeps the tokens.
  const tokens = new TokenAuthManager(API, logger);
  const refresh = refreshToken();
  const tokenSignIn = await serve(
    {
      ...signsInWithPassword,
      '/v1/account/login/password': () => ok({ token, refreshToken: refresh, username: USERNAME }),
      '/v1/account/me': () =>
        ok({ username: USERNAME, walletAddress: NEW_WALLET, currentEmail: 'a@example.test' })
    },
    () => createAccount({ auth: tokens }).login(USERNAME, CURRENT)
  );
  assert.equal(tokenSignIn.error, undefined, 'a token client signs in with the password');
  assert.equal(tokens.isAuthenticated, true);
  assert.deepEqual(await tokens.backup(), { token, refreshToken: refresh });
  assert.equal(tokens._sessionIdentity, NEW_WALLET.toLowerCase(), "the token's account");

  // A wallet account: exactly today's request after the method answer.
  const walletAccount = createAccount();
  const wallet = walletAccount.getWallet(USERNAME, CURRENT).address;
  const signed = await serve(
    {
      ...signsInWithSignature,
      '/v1/account/nonce': () => ok({ nonce: 'nonce-1' }),
      '/v1/account/login': () => ok({ token, refreshToken: 'refresh-1', username: USERNAME })
    },
    () => walletAccount.login(USERNAME, CURRENT, false, undefined, { emailCode: 'ABCDE-FGHIJ' })
  );
  assert.equal(signed.error, undefined);
  assert.deepEqual(signed.keys, [
    '/v1/account/login/method',
    '/v1/account/nonce',
    '/v1/account/login'
  ]);
  assert.equal(
    bodyOf(signed, '/v1/account/login'),
    `{"walletAddress":"${wallet}","signature":"signed:authentication:${wallet}:nonce-1",` +
      `"username":"${USERNAME}","appSource":"sdk-test","rememberMe":false}`,
    'the signature sign-in is unchanged, and never carries the emailed code'
  );
}

async function check404Fallback() {
  const account = createAccount();
  const wallet = account.getWallet(USERNAME, CURRENT).address;
  const token = sessionToken(wallet);
  const result = await serve(
    {
      // Express answers a route it does not have with an HTML 404.
      '/v1/account/login/method': () =>
        new Response('<!DOCTYPE html><pre>Cannot POST /v1/account/login/method</pre>', {
          status: 404,
          headers: { 'Content-Type': 'text/html' }
        }),
      '/v1/account/nonce': () => ok({ nonce: 'nonce-1' }),
      '/v1/account/login': () => ok({ token, refreshToken: 'refresh-1', username: USERNAME })
    },
    () => account.login(USERNAME, CURRENT)
  );
  assert.equal(result.error, undefined, 'an API without the route signs in as before');
  assert.deepEqual(result.keys, [
    '/v1/account/login/method',
    '/v1/account/nonce',
    '/v1/account/login'
  ]);
  assert.equal(
    bodyOf(result, '/v1/account/login'),
    `{"walletAddress":"${wallet}","signature":"signed:authentication:${wallet}:nonce-1",` +
      `"username":"${USERNAME}","appSource":"sdk-test","rememberMe":false}`
  );

  // Any other failure is no reason to send a wallet signature: the sign-in stops.
  for (const answer of [
    () => apiError(500, 100),
    () => apiError(429, 126),
    () => Promise.reject(new TypeError('offline'))
  ]) {
    const failed = await serve({ '/v1/account/login/method': answer }, () =>
      account.login(USERNAME, CURRENT)
    );
    assert.ok(failed.error, 'the sign-in fails');
    assert.deepEqual(failed.keys, ['/v1/account/login/method'], 'no nonce, no signature');
  }
}

async function checkTwoFactorWithoutWallet() {
  const auth = new CookieAuthManager(logger);
  const account = createAccount({ auth });
  const token = sessionToken(NEW_WALLET);
  const routes = {
    ...signsInWithPassword,
    '/v1/account/login/password': () =>
      ok({
        requires2FA: true,
        tempToken: 'pending',
        username: USERNAME,
        token: '',
        refreshToken: ''
      }),
    '/v1/account/2fa/verify-login': () => ok({ token, refreshToken: 'refresh-2' }),
    '/v1/account/me': () =>
      ok({ username: USERNAME, walletAddress: NEW_WALLET, currentEmail: 'a@example.test' })
  };
  const asked = await serve(routes, () => account.login(USERNAME, CURRENT));
  assert.ok(asked.error instanceof TwoFactorRequiredError, 'the second step is asked as today');
  assert.equal(asked.error.walletAddress, undefined, 'no wallet is known');
  assert.equal(asked.error.username, USERNAME);
  assert.equal(asked.error.tempToken, 'pending');
  assert.equal(auth.isAuthenticated, false, 'no session before the second step');

  const verified = await serve(routes, () => account.verifyTwoFactorLogin(asked.error, '123456'));
  assert.equal(verified.error, undefined);
  assert.deepEqual(verified.value, { token, refreshToken: 'refresh-2', username: USERNAME });
  assert.equal(
    bodyOf(verified, '/v1/account/2fa/verify-login'),
    JSON.stringify({ tempToken: 'pending', code: '123456' })
  );
  assert.equal(
    auth._sessionIdentity,
    NEW_WALLET.toLowerCase(),
    "the cookie session is the token's account"
  );
  assert.equal(auth.isAuthenticated, true);
}

async function checkHardStop() {
  const account = createAccount();
  const token = sessionToken(NEW_WALLET);
  let tries = 0;
  const routes = {
    ...signsInWithPassword,
    '/v1/account/login/password': (body) => {
      tries += 1;
      if (body.emailCode !== 'ABCDE-FGHIJ') {
        return apiError(403, 214, { reason: 'password-tries', sent: true, expiresIn: 90000 });
      }
      return ok({ token, refreshToken: 'refresh-1', username: USERNAME });
    }
  };
  const stopped = await serve(routes, () => account.login(USERNAME, CURRENT));
  assert.ok(stopped.error instanceof ApiError, 'the code is asked for');
  assert.equal(stopped.error.status, 403);
  assert.equal(stopped.error.payload.errorCode, 214);
  assert.deepEqual(stopped.error.details, {
    reason: 'password-tries',
    sent: true,
    expiresIn: 90000
  });

  const withCode = await serve(routes, () =>
    account.login(USERNAME, CURRENT, false, undefined, {
      emailCode: 'ABCDE-FGHIJ',
      restoreDeletedAccount: true
    })
  );
  assert.equal(withCode.error, undefined, 'the right code signs in');
  assert.equal(tries, 2);
  assert.equal(
    bodyOf(withCode, '/v1/account/login/password'),
    JSON.stringify({
      username: USERNAME,
      passwordProof: expectedProof(CURRENT),
      appSource: 'sdk-test',
      rememberMe: false,
      restoreDeletedAccount: true,
      emailCode: 'ABCDE-FGHIJ'
    })
  );

  // 241 while the account is being moved: a retry answer, never a sign-out.
  const auth = Object.assign(new EventEmitter(), {
    isAuthenticated: true,
    sessionVersion: 1,
    cleared: 0,
    clear() {
      this.cleared += 1;
    },
    async authenticateRequest(init) {
      return init;
    }
  });
  const moving = createAccount({ auth });
  const moved = await serve(
    {
      ...signsInWithPassword,
      '/v1/account/login/password': () => apiError(503, PASSWORD_ERROR_CODES.ACCOUNT_BEING_MOVED)
    },
    () => moving.login(USERNAME, CURRENT)
  );
  assert.equal(moved.error.status, 503);
  assert.equal(moved.error.payload.errorCode, 241);
  assert.equal(auth.cleared, 0, 'the session is kept');
}

async function checkHumanCheck() {
  const account = createAccount();
  let result = await serve(
    { ...signsInWithPassword, '/v1/account/login-human-check': () => ok({ required: true }) },
    () => account.loginHumanCheck(USERNAME, CURRENT, 'turnstile-1')
  );
  assert.deepEqual(result.value, { required: true });
  assert.equal(
    bodyOf(result, '/v1/account/login-human-check'),
    JSON.stringify({ username: USERNAME, turnstileToken: 'turnstile-1' }),
    'a stored-password account is named by username'
  );
  const wallet = account.getWallet(USERNAME, CURRENT).address;
  result = await serve(
    { ...signsInWithSignature, '/v1/account/login-human-check': () => ok({ required: true }) },
    () => account.loginHumanCheck(USERNAME, CURRENT, 'turnstile-1')
  );
  assert.equal(
    bodyOf(result, '/v1/account/login-human-check'),
    JSON.stringify({ walletAddress: wallet, turnstileToken: 'turnstile-1' }),
    'a wallet account is named by its wallet, as the web does today'
  );
}

// ── C3: change, reset, and the password as proof ──

function movedAccount(oldWalletAddress) {
  return createAccount({
    account: { username: USERNAME, walletAddress: NEW_WALLET, oldWalletAddress }
  });
}

async function checkChange() {
  const old = createAccount().getWallet(USERNAME, OLD).address;
  let account = movedAccount(old);
  let result = await serve(
    {
      '/v1/account/login/method': () =>
        ok({ method: 'password', kdf: { ...KDF, unexpected: 'field' } }),
      ...notLeaked,
      '/v1/account/password/change': () => ok({ otherSessionsEnded: true })
    },
    () => account.changePassword({ currentPassword: CURRENT, newPassword: ACCENTED_NFD })
  );
  assert.equal(result.error, undefined, 'the password changes');
  assert.deepEqual(result.value, { otherSessionsEnded: true, leakCheck: 'passed' });
  assert.deepEqual(result.keys, [
    '/v1/account/login/method',
    'leak-list',
    '/v1/account/password/change'
  ]);
  assert.equal(
    bodyOf(result, '/v1/account/password/change'),
    JSON.stringify({
      currentPasswordProof: expectedProof(CURRENT),
      newPasswordProof: expectedProof(ACCENTED_NFC),
      newPasswordKdf: KDF
    }),
    'both values with the account numbers, the new one over NFC, the numbers sent back alone'
  );

  // The factor and the emailed code go along when given.
  result = await serve(
    {
      ...signsInWithPassword,
      ...notLeaked,
      '/v1/account/password/change': () => ok({ otherSessionsEnded: false })
    },
    () =>
      account.changePassword({
        currentPassword: CURRENT,
        newPassword: NEW,
        proof: ' abcdef12 ',
        emailCode: 'ABCDE-FGHIJ'
      })
  );
  assert.equal(
    bodyOf(result, '/v1/account/password/change'),
    JSON.stringify({
      currentPasswordProof: expectedProof(CURRENT),
      newPasswordProof: expectedProof(NEW),
      newPasswordKdf: KDF,
      proof: { code: 'ABCDEF12' },
      emailCode: 'ABCDE-FGHIJ'
    })
  );

  // Other numbers for the new password: made again with them and sent once more.
  let changes = 0;
  result = await serve(
    {
      ...signsInWithPassword,
      ...notLeaked,
      '/v1/account/password/change': () =>
        ++changes === 1
          ? apiError(409, 102, { reason: 'password-kdf', kdf: NEWER_KDF })
          : ok({ otherSessionsEnded: true })
    },
    () => account.changePassword({ currentPassword: CURRENT, newPassword: NEW })
  );
  assert.equal(result.error, undefined, 'the change goes through with the numbers the API named');
  assert.equal(
    bodyOf(result, '/v1/account/password/change', 1),
    JSON.stringify({
      currentPasswordProof: expectedProof(CURRENT),
      newPasswordProof: expectedProof(NEW, NEWER_KDF),
      newPasswordKdf: NEWER_KDF
    })
  );
  result = await serve(
    {
      ...signsInWithPassword,
      ...notLeaked,
      '/v1/account/password/change': () =>
        apiError(409, 102, { reason: 'password-kdf', kdf: NEWER_KDF })
    },
    () => account.changePassword({ currentPassword: CURRENT, newPassword: NEW })
  );
  assert.equal(result.error?.status, 409, 'only one more try');
  assert.equal(result.keys.filter((key) => key === '/v1/account/password/change').length, 2);

  // The API's refusals come through as they are.
  result = await serve(
    {
      ...signsInWithPassword,
      ...notLeaked,
      '/v1/account/password/change': () =>
        apiError(403, 211, { authenticator: true, passkeys: false })
    },
    () => account.changePassword({ currentPassword: CURRENT, newPassword: NEW })
  );
  assert.equal(result.error?.payload?.errorCode, 211);

  // The rules run before anything is sent: nothing reaches the change route.
  const newHash = sha1(NEW);
  for (const [newPassword, rule, routes] of [
    ['too short', 'length', {}],
    ['my Moved-Artist password', 'username', {}],
    [OLD, 'old-password', {}],
    [NEW, 'leaked', { 'leak-list': leakList(`${newHash.slice(5)}:12`) }]
  ]) {
    result = await serve({ ...signsInWithPassword, ...routes }, () =>
      account.changePassword({ currentPassword: CURRENT, newPassword })
    );
    assert.ok(result.error instanceof PasswordRuleError, `${rule} is refused on the device`);
    assert.equal(result.error.rule, rule);
    assert.equal(
      result.keys.includes('/v1/account/password/change'),
      false,
      `${rule}: nothing is sent`
    );
  }
  // An outage of the leaked-password list does not hold the change: it goes on, and says so.
  result = await serve(
    {
      ...signsInWithPassword,
      'leak-list': () => text(503, 'busy'),
      '/v1/account/password/change': () => ok({ otherSessionsEnded: true })
    },
    () => account.changePassword({ currentPassword: CURRENT, newPassword: NEW })
  );
  assert.equal(result.error, undefined, 'an unreachable list does not hold the change');
  assert.deepEqual(result.value, { otherSessionsEnded: true, leakCheck: 'unavailable' });
  assert.deepEqual(result.keys, [
    '/v1/account/login/method',
    'leak-list',
    '/v1/account/password/change'
  ]);

  // An account not loaded yet reads /me first, and its old address is checked.
  account = createAccount();
  result = await serve(
    {
      '/v1/account/me': () =>
        ok({
          username: USERNAME,
          walletAddress: NEW_WALLET,
          currentEmail: 'a@example.test',
          oldWalletAddress: old
        }),
      ...signsInWithPassword
    },
    () => account.changePassword({ currentPassword: CURRENT, newPassword: OLD })
  );
  assert.equal(result.error?.rule, 'old-password');
  assert.deepEqual(result.keys, ['/v1/account/me', '/v1/account/login/method']);

  // The old password typed decomposed (NFD, as some keyboards do), the new one composed (NFC):
  // the same password, refused before its hash prefix goes to the leaked-password list.
  const nfdOld = createAccount().getWallet(USERNAME, ACCENTED_NFD).address;
  result = await serve(signsInWithPassword, () =>
    movedAccount(nfdOld).changePassword({ currentPassword: CURRENT, newPassword: ACCENTED_NFC })
  );
  assert.equal(result.error?.rule, 'old-password', 'the old password in another form');
  assert.deepEqual(result.keys, ['/v1/account/login/method'], 'the list is not asked');

  // A wallet account has no stored password to change.
  account = createAccount({
    account: { username: USERNAME, walletAddress: NEW_WALLET, oldWalletAddress: null }
  });
  result = await serve(signsInWithSignature, () =>
    account.changePassword({ currentPassword: CURRENT, newPassword: NEW })
  );
  assert.match(String(result.error?.message), /no stored password/);
  assert.deepEqual(result.keys, ['/v1/account/login/method']);
}

async function checkReset() {
  const account = createAccount();
  const identifier = 'artist@example.test';
  const checked = {
    username: USERNAME,
    kdf: KDF,
    twoFactor: { authenticator: false, passkeys: true }
  };
  let result = await serve({ '/v1/account/password/forgot': () => ok({}) }, () =>
    account.forgotPassword(identifier)
  );
  assert.equal(result.error, undefined);
  assert.equal(bodyOf(result, '/v1/account/password/forgot'), JSON.stringify({ identifier }));

  result = await serve({ '/v1/account/password/reset/check': () => ok(checked) }, () =>
    account.checkPasswordReset(identifier, 'abcde-fghij')
  );
  assert.deepEqual(
    result.value,
    { ...checked, oldWalletAddress: null },
    'an older API names no old wallet: null'
  );
  assert.equal(
    bodyOf(result, '/v1/account/password/reset/check'),
    JSON.stringify({ identifier, code: 'abcde-fghij' })
  );
  // The account's wallet before its first password change, as the check names it.
  const old = account.getWallet(USERNAME, OLD).address;
  const checkedMoved = { ...checked, oldWalletAddress: old };
  result = await serve({ '/v1/account/password/reset/check': () => ok(checkedMoved) }, () =>
    account.checkPasswordReset(identifier, 'abcde-fghij')
  );
  assert.deepEqual(result.value, checkedMoved);
  result = await serve(
    { '/v1/account/password/reset/check': () => ok({ ...checked, oldWalletAddress: null }) },
    () => account.checkPasswordReset(identifier, 'abcde-fghij')
  );
  assert.equal(result.value.oldWalletAddress, null, 'an account that never changed: null');

  // The reset refuses the password that made the old wallet, before anything leaves the device.
  result = await serve({ '/v1/account/password/reset/check': () => ok(checkedMoved) }, () =>
    account.resetPassword({ identifier, code: 'abcde-fghij', newPassword: OLD })
  );
  assert.equal(result.error?.rule, 'old-password', 'the old password is no new password');
  assert.deepEqual(result.keys, ['/v1/account/password/reset/check'], 'nothing is sent');
  // Any other password resets as before.
  result = await serve(
    {
      '/v1/account/password/reset/check': () => ok(checkedMoved),
      ...notLeaked,
      '/v1/account/password/reset': () => ok({ sessionsEnded: true })
    },
    () => account.resetPassword({ identifier, code: 'abcde-fghij', newPassword: NEW })
  );
  assert.deepEqual(result.value, { sessionsEnded: true, leakCheck: 'passed' });

  // The old password typed with one accent composed and another decomposed, reset to the same
  // characters all composed or all decomposed: the same password once stored (NFC), refused
  // before anything leaves the device.
  const mixedOld = 'Crème bru\u0302lée, à la carte';
  assert.notEqual(mixedOld, ACCENTED_NFC);
  assert.notEqual(mixedOld, ACCENTED_NFD);
  assert.equal(mixedOld.normalize('NFC'), ACCENTED_NFC);
  const checkedMixed = {
    ...checked,
    oldWalletAddress: account.getWallet(USERNAME, mixedOld).address
  };
  for (const newPassword of [ACCENTED_NFC, ACCENTED_NFD]) {
    result = await serve({ '/v1/account/password/reset/check': () => ok(checkedMixed) }, () =>
      account.resetPassword({ identifier, code: 'abcde-fghij', newPassword })
    );
    assert.equal(result.error?.rule, 'old-password', 'the old password in a mixed spelling');
    assert.deepEqual(result.keys, ['/v1/account/password/reset/check'], 'nothing is sent');
  }
  // The spellings tried: every mix while there are at most 32 of them; past that (six accented
  // characters), only as typed, all composed and all decomposed, the narrower guarantee
  // checkNewPassword states.
  const { typedSpellings } = require('../dist/Account/password.js');
  assert.equal(typedSpellings(ACCENTED_NFC).length, 16, 'four accented characters, every mix');
  assert.ok(typedSpellings(ACCENTED_NFD).includes(mixedOld));
  const sixAccents = 'àéîõüç, six accents';
  assert.deepEqual(typedSpellings(sixAccents), [sixAccents, sixAccents.normalize('NFD')]);

  const options = {
    challengeId: 'c'.repeat(32),
    options: { challenge: 'abc' },
    originVerified: true
  };
  result = await serve({ '/v1/account/password/reset/passkey-options': () => ok(options) }, () =>
    account.getPasswordResetPasskeyOptions(identifier, 'abcde-fghij')
  );
  assert.deepEqual(result.value, options);
  assert.equal(
    bodyOf(result, '/v1/account/password/reset/passkey-options'),
    JSON.stringify({ identifier, code: 'abcde-fghij' })
  );

  const assertion = { id: 'key-1', type: 'public-key', response: {} };
  result = await serve(
    {
      '/v1/account/password/reset/check': () => ok(checked),
      ...notLeaked,
      '/v1/account/password/reset': () => ok({ sessionsEnded: true })
    },
    () =>
      account.resetPassword({
        identifier,
        code: 'abcde-fghij',
        newPassword: ACCENTED_NFD,
        proof: { challengeId: options.challengeId, assertion }
      })
  );
  assert.equal(result.error, undefined, 'the password is reset');
  assert.deepEqual(result.value, { sessionsEnded: true, leakCheck: 'passed' });
  assert.deepEqual(result.keys, [
    '/v1/account/password/reset/check',
    'leak-list',
    '/v1/account/password/reset'
  ]);
  assert.equal(
    bodyOf(result, '/v1/account/password/reset'),
    JSON.stringify({
      identifier,
      code: 'abcde-fghij',
      newPasswordProof: expectedProof(ACCENTED_NFC),
      newPasswordKdf: KDF,
      proof: { challengeId: options.challengeId, assertion }
    }),
    'the new value over NFC with the numbers the check named'
  );

  let resets = 0;
  result = await serve(
    {
      '/v1/account/password/reset/check': () => ok(checked),
      ...notLeaked,
      '/v1/account/password/reset': () =>
        ++resets === 1
          ? apiError(409, 102, { reason: 'password-kdf', kdf: NEWER_KDF })
          : ok({ sessionsEnded: false })
    },
    () => account.resetPassword({ identifier, code: 'abcde-fghij', newPassword: NEW })
  );
  assert.deepEqual(result.value, { sessionsEnded: false, leakCheck: 'passed' });
  assert.equal(
    bodyOf(result, '/v1/account/password/reset', 1),
    JSON.stringify({
      identifier,
      code: 'abcde-fghij',
      newPasswordProof: expectedProof(NEW, NEWER_KDF),
      newPasswordKdf: NEWER_KDF
    })
  );

  // The username the check names is the one the rules use (the reset named an email address).
  result = await serve({ '/v1/account/password/reset/check': () => ok(checked) }, () =>
    account.resetPassword({
      identifier,
      code: 'abcde-fghij',
      newPassword: 'moved-artist forever and ever'
    })
  );
  assert.equal(result.error?.rule, 'username');
  assert.deepEqual(result.keys, ['/v1/account/password/reset/check'], 'nothing is sent');

  // A wrong code stops at the check.
  result = await serve(
    {
      '/v1/account/password/reset/check': () =>
        apiError(403, 214, { reason: 'password-reset', invalidCode: true })
    },
    () => account.resetPassword({ identifier, code: 'wrong', newPassword: NEW })
  );
  assert.equal(result.error?.payload?.errorCode, 214);
  assert.deepEqual(result.keys, ['/v1/account/password/reset/check']);
}

async function checkPasswordAsProof() {
  // A stored-password account: no password makes its wallet, so its one-way value is the proof.
  const account = movedAccount(null);
  const calls = [
    ['/v1/account/2fa/setup', () => account.setupTwoFactor(USERNAME, CURRENT), {}],
    [
      '/v1/account/2fa/disable',
      () => account.disableTwoFactor(USERNAME, CURRENT, '123456'),
      { code: '123456' }
    ],
    [
      '/v1/account/2fa/backup-codes',
      () => account.regenerateTwoFactorBackupCodes(USERNAME, CURRENT, '123456'),
      { code: '123456' }
    ],
    [
      '/v1/account/2fa/passkeys/registration-options',
      () => account.beginPasskeySetup(USERNAME, CURRENT, 'Laptop'),
      { name: 'Laptop' }
    ],
    [
      '/v1/account/2fa/passkeys/remove',
      () => account.removePasskey(USERNAME, CURRENT, 'key-1', '123456'),
      { credentialId: 'key-1', code: '123456' }
    ]
  ];
  for (const [route, call, rest] of calls) {
    const result = await serve(
      { ...signsInWithPassword, [route]: () => ok({ backupCodes: [] }) },
      call
    );
    assert.equal(result.error, undefined, `${route} with the password`);
    assert.deepEqual(
      result.keys,
      ['/v1/account/login/method', route],
      `${route}: no nonce, no signature`
    );
    assert.equal(
      bodyOf(result, route),
      JSON.stringify({ passwordProof: expectedProof(CURRENT), ...rest })
    );
  }
  let result = await serve({ ...signsInWithPassword, '/v1/account/2fa/setup': () => ok({}) }, () =>
    account.setupTwoFactor(
      USERNAME,
      CURRENT,
      { code: '654321' },
      { passwordTriesCode: 'ABCDE-FGHIJ' }
    )
  );
  assert.equal(
    bodyOf(result, '/v1/account/2fa/setup'),
    JSON.stringify({
      passwordProof: expectedProof(CURRENT),
      passwordTriesCode: 'ABCDE-FGHIJ',
      proof: { code: '654321' }
    }),
    'the hard stop code goes along'
  );

  // A wallet account with its password: today's signature and nothing more.
  const walletAccount = createAccount();
  const wallet = walletAccount.getWallet(USERNAME, CURRENT).address;
  walletAccount.currentAccount._update({ username: USERNAME, walletAddress: wallet });
  result = await serve(
    { '/v1/account/nonce': () => ok({ nonce: 'nonce-2' }), '/v1/account/2fa/setup': () => ok({}) },
    () =>
      walletAccount.setupTwoFactor(USERNAME, CURRENT, undefined, {
        passwordTriesCode: 'ABCDE-FGHIJ'
      })
  );
  assert.equal(result.error, undefined);
  assert.deepEqual(result.keys, ['/v1/account/nonce', '/v1/account/2fa/setup']);
  assert.equal(
    bodyOf(result, '/v1/account/2fa/setup'),
    JSON.stringify({ signature: `signed:authentication:${wallet}:nonce-2` })
  );
  // A wrong password of a wallet account: refused as today, after asking how it signs in.
  result = await serve(signsInWithSignature, () =>
    walletAccount.disableTwoFactor(USERNAME, 'wrong password', '123456')
  );
  assert.equal(result.error?.message, 'Incorrect password. Please try again.');
  assert.deepEqual(result.keys, ['/v1/account/login/method']);

  // Withdrawals, deposits and approvals need the wallet's own key: refused at once.
  for (const call of [
    () => account.withdraw(CURRENT, '1'),
    () => account.deposit(CURRENT, '1'),
    () => account.approveTokenUsage(CURRENT, 'account')
  ]) {
    result = await serve(signsInWithPassword, call);
    assert.equal(result.error?.message, 'Not available yet for this account.');
    assert.deepEqual(result.keys, ['/v1/account/login/method'], 'no permit is asked for');
  }
  result = await serve(signsInWithSignature, () => walletAccount.withdraw('wrong password', '1'));
  assert.equal(result.error?.message, 'Incorrect password', 'a wallet account keeps its answer');
}

async function main() {
  await checkProof();
  checkRules();
  await checkLeakList();
  await checkCodesAndOldAddress();
  await checkSignInMethod();
  await check404Fallback();
  await checkTwoFactorWithoutWallet();
  await checkHardStop();
  await checkHumanCheck();
  await checkChange();
  await checkReset();
  await checkPasswordAsProof();
  finished = true;
  console.log('account password checks passed');
}

// A check that never settles must not pass by ending quietly.
let finished = false;
process.on('exit', () => {
  if (finished) return;
  console.error('account password checks did not finish');
  process.exitCode = 1;
});

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
