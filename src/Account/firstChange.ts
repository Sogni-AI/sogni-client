import { formatUnits, Interface, isAddress, MaxUint256 } from 'ethers';
import { ApiError } from '../ApiClient/index.js';
import type { TwoFactorProof } from './index.js';
import type { PasswordKdf } from './password.js';
import {
  APPROVE_FIELDS,
  APPROVE_MAX_DEADLINE_SECONDS,
  FIRST_CHANGE_CONTRACTS,
  FIRST_CHANGE_FEE_CAPS,
  MOVE_WALLET_FIELDS,
  PERMIT_NETWORKS,
  TRANSFER_WITH_AUTHORIZATION_FIELDS,
  WALLET_REGISTRY_DOMAIN
} from './permitConstants.js';

/**
 * The first password change of an older account: the account moves to a new wallet, and the old
 * wallet signs, once, everything that moves out of it. The server hands each item out whole; this
 * device checks every one before it signs anything.
 */

/** Whether the first password change can start now (`sogni.account.getFirstChangePreview()`). */
export interface FirstChangePreview {
  /** True when the change can start now. */
  allowed: boolean;
  /**
   * Every reason it cannot start now; `retry` says it may later. `id` names the item a refusal is
   * about: for `cannot-move`, the licence or USDC that cannot be moved now, as
   * `nft:<chain id>:<token id>` or `usdc:<chain id>`.
   */
  refusals: Array<{
    reason: string;
    retry: boolean;
    availableAt?: number;
    changeId?: string;
    id?: string;
  }>;
  /** A change of this account that is already saved. */
  started: { changeId: string; state: string } | null;
  /** What the proofs will ask for: a second factor, and where the emailed code goes (masked). */
  proofs: {
    twoFactor: { authenticator: boolean; passkeys: boolean } | null;
    email: { to: string; reason: string } | null;
  } | null;
  /** The numbers of the new password, for `startFirstChange()`. */
  newPasswordKdf: PasswordKdf | null;
}

/** `sogni.account.proveFirstChange()` */
export interface FirstChangeProofsParams {
  /** The account's password, which makes its wallet. It never leaves this device. */
  oldPassword: string;
  /** The 6-digit code emailed to the account, once asked for (errorCode 214). */
  emailCode?: string;
  /** A current second factor, when the account has two-factor authentication on. */
  proof?: string | TwoFactorProof;
  /** The code emailed after too many wrong passwords (errorCode 214, `details.reason` `'password-tries'`). */
  passwordTriesCode?: string;
  /** `false`: say where the code would go, without sending it yet. */
  sendEmailCode?: boolean;
}

/** The ticket the proofs hand out: the prepare and the start take it until `expiresAt` (ms). */
export interface FirstChangeTicket {
  ticket: string;
  expiresAt: number;
}

/** What the old wallet signs: the handover, the SOGNI approval, the USDC transfer, a licence transfer. */
export type FirstChangeSignKind = 'handover' | 'sogni-approval' | 'usdc-transfer' | 'nft-transfer';

export interface FirstChangeTypedData {
  domain: { name: string; version: string; chainId: number; verifyingContract: string };
  types: Record<string, Array<{ name: string; type: string }>>;
  primaryType: string;
  message: Record<string, string | number>;
}

export interface FirstChangeTransaction {
  type: number;
  chainId: number;
  nonce: number;
  to: string;
  value: string;
  data: string;
  gasLimit: string;
  maxFeePerGas?: string;
  maxPriorityFeePerGas?: string;
  gasPrice?: string;
}

export interface FirstChangeSignItem {
  id: string;
  kind: FirstChangeSignKind;
  chainId: number;
  typedData?: FirstChangeTypedData;
  transaction?: FirstChangeTransaction;
  /** The licence moved by an `nft-transfer`. */
  tokenId?: string;
}

/** What `sogni.account.prepareFirstChange()` answers, every item checked. */
export interface FirstChangePrepared {
  prepareId: string;
  /** The account's new wallet address. */
  newWallet: string;
  /** When the ticket ends (ms): sign and start before then. */
  expiresAt: number;
  toSign: FirstChangeSignItem[];
  /** What moves, to show before the person confirms. */
  confirm: {
    /** SOGNI in the old wallet, per chain id, in wei. */
    sogni: Record<string, string>;
    /** USDC in the old wallet, per chain id, in its smallest unit. */
    usdc: Record<string, string>;
    /** The worker licences in the old wallet. */
    nfts: Array<{ chainId: number; tokenId: string }>;
    /** Where the USDC goes: the linked payout wallet, else the new wallet. */
    usdcTo: string | null;
    payoutWallet: string | null;
  };
}

/** `sogni.account.startFirstChange()` */
export interface FirstChangeStartParams {
  ticket: string;
  prepared: FirstChangePrepared;
  /** The account's password, which makes the old wallet. It never leaves this device. */
  oldPassword: string;
  newPassword: string;
  /** The preview's `newPasswordKdf`. */
  newPasswordKdf: PasswordKdf;
}

/** A started change. Its progress ticket is also kept on this device. */
export interface FirstChangeStarted {
  changeId: string;
  newWallet: string;
  state: string;
  progressTicket: string;
  /** True when the change had started before this answer: a repeated or a recovered start. */
  alreadyStarted: boolean;
}

/** `sogni.account.getFirstChangeProgress()` */
export interface FirstChangeProgress {
  changeId: string;
  /** `saved`, `running` or `done`. */
  state: string;
  newWallet: string;
  /** The change's steps, in order. `waiting` carries a reason. Unknown names may come. */
  steps: Array<{
    name: string;
    state: 'done' | 'waiting' | 'running' | 'pending';
    reason?: string;
    doneAt?: number;
  }>;
  /** True once `finishFirstChange()` can sign this device in to the new wallet. */
  canSignIn: boolean;
  /**
   * Items of the old wallet to sign again now, while the change runs: pass this round to
   * `resignFirstChange()` with the old password. Null when there are none.
   */
  resign: { id: string; items: FirstChangeSignItem[] } | null;
  /** Items the change left in the old wallet, by id: finish moving takes them later. */
  left: string[];
}

/**
 * `sogni.account.resignFirstChange()`. The round is checked against what the person confirmed at
 * the start, which this tab keeps with its progress ticket, so it works after a reload too.
 */
export interface FirstChangeResignParams {
  /** The account's old password, typed again: this device keeps no key. */
  oldPassword: string;
  /** The progress answer's `resign`. */
  round: { id: string; items: FirstChangeSignItem[] };
}

/** What finish moving has to do (`sogni.account.getFinishMoving()`). */
export interface FinishMovingStatus {
  /** The account's wallet before its first password change. */
  oldWallet: string;
  /** Items the change left in the old wallet, by id. */
  left: string[];
  /** The last round of finish moving, and each item's state. */
  finish: {
    id: string;
    state: string;
    items: Array<{ id: string; state: string; reason?: string }>;
  } | null;
}

/**
 * What finish moving will sign, every item checked (`sogni.account.prepareFinishMoving()`). Show
 * each item's `text` before asking for the old password; nothing is signed yet.
 */
export interface FinishMovingPrepared {
  /** The round to sign. */
  finishId: string;
  /** The account's wallet before its first password change: the old password must make it. */
  oldWallet: string;
  /** Where Base USDC goes, as the API names it: the account's payout wallet, else null (the new wallet). */
  payoutWallet: string | null;
  /** Each item the old wallet will sign, in plain words. */
  items: Array<{ id: string; text: string }>;
  /** The items as the API handed them out. */
  toSign: FirstChangeSignItem[];
}

/** `sogni.account.confirmFinishMoving()` */
export interface FinishMovingConfirmParams {
  /** What `prepareFinishMoving()` answered, as the person saw it. */
  prepared: FinishMovingPrepared;
  /** The account's old password: it makes the old wallet's key, on this device only. */
  oldPassword: string;
}

/** One item checked, rebuilt from its checked fields alone: exactly what is signed, and in plain words. */
export type FirstChangeSignJob = { id: string; text: string } & (
  | { typedData: FirstChangeTypedData }
  | { transaction: FirstChangeTransaction }
);

/** The most items one change signs, as the API takes them. */
const MAX_ITEMS = 32;
const WEI_PER_TOKEN = BigInt('1000000000000000000');
/** The "unlimited" SOGNI approval: MaxUint256 in whole tokens, as the API writes it. */
const UNLIMITED_APPROVAL = ((MaxUint256 / WEI_PER_TOKEN) * WEI_PER_TOKEN).toString();
const licenceInterface = new Interface([
  'function transferFrom(address from, address to, uint256 tokenId)'
]);
const usdcInterface = new Interface(['function transfer(address to, uint256 value)']);
const TYPED_FIELDS = ['domain', 'types', 'primaryType', 'message'];
const DOMAIN_FIELDS = ['name', 'version', 'chainId', 'verifyingContract'];
const TX_FIELDS = ['type', 'chainId', 'nonce', 'to', 'value', 'data', 'gasLimit'];

function refuse(item: string, field: string): never {
  throw new ApiError(400, {
    status: 'error',
    message: 'Unexpected signing request; nothing was signed',
    errorCode: 0,
    details: { item, field }
  });
}

function hasExactly(value: unknown, keys: string[]): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const own = Object.keys(value);
  return own.length === keys.length && keys.every((key) => own.indexOf(key) !== -1);
}

/** A whole number given as a number or a string of digits, as a decimal string. */
function whole(value: unknown): string | undefined {
  if (typeof value === 'number')
    return Number.isSafeInteger(value) && value >= 0 ? String(value) : undefined;
  return typeof value === 'string' && /^[0-9]+$/.test(value) ? BigInt(value).toString() : undefined;
}

const lower = (value: unknown) => (typeof value === 'string' ? value.toLowerCase() : '');

/** What the checks need of what the person confirmed; kept with the progress ticket for signing again. */
export type FirstChangeConfirmed = Pick<
  FirstChangePrepared['confirm'],
  'usdc' | 'nfts' | 'usdcTo' | 'payoutWallet'
>;

/** What the old wallet's items are checked against. */
export interface FirstChangeCheckContext {
  /**
   * Where the items come from: the prepare and the start (`start`), a round of signing again while
   * the change runs (`resign`), or finish moving after it (`finish`). Only the start hands the
   * account over.
   */
  mode: 'start' | 'resign' | 'finish';
  /** The account's new wallet: everything moves to it. */
  newWallet: string;
  /**
   * What the person confirmed at the prepare: licences and where Base USDC goes must match it, and
   * each USDC amount equals it at the start, or is at most it when signing again (the balance may
   * have fallen since). `null` for finish moving, which has none.
   */
  confirm: FirstChangeConfirmed | null;
  /** Finish moving: the payout wallet the API names for Base USDC, or null for the new wallet. */
  payoutWallet?: string | null;
}

const CHAIN_NAMES = { base: 'Base', etherlink: 'Etherlink' } as const;

/** The amount of a USDC `transfer` call, or undefined when the data is not one. */
function transferAmount(data: unknown): string | undefined {
  try {
    return whole(usdcInterface.decodeFunctionData('transfer', String(data))[1].toString());
  } catch {
    return undefined;
  }
}

/**
 * Checks every item the API asks the old wallet to sign at the first password change (its start,
 * a round of signing again, or finish moving), and returns them rebuilt from the checked fields
 * alone. Each is checked as `approveTokenUsage()` checks a permit: the chain, the contract, the
 * spender or recipient, the amount and the deadline, signed by the old wallet for the new wallet,
 * and what moves as `confirm` shows it. A licence transfer must go to the worker licence contract;
 * a handover, only at the start, to the wallet registry, which mainnet refuses until its address is
 * pinned at its deploy. Anything else refuses the whole list (an `ApiError` with `details.item`
 * and `details.field`): nothing is signed. The checks run on a copy of the list, so later changes
 * to it never reach what is signed.
 */
export function checkFirstChangeItems(
  items: FirstChangeSignItem[],
  oldWallet: string,
  network: 'mainnet' | 'testnet',
  context: FirstChangeCheckContext,
  now = Math.floor(Date.now() / 1000)
): FirstChangeSignJob[] {
  const chains = PERMIT_NETWORKS[network];
  const contracts = FIRST_CHANGE_CONTRACTS[network];
  if (!isAddress(oldWallet)) refuse('prepare', 'oldWallet');
  const old = oldWallet.toLowerCase();
  const fresh = isAddress(context?.newWallet) ? context.newWallet.toLowerCase() : '';
  if (!fresh || fresh === old) refuse('prepare', 'newWallet');
  const { mode, confirm } = context;
  // Finish moving has nothing confirmed; the start and signing again check against what was.
  if (confirm === undefined || (mode === 'finish') !== (confirm === null))
    refuse('prepare', 'confirm');
  const payout = lower(confirm ? confirm.payoutWallet : context.payoutWallet);
  if (payout && !isAddress(payout)) refuse('prepare', 'payoutWallet');
  let list: FirstChangeSignItem[];
  try {
    list = JSON.parse(JSON.stringify(items));
  } catch {
    refuse('prepare', 'toSign');
  }
  if (!Array.isArray(list) || !list.length || list.length > MAX_ITEMS) refuse('prepare', 'toSign');
  const latest = now + APPROVE_MAX_DEADLINE_SECONDS;
  const seen: string[] = [];

  /** A USDC amount: the one confirmed at the start, at most it when signing again, any at finish moving. */
  const usdcAmount = (amount: string | undefined, chainId: number): amount is string => {
    if (!amount || amount === '0') return false;
    if (!confirm) return true;
    const confirmed = whole(confirm.usdc?.[chainId]);
    if (!confirmed) return false;
    return mode === 'resign' ? BigInt(amount) <= BigInt(confirmed) : amount === confirmed;
  };

  return list.map((item): FirstChangeSignJob => {
    if (!item || typeof item !== 'object') refuse('prepare', 'toSign');
    const id = String(item.id);
    if (seen.indexOf(id) !== -1) refuse(id, 'id');
    seen.push(id);
    const chain =
      item.chainId === chains.base.chainId
        ? 'base'
        : item.chainId === chains.etherlink.chainId
          ? 'etherlink'
          : refuse(id, 'chainId');
    const on = `on ${CHAIN_NAMES[chain]}`;

    /** The typed data of one kind: its exact layout, and the item's chain in its domain. */
    const typed = (primaryType: string, fields: Array<{ name: string; type: string }>) => {
      const data = item.typedData;
      if (!hasExactly(data, TYPED_FIELDS) || data.primaryType !== primaryType)
        refuse(id, 'typedData');
      const types = data.types;
      if (!types || typeof types !== 'object' || Array.isArray(types)) refuse(id, 'types');
      const listed = (types as Record<string, unknown>)[primaryType];
      if (
        Object.keys(types).length !== 1 ||
        !Array.isArray(listed) ||
        listed.length !== fields.length ||
        !fields.every(
          (field, index) =>
            hasExactly(listed[index], ['name', 'type']) &&
            listed[index].name === field.name &&
            listed[index].type === field.type
        )
      ) {
        refuse(id, 'types');
      }
      const domain = data.domain;
      if (
        !hasExactly(domain, DOMAIN_FIELDS) ||
        typeof domain.name !== 'string' ||
        typeof domain.version !== 'string' ||
        whole(domain.chainId) !== String(item.chainId) ||
        !isAddress(domain.verifyingContract)
      ) {
        refuse(id, 'domain');
      }
      const message = data.message;
      if (
        !hasExactly(
          message,
          fields.map((field) => field.name)
        )
      )
        refuse(id, 'message');
      const typedData: FirstChangeTypedData = {
        domain: {
          name: domain.name as string,
          version: domain.version as string,
          chainId: item.chainId,
          verifyingContract: domain.verifyingContract as string
        },
        types: { [primaryType]: fields },
        primaryType,
        message: message as Record<string, string | number>
      };
      return { typedData, domain, message };
    };

    /** A transaction of the old wallet: its exact layout, the item's chain, no value, a transfer's gas, fees that hold. */
    const transaction = () => {
      const tx = item.transaction;
      const fees = tx?.type === 2 ? ['maxFeePerGas', 'maxPriorityFeePerGas'] : ['gasPrice'];
      if (!hasExactly(tx, [...TX_FIELDS, ...fees]) || (tx.type !== 2 && tx.type !== 0)) {
        refuse(id, 'transaction');
      }
      if (whole(tx.chainId) !== String(item.chainId)) refuse(id, 'chainId');
      if (!isAddress(tx.to)) refuse(id, 'contract');
      if (whole(tx.value) !== '0') refuse(id, 'value');
      if (whole(tx.nonce) === undefined) refuse(id, 'nonce');
      const caps = FIRST_CHANGE_FEE_CAPS[chain];
      const gasLimit = whole(tx.gasLimit);
      if (!gasLimit || gasLimit === '0' || BigInt(gasLimit) > caps.maxGas) refuse(id, 'gasLimit');
      const [cap, tip] = fees.map((fee) => whole(tx[fee]));
      if (
        cap === undefined ||
        BigInt(cap) > caps.maxFeePerGas ||
        BigInt(gasLimit) * BigInt(cap) > caps.maxFee ||
        (fees.length === 2 && (tip === undefined || BigInt(tip) > BigInt(cap)))
      ) {
        refuse(id, 'fee');
      }
      return tx as unknown as FirstChangeTransaction;
    };

    if (item.kind === 'handover') {
      // Only the start hands the account over: a round of signing again or finish moving never does.
      if (mode !== 'start') refuse(id, 'kind');
      if (id !== `handover:${item.chainId}`) refuse(id, 'id');
      const { typedData, domain, message } = typed('MoveWallet', MOVE_WALLET_FIELDS);
      if (
        domain.name !== WALLET_REGISTRY_DOMAIN.name ||
        domain.version !== WALLET_REGISTRY_DOMAIN.version
      ) {
        refuse(id, 'domain');
      }
      // The registry's address is pinned at its deploy (a launch item): until then, mainnet refuses.
      const registry = contracts[chain].registry;
      if (
        registry
          ? lower(domain.verifyingContract) !== registry.toLowerCase()
          : network === 'mainnet'
      ) {
        refuse(id, 'contract');
      }
      if (lower(message.oldWallet) !== old) refuse(id, 'oldWallet');
      if (lower(message.newWallet) !== fresh) refuse(id, 'newWallet');
      return { id, text: `Hand your account over to your new wallet ${on}.`, typedData };
    }

    if (item.kind === 'sogni-approval') {
      if (id !== `approval:${item.chainId}`) refuse(id, 'id');
      const { typedData, domain, message } = typed('Permit', APPROVE_FIELDS);
      const token = PERMIT_NETWORKS[network][chain].token;
      if (token && lower(domain.verifyingContract) !== token.toLowerCase()) refuse(id, 'contract');
      if (lower(message.owner) !== old) refuse(id, 'owner');
      if (lower(message.spender) !== contracts[chain].fundManager.toLowerCase())
        refuse(id, 'spender');
      if (whole(message.value) !== UNLIMITED_APPROVAL) refuse(id, 'value');
      if (whole(message.nonce) === undefined) refuse(id, 'nonce');
      const deadline = whole(message.deadline);
      if (deadline === undefined || Number(deadline) > latest) refuse(id, 'deadline');
      return {
        id,
        text: `Allow Sogni to move the SOGNI in your old wallet ${on} into your account.`,
        typedData
      };
    }

    if (item.kind === 'usdc-transfer' && chain === 'etherlink') {
      // Etherlink's USDC has no gasless transfer: the old wallet sends `transfer(new wallet, amount)`.
      if (id !== `usdc:${item.chainId}`) refuse(id, 'id');
      const tx = transaction();
      const usdc = contracts.etherlink.usdc;
      if (usdc && lower(tx.to) !== usdc.toLowerCase()) refuse(id, 'contract');
      const amount =
        mode === 'start' ? whole(confirm?.usdc?.[item.chainId]) : transferAmount(tx.data);
      if (!usdcAmount(amount, item.chainId)) refuse(id, 'value');
      const transfer = usdcInterface.encodeFunctionData('transfer', [context.newWallet, amount]);
      if (lower(tx.data) !== transfer.toLowerCase()) refuse(id, 'data');
      return {
        id,
        text: `Send ${formatUnits(amount, 6)} USDC ${on} from your old wallet to your new wallet.`,
        transaction: tx
      };
    }

    if (item.kind === 'usdc-transfer') {
      if (id !== `usdc:${item.chainId}`) refuse(id, 'id');
      const { typedData, domain, message } = typed(
        'TransferWithAuthorization',
        TRANSFER_WITH_AUTHORIZATION_FIELDS
      );
      const usdc = contracts.base.usdc;
      if (usdc && lower(domain.verifyingContract) !== usdc.toLowerCase()) refuse(id, 'contract');
      if (lower(message.from) !== old) refuse(id, 'from');
      // Base USDC goes to the new wallet, or to the account's payout wallet, which the API names
      // (accepted as such: review finding 5). The confirm screen shows it, as does finish moving's
      // text below; there it must be the payout wallet the API's answer names, else the new wallet.
      const to = lower(message.to);
      const usdcTo = confirm ? lower(confirm.usdcTo) : payout || fresh;
      if (!isAddress(message.to) || (to !== fresh && to !== payout) || to !== usdcTo)
        refuse(id, 'to');
      const value = whole(message.value);
      if (!usdcAmount(value, item.chainId)) refuse(id, 'value');
      if (whole(message.validAfter) !== '0') refuse(id, 'validAfter');
      const before = whole(message.validBefore);
      if (before === undefined || Number(before) > latest) refuse(id, 'validBefore');
      if (typeof message.nonce !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(message.nonce))
        refuse(id, 'nonce');
      const recipient = to === fresh ? 'your new wallet' : `your payout wallet ${message.to}`;
      return {
        id,
        text: `Send ${formatUnits(value, 6)} USDC ${on} from your old wallet to ${recipient}.`,
        typedData
      };
    }

    if (item.kind === 'nft-transfer') {
      const tokenId = whole(item.tokenId);
      if (!tokenId || id !== `nft:${item.chainId}:${tokenId}`) refuse(id, 'id');
      if (
        confirm &&
        !confirm.nfts?.some((nft) => nft.chainId === item.chainId && whole(nft.tokenId) === tokenId)
      ) {
        refuse(id, 'tokenId');
      }
      const tx = transaction();
      // Only the worker licence contract: an ERC-20 `transferFrom` has the same selector and layout.
      const licence = contracts[chain].licence;
      if (licence ? lower(tx.to) !== licence.toLowerCase() : network === 'mainnet') {
        refuse(id, 'contract');
      }
      const transfer = licenceInterface.encodeFunctionData('transferFrom', [
        oldWallet,
        context.newWallet,
        tokenId
      ]);
      if (lower(tx.data) !== transfer.toLowerCase()) refuse(id, 'data');
      return {
        id,
        text: `Move worker licence #${tokenId} ${on} to your new wallet.`,
        transaction: tx
      };
    }

    return refuse(id, 'kind');
  });
}
