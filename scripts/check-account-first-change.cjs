/**
 * Checks the SDK side of the first password change of an older account: the preview, the proofs,
 * the prepare, the device's check of every item it is asked to sign, the signing and the start,
 * the receipt of a lost start answer, the progress after a reload, the tickets this tab keeps and
 * when it forgets them, signing again, finish moving in two steps, and the final session. Runs
 * against compiled output through the real RestClient, so it checks the exact bytes on the wire.
 * Every request goes to a stub here: an unexpected one fails the check and nothing reaches a network.
 * The old wallet's key is watched too: a refusal must sign nothing.
 */

'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { pbkdf2Sync } = require('node:crypto');
const path = require('node:path');
const ts = require('typescript');
const { getAddress, Interface, MaxUint256, Transaction, verifyTypedData } = require('ethers');

const { ApiError, PasswordRuleError, TwoFactorRequiredError } = require('../dist/index.js');
const AccountApi = require('../dist/Account/index.js').default;
const { checkFirstChangeItems } = require('../dist/Account/firstChange.js');
const { FIRST_CHANGE_CONTRACTS } = require('../dist/Account/permitConstants.js');
const RestClient = require('../dist/lib/RestClient.js').default;
const CookieAuthManager = require('../dist/lib/AuthManager/CookieAuthManager.js').default;
const TokenAuthManager = require('../dist/lib/AuthManager/TokenAuthManager.js').default;

// The public surface compiles against the published declarations.
const program = ts.createProgram([path.join(__dirname, 'fixtures/account-first-change.ts')], {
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
const USERNAME = 'Old-Artist';
const OLD_PASSWORD = 'the old password of the wallet';
const NEW_PASSWORD = 'Crème brûlée, the new password'.normalize('NFD');
const KDF = {
  algorithm: 'pbkdf2-sha256',
  iterations: 600000,
  salt: 'sogni-password-v1:old-artist'
};
const NEWER_KDF = {
  algorithm: 'pbkdf2-sha256',
  iterations: 650000,
  salt: 'sogni-password-v2:old-artist'
};
const address = (last) => getAddress('0x' + last.padStart(40, '0'));
const NEW_WALLET = address('bb');
const PAYOUT_WALLET = address('cc');
const STRANGER = address('ee');
const REGISTRY = { 8453: address('1001'), 42793: address('1002') };
// The worker licences as pinned: Base's Prospect worker licence, Etherlink's SogniWorkerLicenseRemote.
const LICENCE = {
  8453: '0x1B228dbB1989b96D6Fe989822EE25B979812Da29',
  42793: '0xff1bDFa7c200f73217EE20701e5d1b2E822Df9A9'
};
// The wallet registry's address is pinned at its deploy (a launch item): these checks pin one.
FIRST_CHANGE_CONTRACTS.mainnet.base.registry = REGISTRY[8453];
FIRST_CHANGE_CONTRACTS.mainnet.etherlink.registry = REGISTRY[42793];
const SOGNI = {
  8453: '0xE014d2A4da6E450f21b5050120D291e63c8940FD',
  42793: '0x2767Fc1048cd0ae4fd952eeF09853301c9DC7173'
};
const FUND_MANAGER = {
  8453: '0x65db0b330a85654441c204BB9671cA629024bFeA',
  42793: '0x1769e441907B4f7E7408Cac1a55231D10c9749F6'
};
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const ETHERLINK_USDC = '0x796Ea11Fa2dD751eD01b53C372fFDB4AAa8f00F9';
const erc20 = new Interface(['function transfer(address to, uint256 value)']);
const WEI = BigInt('1000000000000000000');
const UNLIMITED = ((MaxUint256 / WEI) * WEI).toString();
const PROOF_TICKET = 'p'.repeat(43);
const PROGRESS_TICKET = 'q'.repeat(43);
const KEPT = 'sogni.firstPasswordChange';
const START = '/v1/account/password/first-change/start';
const RECEIPT = '/v1/account/password/first-change/receipt';
const PROGRESS = '/v1/account/password/first-change/progress';
const SESSION = '/v1/account/password/first-change/session';
const RESIGN = '/v1/account/password/first-change/resign';
const FINISH_PREPARE = '/v1/account/password/first-change/finish/prepare';
const FINISH_START = '/v1/account/password/first-change/finish/start';
const HALF_ORDER = BigInt('0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0');
const logger = { info() {}, warn() {}, error() {}, debug() {} };
const licence = new Interface(['function transferFrom(address from, address to, uint256 tokenId)']);
const now = () => Math.floor(Date.now() / 1000);

function expectedProof(password, kdf = KDF) {
  const typed = password.normalize('NFC');
  return pbkdf2Sync(
    Buffer.from(typed, 'utf8'),
    Buffer.from(kdf.salt, 'utf8'),
    kdf.iterations,
    32,
    'sha256'
  ).toString('hex');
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
const notLeaked = {
  'leak-list': () => new Response('0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n', { status: 200 })
};

// One stub for every request of the run. Handlers are keyed by API path, or 'leak-list'.
let handlers = null;
let requests = [];
globalThis.fetch = async (url, init = {}) => {
  const href = String(url);
  const { origin, pathname } = new URL(href);
  const key = href.startsWith(LEAK_LIST) ? 'leak-list' : origin === API ? pathname : href;
  const headers = new Headers(init.headers ?? {});
  requests.push({
    key,
    body: init.body,
    credentials: init.credentials,
    redirect: init.redirect,
    authorization: headers.get('authorization')
  });
  const handler = handlers?.[key];
  if (!handler) throw new Error(`unexpected request to ${href}`);
  return handler(init.body ? JSON.parse(init.body) : undefined);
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
  return JSON.parse(matching[index].body);
}

function stubAuth(extra = {}) {
  return Object.assign(new EventEmitter(), {
    isAuthenticated: true,
    sessionVersion: 1,
    cleared: 0,
    clear() {
      this.cleared += 1;
    },
    async authenticateRequest(init) {
      return { ...init, headers: { ...init.headers, Authorization: 'the-session-token' } };
    },
    ...extra
  });
}

function createAccount({ auth = stubAuth(), signedIn = true } = {}) {
  const socket = Object.assign(new EventEmitter(), { isConnected: false, supernetType: 'fast' });
  const rest = new RestClient(API, auth, logger);
  const client = Object.assign(new EventEmitter(), {
    auth,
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
  api.signing = spySigning(api);
  if (signedIn) {
    api.currentAccount._update({
      username: USERNAME,
      walletAddress: OLD_WALLET,
      oldWalletAddress: null
    });
  }
  return api;
}

/** Counts what keys made from a password sign: every refusal must leave the count as it was. */
function spySigning(api) {
  const spy = { signed: 0 };
  const getWallet = api.getWallet.bind(api);
  api.getWallet = (username, password) => {
    const wallet = getWallet(username, password);
    for (const method of ['signTypedData', 'signTransaction']) {
      const sign = wallet[method].bind(wallet);
      wallet[method] = (...args) => {
        spy.signed += 1;
        return sign(...args);
      };
    }
    return wallet;
  };
  return spy;
}

const oldKey = createAccount({ signedIn: false }).getWallet(USERNAME, OLD_PASSWORD);
const OLD_WALLET = oldKey.address;

/** The handover the API hands out for one chain, for the registry given. */
function handoverItem(chainId, registry = REGISTRY[chainId]) {
  return {
    id: `handover:${chainId}`,
    kind: 'handover',
    chainId,
    typedData: {
      domain: { name: 'SogniWalletRegistry', version: '1', chainId, verifyingContract: registry },
      types: {
        MoveWallet: [
          { name: 'oldWallet', type: 'address' },
          { name: 'newWallet', type: 'address' }
        ]
      },
      primaryType: 'MoveWallet',
      message: { oldWallet: OLD_WALLET, newWallet: NEW_WALLET }
    }
  };
}

/** What the API's prepare hands out, item for item (first-change-signing.ts prepareSigning). */
function preparedAnswer({ usdcTo = NEW_WALLET, payoutWallet = null, nftType = 2 } = {}) {
  const deadline = now() + 7 * 24 * 60 * 60;
  const handover = (chainId) => handoverItem(chainId);
  const approval = (chainId) => ({
    id: `approval:${chainId}`,
    kind: 'sogni-approval',
    chainId,
    typedData: {
      domain: { name: 'Sogni AI', version: '1', chainId, verifyingContract: SOGNI[chainId] },
      types: {
        Permit: [
          { name: 'owner', type: 'address' },
          { name: 'spender', type: 'address' },
          { name: 'value', type: 'uint256' },
          { name: 'nonce', type: 'uint256' },
          { name: 'deadline', type: 'uint256' }
        ]
      },
      primaryType: 'Permit',
      message: {
        owner: OLD_WALLET,
        spender: FUND_MANAGER[chainId],
        value: UNLIMITED,
        nonce: '3',
        deadline
      }
    }
  });
  const fees =
    nftType === 2
      ? { maxFeePerGas: '20000000000', maxPriorityFeePerGas: '1000000' }
      : { gasPrice: '20000000000' };
  return {
    prepareId: 'a'.repeat(64),
    newWallet: NEW_WALLET,
    expiresAt: Date.now() + 15 * 60000,
    toSign: [
      handover(8453),
      approval(8453),
      {
        id: 'usdc:8453',
        kind: 'usdc-transfer',
        chainId: 8453,
        typedData: {
          domain: { name: 'USD Coin', version: '2', chainId: 8453, verifyingContract: USDC },
          types: {
            TransferWithAuthorization: [
              { name: 'from', type: 'address' },
              { name: 'to', type: 'address' },
              { name: 'value', type: 'uint256' },
              { name: 'validAfter', type: 'uint256' },
              { name: 'validBefore', type: 'uint256' },
              { name: 'nonce', type: 'bytes32' }
            ]
          },
          primaryType: 'TransferWithAuthorization',
          message: {
            from: OLD_WALLET,
            to: usdcTo,
            value: '2500000',
            validAfter: 0,
            validBefore: deadline,
            nonce: '0x' + 'ab'.repeat(32)
          }
        }
      },
      {
        id: 'nft:8453:42',
        kind: 'nft-transfer',
        chainId: 8453,
        tokenId: '42',
        transaction: {
          type: nftType,
          chainId: 8453,
          nonce: 7,
          to: LICENCE[8453],
          value: '0',
          data: licence.encodeFunctionData('transferFrom', [OLD_WALLET, NEW_WALLET, 42]),
          gasLimit: '120000',
          ...fees
        }
      },
      {
        id: 'usdc:42793',
        kind: 'usdc-transfer',
        chainId: 42793,
        transaction: {
          type: 2,
          chainId: 42793,
          nonce: 0,
          to: ETHERLINK_USDC,
          value: '0',
          data: erc20.encodeFunctionData('transfer', [NEW_WALLET, 700000]),
          gasLimit: '90000',
          maxFeePerGas: '1000000000',
          maxPriorityFeePerGas: '0'
        }
      },
      handover(42793),
      approval(42793)
    ],
    confirm: {
      sogni: { 8453: '5000000000000000000', 42793: '0' },
      usdc: { 8453: '2500000', 42793: '700000' },
      nfts: [{ chainId: 8453, tokenId: '42' }],
      usdcTo,
      payoutWallet
    }
  };
}

/** The same answer with one change made to a copy of it. */
function tampered(change, options) {
  const answer = preparedAnswer(options);
  change(answer, (id) => answer.toSign.find((item) => item.id === id));
  return answer;
}

/** The prepare's items checked as the SDK checks them at the prepare and the start. */
function checkAnswer(answer, network = 'mainnet') {
  return checkFirstChangeItems(answer.toSign, OLD_WALLET, network, {
    mode: 'start',
    newWallet: answer.newWallet,
    confirm: answer.confirm
  });
}

/** One item of the prepare's answer, changed as given. */
function preparedItem(id, change = () => {}) {
  const item = preparedAnswer().toSign.find((entry) => entry.id === id);
  change(item);
  return item;
}

/** The record a started change keeps in its tab: bound to the change, with what was confirmed. */
function keptRecord(extra = {}) {
  const { usdc, nfts, usdcTo, payoutWallet } = preparedAnswer().confirm;
  return {
    newWallet: NEW_WALLET,
    username: USERNAME,
    oldWallet: OLD_WALLET,
    confirm: { usdc, nfts, usdcTo, payoutWallet },
    ...extra
  };
}
const startedRecord = () => keptRecord({ progressTicket: PROGRESS_TICKET, changeId: 'change-1' });

function refusal(run) {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

function storageStub() {
  const entries = new Map();
  return {
    entries,
    getItem: (key) => (entries.has(key) ? entries.get(key) : null),
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: (key) => entries.delete(key)
  };
}

/** Runs `check` with a tab's sessionStorage, and a localStorage that must stay empty. */
async function withStorage(check) {
  const session = storageStub();
  const local = storageStub();
  globalThis.sessionStorage = session;
  globalThis.localStorage = local;
  try {
    await check(session);
    assert.equal(local.entries.size, 0, 'nothing is kept in localStorage');
  } finally {
    delete globalThis.sessionStorage;
    delete globalThis.localStorage;
  }
}

// ── the items the old wallet signs ──

function checkItems() {
  for (const options of [
    {},
    { usdcTo: PAYOUT_WALLET, payoutWallet: PAYOUT_WALLET },
    { nftType: 0 }
  ]) {
    const jobs = checkAnswer(preparedAnswer(options));
    assert.equal(jobs.length, 7, `a right answer passes (${JSON.stringify(options)})`);
  }

  const cases = [
    // [what, the change, item, field]
    [
      'handover for another new wallet',
      (a, item) => (item('handover:8453').typedData.message.newWallet = STRANGER),
      'handover:8453',
      'newWallet'
    ],
    [
      'handover of another old wallet',
      (a, item) => (item('handover:42793').typedData.message.oldWallet = STRANGER),
      'handover:42793',
      'oldWallet'
    ],
    [
      'handover under another domain',
      (a, item) => (item('handover:8453').typedData.domain.name = 'Other'),
      'handover:8453',
      'domain'
    ],
    [
      'handover on another chain',
      (a, item) => (item('handover:8453').typedData.domain.chainId = 1),
      'handover:8453',
      'domain'
    ],
    [
      'handover with another message',
      (a, item) => (item('handover:8453').typedData.message.extra = '1'),
      'handover:8453',
      'message'
    ],
    [
      'handover with other types',
      (a, item) => item('handover:8453').typedData.types.MoveWallet.reverse(),
      'handover:8453',
      'types'
    ],
    [
      'approval to another spender',
      (a, item) => (item('approval:8453').typedData.message.spender = STRANGER),
      'approval:8453',
      'spender'
    ],
    [
      'approval of another owner',
      (a, item) => (item('approval:42793').typedData.message.owner = STRANGER),
      'approval:42793',
      'owner'
    ],
    [
      'approval of another token',
      (a, item) => (item('approval:8453').typedData.domain.verifyingContract = STRANGER),
      'approval:8453',
      'contract'
    ],
    [
      'approval of another amount',
      (a, item) => (item('approval:8453').typedData.message.value = '1000'),
      'approval:8453',
      'value'
    ],
    [
      'approval for too long',
      (a, item) => (item('approval:42793').typedData.message.deadline = now() + 31 * 86400),
      'approval:42793',
      'deadline'
    ],
    [
      'approval with another domain',
      (a, item) => (item('approval:8453').typedData.domain.salt = '0x' + '00'.repeat(32)),
      'approval:8453',
      'domain'
    ],
    [
      'USDC to someone else',
      (a, item) => (item('usdc:8453').typedData.message.to = STRANGER),
      'usdc:8453',
      'to'
    ],
    [
      'USDC to the payout wallet the confirm does not show',
      (a, item) => (item('usdc:8453').typedData.message.to = PAYOUT_WALLET),
      'usdc:8453',
      'to'
    ],
    [
      'USDC of another amount',
      (a, item) => (item('usdc:8453').typedData.message.value = '2500001'),
      'usdc:8453',
      'value'
    ],
    [
      'USDC from another wallet',
      (a, item) => (item('usdc:8453').typedData.message.from = STRANGER),
      'usdc:8453',
      'from'
    ],
    [
      'USDC of another token',
      (a, item) => (item('usdc:8453').typedData.domain.verifyingContract = STRANGER),
      'usdc:8453',
      'contract'
    ],
    [
      'USDC valid later',
      (a, item) => (item('usdc:8453').typedData.message.validAfter = 1),
      'usdc:8453',
      'validAfter'
    ],
    [
      'USDC valid too long',
      (a, item) => (item('usdc:8453').typedData.message.validBefore = now() + 31 * 86400),
      'usdc:8453',
      'validBefore'
    ],
    [
      'Base USDC typed data on Etherlink',
      (a, item) => Object.assign(item('usdc:8453'), { id: 'usdc:42793', chainId: 42793 }),
      'usdc:42793',
      'transaction'
    ],
    [
      'Etherlink USDC to someone else',
      (a, item) =>
        (item('usdc:42793').transaction.data = erc20.encodeFunctionData('transfer', [
          STRANGER,
          700000
        ])),
      'usdc:42793',
      'data'
    ],
    [
      'Etherlink USDC of another amount',
      (a, item) =>
        (item('usdc:42793').transaction.data = erc20.encodeFunctionData('transfer', [
          NEW_WALLET,
          700001
        ])),
      'usdc:42793',
      'data'
    ],
    [
      'Etherlink USDC of another token',
      (a, item) => (item('usdc:42793').transaction.to = STRANGER),
      'usdc:42793',
      'contract'
    ],
    [
      'Etherlink USDC with value',
      (a, item) => (item('usdc:42793').transaction.value = '1'),
      'usdc:42793',
      'value'
    ],
    [
      'Etherlink USDC with a gas limit above the chain cap',
      (a, item) => (item('usdc:42793').transaction.gasLimit = '2100000'),
      'usdc:42793',
      'gasLimit'
    ],
    [
      'Etherlink USDC the confirm does not show',
      (a) => (a.confirm.usdc[42793] = '0'),
      'usdc:42793',
      'value'
    ],
    ['a prepare without its confirm', (a) => delete a.confirm, 'prepare', 'confirm'],
    [
      'licence to someone else',
      (a, item) =>
        (item('nft:8453:42').transaction.data = licence.encodeFunctionData('transferFrom', [
          OLD_WALLET,
          STRANGER,
          42
        ])),
      'nft:8453:42',
      'data'
    ],
    [
      'licence of another token',
      (a, item) =>
        (item('nft:8453:42').transaction.data = licence.encodeFunctionData('transferFrom', [
          OLD_WALLET,
          NEW_WALLET,
          43
        ])),
      'nft:8453:42',
      'data'
    ],
    [
      'licence approval instead of a transfer',
      (a, item) =>
        (item('nft:8453:42').transaction.data = new Interface([
          'function setApprovalForAll(address operator, bool approved)'
        ]).encodeFunctionData('setApprovalForAll', [STRANGER, true])),
      'nft:8453:42',
      'data'
    ],
    ['licence the confirm does not show', (a) => (a.confirm.nfts = []), 'nft:8453:42', 'tokenId'],
    [
      'licence transfer with value',
      (a, item) => (item('nft:8453:42').transaction.value = '1'),
      'nft:8453:42',
      'value'
    ],
    [
      'licence transfer on another chain',
      (a, item) => (item('nft:8453:42').transaction.chainId = 42793),
      'nft:8453:42',
      'chainId'
    ],
    [
      'licence transfer with a high gas limit',
      (a, item) => (item('nft:8453:42').transaction.gasLimit = '900000'),
      'nft:8453:42',
      'gasLimit'
    ],
    [
      'licence transfer with more fields',
      (a, item) => (item('nft:8453:42').transaction.accessList = []),
      'nft:8453:42',
      'transaction'
    ],
    [
      'licence transfer with a tip above its cap',
      (a, item) => (item('nft:8453:42').transaction.maxPriorityFeePerGas = '30000000000'),
      'nft:8453:42',
      'fee'
    ],
    [
      'licence transfer with a fee per gas above the chain cap',
      (a, item) => (item('nft:8453:42').transaction.maxFeePerGas = '60000000000'),
      'nft:8453:42',
      'fee'
    ],
    [
      'licence transfer whose fee in all could empty the old wallet',
      (a, item) => (item('nft:8453:42').transaction.gasLimit = '450000'),
      'nft:8453:42',
      'fee'
    ],
    [
      'licence transfer with no gas',
      (a, item) => (item('nft:8453:42').transaction.gasLimit = '0'),
      'nft:8453:42',
      'gasLimit'
    ],
    [
      'Etherlink USDC with a fee per gas above the chain cap',
      (a, item) => (item('usdc:42793').transaction.maxFeePerGas = '150000000000'),
      'usdc:42793',
      'fee'
    ],
    [
      // An ERC-20 `transferFrom` has the licence's selector and layout: only the licence contract.
      'licence transfer sent to another contract',
      (a, item) => (item('nft:8453:42').transaction.to = STRANGER),
      'nft:8453:42',
      'contract'
    ],
    [
      'handover for another registry',
      (a, item) => (item('handover:42793').typedData.domain.verifyingContract = STRANGER),
      'handover:42793',
      'contract'
    ],
    [
      'typed data whose types are not an object',
      (a, item) => (item('usdc:8453').typedData.types = null),
      'usdc:8453',
      'types'
    ],
    [
      'a payout wallet that is not an address',
      (a) => (a.confirm.payoutWallet = 'nobody'),
      'prepare',
      'payoutWallet'
    ],
    [
      'an unknown kind',
      (a, item) => (item('handover:42793').kind = 'withdrawal'),
      'handover:42793',
      'kind'
    ],
    ['an item twice', (a) => a.toSign.push({ ...a.toSign[0] }), 'handover:8453', 'id'],
    [
      'a chain of another network',
      (a, item) => (item('handover:8453').chainId = 1),
      'handover:8453',
      'chainId'
    ],
    ['the old wallet as the new one', (a) => (a.newWallet = OLD_WALLET), 'prepare', 'newWallet'],
    ['nothing to sign', (a) => (a.toSign = []), 'prepare', 'toSign'],
    [
      'too many items',
      (a) => (a.toSign = Array.from({ length: 33 }, (_, i) => ({ ...a.toSign[0], id: `x${i}` }))),
      'prepare',
      'toSign'
    ]
  ];
  for (const [what, change, item, field] of cases) {
    const options = what.startsWith('USDC to the payout')
      ? { payoutWallet: PAYOUT_WALLET }
      : undefined;
    const error = refusal(() => checkAnswer(tampered(change, options)));
    assert.ok(error instanceof ApiError, `${what} is refused`);
    assert.equal(error.message, 'Unexpected signing request; nothing was signed', what);
    assert.deepEqual(error.details, { item, field }, what);
  }
  // The test network takes only its own chains.
  let error = refusal(() => checkAnswer(preparedAnswer(), 'testnet'));
  assert.deepEqual(
    error?.details,
    { item: 'handover:8453', field: 'chainId' },
    'mainnet chains are not the test network'
  );

  // Until the registry's address is pinned at its deploy, mainnet hands nothing over.
  const pinned = FIRST_CHANGE_CONTRACTS.mainnet.base.registry;
  delete FIRST_CHANGE_CONTRACTS.mainnet.base.registry;
  try {
    error = refusal(() => checkAnswer(preparedAnswer()));
    assert.deepEqual(error?.details, { item: 'handover:8453', field: 'contract' }, 'unpinned');
  } finally {
    FIRST_CHANGE_CONTRACTS.mainnet.base.registry = pinned;
  }
  // The test networks have no registry pinned yet, and take a handover.
  assert.equal(
    checkFirstChangeItems([handoverItem(84532, STRANGER)], OLD_WALLET, 'testnet', {
      mode: 'start',
      newWallet: NEW_WALLET,
      confirm: preparedAnswer().confirm
    }).length,
    1,
    'a test network takes a handover with no registry pinned'
  );

  // Only the start hands the account over: signing again and finish moving never do.
  for (const mode of ['resign', 'finish']) {
    const answer = preparedAnswer();
    error = refusal(() =>
      checkFirstChangeItems(answer.toSign, OLD_WALLET, 'mainnet', {
        mode,
        newWallet: NEW_WALLET,
        confirm: mode === 'finish' ? null : answer.confirm
      })
    );
    assert.deepEqual(error?.details, { item: 'handover:8453', field: 'kind' }, mode);
  }
  // Finish moving has nothing confirmed; the start always has.
  for (const [mode, confirm] of [
    ['finish', preparedAnswer().confirm],
    ['start', null]
  ]) {
    error = refusal(() =>
      checkFirstChangeItems(preparedAnswer().toSign, OLD_WALLET, 'mainnet', {
        mode,
        newWallet: NEW_WALLET,
        confirm
      })
    );
    assert.deepEqual(error?.details, { item: 'prepare', field: 'confirm' }, `${mode} confirm`);
  }

  // What is checked is what is signed: the jobs are a copy that later changes never reach.
  const answer = preparedAnswer();
  const jobs = checkAnswer(answer);
  answer.toSign[2].typedData.message.to = STRANGER;
  answer.toSign[3].transaction.to = STRANGER;
  assert.equal(jobs[2].typedData.message.to, NEW_WALLET, 'the checked message');
  assert.equal(jobs[3].transaction.to, LICENCE[8453], 'the checked transaction');
}

// ── preview, proofs, prepare ──

async function checkPreviewProofsPrepare() {
  const account = createAccount();
  const preview = {
    allowed: true,
    refusals: [],
    started: null,
    proofs: {
      twoFactor: { authenticator: true, passkeys: false },
      email: { to: 'o***@e***.com', reason: 'password-change' }
    },
    newPasswordKdf: KDF
  };
  let result = await serve({ '/v1/account/password/first-change': () => ok(preview) }, () =>
    account.getFirstChangePreview()
  );
  assert.deepEqual(result.value, preview);
  // A refusal names the item it is about, and the Mac app's refusal comes as the API sends it.
  const refused = {
    ...preview,
    allowed: false,
    refusals: [
      { reason: 'cannot-move', retry: true, id: 'nft:8453:3' },
      { reason: 'mac-app-worker', retry: true }
    ]
  };
  result = await serve({ '/v1/account/password/first-change': () => ok(refused) }, () =>
    account.getFirstChangePreview()
  );
  assert.deepEqual(result.value, refused, 'the refusals as the API sends them, each item named');

  const ticket = { ticket: PROOF_TICKET, expiresAt: Date.now() + 900000 };
  const proofs = {
    '/v1/account/nonce': () => ok({ nonce: 'nonce-1' }),
    '/v1/account/password/first-change/proofs': () => ok(ticket)
  };
  result = await serve(proofs, () =>
    account.proveFirstChange({
      oldPassword: OLD_PASSWORD,
      emailCode: '123456',
      proof: ' 654321 ',
      passwordTriesCode: 'ABCDE-FGHIJ'
    })
  );
  assert.deepEqual(result.value, ticket, 'the proofs answer a ticket');
  assert.deepEqual(result.keys, ['/v1/account/nonce', '/v1/account/password/first-change/proofs']);
  assert.deepEqual(bodyOf(result, '/v1/account/nonce'), { walletAddress: OLD_WALLET });
  assert.deepEqual(bodyOf(result, '/v1/account/password/first-change/proofs'), {
    signature: `signed:authentication:${OLD_WALLET}:nonce-1`,
    emailCode: '123456',
    proof: { code: '654321' },
    passwordTriesCode: 'ABCDE-FGHIJ'
  });
  result = await serve(proofs, () =>
    account.proveFirstChange({ oldPassword: OLD_PASSWORD, sendEmailCode: false })
  );
  assert.deepEqual(bodyOf(result, '/v1/account/password/first-change/proofs'), {
    signature: `signed:authentication:${OLD_WALLET}:nonce-1`,
    sendEmailCode: false
  });
  // The API asks for what is missing as it is.
  result = await serve(
    {
      ...proofs,
      '/v1/account/password/first-change/proofs': () =>
        apiError(403, 214, { reason: 'password-change', sent: true })
    },
    () => account.proveFirstChange({ oldPassword: OLD_PASSWORD })
  );
  assert.equal(result.error?.payload?.errorCode, 214);
  // A wrong old password never reaches the API's count.
  result = await serve({ '/v1/account/login/method': () => ok({ method: 'signature' }) }, () =>
    account.proveFirstChange({ oldPassword: 'not the old password' })
  );
  assert.equal(result.error?.message, 'Incorrect password. Please try again.');
  assert.deepEqual(result.keys, ['/v1/account/login/method'], 'no nonce, no proofs');

  result = await serve(
    { '/v1/account/password/first-change/prepare': () => ok(preparedAnswer()) },
    () => account.prepareFirstChange(PROOF_TICKET)
  );
  assert.equal(result.error, undefined, 'a right preparation is handed on');
  assert.equal(result.value.prepareId, 'a'.repeat(64));
  assert.equal(result.value.newWallet, NEW_WALLET);
  assert.equal(result.value.toSign.length, 7);
  assert.deepEqual(bodyOf(result, '/v1/account/password/first-change/prepare'), {
    ticket: PROOF_TICKET
  });
  result = await serve(
    {
      '/v1/account/password/first-change/prepare': () =>
        ok(tampered((a, item) => (item('approval:8453').typedData.message.spender = STRANGER)))
    },
    () => account.prepareFirstChange(PROOF_TICKET)
  );
  assert.deepEqual(
    result.error?.details,
    { item: 'approval:8453', field: 'spender' },
    'refused before it is shown'
  );
}

// ── sign and start, the receipt of a lost answer ──

function startRoutes(start) {
  return { ...notLeaked, '/v1/account/password/first-change/start': start };
}

const startedAnswer = {
  changeId: 'change-1',
  newWallet: NEW_WALLET,
  state: 'saved',
  progressTicket: PROGRESS_TICKET,
  alreadyStarted: false
};

async function start(
  account,
  prepared = preparedAnswer(),
  routes = startRoutes(() => ok(startedAnswer)),
  extra = {}
) {
  return serve(routes, () =>
    account.startFirstChange({
      ticket: PROOF_TICKET,
      prepared,
      oldPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
      newPasswordKdf: KDF,
      ...extra
    })
  );
}

function assertSignedByOldWallet(prepared, signatures) {
  assert.deepEqual(
    signatures.map((entry) => entry.id),
    prepared.toSign.map((item) => item.id),
    'one signature per item, in order'
  );
  for (const item of prepared.toSign) {
    const entry = signatures.find((signed) => signed.id === item.id);
    if (item.typedData) {
      const { domain, types, message } = item.typedData;
      assert.deepEqual(Object.keys(entry).sort(), ['id', 'signature']);
      assert.equal(
        verifyTypedData(domain, types, message, entry.signature),
        OLD_WALLET,
        `${item.id}: the old wallet signed it`
      );
      const v = parseInt(entry.signature.slice(130, 132), 16);
      assert.ok(v === 27 || v === 28, `${item.id}: v is 27 or 28`);
      assert.ok(BigInt('0x' + entry.signature.slice(66, 130)) <= HALF_ORDER, `${item.id}: low s`);
    } else {
      assert.deepEqual(Object.keys(entry).sort(), ['id', 'signedTransaction']);
      const tx = Transaction.from(entry.signedTransaction);
      const expected = item.transaction;
      assert.equal(tx.from, OLD_WALLET, `${item.id}: the old wallet signed it`);
      assert.equal(tx.type, expected.type);
      assert.equal(Number(tx.chainId), expected.chainId);
      assert.equal(tx.nonce, expected.nonce);
      assert.equal(tx.to, expected.to);
      assert.equal(tx.value, BigInt(0));
      assert.equal(tx.data, expected.data.toLowerCase());
      assert.equal(tx.gasLimit.toString(), expected.gasLimit);
      assert.equal(tx.maxFeePerGas?.toString(), expected.maxFeePerGas);
      assert.equal(tx.maxPriorityFeePerGas?.toString(), expected.maxPriorityFeePerGas);
      assert.equal((tx.accessList ?? []).length, 0);
    }
  }
}

async function checkStart() {
  let account = createAccount();
  const prepared = preparedAnswer();
  let result = await start(account, prepared);
  assert.equal(result.error, undefined, 'the change starts');
  assert.deepEqual(result.value, { ...startedAnswer, leakCheck: 'passed' });
  assert.deepEqual(result.keys, ['leak-list', '/v1/account/password/first-change/start']);
  const body = bodyOf(result, '/v1/account/password/first-change/start');
  assert.deepEqual(Object.keys(body), [
    'ticket',
    'prepareId',
    'newPasswordProof',
    'newPasswordKdf',
    'signatures'
  ]);
  assert.equal(body.ticket, PROOF_TICKET);
  assert.equal(body.prepareId, prepared.prepareId);
  assert.equal(body.newPasswordProof, expectedProof(NEW_PASSWORD), 'the new password over NFC');
  assert.deepEqual(body.newPasswordKdf, KDF);
  assertSignedByOldWallet(prepared, body.signatures);
  const everything = result.requests
    .map((request) => `${request.key} ${request.body ?? ''}`)
    .join('\n');
  assert.equal(everything.includes(OLD_PASSWORD), false, 'the old password is never sent');
  assert.equal(
    everything.toLowerCase().includes(oldKey.privateKey.slice(2).toLowerCase()),
    false,
    'nor its key'
  );
  assert.equal(account.signing.signed, 7, 'the old wallet signed each item once');

  // A legacy-fee licence transfer is signed as handed out too.
  result = await start(createAccount(), preparedAnswer({ nftType: 0 }));
  const legacy = bodyOf(result, '/v1/account/password/first-change/start').signatures.find(
    (entry) => entry.id === 'nft:8453:42'
  );
  const legacyTx = Transaction.from(legacy.signedTransaction);
  assert.equal(legacyTx.type, 0);
  assert.equal(legacyTx.gasPrice.toString(), '20000000000');
  assert.equal(legacyTx.from, OLD_WALLET);

  // Nothing is signed or sent for a wrong old password, a refused item, or the old password again.
  account = createAccount();
  result = await start(
    account,
    prepared,
    startRoutes(() => ok(startedAnswer)),
    {
      oldPassword: 'not the old password'
    }
  );
  assert.equal(result.error?.message, 'Incorrect password. Please try again.');
  assert.deepEqual(result.keys, []);
  assert.equal(account.signing.signed, 0, 'a wrong old password signs nothing');
  account = createAccount();
  result = await start(
    account,
    tampered((a, item) => (item('usdc:8453').typedData.message.to = STRANGER))
  );
  assert.deepEqual(result.error?.details, { item: 'usdc:8453', field: 'to' });
  assert.deepEqual(result.keys, [], 'checked before anything else');
  assert.equal(account.signing.signed, 0, 'a refused item signs nothing');
  account = createAccount();
  result = await start(
    account,
    prepared,
    startRoutes(() => ok(startedAnswer)),
    {
      newPassword: OLD_PASSWORD
    }
  );
  assert.ok(result.error instanceof PasswordRuleError);
  assert.equal(result.error.rule, 'old-password');
  assert.deepEqual(result.keys, []);
  assert.equal(account.signing.signed, 0, 'the old password again signs nothing');

  // The old password typed decomposed (NFD) is the new one typed composed (NFC), and the other
  // way round: the same password once stored. Refused before the leaked-password list is asked.
  const accented = 'Crème brûlée, the old one';
  for (const [oldPassword, newPassword] of [
    [accented.normalize('NFD'), accented.normalize('NFC')],
    [accented.normalize('NFC'), accented.normalize('NFD')]
  ]) {
    account = createAccount();
    account.currentAccount._update({
      walletAddress: account.getWallet(USERNAME, oldPassword).address
    });
    result = await start(
      account,
      prepared,
      startRoutes(() => ok(startedAnswer)),
      {
        oldPassword,
        newPassword
      }
    );
    assert.equal(result.error?.rule, 'old-password', 'the old password in another form');
    assert.deepEqual(result.keys, [], 'nothing is asked or sent');
    assert.equal(account.signing.signed, 0, 'and nothing is signed');
  }

  // The new password's numbers are checked before anything is signed or kept: unsupported ones
  // (too many rounds, another algorithm) stop the start with no start request and no receipt.
  await withStorage(async (storage) => {
    for (const kdf of [
      { ...KDF, iterations: 2000001 },
      { ...KDF, algorithm: 'pbkdf2-sha1' }
    ]) {
      account = createAccount();
      result = await start(
        account,
        prepared,
        startRoutes(() => ok(startedAnswer)),
        {
          newPasswordKdf: kdf
        }
      );
      assert.match(String(result.error?.message), /not supported/, JSON.stringify(kdf));
      assert.deepEqual(result.keys, ['leak-list'], 'no start, no receipt');
      assert.equal(account.signing.signed, 0, 'nothing is signed');
      assert.equal(storage.getItem(KEPT), null, 'no ticket is kept');
    }
    // Numbers named by a 409 that this device cannot use: nothing started, so no receipt either.
    result = await start(createAccount(), prepared, {
      ...startRoutes(() =>
        apiError(409, 102, { reason: 'password-kdf', kdf: { ...NEWER_KDF, iterations: 9e7 } })
      ),
      [RECEIPT]: () => ok(startedAnswer)
    });
    assert.match(String(result.error?.message), /not supported/);
    assert.deepEqual(result.keys, ['leak-list', START], 'no receipt');
    assert.equal(storage.getItem(KEPT), null, 'the proof ticket is forgotten');
    // A start answered for another new wallet than the one confirmed: refused, nothing kept.
    result = await start(
      createAccount(),
      prepared,
      startRoutes(() => ok({ ...startedAnswer, newWallet: STRANGER }))
    );
    assert.match(String(result.error?.message), /another password change/);
    assert.equal(storage.getItem(KEPT), null, 'no ticket of another change is kept');
  });

  // A change to the list while the leaked-password list is asked never reaches what is signed.
  const live = preparedAnswer();
  const original = JSON.parse(JSON.stringify(live));
  result = await start(createAccount(), live, {
    'leak-list': () => {
      live.toSign.find((item) => item.id === 'usdc:8453').typedData.message.to = STRANGER;
      live.toSign.find((item) => item.id === 'nft:8453:42').transaction.to = STRANGER;
      return notLeaked['leak-list']();
    },
    [START]: () => ok(startedAnswer)
  });
  assert.equal(result.error, undefined);
  assertSignedByOldWallet(original, bodyOf(result, START).signatures);

  // Other numbers for the new password: made again with them; the same signatures are sent again.
  let starts = 0;
  result = await start(
    createAccount(),
    prepared,
    startRoutes(() =>
      ++starts === 1
        ? apiError(409, 102, { reason: 'password-kdf', kdf: NEWER_KDF })
        : ok(startedAnswer)
    )
  );
  assert.equal(result.error, undefined);
  const first = bodyOf(result, '/v1/account/password/first-change/start', 0);
  const second = bodyOf(result, '/v1/account/password/first-change/start', 1);
  assert.equal(second.newPasswordProof, expectedProof(NEW_PASSWORD, NEWER_KDF));
  assert.deepEqual(second.newPasswordKdf, NEWER_KDF);
  assert.deepEqual(second.signatures, first.signatures);

  // A list of leaked passwords that cannot be reached does not hold the change.
  result = await start(createAccount(), prepared, {
    'leak-list': () => new Response('busy', { status: 503 }),
    '/v1/account/password/first-change/start': () => ok(startedAnswer)
  });
  assert.equal(result.value?.leakCheck, 'unavailable');

  // A refusal saved nothing: no receipt is asked.
  account = createAccount();
  result = await start(
    account,
    prepared,
    startRoutes(() => apiError(409, 246, { reason: 'nonce', id: 'nft:8453:42' }))
  );
  assert.equal(result.error?.payload?.errorCode, 246);
  assert.deepEqual(result.keys, ['leak-list', '/v1/account/password/first-change/start']);
}

async function checkLostStartAnswer() {
  const receipt = { ...startedAnswer, state: 'running', alreadyStarted: true };
  for (const lost of [
    () => Promise.reject(new TypeError('fetch failed')),
    () => new Response('<html>Bad gateway</html>', { status: 502 })
  ]) {
    const auth = stubAuth();
    const account = createAccount({ auth });
    const result = await start(account, preparedAnswer(), {
      ...startRoutes(lost),
      '/v1/account/password/first-change/receipt': () => ok(receipt)
    });
    assert.equal(result.error, undefined, 'a lost start answer is found through the receipt');
    assert.deepEqual(result.value, { ...receipt, leakCheck: 'passed' });
    assert.deepEqual(result.keys, [
      'leak-list',
      '/v1/account/password/first-change/start',
      '/v1/account/password/first-change/receipt'
    ]);
    const asked = result.requests.find(
      (request) => request.key === '/v1/account/password/first-change/receipt'
    );
    assert.deepEqual(JSON.parse(asked.body), { ticket: PROOF_TICKET });
    assert.equal(asked.authorization, null, 'the receipt carries no session');
    assert.equal(asked.credentials, 'include', 'but the device cookie');
    assert.equal(asked.redirect, 'error', 'and refuses a redirect');
    assert.equal(auth.cleared, 0);
    // The progress ticket it answered is the one kept.
    const progress = await serve(
      {
        '/v1/account/password/first-change/progress': () =>
          ok({
            changeId: 'change-1',
            state: 'running',
            newWallet: NEW_WALLET,
            steps: [],
            canSignIn: false
          })
      },
      () => account.getFirstChangeProgress()
    );
    assert.deepEqual(bodyOf(progress, '/v1/account/password/first-change/progress'), {
      progressTicket: PROGRESS_TICKET
    });
  }
  // No change for the ticket: the start's own failure is what the caller sees.
  const result = await start(createAccount(), preparedAnswer(), {
    ...startRoutes(() => Promise.reject(new TypeError('fetch failed'))),
    '/v1/account/password/first-change/receipt': () => apiError(403, 244, { reason: 'expired' })
  });
  assert.equal(result.error?.message, 'fetch failed');
}

// ── the progress after a reload, and the final session ──

const steps = [
  { name: 'guard', state: 'done', doneAt: 1 },
  { name: 'old-wallet', state: 'waiting', reason: 'not-built' },
  { name: 'release', state: 'pending' }
];

async function checkProgressAfterReload() {
  await withStorage(async (storage) => {
    // The tab that started the change keeps its progress ticket bound to the change, whose old
    // wallet signs again, and what the person confirmed; in sessionStorage, never localStorage.
    let result = await start(createAccount(), preparedAnswer());
    assert.equal(result.error, undefined);
    assert.deepEqual(JSON.parse(storage.getItem(KEPT)), startedRecord());

    // After a reload: a new client, signed out, reads the progress with the kept ticket.
    const auth = stubAuth({ isAuthenticated: false });
    const reloaded = createAccount({ auth, signedIn: false });
    const progress = {
      changeId: 'change-1',
      state: 'running',
      newWallet: NEW_WALLET,
      steps,
      canSignIn: false
    };
    result = await serve({ '/v1/account/password/first-change/progress': () => ok(progress) }, () =>
      reloaded.getFirstChangeProgress()
    );
    assert.equal(result.error, undefined, 'the progress reads after a reload');
    assert.deepEqual(result.value, progress);
    assert.deepEqual(bodyOf(result, '/v1/account/password/first-change/progress'), {
      progressTicket: PROGRESS_TICKET
    });
    assert.equal(result.requests[0].redirect, 'error', 'a ticket post refuses a redirect');

    // A start whose answer was lost before the reload: its receipt first, then the progress.
    storage.setItem(KEPT, JSON.stringify(keptRecord({ proofTicket: PROOF_TICKET })));
    result = await serve(
      {
        '/v1/account/password/first-change/receipt': () =>
          ok({ ...startedAnswer, alreadyStarted: true }),
        '/v1/account/password/first-change/progress': () => ok(progress)
      },
      () => createAccount({ signedIn: false }).getFirstChangeProgress()
    );
    assert.deepEqual(result.value, progress);
    assert.deepEqual(result.keys, [
      '/v1/account/password/first-change/receipt',
      '/v1/account/password/first-change/progress'
    ]);
    assert.deepEqual(JSON.parse(storage.getItem(KEPT)), startedRecord());

    // An answer about another change is refused, and the tickets are forgotten: a progress of
    // another change or new wallet, or a receipt of another new wallet.
    for (const [kept, route, answer] of [
      [startedRecord(), PROGRESS, { ...progress, changeId: 'change-2' }],
      [startedRecord(), PROGRESS, { ...progress, newWallet: STRANGER }],
      [
        keptRecord({ proofTicket: PROOF_TICKET }),
        RECEIPT,
        { ...startedAnswer, newWallet: STRANGER }
      ]
    ]) {
      storage.setItem(KEPT, JSON.stringify(kept));
      result = await serve({ [PROGRESS]: () => ok(progress), [route]: () => ok(answer) }, () =>
        createAccount({ signedIn: false }).getFirstChangeProgress()
      );
      assert.match(String(result.error?.message), /another password change/, route);
      assert.equal(storage.getItem(KEPT), null, `${route}: the tickets are forgotten`);
    }
    // A ticket kept without the change it is bound to is not used.
    storage.setItem(KEPT, JSON.stringify({ progressTicket: PROGRESS_TICKET }));
    result = await serve({}, () => createAccount({ signedIn: false }).getFirstChangeProgress());
    assert.equal(result.error?.message, 'No password change was started on this device.');
    storage.setItem(KEPT, JSON.stringify(startedRecord()));

    // The progress never acts on a session: no credential goes along, a 401 clears nothing, and a
    // sign-in change while it runs does not discard its answer.
    const session = stubAuth();
    const account = createAccount({ auth: session });
    result = await serve(
      { '/v1/account/password/first-change/progress': () => apiError(401, 103) },
      () => account.getFirstChangeProgress()
    );
    assert.equal(result.error?.status, 401);
    assert.equal(session.cleared, 0, 'its own 401 does not end the session');
    assert.equal(result.requests[0].authorization, null, 'no session credential is sent');
    assert.equal(result.requests[0].credentials, 'include');
    result = await serve(
      {
        '/v1/account/password/first-change/progress': () => {
          session.sessionVersion += 1;
          return ok(progress);
        }
      },
      () => account.getFirstChangeProgress()
    );
    assert.deepEqual(result.value, progress, 'a sign-in change does not discard it');

    // A ticket the API no longer takes is forgotten.
    result = await serve(
      {
        '/v1/account/password/first-change/progress': () =>
          apiError(403, 244, { reason: 'expired' })
      },
      () => account.getFirstChangeProgress()
    );
    assert.equal(result.error?.payload?.errorCode, 244);
    assert.equal(storage.getItem(KEPT), null);
    result = await serve({}, () => account.getFirstChangeProgress());
    assert.equal(result.error?.message, 'No password change was started on this device.');
  });
}

async function checkFinalSession() {
  await withStorage(async (storage) => {
    storage.setItem(KEPT, JSON.stringify(startedRecord()));
    const auth = new CookieAuthManager(logger);
    auth._setSessionIdentity(OLD_WALLET.toLowerCase());
    let changed = 0;
    auth.on('sessionChanged', () => (changed += 1));
    const account = createAccount({ auth, signedIn: false });

    // Not done yet: keep reading the progress; the ticket stays.
    let result = await serve({ [SESSION]: () => apiError(409, 247) }, () =>
      account.finishFirstChange()
    );
    assert.equal(result.error?.payload?.errorCode, 247);
    assert.notEqual(storage.getItem(KEPT), null);

    const token = sessionToken(NEW_WALLET);
    const me = { username: USERNAME, walletAddress: NEW_WALLET, currentEmail: 'o@example.test' };
    result = await serve(
      {
        [SESSION]: () => ok({ token, refreshToken: 'refresh-1', username: USERNAME }),
        '/v1/account/me': () => ok(me)
      },
      () => account.finishFirstChange(true)
    );
    assert.equal(result.error, undefined, 'the final session signs this device in');
    assert.deepEqual(result.value, { token, refreshToken: 'refresh-1', username: USERNAME });
    const asked = result.requests.find((request) => request.key === SESSION);
    assert.deepEqual(JSON.parse(asked.body), { progressTicket: PROGRESS_TICKET, rememberMe: true });
    assert.equal(asked.credentials, 'include', 'the session cookie can be set');
    assert.equal(asked.redirect, 'error', 'and no redirect is followed');
    assert.equal(auth._sessionIdentity, NEW_WALLET.toLowerCase(), 'the session is the new wallet');
    assert.equal(changed, 1, 'and the change of account is announced');
    assert.equal(auth.isAuthenticated, true);
    assert.equal(storage.getItem(KEPT), null, 'the spent ticket is forgotten');

    // A client with tokens (Node.js, an app) takes the final session as a sign-in's tokens.
    storage.setItem(KEPT, JSON.stringify(startedRecord()));
    const tokens = new TokenAuthManager(API, logger);
    const refresh = refreshToken();
    result = await serve(
      {
        [SESSION]: () => ok({ token, refreshToken: refresh, username: USERNAME }),
        '/v1/account/me': () => ok(me)
      },
      () => createAccount({ auth: tokens, signedIn: false }).finishFirstChange()
    );
    assert.equal(result.error, undefined, 'a token client is signed in');
    assert.equal(tokens.isAuthenticated, true);
    assert.deepEqual(await tokens.backup(), { token, refreshToken: refresh });
    assert.equal(tokens._sessionIdentity, NEW_WALLET.toLowerCase(), 'to the new wallet');
    assert.equal(storage.getItem(KEPT), null);

    // A session of another wallet than the change's new one is refused: nobody is signed in.
    storage.setItem(KEPT, JSON.stringify(startedRecord()));
    const other = new TokenAuthManager(API, logger);
    result = await serve(
      { [SESSION]: () => ok({ token: sessionToken(STRANGER), refreshToken: refresh }) },
      () => createAccount({ auth: other, signedIn: false }).finishFirstChange()
    );
    assert.match(String(result.error?.message), /another password change/);
    assert.equal(other.isAuthenticated, false, 'not signed in');
    assert.equal(storage.getItem(KEPT), null);

    // A ticket the API no longer takes (another device, or after the day): sign in with the password.
    storage.setItem(KEPT, JSON.stringify(startedRecord()));
    result = await serve({ [SESSION]: () => apiError(403, 244, { reason: 'other-device' }) }, () =>
      createAccount({ signedIn: false }).finishFirstChange()
    );
    assert.equal(result.error?.payload?.errorCode, 244);
    assert.equal(storage.getItem(KEPT), null);
  });
}

// ── what keeps the tickets, and what forgets them ──

async function checkTicketsKept() {
  await withStorage(async (storage) => {
    // The progress page's tab: signed in when the change starts.
    const auth = new CookieAuthManager(logger);
    const account = createAccount({ auth });
    const me = { username: USERNAME, walletAddress: OLD_WALLET, currentEmail: 'o@example.test' };
    await serve({ '/v1/account/me': () => ok(me) }, () => auth.authenticate());
    auth._setSessionIdentity(OLD_WALLET.toLowerCase());
    account.currentAccount._update({ ...me, oldWalletAddress: null });
    let result = await start(account, preparedAnswer());
    assert.equal(result.error, undefined);
    const record = storage.getItem(KEPT);
    assert.deepEqual(JSON.parse(record), startedRecord());

    // F4's step after the guard ends every session of the account while the change runs: the
    // next request answers 401 and this tab is signed out, but keeps the change's ticket.
    result = await serve({ '/v4/account/balance': () => apiError(401, 103) }, () =>
      account.refreshBalance()
    );
    assert.equal(result.error?.status, 401);
    assert.equal(auth.isAuthenticated, false, 'the server ended the session');
    assert.equal(storage.getItem(KEPT), record, 'the ticket survives the session the server ended');
    // Another account announced by a sibling tab keeps it too.
    auth._setSessionIdentity(STRANGER.toLowerCase());
    assert.equal(storage.getItem(KEPT), record, 'and a change of session');
    // A sign-in tried while the account is moved (241) is no new sign-in.
    result = await serve(
      {
        '/v1/account/login/method': () => ok({ method: 'password', kdf: KDF }),
        '/v1/account/login/password': () => apiError(503, 241)
      },
      () => account.login(USERNAME, NEW_PASSWORD)
    );
    assert.equal(result.error?.payload?.errorCode, 241);
    assert.equal(storage.getItem(KEPT), record, 'nor a sign-in that did not happen');
    // So the progress page reads on, and can sign in at the end.
    const progress = {
      changeId: 'change-1',
      state: 'running',
      newWallet: NEW_WALLET,
      steps,
      canSignIn: false
    };
    result = await serve({ [PROGRESS]: () => ok(progress) }, () =>
      account.getFirstChangeProgress()
    );
    assert.deepEqual(result.value, progress, 'the progress page reads on');
    assert.deepEqual(bodyOf(result, PROGRESS), { progressTicket: PROGRESS_TICKET });

    // A sign-out forgets them, also one the server already ended; a refused sign-out does not.
    for (const answer of [() => ok({}), () => apiError(401, 103)]) {
      storage.setItem(KEPT, record);
      result = await serve({ '/v1/account/logout': answer }, () => createAccount().logout());
      assert.equal(result.error, undefined);
      assert.equal(storage.getItem(KEPT), null, 'a sign-out forgets the tickets');
    }
    storage.setItem(KEPT, record);
    result = await serve({ '/v1/account/logout': () => apiError(429, 126) }, () =>
      createAccount().logout()
    );
    assert.equal(result.error?.status, 429);
    assert.equal(storage.getItem(KEPT), record, 'still signed in: kept');

    // So does every new sign-in, sign-up or account made in this tab.
    const token = sessionToken(NEW_WALLET);
    const session = { token, refreshToken: 'refresh-1', username: USERNAME };
    for (const [what, call, routes] of [
      [
        'a sign-in',
        (api) => api.login(USERNAME, OLD_PASSWORD),
        {
          '/v1/account/login/method': () => ok({ method: 'signature' }),
          '/v1/account/nonce': () => ok({ nonce: 'nonce-1' }),
          '/v1/account/login': () => ok(session)
        }
      ],
      [
        "a sign-in's second step",
        (api) =>
          api.verifyTwoFactorLogin(new TwoFactorRequiredError('pending', undefined, USERNAME), '1'),
        { '/v1/account/2fa/verify-login': () => ok(session) }
      ],
      [
        'a Google sign-in',
        (api) => api.ssoLogin('google', 'id-token'),
        { '/v1/account/sso/login': () => ok(session) }
      ],
      [
        'a Google sign-up',
        (api) => api.ssoSignup({ provider: 'google', idToken: 'id-token', username: 'new-one' }),
        { '/v1/account/sso/signup': () => ok(session) }
      ],
      [
        'a new account',
        (api) =>
          api.create({
            username: 'new-one',
            email: 'n@example.test',
            password: 'a password for the new account',
            turnstileToken: 'turnstile-1'
          }),
        {
          '/v1/account/nonce': () => ok({ nonce: 'nonce-1' }),
          '/v1/account/create': () => ok(session)
        }
      ]
    ]) {
      storage.setItem(KEPT, record);
      result = await serve(routes, () => call(createAccount({ signedIn: false })));
      assert.equal(result.error, undefined, what);
      assert.equal(storage.getItem(KEPT), null, `${what} forgets the tickets`);
    }
  });
}

// ── signing again while the change runs, and finish moving after it ──

async function checkResign() {
  await withStorage(async (storage) => {
    const account = createAccount();
    let result = await start(account, preparedAnswer());
    assert.equal(result.error, undefined);
    const round = (...items) => ({ id: '7c9e6679-7425-40de-944b-e07fc1f90ae7', items });
    const accepted = (signed) => ({ [RESIGN]: () => ok({ resignId: signed.id, accepted: true }) });
    const resign = (on, signed, routes = accepted(signed), oldPassword = OLD_PASSWORD) =>
      serve(routes, () => on.resignFirstChange({ oldPassword, round: signed }));

    const same = round(
      preparedItem('approval:8453', (item) => (item.typedData.message.nonce = '4')),
      preparedItem('usdc:42793'),
      preparedItem('nft:8453:42')
    );
    result = await resign(account, same);
    assert.equal(result.error, undefined, 'the device signs the round again');
    assert.deepEqual(result.value, { resignId: same.id, accepted: true });
    assert.deepEqual(result.keys, [RESIGN]);
    const body = bodyOf(result, RESIGN);
    assert.deepEqual(Object.keys(body), ['progressTicket', 'resignId', 'signatures']);
    assert.equal(body.progressTicket, PROGRESS_TICKET);
    assert.equal(body.resignId, same.id);
    assertSignedByOldWallet({ toSign: same.items }, body.signatures);
    assert.equal(result.requests[0].authorization, null, 'with the ticket, not a session');
    assert.equal(result.requests[0].credentials, 'include', 'and the device cookie');
    assert.equal(result.requests[0].redirect, 'error', 'and no redirect');

    // The balance fell since the start: USDC below the amount confirmed, to the same recipient,
    // is signed again, on Base and on Etherlink.
    const fallen = round(
      preparedItem('usdc:8453', (item) => (item.typedData.message.value = '2000000')),
      preparedItem(
        'usdc:42793',
        (item) => (item.transaction.data = erc20.encodeFunctionData('transfer', [NEW_WALLET, 5e5]))
      )
    );
    result = await resign(account, fallen);
    assert.equal(result.error, undefined, 'a lower USDC amount is signed again');
    assertSignedByOldWallet({ toSign: fallen.items }, bodyOf(result, RESIGN).signatures);

    // More than confirmed, another recipient, or a handover: refused, nothing signed or sent.
    for (const [what, item, field] of [
      [
        'Base USDC above the amount confirmed',
        preparedItem('usdc:8453', (entry) => (entry.typedData.message.value = '2500001')),
        'value'
      ],
      [
        'Base USDC to another recipient',
        preparedItem('usdc:8453', (entry) => (entry.typedData.message.to = PAYOUT_WALLET)),
        'to'
      ],
      [
        'Etherlink USDC above the amount confirmed',
        preparedItem(
          'usdc:42793',
          (entry) =>
            (entry.transaction.data = erc20.encodeFunctionData('transfer', [NEW_WALLET, 700001]))
        ),
        'value'
      ],
      [
        'Etherlink USDC to another recipient',
        preparedItem(
          'usdc:42793',
          (entry) =>
            (entry.transaction.data = erc20.encodeFunctionData('transfer', [STRANGER, 5e5]))
        ),
        'data'
      ],
      ['a handover', preparedItem('handover:8453'), 'kind'],
      [
        'an approval to another spender',
        preparedItem('approval:8453', (entry) => (entry.typedData.message.spender = STRANGER)),
        'spender'
      ]
    ]) {
      const before = account.signing.signed;
      result = await resign(account, round(item));
      assert.deepEqual(result.error?.details, { item: item.id, field }, what);
      assert.deepEqual(result.keys, [], `${what}: nothing is sent`);
      assert.equal(account.signing.signed, before, `${what}: nothing is signed`);
    }

    // The old password is asked again: a wrong one signs nothing.
    result = await resign(account, same, accepted(same), 'not the old password');
    assert.equal(result.error?.message, 'Incorrect password. Please try again.');
    assert.deepEqual(result.keys, []);

    // After a reload: a new client, signed out, signs again against what this tab kept.
    const reloaded = createAccount({ auth: stubAuth({ isAuthenticated: false }), signedIn: false });
    result = await resign(reloaded, fallen);
    assert.equal(result.error, undefined, 'signing again works after a reload');
    assertSignedByOldWallet({ toSign: fallen.items }, bodyOf(result, RESIGN).signatures);

    // A round that is over: its items stay for finish moving, and the ticket stays.
    result = await resign(account, same, {
      [RESIGN]: () => apiError(409, 246, { reason: 'resign-closed' })
    });
    assert.equal(result.error?.payload?.errorCode, 246);
    assert.notEqual(storage.getItem(KEPT), null);
    // A ticket the API no longer takes is forgotten.
    result = await resign(account, same, {
      [RESIGN]: () => apiError(403, 244, { reason: 'other-device' })
    });
    assert.equal(result.error?.payload?.errorCode, 244);
    assert.equal(storage.getItem(KEPT), null, 'a dead ticket is forgotten');
    result = await resign(account, same);
    assert.equal(result.error?.message, 'No password change was started on this device.');
  });
}

async function checkFinishMoving() {
  const account = createAccount({ signedIn: false });
  account.currentAccount._update({
    username: USERNAME,
    walletAddress: NEW_WALLET,
    oldWalletAddress: OLD_WALLET
  });
  const status = { oldWallet: OLD_WALLET, left: ['usdc:42793'], finish: null };
  let result = await serve({ '/v1/account/password/first-change/finish': () => ok(status) }, () =>
    account.getFinishMoving()
  );
  assert.deepEqual(result.value, status);

  // What the old wallet still holds: nothing confirmed here, so any balance, but only to the
  // account's wallets; Base USDC to the payout wallet the API's answer names.
  const ids = ['approval:42793', 'usdc:8453', 'usdc:42793', 'nft:8453:42'];
  const held = (usdcTo = PAYOUT_WALLET) => {
    const toSign = preparedAnswer({ usdcTo }).toSign.filter((item) => ids.includes(item.id));
    toSign.find((item) => item.id === 'usdc:42793').transaction.data = erc20.encodeFunctionData(
      'transfer',
      [NEW_WALLET, 123456]
    );
    return toSign;
  };
  const finishId = '6ba7b810-9dad-41d1-80b4-00c04fd430c8';
  const answer = (extra = {}) => ({
    finishId,
    oldWallet: OLD_WALLET,
    toSign: held(),
    payoutWallet: PAYOUT_WALLET,
    ...extra
  });
  const routes = (data = answer()) => ({
    [FINISH_PREPARE]: () => ok(data),
    [FINISH_START]: () => ok({ finishId, state: 'signed' })
  });

  // First step: the items, checked and in plain words. Nothing is signed.
  result = await serve(routes(), () => account.prepareFinishMoving());
  assert.equal(result.error, undefined, 'the items are prepared');
  assert.deepEqual(result.keys, [FINISH_PREPARE], 'nothing more is asked');
  assert.deepEqual(bodyOf(result, FINISH_PREPARE), {});
  assert.equal(account.signing.signed, 0, 'nothing is signed before the person confirms');
  const prepared = result.value;
  assert.deepEqual(Object.keys(prepared), [
    'finishId',
    'oldWallet',
    'payoutWallet',
    'items',
    'toSign'
  ]);
  assert.equal(prepared.finishId, finishId);
  assert.equal(prepared.oldWallet, OLD_WALLET);
  assert.equal(prepared.payoutWallet, PAYOUT_WALLET);
  assert.deepEqual(prepared.items, [
    {
      id: 'usdc:8453',
      text: `Send 2.5 USDC on Base from your old wallet to your payout wallet ${PAYOUT_WALLET}.`
    },
    { id: 'nft:8453:42', text: 'Move worker licence #42 on Base to your new wallet.' },
    {
      id: 'usdc:42793',
      text: 'Send 0.123456 USDC on Etherlink from your old wallet to your new wallet.'
    },
    {
      id: 'approval:42793',
      text: 'Allow Sogni to move the SOGNI in your old wallet on Etherlink into your account.'
    }
  ]);

  // Second step, once shown: the old password signs exactly those items.
  result = await serve(routes(), () =>
    account.confirmFinishMoving({ prepared, oldPassword: OLD_PASSWORD })
  );
  assert.equal(result.error, undefined, 'the old wallet signs what it still holds');
  assert.deepEqual(result.value, { finishId, state: 'signed' });
  assert.deepEqual(result.keys, [FINISH_START], 'the prepared round, not a new one');
  const body = bodyOf(result, FINISH_START);
  assert.deepEqual(Object.keys(body), ['finishId', 'signatures']);
  assert.equal(body.finishId, finishId);
  assertSignedByOldWallet({ toSign: prepared.toSign }, body.signatures);
  assert.equal(account.signing.signed, 4, 'each item once');

  // Refused at the first step, so never shown nor signed: Base USDC to a wallet the answer does
  // not name, a licence transfer to another contract, a handover.
  for (const [what, data, item, field] of [
    [
      'Base USDC to a payout wallet the answer does not name',
      answer({ payoutWallet: null }),
      'usdc:8453',
      'to'
    ],
    [
      'Base USDC to another payout wallet than the one the answer names',
      answer({ payoutWallet: STRANGER }),
      'usdc:8453',
      'to'
    ],
    [
      'Base USDC to the new wallet while the answer names a payout wallet',
      answer({ toSign: held(NEW_WALLET) }),
      'usdc:8453',
      'to'
    ],
    [
      'a licence transfer to another contract',
      answer({
        toSign: held().map((entry) =>
          entry.id === 'nft:8453:42'
            ? { ...entry, transaction: { ...entry.transaction, to: STRANGER } }
            : entry
        )
      }),
      'nft:8453:42',
      'contract'
    ],
    ['a handover', answer({ toSign: [handoverItem(8453), ...held()] }), 'handover:8453', 'kind']
  ]) {
    result = await serve(routes(data), () => account.prepareFinishMoving());
    assert.deepEqual(result.error?.details, { item, field }, what);
    assert.deepEqual(result.keys, [FINISH_PREPARE], `${what}: nothing more is sent`);
  }
  assert.equal(account.signing.signed, 4, 'the refusals signed nothing');

  // A key whose wallet is not the old wallet signs nothing.
  for (const [oldWallet, oldPassword] of [
    [STRANGER, OLD_PASSWORD],
    [OLD_WALLET, 'not the old password']
  ]) {
    result = await serve(routes(), () =>
      account.confirmFinishMoving({ prepared: { ...prepared, oldWallet }, oldPassword })
    );
    assert.equal(result.error?.message, 'Incorrect password. Please try again.');
    assert.deepEqual(result.keys, [], 'nothing is signed or sent');
  }
  assert.equal(account.signing.signed, 4);
  // Nothing needs the old key.
  result = await serve(routes({ finishId: null, oldWallet: OLD_WALLET, toSign: [] }), () =>
    account.prepareFinishMoving()
  );
  assert.equal(result.value, null);
  // The API's refusals pass through: a round being sent, and a round replaced meanwhile.
  result = await serve(
    { [FINISH_PREPARE]: () => apiError(409, 242, { reason: 'finish-running', retry: true }) },
    () => account.prepareFinishMoving()
  );
  assert.equal(result.error?.payload?.errorCode, 242);
  result = await serve(
    { [FINISH_START]: () => apiError(409, 246, { reason: 'finish-replaced' }) },
    () => account.confirmFinishMoving({ prepared, oldPassword: OLD_PASSWORD })
  );
  assert.equal(result.error?.payload?.errorCode, 246);
}

async function main() {
  checkItems();
  await checkPreviewProofsPrepare();
  await checkStart();
  await checkLostStartAnswer();
  await checkProgressAfterReload();
  await checkFinalSession();
  await checkTicketsKept();
  await checkResign();
  await checkFinishMoving();
  finished = true;
  console.log('account first password change checks passed');
}

// A check that never settles must not pass by ending quietly.
let finished = false;
process.on('exit', () => {
  if (finished) return;
  console.error('account first password change checks did not finish');
  process.exitCode = 1;
});

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
