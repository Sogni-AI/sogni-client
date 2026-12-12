/**
 * Smoke tests for the SSO SDK surface (ssoLogin / ssoSignup, MeData auth
 * propagation, package exports).
 *
 * Runs against compiled `dist/` output so it also verifies public declaration
 * files and CommonJS imports after a real build.
 */

'use strict';

const assert = require('node:assert/strict');

const AccountApi = require('../dist/Account/index.js').default;
const CurrentAccount = require('../dist/Account/CurrentAccount.js').default;
const { SSO_ERROR_CODES } = require('../dist/Account/types.js');
const rootExports = require('../dist/index.js');

class StubListeners {
  constructor() {
    this._listeners = new Map();
  }

  on(event, handler) {
    const list = this._listeners.get(event) ?? [];
    list.push(handler);
    this._listeners.set(event, list);
  }

  off(event, handler) {
    const list = this._listeners.get(event) ?? [];
    this._listeners.set(
      event,
      list.filter((h) => h !== handler)
    );
  }

  emit(event, data) {
    for (const handler of this._listeners.get(event) ?? []) {
      handler(data);
    }
  }
}

class StubAuth extends StubListeners {
  constructor() {
    super();
    this.isAuthenticated = true;
  }

  async authenticateRequest(init) {
    return init ?? {};
  }

  clear() {
    this.isAuthenticated = false;
  }
}

class StubSocket extends StubListeners {
  get isConnected() {
    return false;
  }

  get supernetType() {
    return 'fast';
  }

  async send() {}
}

function makeStubClient() {
  const auth = new StubAuth();
  const socket = new StubSocket();
  const rest = {
    baseUrl: 'https://api.example.test',
    _lastCall: null,
    _nextPayload: null,
    async get(endpoint, query) {
      this._lastCall = { method: 'GET', endpoint, query, body: null };
      return this._nextPayload;
    },
    async post(endpoint, body) {
      this._lastCall = { method: 'POST', endpoint, query: null, body };
      return this._nextPayload;
    }
  };

  return {
    auth,
    socket,
    rest,
    appId: 'sso-test-appid',
    appSource: 'sdk-test',
    logger: { debug() {}, info() {}, warn() {}, error() {} },
    on() {},
    off() {}
  };
}

function makeApi() {
  const client = makeStubClient();
  const api = new AccountApi({ client, eip712: {} });
  return { api, client };
}

async function run() {
  // ── exports ────────────────────────────────────────────────────────────────
  assert.equal(typeof AccountApi.prototype.ssoLogin, 'function', 'ssoLogin missing');
  assert.equal(typeof AccountApi.prototype.ssoSignup, 'function', 'ssoSignup missing');
  assert.deepEqual(rootExports.SSO_ERROR_CODES, SSO_ERROR_CODES, 'SSO_ERROR_CODES not re-exported');
  // The exact table: 187 and 188 are retired and must never come back.
  assert.deepEqual(SSO_ERROR_CODES, {
    ACCOUNT_ALREADY_EXISTS: 104,
    ACCOUNT_DOESNT_EXIST: 105,
    EMAIL_ALREADY_EXISTS: 141,
    SSO_RESTRICTED: 184,
    INVALID_IDP_TOKEN: 185,
    SSO_LINK_REQUIRED: 186,
    SSO_LOGIN_REQUIRED: 189,
    EMAIL_REGISTERED_VIA_SSO: 190
  });

  // ── ssoLogin: endpoint + payload + appSource default ───────────────────────
  {
    const { api, client } = makeApi();
    client.rest._nextPayload = {
      status: 'success',
      data: { token: 't1', refreshToken: 'r1', username: 'alice' }
    };
    const data = await api.ssoLogin('google', 'ID_TOKEN');
    assert.equal(client.rest._lastCall.endpoint, '/v1/account/sso/login');
    assert.deepEqual(client.rest._lastCall.body, {
      provider: 'google',
      idToken: 'ID_TOKEN',
      appSource: 'sdk-test', // defaulted from client config
      rememberMe: false
    });
    assert.equal(data.username, 'alice');
  }

  // ── ssoLogin: explicit appSource + rememberMe override ────────────────────
  {
    const { api, client } = makeApi();
    client.rest._nextPayload = {
      status: 'success',
      data: { token: 't1', refreshToken: 'r1', username: 'alice' }
    };
    await api.ssoLogin('apple', 'ID_TOKEN', true, 'my-app');
    assert.deepEqual(client.rest._lastCall.body, {
      provider: 'apple',
      idToken: 'ID_TOKEN',
      appSource: 'my-app',
      rememberMe: true
    });
  }

  // ── ssoSignup: appid injection + subscribe coercion ───────────────────────
  {
    const { api, client } = makeApi();
    client.rest._nextPayload = {
      status: 'success',
      data: { token: 't2', refreshToken: 'r2', username: 'newuser' }
    };
    const data = await api.ssoSignup({
      provider: 'google',
      idToken: 'ID_TOKEN',
      username: 'newuser',
      subscribe: true,
      referralCode: 'FRIEND1'
    });
    assert.equal(client.rest._lastCall.endpoint, '/v1/account/sso/signup');
    assert.deepEqual(client.rest._lastCall.body, {
      appid: 'sso-test-appid',
      provider: 'google',
      idToken: 'ID_TOKEN',
      username: 'newuser',
      subscribe: 1,
      appSource: 'sdk-test',
      referralCode: 'FRIEND1',
      rememberMe: false
    });
    assert.equal(data.username, 'newuser');
  }

  // ── ssoSignup: a single request, with the defaults ────────────────────────
  {
    const { api, client } = makeApi();
    const posts = [];
    client.rest.post = async (endpoint, body) => {
      posts.push({ endpoint, body });
      return { status: 'success', data: { token: 't3', refreshToken: 'r3', username: 'plain' } };
    };
    await api.ssoSignup({ provider: 'apple', idToken: 'ID_TOKEN', username: 'plain' });
    assert.deepEqual(posts, [
      {
        endpoint: '/v1/account/sso/signup',
        body: {
          appid: 'sso-test-appid',
          provider: 'apple',
          idToken: 'ID_TOKEN',
          username: 'plain',
          subscribe: 0,
          appSource: 'sdk-test',
          referralCode: undefined,
          rememberMe: false
        }
      }
    ]);
  }

  // ── me(): auth propagation + legacy default ───────────────────────────────
  {
    const { api, client } = makeApi();
    client.rest._nextPayload = {
      status: 'success',
      data: {
        username: 'bob',
        currentEmail: 'bob@example.com',
        walletAddress: '0xB0B',
        auth: 'sso-apple',
        authMethods: ['sso-apple'] // still sent by the API; the SDK does not keep it
      }
    };
    await api.me();
    assert.equal(api.currentAccount.auth, 'sso-apple');
    assert.equal(api.currentAccount.isSsoSession, true);
    assert.equal('authMethods' in api.currentAccount.toJSON(), false);
  }
  {
    // Older API server: no auth fields → grade defaults to password.
    const { api, client } = makeApi();
    client.rest._nextPayload = {
      status: 'success',
      data: { username: 'bob', currentEmail: 'b@e.com', walletAddress: '0xB0B' }
    };
    await api.me();
    assert.equal(api.currentAccount.auth, 'password');
    assert.equal(api.currentAccount.isSsoSession, false);
  }
  {
    // The first read reports the account; an identical read reports nothing.
    const { api, client } = makeApi();
    const me = () => ({
      status: 'success',
      data: {
        username: 'bob',
        currentEmail: 'b@e.com',
        walletAddress: '0xB0B',
        auth: 'sso-google',
        authMethods: ['sso-google']
      }
    });
    const updates = [];
    api.currentAccount.on('updated', (keys) => updates.push(keys));
    client.rest._nextPayload = me();
    await api.me();
    assert.equal(updates.length, 1, 'the first read reports the account');
    assert.ok(updates[0].includes('auth'));
    assert.equal(updates[0].includes('authMethods'), false);
    client.rest._nextPayload = me();
    await api.me();
    assert.equal(updates.length, 1, 'an identical read must not report an update');
  }

  // ── CurrentAccount defaults + clear ───────────────────────────────────────
  {
    const acct = new CurrentAccount();
    assert.equal(acct.auth, undefined);
    assert.equal(acct.isSsoSession, false);
  }

  // ── cookie sessions: every sign-in names its account before authenticating ──
  // (a merge once moved login()'s identity line into ssoLogin, where no wallet
  // exists — password login silently lost it and SSO login stopped compiling)
  {
    const CookieAuthManager = require('../dist/lib/AuthManager/CookieAuthManager.js').default;
    const identityOf = (auth) => auth._sessionIdentity;
    const sessionToken = (addr) =>
      [
        Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),
        Buffer.from(JSON.stringify({ addr, env: 'test', iat: 1, exp: 4102444800 })).toString(
          'base64url'
        ),
        'sig'
      ].join('.');
    const cookieApi = (respond) => {
      const client = makeStubClient();
      client.auth = new CookieAuthManager(client.logger);
      client.rest.post = async (endpoint, body) => respond(endpoint, body);
      const api = new AccountApi({
        client,
        eip712: { signTypedData: async () => '0xSIGNED' }
      });
      return { api, auth: client.auth };
    };

    // Password login: identity = the password-derived wallet.
    {
      const { api, auth } = cookieApi((endpoint) =>
        endpoint === '/v1/account/nonce'
          ? { status: 'success', data: { nonce: 'N' } }
          : { status: 'success', data: { token: 't', refreshToken: 'r', username: 'pw' } }
      );
      const expected = api.getWallet('pw', 'secret123').address.toLowerCase();
      await api.login('pw', 'secret123');
      assert.equal(identityOf(auth), expected, 'password login must name its wallet');
      assert.equal(auth.isAuthenticated, true);
    }

    // SSO login and signup: identity = the account the session token names.
    for (const [method, call] of [
      ['ssoLogin', (api) => api.ssoLogin('google', 'ID', true)],
      ['ssoSignup', (api) => api.ssoSignup({ provider: 'google', idToken: 'ID', username: 'u' })]
    ]) {
      const addr = '0xAbCdEf0000000000000000000000000000000001';
      const { api, auth } = cookieApi(() => ({
        status: 'success',
        data: { token: sessionToken(addr), refreshToken: 'r', username: 'u' }
      }));
      await call(api);
      assert.equal(identityOf(auth), addr.toLowerCase(), `${method} must name the token's account`);
      assert.equal(auth.isAuthenticated, true, `${method} must authenticate the cookie session`);
    }
  }

  console.log('check-sso-api: all assertions passed');
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
