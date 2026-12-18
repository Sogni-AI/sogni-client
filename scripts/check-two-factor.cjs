'use strict';
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const path = require('node:path');
const ts = require('typescript');
const { Wallet, parseEther, verifyTypedData } = require('ethers');
const { ApiError, TwoFactorRequiredError } = require('../dist/index.js');
const AccountApi = require('../dist/Account/index.js').default;
const RestClient = require('../dist/lib/RestClient.js').default;
const TokenAuthManager = require('../dist/lib/AuthManager/TokenAuthManager.js').default;
const CookieAuthManager = require('../dist/lib/AuthManager/CookieAuthManager.js').default;

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function checkWithdrawDeclarations() {
  const program = ts.createProgram([path.join(__dirname, 'fixtures/withdraw-two-factor.ts')], {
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
}

async function check(Auth) {
  const sessions = [];
  const requests = [];
  const auth = Object.assign(Object.create(Auth.prototype), {
    on() {}, _setSessionIdentity(value) { sessions.push(value); },
    async authenticate(value) { sessions.push(value ?? 'cookie'); }
  });
  let fail = false;
  const client = Object.assign(new EventEmitter(), {
    auth, logger: { info() {}, warn() {}, error() {}, debug() {} },
    socket: Object.assign(new EventEmitter(), { isConnected: false }),
    rest: { async post(path, body) {
      requests.push({ path, body });
      if (path === '/v1/account/login/method') return { data: { method: 'signature' } };
      if (path === '/v1/account/login') return { data: {
        requires2FA: true, tempToken: 'pending', username: 'artist', token: '', refreshToken: ''
      } };
      if (path === '/v1/account/2fa/verify-login') {
        if (fail) throw new Error('Invalid code');
        return { data: { token: 'access', refreshToken: 'refresh' } };
      }
      if (path === '/v1/account/2fa/passkeys/authentication-options') {
        return { data: { challengeId: 'c1', options: { challenge: 'abc' }, originVerified: true } };
      }
      if (path === '/v1/account/2fa/passkeys/registration-options') {
        return { data: { setupId: 's1', options: { challenge: 'def' }, originVerified: true } };
      }
      throw new Error(`Unexpected endpoint ${path}`);
    } }
  });
  const account = new AccountApi({ client, eip712: { async signTypedData() { return 'signature'; } } });
  account.currentAccount._update({ username: 'artist', walletAddress: '0xABCD' });
  account.getWallet = () => ({ address: '0xABCD' });
  account.getNonce = async () => 'nonce';
  let challenge;
  await assert.rejects(account.login('artist', 'password', true), error => {
    assert(error instanceof TwoFactorRequiredError);
    challenge = error;
    return true;
  });
  assert.deepEqual(sessions, [], 'pending sign-in cannot create a session');
  assert.equal(requests.find(request => request.path === '/v1/account/login').body.rememberMe, true);
  fail = true;
  await assert.rejects(account.verifyTwoFactorLogin(challenge, '123456'));
  assert.deepEqual(sessions, [], 'rejected code cannot create a session');
  const proof = { challengeId: 'challenge', assertion: { id: 'key' } };
  await assert.rejects(account.verifyTwoFactorLogin(challenge, proof));
  assert.deepEqual(sessions, [], 'rejected passkey cannot create a session');
  fail = false;
  const result = await account.verifyTwoFactorLogin(challenge, ' abcdef12 ');
  assert.deepEqual(requests.at(-1).body, { tempToken: 'pending', code: 'ABCDEF12' });
  assert.deepEqual(result, { token: 'access', refreshToken: 'refresh', username: 'artist' });
  assert.deepEqual(sessions, Auth === TokenAuthManager
    ? [{ token: 'access', refreshToken: 'refresh' }] : ['0xabcd', 'cookie']);
  sessions.length = 0;
  await account.verifyTwoFactorLogin(challenge, proof);
  assert.deepEqual(requests.at(-1).body, { tempToken: 'pending', ...proof });
  assert.equal(sessions.length, Auth === TokenAuthManager ? 1 : 2);

  // Passkey option methods preserve originVerified from the server.
  const passkeyAuthOpts = await account.getTwoFactorPasskeyOptions();
  assert.equal(passkeyAuthOpts.originVerified, true);
  const passkeySetupOpts = await account.beginPasskeySetup('artist', 'password', 'Laptop');
  assert.equal(passkeySetupOpts.originVerified, true);
}

function createWithdrawHarness(provider = 'base') {
  const wallet = Wallet.createRandom();
  const logger = { info() {}, warn() {}, error() {}, debug() {} };
  const state = { authCleared: false, requests: [] };
  const auth = Object.assign(new EventEmitter(), {
    isAuthenticated: true,
    sessionVersion: 1,
    clear() { state.authCleared = true; },
    async authenticateRequest(init) { return init; }
  });
  const socket = Object.assign(new EventEmitter(), { isConnected: false, supernetType: 'fast' });
  const rest = new RestClient('https://api.example.test', auth, logger);
  const client = Object.assign(new EventEmitter(), { auth, socket, rest, logger });
  const account = new AccountApi({ client, eip712: {}, testnet: false });
  account.currentAccount._update({ username: 'artist', walletAddress: wallet.address });
  account.getWallet = () => wallet;

  const permitData = {
    domain: {
      name: 'Sogni AI',
      version: '1',
      chainId: provider === 'etherlink' ? '42793' : '8453',
      verifyingContract: '0xCcCCccccCCCCcCCCCCCcCcCccCcCCCcCcccccccC'
    },
    types: {
      WithdrawTokenV2: [
        { name: 'walletAddress', type: 'address' },
        { name: 'amount', type: 'string' },
        { name: 'provider', type: 'string' },
        { name: 'nonce', type: 'string' }
      ]
    }
  };

  return { account, wallet, permitData, state };
}

async function runWithdraw(options) {
  const { amount = '10', provider, proof, withdrawResponse } = options;
  const hasProviderArg = Object.hasOwn(options, 'provider');
  const hasProofArg = Object.hasOwn(options, 'proof');
  const effectiveProvider = provider ?? 'base';
  const { account, wallet, permitData, state } = createWithdrawHarness(effectiveProvider);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const { pathname } = new URL(url);
    const body = JSON.parse(init.body);
    state.requests.push({ pathname, method: init.method, body, rawBody: init.body });
    if (pathname === '/v1/account/token/withdraw/permit') {
      return jsonResponse(200, {
        status: 'success',
        data: { ...permitData, message: { ...body, nonce: 'nonce-1' } }
      });
    }
    if (pathname === '/v2/account/token/withdraw') {
      return withdrawResponse
        ? withdrawResponse(body)
        : jsonResponse(200, { status: 'success' });
    }
    throw new Error(`Unexpected endpoint ${pathname}`);
  };

  try {
    let call;
    if (!hasProviderArg && !hasProofArg) {
      call = account.withdraw('secret-password', amount);
    } else if (!hasProofArg) {
      call = account.withdraw('secret-password', amount, provider);
    } else {
      call = account.withdraw('secret-password', amount, provider, proof);
    }
    const outcome = await call.then(
      () => ({ error: undefined }),
      (error) => ({ error })
    );
    return { ...outcome, requests: state.requests, wallet, permitData, authCleared: state.authCleared };
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function checkWithdrawStepUp() {
  const expectedAmountWei = parseEther('10').toString();

  // 1. 2-arg withdraw(pw, amt), 3-arg withdraw(pw, amt, provider), and explicit undefined proof
  //    all omit `proof` from the POST payload and default provider to 'base'.
  for (const args of [
    { amount: '10' },
    { amount: '10', provider: 'base' },
    { amount: '10', provider: 'base', proof: undefined }
  ]) {
    const res = await runWithdraw(args);
    assert.equal(res.error, undefined);
    assert.equal(res.requests.length, 2);
    assert.equal(res.requests[0].pathname, '/v1/account/token/withdraw/permit');
    assert.equal(Object.hasOwn(res.requests[0].body, 'proof'), false);
    const withdrawReq = res.requests[1];
    assert.equal(withdrawReq.pathname, '/v2/account/token/withdraw');
    assert.equal(withdrawReq.method, 'POST');
    assert.equal(Object.hasOwn(withdrawReq.body, 'proof'), false, 'omitted proof must not appear in POST body');
    assert.deepEqual(Object.keys(withdrawReq.body).sort(), ['amount', 'provider', 'signature', 'walletAddress']);
    assert.equal(withdrawReq.body.walletAddress, res.wallet.address);
    assert.equal(withdrawReq.body.amount, expectedAmountWei);
    assert.equal(withdrawReq.body.provider, 'base');
    assert.equal(
      verifyTypedData(
        res.permitData.domain,
        res.permitData.types,
        { walletAddress: res.wallet.address, amount: expectedAmountWei, provider: 'base', nonce: 'nonce-1' },
        withdrawReq.body.signature
      ),
      res.wallet.address
    );
  }

  // 2. Supplying an authenticator/backup code proof (with explicit or omitted provider) sends
  //    `{ ...payload, signature, proof: { code } }` only on /v2/account/token/withdraw.
  for (const providerArg of ['base', undefined]) {
    const proof = { code: '123456' };
    const res = await runWithdraw({ amount: '10', provider: providerArg, proof });
    assert.equal(res.error, undefined);
    assert.equal(res.requests.length, 2);
    assert.equal(Object.hasOwn(res.requests[0].body, 'proof'), false, 'permit request does not carry proof');
    const withdrawReq = res.requests[1];
    assert.equal(withdrawReq.pathname, '/v2/account/token/withdraw');
    assert.deepEqual(withdrawReq.body, {
      walletAddress: res.wallet.address,
      amount: expectedAmountWei,
      provider: 'base',
      signature: withdrawReq.body.signature,
      proof: { code: '123456' }
    });
  }

  // 3. Supplying a passkey proof sends `{ ...payload, signature, proof: { challengeId, assertion } }`.
  {
    const assertion = {
      id: 'cred-1',
      rawId: 'cred-1',
      type: 'public-key',
      response: {
        clientDataJSON: 'eyJ0eXBlIjoid2ViYXV0aG4uZ2V0In0',
        authenticatorData: 'SZYN5YgOjGh0NBcPZHZgW4_krrmihjLHmVzzuoMdl2MFAAAAAQ',
        signature: 'MEUCIQDf'
      },
      clientExtensionResults: {}
    };
    const proof = { challengeId: '0123456789abcdef0123456789abcdef', assertion };
    const res = await runWithdraw({ amount: '10', provider: 'etherlink', proof });
    assert.equal(res.error, undefined);
    assert.equal(res.requests.length, 2);
    assert.equal(Object.hasOwn(res.requests[0].body, 'proof'), false, 'permit request does not carry proof');
    const withdrawReq = res.requests[1];
    assert.equal(withdrawReq.pathname, '/v2/account/token/withdraw');
    assert.deepEqual(withdrawReq.body, {
      walletAddress: res.wallet.address,
      amount: expectedAmountWei,
      provider: 'etherlink',
      signature: withdrawReq.body.signature,
      proof: { challengeId: '0123456789abcdef0123456789abcdef', assertion }
    });
  }

  // 4. 403 / 211 TWO_FACTOR_REQUIRED refusal surfaces ApiError with errorCode 211 and details.
  for (const details of [
    { authenticator: true, passkeys: true },
    { authenticator: false, passkeys: true },
    { authenticator: true, passkeys: false }
  ]) {
    const message =
      'Enter a code from your authenticator app or a backup code, or use your passkey, to withdraw tokens.';
    const res = await runWithdraw({
      amount: '10',
      provider: 'base',
      withdrawResponse: () =>
        jsonResponse(403, {
          status: 'error',
          errorCode: 211,
          message,
          details
        })
    });
    assert.ok(res.error instanceof ApiError, '403 / 211 refusal must throw ApiError');
    assert.equal(res.error.status, 403);
    assert.equal(res.error.payload.errorCode, 211);
    assert.equal(res.error.message, message);
    assert.deepEqual(res.error.details, details);
    assert.deepEqual(res.error.payload.details, details);
    assert.equal(res.authCleared, false, '403 step-up refusal must not clear auth session');
  }

  // 5. Explicit 2-call retry flow on the same AccountApi instance:
  //    initial withdraw -> 403/211 TWO_FACTOR_REQUIRED -> retry with proof -> 200 { status: 'success' }.
  {
    const { account, wallet, permitData, state } = createWithdrawHarness('base');
    const message =
      'Enter a code from your authenticator app or a backup code, or use your passkey, to withdraw tokens.';
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      const { pathname } = new URL(url);
      const body = JSON.parse(init.body);
      state.requests.push({ pathname, method: init.method, body });
      if (pathname === '/v1/account/token/withdraw/permit') {
        return jsonResponse(200, {
          status: 'success',
          data: { ...permitData, message: { ...body, nonce: 'nonce-retry' } }
        });
      }
      if (pathname === '/v2/account/token/withdraw') {
        if (!body.proof) {
          return jsonResponse(403, {
            status: 'error',
            errorCode: 211,
            message,
            details: { authenticator: true, passkeys: true }
          });
        }
        // Matches sogni-api's exact 200 response shape (no `data` wrapper).
        return jsonResponse(200, { status: 'success' });
      }
      throw new Error(`Unexpected endpoint ${pathname}`);
    };

    try {
      await assert.rejects(account.withdraw('secret-password', '10'), (error) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.status, 403);
        assert.equal(error.payload.errorCode, 211);
        assert.deepEqual(error.details, { authenticator: true, passkeys: true });
        return true;
      });
      assert.equal(state.authCleared, false);
      assert.equal(Object.hasOwn(state.requests[1].body, 'proof'), false);

      await account.withdraw('secret-password', '10', undefined, { code: '654321' });
      assert.equal(state.requests.length, 4);
      assert.equal(Object.hasOwn(state.requests[2].body, 'proof'), false);
      assert.deepEqual(state.requests[3].body, {
        walletAddress: wallet.address,
        amount: expectedAmountWei,
        provider: 'base',
        signature: state.requests[3].body.signature,
        proof: { code: '654321' }
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  }
}

// An emailed sign-in code: the API answers with the same step and says where the code went.
async function checkEmailCode() {
  const answer = (data) => ({
    auth: Object.assign(Object.create(TokenAuthManager.prototype), { on() {}, async authenticate() {} }),
    logger: { info() {}, warn() {}, error() {}, debug() {} },
    socket: Object.assign(new EventEmitter(), { isConnected: false }),
    rest: { async post(path) {
      if (path === '/v1/account/login/method') return { data: { method: 'signature' } };
      if (path === '/v1/account/login') return { data };
      throw new Error(`Unexpected endpoint ${path}`);
    } }
  });
  const signIn = async (data) => {
    const account = new AccountApi({ client: Object.assign(new EventEmitter(), answer(data)), eip712: { async signTypedData() { return 'signature'; } } });
    account.getWallet = () => ({ address: '0xABCD' });
    account.getNonce = async () => 'nonce';
    let caught;
    await assert.rejects(account.login('artist', 'password'), error => { caught = error; return error instanceof TwoFactorRequiredError; });
    return caught;
  };
  const step = { requires2FA: true, tempToken: 'pending', username: 'artist', token: '', refreshToken: '' };
  const emailed = await signIn({ ...step, twoFactorMethod: 'email', emailCodeSentTo: 'a***@e***.com', emailCodeSent: true });
  assert.equal(emailed.twoFactorMethod, 'email');
  assert.equal(emailed.emailCodeSentTo, 'a***@e***.com');
  assert.equal(emailed.emailCodeSent, true);
  assert.equal(emailed.tempToken, 'pending');
  assert.equal(emailed.message, 'Enter the 6-digit code we emailed to a***@e***.com to finish signing in.');
  const resent = await signIn({ ...step, twoFactorMethod: 'email', emailCodeSent: false });
  assert.equal(resent.emailCodeSentTo, undefined);
  assert.equal(resent.message, 'Enter the 6-digit code we emailed you to finish signing in.');
  // A two-factor account: exactly as before.
  const factor = await signIn(step);
  assert.equal(factor.twoFactorMethod, undefined);
  assert.equal(factor.emailCodeSentTo, undefined);
  assert.equal(factor.emailCodeSent, undefined);
  assert.equal(factor.message, 'Enter your authenticator code or a backup code to finish signing in.');
  // Anything else in those fields is ignored.
  const odd = await signIn({ ...step, twoFactorMethod: 'sms', emailCodeSentTo: 42 });
  assert.equal(odd.twoFactorMethod, undefined);
  assert.equal(odd.emailCodeSentTo, undefined);
  const markup = await signIn({ ...step, twoFactorMethod: 'email', emailCodeSentTo: '<img src=x>' });
  assert.equal(markup.emailCodeSentTo, undefined);
  assert.equal(markup.message, 'Enter the 6-digit code we emailed you to finish signing in.');
}

Promise.all([check(TokenAuthManager), check(CookieAuthManager)])
  .then(() => checkEmailCode())
  .then(() => checkWithdrawStepUp())
  .then(() => {
    checkWithdrawDeclarations();
    console.log('Two-factor sign-in and withdraw step-up checks passed.');
  })
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
