'use strict';
// A deposit that waits for its token approval belongs to the account that started it.
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { mock } = require('node:test');
const AccountApi = require('../dist/Account/index.js').default;
const CookieAuthManager = require('../dist/lib/AuthManager/CookieAuthManager.js').default;
const { ApiError } = require('../dist/index.js');
const { RequestSessionError } = require('../dist/lib/requestSession.js');

const ANNA = '0x0000000000000000000000000000000000000001';
const BEN = '0x0000000000000000000000000000000000000002';
const logger = { info() {}, warn() {}, error() {}, debug() {} };
const settle = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

async function deposit(whileWaiting) {
  const deposits = [];
  let approvals = 0;
  const auth = new CookieAuthManager(logger);
  const signIn = (address) => {
    auth._setSessionIdentity(address);
    account.currentAccount._update({ username: address, walletAddress: address });
  };
  const rest = {
    async get() {
      return { data: {} };
    },
    async post(path, { walletAddress }) {
      assert.equal(path, '/v3/account/token/deposit');
      deposits.push(walletAddress);
      if (deposits.length === 1) {
        throw new ApiError(400, { status: 'error', message: 'Allowance', errorCode: 149 });
      }
    }
  };
  const socket = Object.assign(new EventEmitter(), { isConnected: false });
  const client = Object.assign(new EventEmitter(), { auth, socket, rest, logger });
  const account = new AccountApi({ client, eip712: {}, testnet: false });
  // Both people use the same password, so the password check does not stop the second attempt.
  account.getWallet = (username) => ({ address: username });
  account.me = async () => ({});
  account.approveTokenUsage = async () => {
    approvals += 1;
  };
  await auth.authenticate();
  signIn(ANNA);
  const result = account.deposit('same password', '1', 'base').then(
    () => undefined,
    (error) => error
  );
  await settle();
  assert.deepEqual(deposits, [ANNA]);
  assert.equal(approvals, 1);
  await whileWaiting?.({ auth, signIn });
  mock.timers.tick(10000);
  return { deposits, error: await result };
}

async function main() {
  mock.timers.enable({ apis: ['setTimeout'] });
  const same = [
    ['nothing happens', undefined],
    ['the same person is confirmed again', ({ signIn }) => signIn(ANNA)],
    ['the session is renewed', ({ auth }) => auth.authenticate()]
  ];
  for (const [name, whileWaiting] of same) {
    const { deposits, error } = await deposit(whileWaiting);
    assert.equal(error, undefined, name);
    assert.deepEqual(deposits, [ANNA, ANNA], name);
  }
  const changed = [
    ['somebody else signs in', ({ signIn }) => signIn(BEN)],
    [
      'sign-out, then somebody else signs in',
      async ({ auth, signIn }) => {
        auth.clear();
        await auth.authenticate();
        signIn(BEN);
      }
    ]
  ];
  for (const [name, whileWaiting] of changed) {
    const { deposits, error } = await deposit(whileWaiting);
    assert.deepEqual(deposits, [ANNA], `${name}: no deposit from the other wallet`);
    assert.ok(error instanceof RequestSessionError && error.reason === 'accountChanged', name);
  }
  console.log('Deposit retry checks passed: same account, renewed session, changed account.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
