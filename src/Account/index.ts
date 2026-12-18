import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON
} from '@simplewebauthn/browser';
import TwoFactorRequiredError, { type EmailedSignInCode } from './TwoFactorRequiredError.js';
import {
  PERMIT_NETWORKS,
  WITHDRAW_DOMAINS,
  WITHDRAW_FIELDS,
  APPROVE_FIELDS,
  APPROVE_MAX_DEADLINE_SECONDS
} from './permitConstants.js';
import {
  AccountCreateData,
  AccountCreateParams,
  Balances,
  ChangePasswordParams,
  ClaimOptions,
  FullBalances,
  LoginData,
  LoginMethod,
  LoginOptions,
  MeData,
  Nonce,
  PasswordCredential,
  PasswordCredentialOptions,
  PASSWORD_ERROR_CODES,
  PasswordResetCheck,
  ResetPasswordParams,
  Reward,
  RewardRaw,
  RewardsQuery,
  SsoProvider,
  SsoSignupData,
  SsoSignupParams,
  TxHistoryData,
  TxHistoryEntry,
  TxHistoryParams
} from './types.js';
import {
  checkLeakedPassword,
  LeakCheck,
  makePasswordProof,
  newPasswordProblems,
  PasswordKdf,
  PasswordRuleError,
  typedSpellings
} from './password.js';
import {
  checkFirstChangeItems,
  FinishMovingConfirmParams,
  FinishMovingPrepared,
  FinishMovingStatus,
  FirstChangeConfirmed,
  FirstChangePrepared,
  FirstChangePreview,
  FirstChangeProgress,
  FirstChangeProofsParams,
  FirstChangeResignParams,
  FirstChangeSignItem,
  FirstChangeSignJob,
  FirstChangeStarted,
  FirstChangeStartParams,
  FirstChangeTicket
} from './firstChange.js';
import {
  CreateSubscriptionCheckoutOptions,
  SubscriptionCheckoutResult,
  SubscriptionEntitlementSnapshot,
  SubscriptionPlanId,
  SubscriptionPlansResponseData,
  SubscriptionPlan,
  SubscriptionPortalSession,
  SubscriptionStatus,
  SubscriptionStatusResponseData,
  SubscriptionTerm,
  SubscriptionUsage,
  SubscriptionUsageResponseData,
  TrialEligibility,
  TrialEligibilityResponseData
} from './subscription.types.js';
import ApiGroup, { ApiConfig } from '../ApiGroup.js';
import { captureRequestSession } from '../lib/requestSession.js';
import { MaxUint256, parseEther, pbkdf2, toUtf8Bytes, Wallet } from 'ethers';
import { decodeToken } from '../lib/utils/index.js';
import { ApiError, ApiResponse } from '../ApiClient/index.js';
import CurrentAccount from './CurrentAccount.js';
import { SupernetType } from '../ApiClient/WebSocketClient/types.js';
import {
  AuthenticatedData,
  SocketSubscriptionEntitlementData
} from '../ApiClient/WebSocketClient/events.js';
import { delay } from '../lib/utils/index.js';
import {
  ApiKeyAuthManager,
  CookieAuthManager,
  TokenAuthManager
} from '../lib/AuthManager/index.js';

const MAX_DEPOSIT_ATTEMPTS = 4;
const MAX_ETHER_TEXT_LENGTH = 100;
enum ErrorCode {
  INSUFFICIENT_BALANCE = 123,
  INSUFFICIENT_ALLOWANCE = 149
}

function parsePositiveTokenAmount(amount: number | string): string {
  if (typeof amount === 'boolean') {
    throw new Error('Invalid token amount');
  }
  const text = String(amount).trim();
  if (!text || text.length > MAX_ETHER_TEXT_LENGTH) {
    throw new Error('Invalid token amount');
  }
  const wei = parseEther(text);
  if (wei <= BigInt(0)) {
    throw new Error('Token amount must be positive');
  }
  if (wei > MaxUint256) {
    throw new Error('Token amount exceeds uint256 range');
  }
  return wei.toString();
}

/**
 * Parse the numeric entitlement `version` that socket payloads carry as a
 * string (and that the REST status endpoint may add later). Returns `null`
 * for missing or non-numeric values so unversioned payloads remain
 * apply-able.
 */
function parseSubscriptionVersion(version: unknown): number | null {
  if (typeof version === 'number' && Number.isFinite(version)) {
    return version;
  }
  if (typeof version === 'string' && version.trim() !== '') {
    const parsed = Number(version);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}
/**
 * Account API methods that let you interact with the user's account.
 * Can be accessed via `sogni.account`. Look for more samples below.
 *
 * @example Retrieve the current account balance
 * ```typescript
 * const balance = await sogni.account.refreshBalance();
 * console.log(balance);
 * ```
 *
 */
export type TwoFactorProof =
  | { code: string }
  | { assertion: AuthenticationResponseJSON; challengeId: string };
export interface TwoFactorStatus {
  enabled: boolean;
  backupCodesRemaining: number;
  canManage: boolean;
  authenticatorEnabled: boolean;
  passkeys: { id: string; name: string }[];
}
/** A non-negative integer given as a number or a string of ASCII digits, as permit fields use. */
function permitInteger(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isInteger(value) && value >= 0 ? value : undefined;
  return typeof value === 'string' && /^[0-9]+$/.test(value) ? Number(value) : undefined;
}

function factorProof(value: string | TwoFactorProof): TwoFactorProof {
  return typeof value === 'string' ? { code: value.trim().toUpperCase() } : value;
}

/** A sign-in's answer: a session, or the second step it asks for first. */
type SignInAnswer = LoginData & { requires2FA?: boolean; tempToken?: string } & EmailedSignInCode;

/** The numbers of a new password as the API takes them back, and nothing else. */
function kdfFields({ algorithm, iterations, salt }: PasswordKdf): PasswordKdf {
  return { algorithm, iterations, salt };
}

/**
 * The first password change started in this tab: its tickets, bound to the change they are for,
 * and what signing again needs.
 */
interface FirstChangeTickets {
  /** Kept before the start, so a lost answer can be looked up. */
  proofTicket?: string;
  /** Kept once the change started: it reads the progress and claims the final session. */
  progressTicket?: string;
  /** The change the progress ticket is for. */
  changeId?: string;
  /** The new wallet the person confirmed: every answer about the change must name it. */
  newWallet?: string;
  /** Whose old wallet signs again while the change runs: the username, and the wallet it makes. */
  username?: string;
  oldWallet?: string;
  /** What the person confirmed, which a round of signing again is checked against. */
  confirm?: FirstChangeConfirmed;
}
const FIRST_CHANGE_TICKETS_KEY = 'sogni.firstPasswordChange';
const TICKET_FIELDS = [
  'proofTicket',
  'progressTicket',
  'changeId',
  'newWallet',
  'username',
  'oldWallet'
] as const;

/** The tab's sessionStorage, where there is one: kept across a reload, gone with the tab. */
function webStorage(): Storage | undefined {
  try {
    return globalThis.sessionStorage ?? undefined;
  } catch {
    return undefined;
  }
}

/** A kept record read back: only its fields of the right type. */
function parseTickets(stored: string | null | undefined): FirstChangeTickets {
  let kept: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(stored || '{}');
    if (parsed && typeof parsed === 'object') kept = parsed as Record<string, unknown>;
  } catch {
    // Unreadable: nothing is kept.
  }
  const tickets: FirstChangeTickets = {};
  for (const field of TICKET_FIELDS) {
    const value = kept[field];
    if (typeof value === 'string') tickets[field] = value;
  }
  const confirm = kept.confirm as FirstChangeConfirmed | undefined;
  if (
    confirm &&
    typeof confirm === 'object' &&
    confirm.usdc &&
    typeof confirm.usdc === 'object' &&
    Array.isArray(confirm.nfts) &&
    confirm.nfts.every((nft) => !!nft && typeof nft === 'object')
  ) {
    tickets.confirm = confirm;
  }
  return tickets;
}

/** The wallet a session token names, or '' when it names none. */
function tokenWallet(token: string): string {
  try {
    const wallet = decodeToken(token).walletAddress;
    return typeof wallet === 'string' ? wallet : '';
  } catch {
    return '';
  }
}

/** The old wallet's signatures of checked items, in their order: on this device only. */
async function signFirstChangeJobs(
  key: Wallet,
  jobs: FirstChangeSignJob[]
): Promise<Array<{ id: string; signature: string } | { id: string; signedTransaction: string }>> {
  const signatures: Array<
    { id: string; signature: string } | { id: string; signedTransaction: string }
  > = [];
  for (const job of jobs) {
    signatures.push(
      'typedData' in job
        ? {
            id: job.id,
            signature: await key.signTypedData(
              job.typedData.domain,
              job.typedData.types,
              job.typedData.message
            )
          }
        : { id: job.id, signedTransaction: await key.signTransaction(job.transaction) }
    );
  }
  return signatures;
}

/** A ticket a first-change route no longer takes: spent, ended, or of another device. */
function ticketEnded(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.payload?.errorCode === PASSWORD_ERROR_CODES.PASSWORD_CHANGE_TICKET_INVALID
  );
}

class AccountApi extends ApiGroup {
  readonly currentAccount = new CurrentAccount();
  private readonly permitNetwork: 'mainnet' | 'testnet';

  /**
   * Highest entitlement `version` applied to `currentAccount.subscription`.
   * Socket payloads carry a monotonically increasing version; writes that
   * carry an older version than the one already applied are discarded instead
   * of overwriting fresher data.
   */
  private lastAppliedSubscriptionVersion: number | null = null;

  /**
   * Logical clock counting applied socket entitlement writes. A REST refresh
   * captures this counter before its request goes on the wire; if it advanced
   * by the time the response arrives, a fresher socket push landed mid-flight
   * and the REST snapshot is discarded as stale.
   */
  private appliedSubscriptionSocketWrites = 0;
  private accountSessionVersion?: number;
  /** Priority availability belongs to the current authenticated connection. */
  private socketPriorityAvailability: {
    sessionVersion: number;
    available: boolean;
  } | null = null;

  constructor(config: ApiConfig) {
    super(config);
    this.permitNetwork = config.testnet ? 'testnet' : 'mainnet';
    this.accountSessionVersion = this.client.auth.sessionVersion;
    this.currentAccount._update({
      networkStatus: this.client.socket.isConnected ? 'connected' : 'disconnected',
      network: this.client.socket.supernetType
    });
    this.client.socket.on('balanceUpdate', this.handleBalanceUpdate.bind(this));
    this.client.socket.on('changeNetwork', this.handleChangeNetwork.bind(this));
    this.client.socket.on('authenticated', this.handleSocketAuthenticated.bind(this));
    this.client.socket.on(
      'subscriptionEntitlementUpdated',
      this.handleSubscriptionEntitlementUpdated.bind(this)
    );
    this.client.on('connecting', this.handleServerConnecting.bind(this));
    this.client.on('connected', this.handleServerConnected.bind(this));
    this.client.on('disconnected', this.handleServerDisconnected.bind(this));
    this.client.auth.on('updated', this.handleAuthUpdated.bind(this));
    this.client.auth.on('sessionChanged', this.clearChangedAccountSession.bind(this));
  }

  private handleBalanceUpdate(data: Balances) {
    this.currentAccount._update({ balance: data });
  }

  private handleChangeNetwork({ network }: { network: SupernetType }) {
    this.currentAccount._update({ network, networkStatus: 'connected' });
  }

  private handleServerConnected({ network }: { network: SupernetType }) {
    this.clearSocketPriorityAvailability();
    this.currentAccount._update({
      networkStatus: 'connected',
      network
    });
  }

  private handleServerConnecting({ network }: { network: SupernetType }) {
    this.clearSocketPriorityAvailability();
    this.currentAccount._update({
      networkStatus: 'connecting',
      network
    });
  }

  private handleServerDisconnected() {
    this.clearSocketPriorityAvailability();
    this.currentAccount._update({
      networkStatus: 'disconnected',
      network: null
    });
  }

  private clearSocketPriorityAvailability() {
    this.socketPriorityAvailability = null;
    const subscription = this.currentAccount.subscription;
    if (!subscription?.capabilities?.priorityMode) return;
    const capabilities = { ...subscription.capabilities };
    delete capabilities.priorityMode;
    this.currentAccount._update({ subscription: { ...subscription, capabilities } });
  }

  /** Plan refreshes retain the current connection's coarse Priority availability. */
  private withSocketPriorityAvailability(
    subscription: SubscriptionEntitlementSnapshot
  ): SubscriptionEntitlementSnapshot {
    const available = Boolean(
      this.socketPriorityAvailability?.available &&
      this.socketPriorityAvailability.sessionVersion === this.client.auth.sessionVersion &&
      this.client.socket.isConnected &&
      subscription.active &&
      subscription.status !== 'trialing' &&
      (subscription.tier === 'unlimited' || subscription.tier === 'unlimited_pro')
    );
    if (available === (subscription.capabilities?.priorityMode === true)) return subscription;
    const capabilities = { ...subscription.capabilities };
    if (available) capabilities.priorityMode = true;
    else delete capabilities.priorityMode;
    return { ...subscription, capabilities };
  }

  private mapSocketSubscriptionEntitlement(
    data: SocketSubscriptionEntitlementData | undefined
  ): SubscriptionEntitlementSnapshot | undefined {
    if (!data) return undefined;
    const sub = data.subscription;
    if (!sub?.status) {
      return {
        active: false,
        status: 'none'
      };
    }

    // The producer status domain (socket payload `subscription.status`) is:
    // trialing | active | grace | cancelled | expired | revoked |
    // needs_reconciliation. Mirror the REST snapshot mapping: grace →
    // grace_period, revoked → canceled, needs_reconciliation → past_due, and
    // cancelled → cancel_at_period_end while the paid period still runs.
    const status: SubscriptionStatus =
      sub.status === 'grace'
        ? 'grace_period'
        : sub.status === 'cancelled'
          ? data.active
            ? 'cancel_at_period_end'
            : 'canceled'
          : sub.status === 'revoked'
            ? 'canceled'
            : sub.status === 'needs_reconciliation'
              ? 'past_due'
              : sub.status === 'expired'
                ? 'expired'
                : sub.status === 'trialing'
                  ? 'trialing'
                  : sub.status === 'active'
                    ? 'active'
                    : data.active
                      ? 'active'
                      : 'none';

    // During grace the date that matters is when the provider stops retrying
    // the renewal payment. Mirror REST semantics by projecting `graceEnd`
    // into `currentPeriodEnd`, falling back to `periodEnd` for older sockets
    // that do not populate it.
    const effectivePeriodEnd =
      status === 'grace_period' && sub.graceEnd ? sub.graceEnd : sub.periodEnd;

    // Newer sockets carry an explicit cancelAtPeriodEnd flag; older sockets
    // only imply it through the 'cancelled' producer status.
    const cancelAtPeriodEnd =
      typeof sub.cancelAtPeriodEnd === 'boolean'
        ? sub.cancelAtPeriodEnd
        : sub.status === 'cancelled'
          ? true
          : undefined;

    return {
      active: data.active,
      status,
      ...(sub.tier ? { tier: sub.tier } : {}),
      ...(sub.term ? { term: sub.term } : {}),
      ...(sub.provider ? { provider: sub.provider } : {}),
      ...(sub.periodStart ? { currentPeriodStart: new Date(sub.periodStart).toISOString() } : {}),
      ...(effectivePeriodEnd
        ? { currentPeriodEnd: new Date(effectivePeriodEnd).toISOString() }
        : {}),
      ...(cancelAtPeriodEnd !== undefined ? { cancelAtPeriodEnd } : {}),
      ...(sub.scheduledTier ? { scheduledTier: sub.scheduledTier } : {}),
      ...(sub.scheduledTerm ? { scheduledTerm: sub.scheduledTerm } : {}),
      ...(sub.scheduledChangeAt
        ? { scheduledChangeAt: new Date(sub.scheduledChangeAt).toISOString() }
        : {}),
      ...(sub.paymentPending ? { paymentPending: true } : {}),
      ...(data.active && Number(sub.vendorDiscountBps) > 0
        ? { frontierDiscountBps: Number(sub.vendorDiscountBps) }
        : {}),
      ...(sub.fairUse?.limited && Number(sub.fairUse.resetAt) > Date.now()
        ? {
            fairUse: {
              ...sub.fairUse,
              resetAt: new Date(sub.fairUse.resetAt).toISOString()
            }
          }
        : {}),
      capabilities:
        sub.capabilities ??
        (data.active && (sub.tier === 'unlimited' || sub.tier === 'unlimited_pro')
          ? { unlimited: true }
          : {})
    };
  }

  /**
   * Single chokepoint through which every subscription entitlement writer
   * (REST refresh, socket entitlement push, socket authenticated seeding)
   * must route.
   *
   * Guards against last-writer-wins races between the two transports: writes
   * carrying an older `version` than the one already applied are discarded,
   * and an unversioned REST snapshot whose request started before a socket
   * push was applied is discarded as stale. Snapshots deep-equal to the
   * current one are accepted without re-applying, so reconnect re-seeds and
   * tab replays do not emit redundant 'updated' events.
   *
   * @returns `true` when the snapshot was accepted (even if identical to the
   * current one), `false` when it was discarded as stale.
   */
  private applySubscriptionSnapshot(
    subscription: SubscriptionEntitlementSnapshot,
    source: 'rest' | 'socket',
    options: { version?: number | null; socketWritesAtRequestStart?: number } = {}
  ): boolean {
    const version = options.version ?? null;
    if (
      version !== null &&
      this.lastAppliedSubscriptionVersion !== null &&
      version < this.lastAppliedSubscriptionVersion
    ) {
      this.client.logger.debug(
        `[account] Discarding ${source} subscription snapshot: version ${version} is older ` +
          `than applied version ${this.lastAppliedSubscriptionVersion}`
      );
      return false;
    }
    if (
      source === 'rest' &&
      version === null &&
      options.socketWritesAtRequestStart !== undefined &&
      this.appliedSubscriptionSocketWrites !== options.socketWritesAtRequestStart
    ) {
      this.client.logger.debug(
        '[account] Discarding stale REST subscription snapshot: a socket entitlement push was ' +
          'applied while the request was in flight'
      );
      return false;
    }
    if (version !== null) {
      this.lastAppliedSubscriptionVersion = version;
    }
    if (source === 'socket') {
      this.appliedSubscriptionSocketWrites += 1;
      this.socketPriorityAvailability = {
        sessionVersion: this.client.auth.sessionVersion,
        available: subscription.capabilities?.priorityMode === true
      };
    }
    const normalizedSubscription = this.withSocketPriorityAvailability(subscription);
    const current = this.currentAccount.subscription;
    if (current && JSON.stringify(current) === JSON.stringify(normalizedSubscription)) {
      return true;
    }
    this.currentAccount._update({ subscription: normalizedSubscription });
    return true;
  }

  private handleSubscriptionEntitlementUpdated(data: SocketSubscriptionEntitlementData) {
    this.applyFreeSparkLocked(data.freeSparkLocked, data.freeSparkUnlockPath);
    const subscription = this.mapSocketSubscriptionEntitlement(data);
    if (subscription) {
      this.applySubscriptionSnapshot(subscription, 'socket', {
        version: parseSubscriptionVersion(data.subscription?.version)
      });
    }
  }

  /**
   * Mirror the server's free-Spark state onto the account. An absent value is
   * ignored so a payload that omits the field leaves current state unchanged
   * rather than clearing it.
   */
  private applyFreeSparkLocked(
    freeSparkLocked?: boolean,
    freeSparkUnlockPath?: 'trial' | 'purchase'
  ) {
    if (typeof freeSparkLocked !== 'boolean') return;
    if (
      this.currentAccount.freeSparkLocked === freeSparkLocked &&
      this.currentAccount.freeSparkUnlockPath === freeSparkUnlockPath
    ) {
      return;
    }
    this.currentAccount._update({ freeSparkLocked, freeSparkUnlockPath });
  }

  private handleSocketAuthenticated(data: AuthenticatedData) {
    // Populate account early from socket authenticated event (me() will overwrite with full data)
    this.applyFreeSparkLocked(data.freeSparkLocked, data.freeSparkUnlockPath);
    const subscription = this.mapSocketSubscriptionEntitlement(data.subscriptionEntitlement);
    if (this.client.auth instanceof ApiKeyAuthManager) {
      this.currentAccount._update({
        username: data.username,
        walletAddress: data.address
      });
    }
    if (subscription) {
      this.applySubscriptionSnapshot(subscription, 'socket', {
        version: parseSubscriptionVersion(data.subscriptionEntitlement?.subscription?.version)
      });
    } else {
      // The authenticated payload carried no entitlement snapshot (older
      // socket build or feature flag off). Schedule a best-effort REST
      // refresh so the cached snapshot cannot silently go stale across
      // reconnects; failures are swallowed because this is opportunistic.
      this.refreshSubscription().catch(() => undefined);
    }
  }

  private clearChangedAccountSession() {
    if (this.accountSessionVersion === this.client.auth.sessionVersion) return;
    this.accountSessionVersion = this.client.auth.sessionVersion;
    this.lastAppliedSubscriptionVersion = null;
    this.appliedSubscriptionSocketWrites = 0;
    this.socketPriorityAvailability = null;
    this.currentAccount._clear();
  }

  private handleAuthUpdated(isAuthenticated: boolean) {
    if (!isAuthenticated) {
      // Reset the entitlement recency guard together with the account data so
      // the next login starts from a clean slate.
      this.lastAppliedSubscriptionVersion = null;
      this.appliedSubscriptionSocketWrites = 0;
      this.socketPriorityAvailability = null;
      this.currentAccount._clear();
    } else {
      this.clearChangedAccountSession();
      this.me().catch((error) => {
        this.client.logger.debug('Account refresh did not complete', error);
      });
    }
  }

  /**
   * Get the nonce for the given wallet address.
   * @param walletAddress
   * @internal
   */
  async getNonce(walletAddress: string): Promise<string> {
    const res = await this.client.rest.post<ApiResponse<Nonce>>('/v1/account/nonce', {
      walletAddress
    });
    return res.data.nonce;
  }

  /**
   * Create Ethers.js Wallet instance from username and password.
   * This method is used internally to create a wallet for the user.
   * You can use this method to create a wallet if you need to sign transactions.
   *
   * @example Create a wallet from username and password
   * ```typescript
   * const wallet = sogni.account.getWallet('username', 'password');
   * console.log(wallet.address);
   * ```
   *
   * @param username - Sogni account username
   * @param password - Sogni account password
   */
  getWallet(username: string, password: string): Wallet {
    const pwd = toUtf8Bytes(username.toLowerCase() + password);
    const salt = toUtf8Bytes('sogni-salt-value');
    const pkey = pbkdf2(pwd, salt, 10000, 32, 'sha256');
    return new Wallet(pkey);
  }

  /**
   * Create a new account with the given username, email, and password.
   * @internal
   */
  async create(
    {
      username,
      email,
      password,
      subscribe,
      turnstileToken,
      referralCode,
      appSource
    }: AccountCreateParams,
    rememberMe = false
  ): Promise<AccountCreateData> {
    const wallet = this.getWallet(username, password);
    const nonce = await this.getNonce(wallet.address);
    const payload = {
      appid: this.client.appId,
      username,
      email,
      subscribe: subscribe ? 1 : 0,
      walletAddress: wallet.address,
      turnstileToken
    };
    const resolvedAppSource = appSource?.trim() || this.client.appSource;
    const signature = await this.eip712.signTypedData(wallet, 'signup', { ...payload, nonce });
    const res = await this.client.rest.post<ApiResponse<AccountCreateData>>('/v1/account/create', {
      ...payload,
      ...(resolvedAppSource ? { appSource: resolvedAppSource } : {}),
      referralCode,
      signature,
      rememberMe
    });
    const auth = this.client.auth;
    if (auth instanceof TokenAuthManager) {
      await auth.authenticate({ refreshToken: res.data.refreshToken, token: res.data.token });
    } else if (auth instanceof CookieAuthManager) {
      auth._setSessionIdentity(wallet.address.toLowerCase());
      await auth.authenticate();
    }
    this.writeFirstChangeTickets(null);
    return res.data;
  }

  /**
   * How `username` signs in: `{ method: 'password', kdf }` for an account that made its first
   * password change and signs in with its stored password, `{ method: 'signature' }` for every
   * other name. `login()` asks by itself; use this where a page must prove the password another
   * way. A server without the route answers as for `signature`.
   *
   * @param username - Sogni account username
   */
  async getLoginMethod(username: string): Promise<LoginMethod> {
    try {
      const res = await this.client.rest.post<ApiResponse<LoginMethod>>(
        '/v1/account/login/method',
        { username }
      );
      const data = res.data;
      return data?.method === 'password'
        ? { method: 'password', kdf: data.kdf }
        : { method: 'signature' };
    } catch (error) {
      // An API without the route: the SDK can reach production before the API does.
      if (error instanceof ApiError && error.status === 404) return { method: 'signature' };
      throw error;
    }
  }

  /**
   * Login with username and password. WebSocket connection is established after successful login.
   *
   * @example Login with username and password
   * ```typescript
   * await sogni.account.login('username', 'password');
   * console.log('Logged in');
   * ```
   *
   * @example Offer to restore a deleted account at sign-in
   * ```typescript
   * import { ApiError, ACCOUNT_RESTORABLE_ERROR_CODE } from '@sogni-ai/sogni-client';
   *
   * try {
   *   await sogni.account.login(username, password, rememberMe, appSource);
   * } catch (error) {
   *   if (!(error instanceof ApiError) || error.payload.errorCode !== ACCOUNT_RESTORABLE_ERROR_CODE) {
   *     throw error;
   *   }
   *   const deletedAt = new Date(Number(error.details?.deletedAt) * 1000);
   *   // Ask the person whether to restore the account deleted on `deletedAt`. If they agree,
   *   // repeat the original arguments and add the option:
   *   await sogni.account.login(username, password, rememberMe, appSource, {
   *     restoreDeletedAccount: true
   *   });
   * }
   * ```
   *
   * @param username
   * @param password
   * @param rememberMe - Whether to establish a long-lived session. Default is false. Only
   * applicable for cookie-based authentication.
   * @param appSource - Optional client app/source label for login attribution. Defaults to the
   * SogniClient connection appSource when configured.
   * @param options - Optional sign-in settings. Set `restoreDeletedAccount: true` to restore a
   * deleted account and sign in, after the person confirms; repeat the original `rememberMe` and
   * `appSource` on that call so the session lasts as long as first requested. A deleted account
   * that can be restored makes `login()` throw an `ApiError` with
   * `payload.errorCode === ACCOUNT_RESTORABLE_ERROR_CODE` (196) and `details.deletedAt` (Unix
   * seconds). An account that signs in with a stored password may ask for the code emailed after
   * too many wrong passwords (`ApiError`, errorCode 214, `details.reason` `'password-tries'`):
   * repeat the call with `emailCode`.
   */
  async login(
    username: string,
    password: string,
    rememberMe = false,
    appSource?: string,
    options?: LoginOptions
  ): Promise<LoginData> {
    const resolvedAppSource = appSource?.trim() || this.client.appSource;
    const signIn = await this.getLoginMethod(username);
    if (signIn.method === 'password') {
      const passwordProof = await makePasswordProof(password, signIn.kdf);
      const res = await this.client.rest.post<ApiResponse<SignInAnswer>>(
        '/v1/account/login/password',
        {
          username,
          passwordProof,
          ...(resolvedAppSource ? { appSource: resolvedAppSource } : {}),
          rememberMe,
          ...(options?.restoreDeletedAccount ? { restoreDeletedAccount: true } : {}),
          ...(options?.emailCode ? { emailCode: options.emailCode } : {})
        }
      );
      // No wallet is known here: the session's token names the account.
      return this.finishSignIn(res.data);
    }
    const wallet = this.getWallet(username, password);
    const nonce = await this.getNonce(wallet.address);
    const signature = await this.eip712.signTypedData(wallet, 'authentication', {
      walletAddress: wallet.address,
      nonce
    });
    const res = await this.client.rest.post<ApiResponse<SignInAnswer>>('/v1/account/login', {
      walletAddress: wallet.address,
      signature,
      // Lets the server tell "this username is an SSO-native account" (189, with
      // details.provider) apart from plain bad credentials. Requires a server
      // whose LoginDto accepts `username` — older servers reject unknown body
      // fields, so deploy sogni-api before shipping this client version.
      username,
      ...(resolvedAppSource ? { appSource: resolvedAppSource } : {}),
      rememberMe,
      ...(options?.restoreDeletedAccount ? { restoreDeletedAccount: true } : {})
    });
    return this.finishSignIn(res.data, wallet.address);
  }

  /** The second step a sign-in asks for, or the session it began. */
  private async finishSignIn(data: SignInAnswer, walletAddress?: string): Promise<LoginData> {
    if (data.requires2FA) {
      if (!data.tempToken) throw new Error('Unable to start verification. Please sign in again.');
      throw new TwoFactorRequiredError(data.tempToken, walletAddress, data.username, {
        twoFactorMethod: data.twoFactorMethod,
        emailCodeSentTo: data.emailCodeSentTo,
        emailCodeSent: data.emailCodeSent
      });
    }
    await this.acceptLogin(data, walletAddress);
    return data;
  }

  private async acceptLogin(
    data: Pick<LoginData, 'token' | 'refreshToken'>,
    walletAddress?: string
  ) {
    const auth = this.client.auth;
    if (auth instanceof TokenAuthManager) {
      await auth.authenticate({ refreshToken: data.refreshToken, token: data.token });
    } else if (auth instanceof CookieAuthManager) {
      // A sign-in with a stored password knows no wallet: the session's token names the account.
      const identity = walletAddress ?? decodeToken(data.token).walletAddress;
      auth._setSessionIdentity(identity.toLowerCase());
      await auth.authenticate();
    }
    // A new sign-in in this tab forgets the tickets of a change started before it. Nothing else
    // does but a sign-out: the session the change ends while it runs keeps them.
    this.writeFirstChangeTickets(null);
  }

  /**
   * Pass the human check a sign-in asked for (an `ApiError` with status 429 and
   * `details.humanCheck`), then sign in again. Names the account the way it signs in.
   *
   * @param username - Sogni account username
   * @param password - The password the sign-in used
   * @param turnstileToken - The Cloudflare Turnstile token of the check
   */
  async loginHumanCheck(
    username: string,
    password: string,
    turnstileToken: string
  ): Promise<{ required: boolean }> {
    const signIn = await this.getLoginMethod(username);
    const res = await this.client.rest.post<ApiResponse<{ required: boolean }>>(
      '/v1/account/login-human-check',
      signIn.method === 'password'
        ? { username, turnstileToken }
        : { walletAddress: this.getWallet(username, password).address, turnstileToken }
    );
    return res.data;
  }

  /** Complete the sign-in requested by a TwoFactorRequiredError. Keep the challenge in memory. */
  async verifyTwoFactorLogin(
    challenge: TwoFactorRequiredError,
    proof: string | TwoFactorProof
  ): Promise<LoginData> {
    const res = await this.client.rest.post<ApiResponse<Pick<LoginData, 'token' | 'refreshToken'>>>(
      '/v1/account/2fa/verify-login',
      { tempToken: challenge.tempToken, ...factorProof(proof) }
    );
    await this.acceptLogin(res.data, challenge.walletAddress);
    return { ...res.data, username: challenge.username };
  }

  async getTwoFactorStatus(): Promise<TwoFactorStatus> {
    const res = await this.client.rest.get<ApiResponse<TwoFactorStatus>>('/v1/account/2fa/status');
    return res.data;
  }

  async getTwoFactorPasskeyOptions(challenge?: TwoFactorRequiredError): Promise<{
    challengeId: string;
    options: PublicKeyCredentialRequestOptionsJSON;
    originVerified?: boolean;
  }> {
    const res = await this.client.rest.post<
      ApiResponse<{
        challengeId: string;
        options: PublicKeyCredentialRequestOptionsJSON;
        originVerified?: boolean;
      }>
    >(
      challenge
        ? '/v1/account/2fa/passkeys/login-options'
        : '/v1/account/2fa/passkeys/authentication-options',
      challenge ? { tempToken: challenge.tempToken } : {}
    );
    return res.data;
  }

  async beginPasskeySetup(
    username: string,
    password: string,
    name: string,
    proof?: TwoFactorProof,
    options?: PasswordCredentialOptions
  ): Promise<{
    setupId: string;
    options: PublicKeyCredentialCreationOptionsJSON;
    backupCodes?: string[];
    originVerified?: boolean;
  }> {
    const credential = await this.passwordCredential(username, password, options);
    const res = await this.client.rest.post<
      ApiResponse<{
        setupId: string;
        options: PublicKeyCredentialCreationOptionsJSON;
        backupCodes?: string[];
        originVerified?: boolean;
      }>
    >('/v1/account/2fa/passkeys/registration-options', {
      ...credential,
      name,
      ...(proof ? { proof } : {})
    });
    return res.data;
  }

  async finishPasskeySetup(setupId: string, response: RegistrationResponseJSON): Promise<void> {
    await this.client.rest.post('/v1/account/2fa/passkeys/register', { setupId, response });
  }

  async removePasskey(
    username: string,
    password: string,
    credentialId: string,
    proof: string | TwoFactorProof,
    options?: PasswordCredentialOptions
  ): Promise<void> {
    const credential = await this.passwordCredential(username, password, options);
    await this.client.rest.post('/v1/account/2fa/passkeys/remove', {
      ...credential,
      credentialId,
      ...factorProof(proof)
    });
  }

  /**
   * The owner's password as proof, for a request that asks for it besides the session, such as a
   * two-factor change. An account whose password makes its wallet signs a fresh sign-in nonce
   * (`{ signature }`); an account that signs in with a stored password sends the password's
   * one-way value (`{ passwordProof }`, with `passwordTriesCode` when given). Spread the result into
   * the request body. Needs the signed-in account (`currentAccount.walletAddress`).
   *
   * @param username - Sogni account username
   * @param password - The account's password
   * @param options - `passwordTriesCode`: the code emailed after too many wrong passwords
   */
  async passwordCredential(
    username: string,
    password: string,
    options: PasswordCredentialOptions = {}
  ): Promise<PasswordCredential> {
    const wallet = this.getWallet(username, password);
    if (wallet.address.toLowerCase() === this.currentAccount.walletAddress?.toLowerCase()) {
      const nonce = await this.getNonce(wallet.address);
      const signature = await this.eip712.signTypedData(wallet, 'authentication', {
        walletAddress: wallet.address,
        nonce
      });
      return { signature };
    }
    // No password makes the wallet of an account with a stored password.
    const signIn = await this.getLoginMethod(username);
    if (signIn.method !== 'password') throw new Error('Incorrect password. Please try again.');
    const passwordProof = await makePasswordProof(password, signIn.kdf);
    return options.passwordTriesCode
      ? { passwordProof, passwordTriesCode: options.passwordTriesCode }
      : { passwordProof };
  }

  async setupTwoFactor(
    username: string,
    password: string,
    proof?: TwoFactorProof,
    options?: PasswordCredentialOptions
  ): Promise<{
    setupId: string;
    secret: string;
    qrData: string;
    backupCodes: string[];
  }> {
    const credential = await this.passwordCredential(username, password, options);
    const res = await this.client.rest.post<
      ApiResponse<{
        setupId: string;
        secret: string;
        qrData: string;
        backupCodes: string[];
      }>
    >('/v1/account/2fa/setup', { ...credential, ...(proof ? { proof } : {}) });
    return res.data;
  }

  async confirmTwoFactorSetup(setupId: string, code: string): Promise<void> {
    await this.client.rest.post('/v1/account/2fa/verify-setup', { setupId, code: code.trim() });
  }

  async disableTwoFactor(
    username: string,
    password: string,
    proof: string | TwoFactorProof,
    options?: PasswordCredentialOptions
  ): Promise<void> {
    const credential = await this.passwordCredential(username, password, options);
    await this.client.rest.post('/v1/account/2fa/disable', {
      ...credential,
      ...factorProof(proof)
    });
  }

  async regenerateTwoFactorBackupCodes(
    username: string,
    password: string,
    proof: string | TwoFactorProof,
    options?: PasswordCredentialOptions
  ): Promise<string[]> {
    const credential = await this.passwordCredential(username, password, options);
    const res = await this.client.rest.post<ApiResponse<{ backupCodes: string[] }>>(
      '/v1/account/2fa/backup-codes',
      {
        ...credential,
        ...factorProof(proof)
      }
    );
    return res.data.backupCodes;
  }

  /**
   * The rules every new password must pass, checked on this device: 12 to 128 characters, no
   * username in it, not the account's password from before its first password change (when
   * `oldWalletAddress` is given), and not in the public Have I Been Pwned list of leaked passwords
   * (only the first 5 characters of its SHA-1 leave the device). Throws a
   * {@link PasswordRuleError} naming the broken rule. When the list of leaked passwords cannot be
   * reached, that rule is skipped and `leakCheck` is `unavailable`: tell the person.
   *
   * The old password is known here only by the address of the wallet it made, from its bytes as
   * typed, so it is recognised in the spellings of the new password this device can try: as typed,
   * all composed (NFC), all decomposed (NFD), and every mix of composed and decomposed accented
   * characters while there are at most 32. An old password typed in another spelling of the same
   * characters (more accented characters mixed, or a character partly composed) is not recognised,
   * and the stored password, which is kept in NFC, would then accept it again: the guarantee for an
   * account whose only record of its old password is that address is this narrower one.
   *
   * @param username - Sogni account username
   * @param newPassword - The new password as typed
   * @param oldWalletAddress - `currentAccount.oldWalletAddress`, when the account has one; at the
   * first password change, the account's own `currentAccount.walletAddress`
   */
  async checkNewPassword(
    username: string,
    newPassword: string,
    oldWalletAddress?: string | null
  ): Promise<{ leakCheck: LeakCheck }> {
    const [problem] = newPasswordProblems(newPassword, username);
    if (problem) throw new PasswordRuleError(problem);
    if (oldWalletAddress) {
      // The old wallet came from the bytes as typed, on a keyboard that may compose accents or
      // not: try the spellings of the new password such a keyboard could have typed.
      const old = oldWalletAddress.toLowerCase();
      if (
        typedSpellings(newPassword).some(
          (spelling) => this.getWallet(username, spelling).address.toLowerCase() === old
        )
      ) {
        throw new PasswordRuleError('old-password');
      }
    }
    const leak = await checkLeakedPassword(newPassword);
    if (leak === 'leaked') throw new PasswordRuleError('leaked');
    return { leakCheck: leak };
  }

  /**
   * Change the password of an account that signs in with a stored password, signed in. The new
   * password must pass {@link checkNewPassword}, whose `leakCheck` the answer carries. This device
   * stays signed in; the other devices are signed out, as `otherSessionsEnded` confirms.
   *
   * The API's refusals arrive as an `ApiError`: a wrong current password (400), a second factor
   * needed (403, errorCode 211: call again with `proof`), the code emailed after too many wrong
   * passwords (403, errorCode 214, `details.reason` `'password-tries'`: call again with
   * `emailCode`), or a wait (429, `retryAfter`).
   */
  async changePassword({
    currentPassword,
    newPassword,
    proof,
    emailCode
  }: ChangePasswordParams): Promise<{ otherSessionsEnded: boolean; leakCheck: LeakCheck }> {
    const { username, oldWalletAddress } = await this.signedInAccount();
    const signIn = await this.getLoginMethod(username);
    if (signIn.method !== 'password') {
      throw new Error(
        'This account has no stored password yet: it makes its first change instead.'
      );
    }
    const { leakCheck } = await this.checkNewPassword(username, newPassword, oldWalletAddress);
    const currentPasswordProof = await makePasswordProof(currentPassword, signIn.kdf);
    const res = await this.withNewPasswordKdf(signIn.kdf, async (kdf) =>
      this.client.rest.post<ApiResponse<{ otherSessionsEnded: boolean }>>(
        '/v1/account/password/change',
        {
          currentPasswordProof,
          newPasswordProof: await makePasswordProof(newPassword, kdf),
          newPasswordKdf: kdfFields(kdf),
          ...(proof ? { proof: factorProof(proof) } : {}),
          ...(emailCode ? { emailCode } : {})
        }
      )
    );
    return { ...res.data, leakCheck };
  }

  /**
   * Ask for a code to reset a forgotten password. The answer is the same for every name; when the
   * account can reset its password, the code goes to its email address. Only an account that signs
   * in with a stored password can reset it.
   *
   * @param identifier - The username, or the account's email address
   */
  async forgotPassword(identifier: string): Promise<void> {
    await this.client.rest.post('/v1/account/password/forgot', { identifier });
  }

  /**
   * Check a reset code before asking for the new password. A right code answers the username, the
   * numbers of the new password, the second factors the reset asks for, and the account's wallet
   * address before its first password change (`oldWalletAddress`, or `null`). A wrong or expired
   * code throws an `ApiError` (403, errorCode 214, `details.invalidCode`). Spends nothing.
   */
  async checkPasswordReset(identifier: string, code: string): Promise<PasswordResetCheck> {
    const res = await this.client.rest.post<ApiResponse<PasswordResetCheck>>(
      '/v1/account/password/reset/check',
      { identifier, code }
    );
    // Older API servers do not send it.
    return { ...res.data, oldWalletAddress: res.data.oldWalletAddress ?? null };
  }

  /**
   * The passkey challenge for a reset's second factor, for a right code. Pass the signed answer as
   * the reset's `proof`, `{ challengeId, assertion }`.
   */
  async getPasswordResetPasskeyOptions(
    identifier: string,
    code: string
  ): Promise<{
    challengeId: string;
    options: PublicKeyCredentialRequestOptionsJSON;
    originVerified?: boolean;
  }> {
    const res = await this.client.rest.post<
      ApiResponse<{
        challengeId: string;
        options: PublicKeyCredentialRequestOptionsJSON;
        originVerified?: boolean;
      }>
    >('/v1/account/password/reset/passkey-options', { identifier, code });
    return res.data;
  }

  /**
   * Set a new password with the code from {@link forgotPassword}. The new password must pass
   * {@link checkNewPassword}, with the old wallet address the code check names, whose `leakCheck`
   * the answer carries. Every device is signed out,
   * this one included; API keys keep working.
   * Wait a few seconds before signing in with the new password: a sign-in right after a reset can
   * still be refused.
   *
   * The API's refusals arrive as an `ApiError`: a wrong or expired code (403, errorCode 214), a
   * second factor needed (403, errorCode 211: call again with `proof`; the code still works), or a
   * temporary failure (503: try again; the code still works).
   */
  async resetPassword({
    identifier,
    code,
    newPassword,
    proof
  }: ResetPasswordParams): Promise<{ sessionsEnded: boolean; leakCheck: LeakCheck }> {
    const { username, kdf, oldWalletAddress } = await this.checkPasswordReset(identifier, code);
    const { leakCheck } = await this.checkNewPassword(username, newPassword, oldWalletAddress);
    const res = await this.withNewPasswordKdf(kdf, async (numbers) =>
      this.client.rest.post<ApiResponse<{ sessionsEnded: boolean }>>('/v1/account/password/reset', {
        identifier,
        code,
        newPasswordProof: await makePasswordProof(newPassword, numbers),
        newPasswordKdf: kdfFields(numbers),
        ...(proof ? { proof: factorProof(proof) } : {})
      })
    );
    return { ...res.data, leakCheck };
  }

  /**
   * Whether this account can make its first password change now: an older account whose password
   * makes its wallet moves to a new wallet, which its new password signs in to. `refusals` lists
   * every reason it cannot start now; `started` names a change already saved; `proofs` says what
   * {@link proveFirstChange} will ask for; `newPasswordKdf` goes to {@link startFirstChange}.
   */
  async getFirstChangePreview(): Promise<FirstChangePreview> {
    const res = await this.client.rest.get<ApiResponse<FirstChangePreview>>(
      '/v1/account/password/first-change'
    );
    return res.data;
  }

  /**
   * Prove the first password change: the old password, as a signature of the wallet it makes over
   * a fresh nonce (the password never leaves this device, and a wrong one is refused here before
   * the API counts it), the code emailed to the account, and a second factor when two-factor is
   * on. The API asks for what is missing as an `ApiError`: errorCode 211 (call again with `proof`),
   * then 214 (call again with `emailCode`; with `details.reason` `'password-tries'`, with
   * `passwordTriesCode`). Resolves to the ticket the next steps take.
   */
  async proveFirstChange({
    oldPassword,
    emailCode,
    proof,
    passwordTriesCode,
    sendEmailCode
  }: FirstChangeProofsParams): Promise<FirstChangeTicket> {
    const { username } = await this.signedInAccount();
    const credential = await this.passwordCredential(username, oldPassword);
    if (!('signature' in credential)) {
      throw new Error(
        'This account already has its own password: change it with changePassword().'
      );
    }
    const res = await this.client.rest.post<ApiResponse<FirstChangeTicket>>(
      '/v1/account/password/first-change/proofs',
      {
        signature: credential.signature,
        ...(emailCode ? { emailCode } : {}),
        ...(proof ? { proof: factorProof(proof) } : {}),
        ...(passwordTriesCode ? { passwordTriesCode } : {}),
        ...(sendEmailCode === false ? { sendEmailCode: false } : {})
      }
    );
    return res.data;
  }

  /**
   * The new wallet, what moves to it, and every item the old wallet must sign, each checked on
   * this device before it is shown (see {@link startFirstChange}). An item that does not match is
   * refused with an `ApiError` naming it in `details.item` and `details.field`. Show `confirm`
   * before the person confirms.
   */
  async prepareFirstChange(ticket: string): Promise<FirstChangePrepared> {
    const { walletAddress } = await this.signedInAccount();
    const res = await this.client.rest.post<ApiResponse<FirstChangePrepared>>(
      '/v1/account/password/first-change/prepare',
      { ticket }
    );
    checkFirstChangeItems(res.data.toSign, walletAddress, this.permitNetwork, {
      mode: 'start',
      newWallet: res.data.newWallet,
      confirm: res.data.confirm
    });
    return res.data;
  }

  /**
   * Sign and start the first password change. The new password must pass
   * {@link checkNewPassword}, and must not be the old one. Every item is checked again: the chain,
   * the contract, the spender or recipient, the amount and the deadline, for the old wallet and the
   * new wallet of `prepared`; one that does not match refuses them all and nothing is signed. The
   * old wallet then signs exactly those items, on this device: neither the old password nor its key
   * is sent. Once started, the change always finishes, and this device's session ends while it runs.
   *
   * The progress ticket is kept in this tab (sessionStorage in a browser: it survives a reload and
   * goes with the tab), bound to this change, with what the person confirmed. So
   * {@link getFirstChangeProgress}, {@link resignFirstChange} and {@link finishFirstChange} work after
   * a reload. Only a sign-out or a new sign-in in this tab forgets it; the session the change ends
   * while it runs does not. When the start's answer is lost, the change is looked up by its ticket.
   */
  async startFirstChange({
    ticket,
    prepared,
    oldPassword,
    newPassword,
    newPasswordKdf
  }: FirstChangeStartParams): Promise<FirstChangeStarted & { leakCheck: LeakCheck }> {
    const { username, walletAddress } = await this.signedInAccount();
    const oldWallet = this.getWallet(username, oldPassword);
    if (oldWallet.address.toLowerCase() !== walletAddress.toLowerCase()) {
      throw new Error('Incorrect password. Please try again.');
    }
    // The new password is stored in NFC: the old one, as typed or in NFC, is not a new password.
    const stored = newPassword.normalize('NFC');
    if (stored === oldPassword || stored === oldPassword.normalize('NFC')) {
      throw new PasswordRuleError('old-password');
    }
    const jobs = checkFirstChangeItems(prepared.toSign, oldWallet.address, this.permitNetwork, {
      mode: 'start',
      newWallet: prepared.newWallet,
      confirm: prepared.confirm
    });
    const { leakCheck } = await this.checkNewPassword(username, newPassword, oldWallet.address);
    // Made first, so the new password's numbers are checked before anything is signed or kept.
    const firstProof = await makePasswordProof(newPassword, newPasswordKdf);
    const signatures = await signFirstChangeJobs(oldWallet, jobs);
    const { usdc, nfts, usdcTo, payoutWallet } = prepared.confirm;
    const change: FirstChangeTickets = {
      newWallet: prepared.newWallet,
      username,
      oldWallet: oldWallet.address,
      confirm: { usdc, nfts, usdcTo, payoutWallet }
    };
    // Kept before the start: a lost answer is looked up with it, also after a reload.
    this.writeFirstChangeTickets({ proofTicket: ticket, ...change });
    let started: FirstChangeStarted;
    // A start sent without an answer: only then may the change have started.
    let lost = false;
    try {
      const res = await this.withNewPasswordKdf(newPasswordKdf, async (kdf) => {
        const newPasswordProof =
          kdf === newPasswordKdf ? firstProof : await makePasswordProof(newPassword, kdf);
        return this.client.rest
          .post<ApiResponse<FirstChangeStarted>>('/v1/account/password/first-change/start', {
            ticket,
            prepareId: prepared.prepareId,
            newPasswordProof,
            newPasswordKdf: kdfFields(kdf),
            signatures
          })
          .catch((error) => {
            lost = !(error instanceof ApiError && error.status < 500);
            throw error;
          });
      });
      started = res.data;
    } catch (error) {
      // A refusal, or a failure on this device, saved nothing; a lost answer, its receipt says.
      if (!lost) {
        this.writeFirstChangeTickets(null);
        throw error;
      }
      started = await this.firstChangeReceipt(ticket, prepared.newWallet).catch(() => {
        throw error;
      });
    }
    this.sameChange(started, change);
    this.writeFirstChangeTickets({
      ...change,
      progressTicket: started.progressTicket,
      changeId: started.changeId
    });
    return { ...started, leakCheck };
  }

  /**
   * The steps of the first password change started in this tab, read with its progress ticket:
   * no session is needed (the change ends this device's session), and nothing here ends one. Works
   * after a reload. When `canSignIn` turns true, {@link finishFirstChange} signs this device in.
   * An answer about another change is refused, and the tickets forgotten.
   */
  async getFirstChangeProgress(): Promise<FirstChangeProgress> {
    const kept = await this.keptChange();
    const progress = await this.firstChangeTicketPost<FirstChangeProgress>(
      '/v1/account/password/first-change/progress',
      { progressTicket: kept.progressTicket }
    );
    return this.sameChange(progress, kept);
  }

  /**
   * Sign this device in to the new wallet once the first password change is done (`canSignIn`):
   * only the device that started the change can, within a day. A change still running answers
   * errorCode 247: keep reading the progress. Elsewhere, sign in with the new password. A session
   * of another wallet than the change's new wallet is refused.
   *
   * @param rememberMe - Whether to establish a long-lived session. Default is false.
   */
  async finishFirstChange(rememberMe = false): Promise<LoginData> {
    const kept = await this.keptChange();
    const session = await this.firstChangeTicketPost<LoginData>(
      '/v1/account/password/first-change/session',
      { progressTicket: kept.progressTicket, rememberMe }
    );
    // The ticket is spent. The token names the new wallet: the session's account changes.
    this.sameChange({ newWallet: tokenWallet(session.token) }, { newWallet: kept.newWallet });
    this.writeFirstChangeTickets(null);
    await this.acceptLogin(session);
    return session;
  }

  /**
   * Sign again for the old wallet while the first password change runs: a progress answer with a
   * `resign` round names instructions of the old wallet that can no longer be used. The old
   * password is asked again (this device keeps no key), and the round is checked against what the
   * person confirmed at the start, kept in this tab (also after a reload): everything to the new
   * wallet, Base USDC where the confirm showed, no handover, and a USDC amount at most the one
   * confirmed (the balance may have fallen). The old wallet signs exactly its items. Only the device
   * that started the change can (errorCode 244, which forgets the tickets); a round that is over
   * answers 246, and its items stay in the old wallet for finish moving.
   */
  async resignFirstChange({
    oldPassword,
    round
  }: FirstChangeResignParams): Promise<{ resignId: string; accepted: boolean }> {
    const kept = await this.keptChange();
    const { username, oldWallet, confirm } = kept;
    if (!username || !oldWallet || !confirm) {
      throw new Error('No password change was started on this device.');
    }
    const key = this.getWallet(username, oldPassword);
    if (key.address.toLowerCase() !== oldWallet.toLowerCase()) {
      throw new Error('Incorrect password. Please try again.');
    }
    const jobs = checkFirstChangeItems(round?.items, key.address, this.permitNetwork, {
      mode: 'resign',
      newWallet: kept.newWallet,
      confirm
    });
    return this.firstChangeTicketPost<{ resignId: string; accepted: boolean }>(
      '/v1/account/password/first-change/resign',
      {
        progressTicket: kept.progressTicket,
        resignId: round.id,
        signatures: await signFirstChangeJobs(key, jobs)
      }
    );
  }

  /**
   * What finish moving has to do, signed in to the account after its first password change: the
   * items the change left in the old wallet, and the last round of finish moving.
   */
  async getFinishMoving(): Promise<FinishMovingStatus> {
    const res = await this.client.rest.get<ApiResponse<FinishMovingStatus>>(
      '/v1/account/password/first-change/finish'
    );
    return res.data;
  }

  /**
   * Finish moving, first step, signed in to the account after its first password change: what
   * the old wallet still holds that needs its key, every item checked (to the new wallet; Base
   * USDC to the payout wallet the API names, else the new wallet; no handover), each with a `text`
   * in plain words. Show every item, then pass the answer and the old password to
   * {@link confirmFinishMoving}: nothing is signed here. Resolves to null when nothing needs the
   * old key. A round being sent answers 242 (`finish-running`).
   */
  async prepareFinishMoving(): Promise<FinishMovingPrepared | null> {
    const { walletAddress } = await this.signedInAccount();
    const res = await this.client.rest.post<
      ApiResponse<{
        finishId: string | null;
        oldWallet: string;
        toSign: FirstChangeSignItem[];
        payoutWallet?: string | null;
      }>
    >('/v1/account/password/first-change/finish/prepare', {});
    const { finishId, oldWallet, toSign } = res.data;
    if (!finishId || !toSign?.length) return null;
    const payoutWallet = res.data.payoutWallet ?? null;
    const jobs = checkFirstChangeItems(toSign, oldWallet, this.permitNetwork, {
      mode: 'finish',
      newWallet: walletAddress,
      confirm: null,
      payoutWallet
    });
    return {
      finishId,
      oldWallet,
      payoutWallet,
      items: jobs.map(({ id, text }) => ({ id, text })),
      toSign
    };
  }

  /**
   * Finish moving, second step, once the person has seen every item of `prepared`: the old
   * password makes the old wallet's key on this device, and its wallet must be `prepared.oldWallet`.
   * The items are checked again as at the first step, and the old wallet signs exactly those. A
   * round replaced meanwhile answers 246: prepare again.
   */
  async confirmFinishMoving({
    prepared,
    oldPassword
  }: FinishMovingConfirmParams): Promise<{ finishId: string; state: string }> {
    const { username, walletAddress } = await this.signedInAccount();
    const key = this.getWallet(username, oldPassword);
    if (key.address.toLowerCase() !== String(prepared.oldWallet).toLowerCase()) {
      throw new Error('Incorrect password. Please try again.');
    }
    const jobs = checkFirstChangeItems(prepared.toSign, key.address, this.permitNetwork, {
      mode: 'finish',
      newWallet: walletAddress,
      confirm: null,
      payoutWallet: prepared.payoutWallet
    });
    const started = await this.client.rest.post<ApiResponse<{ finishId: string; state: string }>>(
      '/v1/account/password/first-change/finish/start',
      { finishId: prepared.finishId, signatures: await signFirstChangeJobs(key, jobs) }
    );
    return started.data;
  }

  /**
   * The change started in this tab, with its progress ticket. A start whose answer was lost is
   * looked up first, by its proof ticket.
   */
  private async keptChange(): Promise<
    FirstChangeTickets & { progressTicket: string; newWallet: string }
  > {
    const { proofTicket, ...change } = this.readFirstChangeTickets();
    const { progressTicket, changeId, newWallet } = change;
    // A ticket is used only with the change it is bound to.
    if (progressTicket && changeId && newWallet) return { ...change, progressTicket, newWallet };
    if (!proofTicket || !newWallet) {
      throw new Error('No password change was started on this device.');
    }
    const started = await this.firstChangeReceipt(proofTicket, newWallet);
    const kept = {
      ...change,
      progressTicket: started.progressTicket,
      changeId: started.changeId,
      newWallet
    };
    this.writeFirstChangeTickets(kept);
    return kept;
  }

  /** The change a proof ticket started, read without a session: it must be for `newWallet`. */
  private async firstChangeReceipt(ticket: string, newWallet: string): Promise<FirstChangeStarted> {
    const started = await this.firstChangeTicketPost<FirstChangeStarted>(
      '/v1/account/password/first-change/receipt',
      { ticket }
    );
    return this.sameChange(started, { newWallet });
  }

  /**
   * An answer about the change kept in this tab must be about that change: its new wallet, and
   * its id once known. Another is refused, and the tickets are forgotten.
   */
  private sameChange<T extends { changeId?: string; newWallet?: string }>(
    answer: T,
    kept: Pick<FirstChangeTickets, 'changeId' | 'newWallet'>
  ): T {
    const wallet = answer?.newWallet;
    if (
      !kept.newWallet ||
      typeof wallet !== 'string' ||
      wallet.toLowerCase() !== kept.newWallet.toLowerCase() ||
      (kept.changeId !== undefined && answer.changeId !== kept.changeId)
    ) {
      this.writeFirstChangeTickets(null);
      throw new Error('The answer is about another password change than the one started here.');
    }
    return answer;
  }

  /** A first-change route a ticket authorizes. A ticket it no longer takes is forgotten. */
  private async firstChangeTicketPost<T>(path: string, body: Record<string, unknown>): Promise<T> {
    try {
      const res = await this.client.rest.postTicket<ApiResponse<T>>(path, body);
      return res.data;
    } catch (error) {
      if (ticketEnded(error)) this.writeFirstChangeTickets(null);
      throw error;
    }
  }

  /** This page's copy of the kept record, for a page without sessionStorage. */
  private firstChangeTickets: string | null = null;

  private readFirstChangeTickets(): FirstChangeTickets {
    let stored: string | null | undefined;
    try {
      stored = webStorage()?.getItem(FIRST_CHANGE_TICKETS_KEY);
    } catch {
      // Unreadable: this page's own copy.
    }
    return parseTickets(stored || this.firstChangeTickets);
  }

  private writeFirstChangeTickets(tickets: FirstChangeTickets | null): void {
    const kept = tickets ? JSON.stringify(tickets) : null;
    this.firstChangeTickets = kept;
    try {
      const storage = webStorage();
      if (kept) storage?.setItem(FIRST_CHANGE_TICKETS_KEY, kept);
      else storage?.removeItem(FIRST_CHANGE_TICKETS_KEY);
    } catch {
      // Storage refused (a private window): this page keeps its own copy.
    }
  }

  /**
   * Send a new password made with `kdf`. When the API answers that the account takes other numbers
   * (409, `details.reason` `'password-kdf'`), make it again with those and send it once more:
   * nothing was spent.
   */
  private async withNewPasswordKdf<T>(
    kdf: PasswordKdf,
    send: (kdf: PasswordKdf) => Promise<T>
  ): Promise<T> {
    try {
      return await send(kdf);
    } catch (error) {
      const details = error instanceof ApiError && error.status === 409 ? error.details : undefined;
      if (details?.reason !== 'password-kdf' || !details.kdf) throw error;
      return send(details.kdf as PasswordKdf);
    }
  }

  /** The signed-in account's username, wallet and old wallet address, read from the API when not loaded. */
  private async signedInAccount(): Promise<{
    username: string;
    walletAddress: string;
    oldWalletAddress: string | null;
  }> {
    const { username, walletAddress, oldWalletAddress } = this.currentAccount;
    if (username && walletAddress && oldWalletAddress !== undefined) {
      return { username, walletAddress, oldWalletAddress };
    }
    const me = await this.me();
    return {
      username: me.username,
      walletAddress: me.walletAddress,
      oldWalletAddress: me.oldWalletAddress ?? null
    };
  }

  /**
   * Withdrawals, deposits and token approvals need the wallet's own signature, which an account
   * that signs in with a stored password does not make on the device. Refuse them for it at once.
   */
  private async refuseWithoutWalletKey(): Promise<void> {
    const username = this.currentAccount.username;
    if (username && (await this.getLoginMethod(username)).method === 'password') {
      throw new ApiError(400, {
        status: 'error',
        message: 'Not available yet for this account.',
        errorCode: 0
      });
    }
  }

  /**
   * Login with a Google/Apple identity-provider ID token (Sign in with
   * Google / Sign in with Apple). The session is activated exactly like a
   * password login.
   *
   * Error handling (see `SSO_ERROR_CODES`): a 404 with errorCode 105 means no
   * account exists for this identity — offer signup and reuse the SAME
   * `idToken` with {@link ssoSignup}. A 409 with errorCode 186 means the
   * email belongs to an existing password account — the user should sign in
   * with their username and password.
   *
   * Note: SSO sessions are capability-restricted (no `withdraw()`, approvals,
   * email changes, or other operations requiring a user wallet signature).
   * A Google/Apple account has no wallet key of its own; it withdraws only to
   * a withdrawal address its owner registers, through the Sogni API.
   *
   * @example Login with a Google credential
   * ```typescript
   * await sogni.account.ssoLogin('google', credential);
   * ```
   *
   * @param provider - `'google'` or `'apple'`
   * @param idToken - the identity provider's ID token (Google `credential` /
   * Apple `id_token`)
   * @param rememberMe - Whether to establish a long-lived session. Default is
   * false. Only applicable for cookie-based authentication.
   * @param appSource - Optional client app/source label for login attribution.
   * Defaults to the SogniClient connection appSource when configured.
   */
  async ssoLogin(
    provider: SsoProvider,
    idToken: string,
    rememberMe = false,
    appSource?: string
  ): Promise<LoginData> {
    const resolvedAppSource = appSource?.trim() || this.client.appSource;
    const res = await this.client.rest.post<ApiResponse<LoginData>>('/v1/account/sso/login', {
      provider,
      idToken,
      ...(resolvedAppSource ? { appSource: resolvedAppSource } : {}),
      rememberMe
    });
    const auth = this.client.auth;
    if (auth instanceof TokenAuthManager) {
      await auth.authenticate({ refreshToken: res.data.refreshToken, token: res.data.token });
    } else if (auth instanceof CookieAuthManager) {
      // No password-derived wallet here: the session token names the account.
      auth._setSessionIdentity(decodeToken(res.data.token).walletAddress.toLowerCase());
      await auth.authenticate();
    }
    this.writeFirstChangeTickets(null);
    return res.data;
  }

  /**
   * Create a new account from a Google/Apple identity-provider ID token. The
   * account's email comes from the verified token (no email parameter, no
   * Turnstile); a username must still be chosen — validate it first with
   * {@link validateUsername}. Reuse the SAME `idToken` the preceding
   * {@link ssoLogin} attempt failed with (errorCode 105) — the token is only
   * consumed by a successful login/signup.
   *
   * @example Signup after a 105 login miss
   * ```typescript
   * await sogni.account.ssoSignup({ provider: 'google', idToken: credential, username: 'newuser' });
   * ```
   */
  async ssoSignup(params: SsoSignupParams, rememberMe = false): Promise<SsoSignupData> {
    const { provider, idToken, username, subscribe, referralCode, appSource } = params;
    const resolvedAppSource = appSource?.trim() || this.client.appSource;
    const res = await this.client.rest.post<ApiResponse<SsoSignupData>>('/v1/account/sso/signup', {
      appid: this.client.appId,
      provider,
      idToken,
      username,
      subscribe: subscribe ? 1 : 0,
      ...(resolvedAppSource ? { appSource: resolvedAppSource } : {}),
      referralCode,
      rememberMe
    });
    const auth = this.client.auth;
    if (auth instanceof TokenAuthManager) {
      await auth.authenticate({ refreshToken: res.data.refreshToken, token: res.data.token });
    } else if (auth instanceof CookieAuthManager) {
      // No password-derived wallet here: the session token names the account.
      auth._setSessionIdentity(decodeToken(res.data.token).walletAddress.toLowerCase());
      await auth.authenticate();
    }
    this.writeFirstChangeTickets(null);
    return res.data;
  }

  /**
   * Logout the user and close the WebSocket connection.
   *
   * @example Logout the user
   * ```typescript
   * await sogni.account.logout();
   * console.log('Logged out');
   * ```
   */
  async logout(): Promise<void> {
    const assertSession = captureRequestSession(this.client.auth);
    try {
      await this.client.rest.post('/v1/account/logout');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        this.writeFirstChangeTickets(null);
        this.client.logger.warn('Failed to logout, probably already logged out');
        return;
      } else {
        throw e;
      }
    }
    // Signed out: this tab forgets the tickets of a password change.
    this.writeFirstChangeTickets(null);
    assertSession();
    this.client.auth.clear();
  }

  /**
   * Refresh the balance of the current account.
   *
   * Usually, you don't need to call this method manually. Balance is updated automatically
   * through WebSocket events. But you can call this method to force a balance refresh. Note that
   * will also trigger updated event on the current account.
   *
   * @example Refresh user account balance
   * ```typescript
   * const balance = await sogni.account.refreshBalance();
   * console.log(balance);
   * ```
   */
  async refreshBalance(): Promise<Balances> {
    const balance = await this.accountBalance();
    this.currentAccount._update({ balance: balance });
    return balance;
  }

  /**
   * Get the account balance of the current account.
   * This method returns the account balance of the current user, including settled, credit, debit, and unclaimed earnings amounts.
   *
   * @example Get the account balance of the current user
   * ```typescript
   * const balance = await sogni.account.accountBalance();
   * console.log(balance);
   * ```
   */
  async accountBalance(): Promise<FullBalances> {
    const res = await this.client.rest.get<ApiResponse<FullBalances>>('/v4/account/balance');
    return res.data;
  }

  /**
   * Get the balance of the wallet address.
   *
   * This method is used to get the balance of the wallet address. It returns $SOGNI and ETH balance.
   *
   * @example Get the balance of the wallet address
   * ```typescript
   * const address = sogni.account.currentAccount.walletAddress;
   * const balance = await sogni.account.walletBalance(address);
   * console.log(balance);
   * // { token: '100.000000', ether: '0.000000' }
   * ```
   *
   * @param walletAddress
   * @param provider - blockchain provider, 'base' or 'etherlink' defaults to 'base'
   */
  async walletBalance(walletAddress: string, provider: 'base' | 'etherlink' = 'base') {
    const res = await this.client.rest.get<
      ApiResponse<{ sogni: string; spark: string; ether: string }>
    >('/v2/wallet/balance', {
      walletAddress,
      provider
    });
    return res.data;
  }

  private accountRead = 0;
  private appliedAccountRead = 0;

  /** @internal Order the existing concurrent account reads, including checkAuth. */
  _beginAccountRead(): number {
    return ++this.accountRead;
  }

  /** @internal Only a response for the active auth session reaches this point. */
  _applyAccountRead(read: number, data: MeData): void {
    if (read < this.appliedAccountRead) return;
    this.appliedAccountRead = read;
    this.client.auth._setRenderSession?.(data.referenceFidelity === true ? data.renderSession : undefined);
    this.currentAccount._setReferenceFidelity(data.walletAddress, data.referenceFidelity === true);
    this.currentAccount._update({
      username: data.username,
      email: data.currentEmail,
      walletAddress: data.walletAddress,
      // Session auth grade. Older API servers omit it — default to 'password'
      // (matches server-side semantics for legacy tokens) rather than leaving
      // the FE gating blind.
      auth: data.auth ?? 'password',
      // Older API servers omit it, and they have no account that changed its password.
      oldWalletAddress: data.oldWalletAddress ?? null,
      // Left undefined when an older API server omits it: the caller then falls back.
      passwordKind: data.passwordKind
    });
  }

  async me() {
    const read = this._beginAccountRead();
    const assertSession = captureRequestSession(this.client.auth);
    const res = await this.client.rest.get<ApiResponse<MeData>>('/v1/account/me');
    assertSession();
    if (this.client.auth instanceof CookieAuthManager) {
      this.client.auth._setSessionIdentity(res.data.walletAddress.toLowerCase());
    }
    this._applyAccountRead(read, res.data);
    return res.data;
  }

  /**
   * Validate the username before signup
   * @internal
   * @param username
   */
  async validateUsername(username: string) {
    try {
      return await this.client.rest.post<ApiResponse<undefined>>('/v1/account/username/validate', {
        username
      });
    } catch (e) {
      if (e instanceof ApiError) {
        // Username is already taken
        if (e.payload.errorCode === 108) {
          return e.payload;
        }
      }
      throw e;
    }
  }

  /**
   * Switch between fast and relaxed networks.
   * This will change default network used to process projects. After switching, client will receive
   * list of AI models available for on selected network.
   *
   * @example Switch to the fast network
   * ```typescript
   * await sogni.account.switchNetwork('fast');
   * console.log('Switched to the fast network, now lets wait until we get list of models');
   * await sogni.projects.waitForModels();
   * ```
   * @param network - Network type to switch to
   */
  async switchNetwork(network: SupernetType): Promise<SupernetType> {
    this.currentAccount._update({
      networkStatus: 'switching',
      network: null
    });
    const newNetwork = await this.client.socket.switchNetwork(network);
    this.currentAccount._update({
      networkStatus: 'connected',
      network: newNetwork
    });
    return newNetwork;
  }

  /**
   * Get the transaction history of the current account.
   *
   * @example Get the transaction history
   * ```typescript
   * const { entries, next } = await sogni.account.transactionHistory({
   *  status: 'completed',
   *  limit: 10,
   *  address: sogni.account.currentAccount.walletAddress
   * });
   * ```
   *
   * @param params - Transaction history query parameters
   * @returns Transaction history entries and next query parameters
   */
  async transactionHistory(
    params: TxHistoryParams
  ): Promise<{ entries: TxHistoryEntry[]; next: TxHistoryParams }> {
    const query: Record<string, string> = {
      status: params.status,
      address: params.address,
      limit: params.limit.toString()
    };
    if (params.offset) {
      query.offset = params.offset.toString();
    }
    if (params.provider) {
      query.provider = params.provider;
    }
    if (params.includePriorityAccounting === true) query.includePriorityAccounting = 'true';
    const res = await this.client.rest.get<ApiResponse<TxHistoryData>>(
      '/v1/transactions/list',
      query
    );

    return {
      entries: res.data.transactions.map(
        (tx): TxHistoryEntry => ({
          id: tx.id,
          address: tx.address,
          createTime: new Date(tx.createTime),
          updateTime: new Date(tx.updateTime),
          status: tx.status,
          role: tx.role,
          amount: tx.amount,
          tokenType: tx.tokenType,
          description: tx.description,
          source: tx.source,
          endTime: new Date(tx.endTime),
          type: tx.type,
          billingMode: tx.billingMode,
          paymentModel: tx.paymentModel,
          subscriptionTier: tx.subscriptionTier,
          subscriptionTrialing: tx.subscriptionTrialing,
          subscriptionThrottled: tx.subscriptionThrottled,
          ...(params.includePriorityAccounting === true && tx.priorityUsage
            ? { priorityUsage: tx.priorityUsage }
            : {})
        })
      ),
      next: {
        ...params,
        offset: res.data.next
      }
    };
  }

  /**
   * Get the rewards of the current account.
   * @internal
   */
  async rewards(query: RewardsQuery = {}): Promise<Reward[]> {
    const r = await this.client.rest.get<ApiResponse<{ rewards: RewardRaw[] }>>(
      '/v4/account/rewards',
      query
    );

    return r.data.rewards.map(
      (raw: RewardRaw): Reward => ({
        id: raw.id,
        type: raw.type,
        title: raw.title,
        description: raw.description,
        amount: raw.amount,
        tokenType: raw.tokenType,
        claimed: !!raw.claimed,
        canClaim: !!raw.canClaim,
        cantClaimReason: raw.cantClaimReason ?? null,
        lastClaim: new Date(raw.lastClaimTimestamp * 1000),
        provider: query.provider || 'base',
        nextClaim:
          raw.lastClaimTimestamp && raw.claimResetFrequencySec > -1
            ? new Date(raw.lastClaimTimestamp * 1000 + raw.claimResetFrequencySec * 1000)
            : null
      })
    );
  }

  /**
   * Claim rewards by reward IDs.
   * @internal
   * @param rewardIds
   * @param options - Options for claiming rewards
   * @param options.turnstileToken - Turnstile token for anti-bot protection
   * @param options.provider - Provider name for the rewards
   */
  async claimRewards(
    rewardIds: string[],
    { turnstileToken, provider }: ClaimOptions = {}
  ): Promise<void> {
    const payload: Record<string, any> = {
      claims: rewardIds,
      provider: provider || 'base'
    };
    if (turnstileToken) {
      payload.turnstileToken = turnstileToken;
    }
    await this.client.rest.post('/v3/account/reward/claim', payload);
  }

  /**
   * Withdraw funds from the current account to wallet.
   * @example withdraw to current wallet address
   * ```typescript
   * await sogni.account.withdraw('your-account-password', 100, 'etherlink');
   * ```
   *
   * @param password - account password
   * @param amount - amount of tokens to withdraw from account to wallet
   * @param provider - blockchain provider, 'base' or 'etherlink' defaults to 'base'
   * @param proof - optional step-up two-factor proof (`{ code }` or `{ challengeId, assertion }`)
   */
  async withdraw(
    password: string,
    amount: number | string,
    provider: string = 'base',
    proof?: TwoFactorProof
  ): Promise<void> {
    const weiAmount = parsePositiveTokenAmount(amount);
    const expected = this.permitProvider(provider);
    const wallet = this.getWallet(this.currentAccount.username!, password);
    const walletAddress = wallet.address;
    //const nonce = await this.getNonce(walletAddress);
    const payload = {
      walletAddress,
      amount: weiAmount,
      provider
    };
    if (walletAddress !== this.currentAccount.walletAddress) {
      await this.refuseWithoutWalletKey();
      throw new ApiError(400, {
        status: 'error',
        message: 'Incorrect password',
        errorCode: 0
      });
    }
    const permitR = await this.client.rest.post<{ data: Record<string, any> }>(
      '/v1/account/token/withdraw/permit',
      payload
    );
    const { domain, types, message } = permitR.data ?? {};
    const expectedDomain = WITHDRAW_DOMAINS[this.permitNetwork];
    this.checkPermit(
      'domain',
      !!domain &&
        Object.keys(domain).length === 4 &&
        domain.name === expectedDomain.name &&
        domain.version === expectedDomain.version &&
        permitInteger(domain.chainId) === expected.chainId &&
        typeof domain.verifyingContract === 'string' &&
        domain.verifyingContract.toLowerCase() === expectedDomain.verifyingContract.toLowerCase()
    );
    this.checkPermitTypes(types, 'WithdrawTokenV2', WITHDRAW_FIELDS);
    this.checkPermit(
      'message',
      !!message &&
        message.walletAddress === walletAddress &&
        message.amount === payload.amount &&
        message.provider === provider &&
        typeof message.nonce === 'string'
    );
    const signature = await wallet.signTypedData(domain, types, message);
    await this.client.rest.post('/v2/account/token/withdraw', {
      ...payload,
      signature,
      ...(proof ? { proof } : {})
    });
  }

  private checkPermit(field: string, matches: boolean): asserts matches {
    if (matches) return;
    this.client.logger.debug('Unexpected signing request field:', field);
    throw new ApiError(400, {
      status: 'error',
      message: 'Unexpected signing request; nothing was signed',
      errorCode: 0
    });
  }

  private permitProvider(provider: string) {
    // The API issues Etherlink permits for exactly 'etherlink' and Base permits for any other value.
    return PERMIT_NETWORKS[this.permitNetwork][provider === 'etherlink' ? 'etherlink' : 'base'];
  }

  private checkPermitTypes(types: any, name: string, fields: { name: string; type: string }[]) {
    this.checkPermit(
      'types',
      !!types &&
        Object.keys(types).length === 1 &&
        Array.isArray(types[name]) &&
        types[name].length === fields.length &&
        fields.every((field, index) => {
          const actual = types[name][index];
          return (
            !!actual &&
            Object.keys(actual).length === 2 &&
            actual.name === field.name &&
            actual.type === field.type
          );
        })
    );
  }

  /**
   * Deposit tokens from wallet to account
   * @example withdraw to current wallet address
   * ```typescript
   * await sogni.account.deposit('your-account-password', 100, 'base');
   * ```
   *
   * @param password - account password
   * @param amount - amount to transfer
   * @param provider - blockchain provider, 'base' or 'etherlink' defaults to 'base'
   */
  async deposit(
    password: string,
    amount: number | string,
    provider: string = 'base'
  ): Promise<void> {
    return this._deposit(password, amount, provider, 1);
  }

  private async _deposit(
    password: string,
    amount: number | string,
    provider: string = 'base',
    attemptCount: number = 1
  ): Promise<void> {
    const weiAmount = parsePositiveTokenAmount(amount);
    const wallet = this.getWallet(this.currentAccount.username!, password);
    if (wallet.address !== this.currentAccount.walletAddress) {
      await this.refuseWithoutWalletKey();
      throw new ApiError(400, {
        status: 'error',
        message: 'Incorrect password',
        errorCode: 0
      });
    }
    try {
      await this.client.rest.post('/v3/account/token/deposit', {
        walletAddress: wallet.address,
        amount: weiAmount,
        provider: provider
      });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.payload.errorCode === ErrorCode.INSUFFICIENT_ALLOWANCE) {
          // If this is the first attempt, we need to approve the token usage,
          // otherwise we can retry the deposit directly.
          if (attemptCount === 1) {
            await this.approveTokenUsage(password, 'account', provider);
          }
          if (attemptCount >= MAX_DEPOSIT_ATTEMPTS) {
            throw error;
          }
          await delay(10000); // Wait for the approval transaction to be processed
          await this._deposit(password, amount, provider, attemptCount + 1);
          return;
        }
        throw error;
      }
      throw error;
    }
  }

  /**
   * Approve SOGNI token usage for the specified spender.
   * @internal
   *
   * @param password - user account password
   * @param spender - Spender type, either 'account' for deposit or 'staker' for staking contract
   * @param provider - Provider name, defaults to 'base', can be 'base', 'etherlink', etc.
   */
  async approveTokenUsage(
    password: string,
    spender: 'account' | 'staker',
    provider: string = 'base'
  ): Promise<void> {
    const expected = this.permitProvider(provider);
    const wallet = this.getWallet(this.currentAccount.username!, password);
    if (wallet.address !== this.currentAccount.walletAddress) await this.refuseWithoutWalletKey();
    const permitR = await this.client.rest.post<{ data: Record<string, any> }>(
      '/v1/contract/token/approve/permit',
      {
        walletAddress: wallet.address,
        spender: spender,
        provider: provider
      }
    );
    const { domain, types, message } = permitR.data ?? {};
    this.checkPermit(
      'domain',
      !!domain &&
        permitInteger(domain.chainId) === expected.chainId &&
        (!expected.token ||
          (typeof domain.verifyingContract === 'string' &&
            domain.verifyingContract.toLowerCase() === expected.token.toLowerCase()))
    );
    this.checkPermitTypes(types, 'Permit', APPROVE_FIELDS);
    const deadline = permitInteger(message?.deadline);
    this.checkPermit(
      'message',
      !!message &&
        message.owner === wallet.address &&
        deadline !== undefined &&
        deadline <= Math.floor(Date.now() / 1000) + APPROVE_MAX_DEADLINE_SECONDS
    );
    // The spender is not pinned yet, so SDK releases are not tied to contract migrations.
    const signature = await wallet.signTypedData(domain, types, message);
    await this.client.rest.post('/v1/contract/token/approve', {
      walletAddress: wallet.address,
      spender: spender,
      provider: provider,
      deadline: message.deadline,
      approveSignature: signature
    });
  }

  // Subscription

  /**
   * Fetch the current user's subscription entitlement snapshot.
   *
   * Returns an object describing whether the account has an effective
   * subscription entitlement, the tier, period boundaries, usage, limits, and
   * enabled capabilities. When no subscription exists, `active` is `false` and
   * `status` is `'none'`.
   *
   * Also updates `currentAccount.subscription` so callers can read the
   * snapshot from the observable entity without re-fetching.
   *
   * @example
   * ```typescript
   * const snap = await sogni.account.getSubscriptionStatus();
   * if (snap.active) {
   *   console.log('Plan:', snap.tier, 'until', snap.currentPeriodEnd);
   * }
   * ```
   */
  async getSubscriptionStatus(): Promise<SubscriptionEntitlementSnapshot> {
    // Capture the socket write clock before the request goes out so a socket
    // push that lands mid-flight marks this response as stale.
    const socketWritesAtRequestStart = this.appliedSubscriptionSocketWrites;
    const res = await this.client.rest.get<ApiResponse<SubscriptionStatusResponseData>>(
      '/v1/subscriptions/status'
    );
    const subscription = res.data.subscription;
    const applied = this.applySubscriptionSnapshot(subscription, 'rest', {
      // The REST snapshot does not carry a version today; prefer version
      // comparison over the in-flight heuristic as soon as the API adds one.
      version: parseSubscriptionVersion(
        (subscription as SubscriptionEntitlementSnapshot & { version?: unknown }).version
      ),
      socketWritesAtRequestStart
    });
    if (!applied && this.currentAccount.subscription) {
      // A fresher socket push was applied while this request was in flight.
      // Return the fresher cached snapshot so callers stay consistent with
      // currentAccount.subscription.
      return this.currentAccount.subscription;
    }
    return this.currentAccount.subscription ?? subscription;
  }

  /**
   * Fetch the current user's usage for the active billing cycle.
   *
   * Returns the render/job counters for the subscriber's current billing cycle
   * (not a calendar month). While the entitlement is `'trialing'`, the response
   * also carries `trialEndsAt`, `trialCreditsLimit`, and `trialCreditsUsed` so
   * you can render "X of N trial credits used" messaging; those fields are
   * omitted for non-trial subscriptions.
   *
   * Note: these trial usage fields come from this endpoint, NOT from
   * {@link getSubscriptionStatus} — the entitlement snapshot never carries
   * trial usage.
   *
   * @example
   * ```typescript
   * const usage = await sogni.account.getSubscriptionUsage();
   * if (usage.trialCreditsLimit !== undefined) {
   *   console.log(`${usage.trialCreditsUsed} of ${usage.trialCreditsLimit} trial credits used`);
   * }
   * ```
   */
  async getSubscriptionUsage(): Promise<SubscriptionUsage> {
    const res =
      await this.client.rest.get<ApiResponse<SubscriptionUsageResponseData>>(
        '/v1/subscriptions/usage'
      );
    return res.data.usage;
  }

  /**
   * Check whether the current account is eligible to start a free trial.
   *
   * Returns `{ eligible, reasonCode }`. Use `eligible` as the decision and
   * treat `reasonCode` as an opaque display hint.
   *
   * @example
   * ```typescript
   * const { eligible, reasonCode } = await sogni.account.getTrialEligibility();
   * if (eligible) {
   *   const { url } = await sogni.account.createSubscriptionCheckout('unlimited', 'monthly', {
   *     startTrial: true
   *   });
   * }
   * ```
   */
  async getTrialEligibility(): Promise<TrialEligibility> {
    const res = await this.client.rest.get<ApiResponse<TrialEligibilityResponseData>>(
      '/v1/subscriptions/trial-eligibility'
    );
    return { eligible: res.data.eligible, reasonCode: res.data.reasonCode };
  }

  /**
   * Associate an opaque host-application identifier with the current account.
   * Requires an authenticated session.
   *
   * @param deviceId - Opaque host-application identifier.
   *
   * @example
   * ```typescript
   * await sogni.account.setDeviceId(myPersistentDeviceId);
   * ```
   */
  async setDeviceId(deviceId: string): Promise<void> {
    await this.client.rest.post('/v1/account/device-id', { deviceId });
  }

  /**
   * Fetch the list of available subscription plans.
   *
   * This is a public endpoint; no authentication is required.
   *
   * @example
   * ```typescript
   * const plans = await sogni.account.getSubscriptionPlans();
   * plans.forEach(p => console.log(p.displayName, p.priceUsd));
   * ```
   */
  async getSubscriptionPlans(): Promise<SubscriptionPlan[]> {
    const res =
      await this.client.rest.get<ApiResponse<SubscriptionPlansResponseData>>(
        '/v1/subscriptions/plans'
      );
    return res.data.plans;
  }

  /**
   * Create a Stripe checkout session to subscribe to a plan.
   *
   * Returns a `url` to which the user should be redirected to complete payment.
   * After a successful checkout Stripe will redirect back to your configured
   * return URL and the subscription entitlement will become active.
   *
   * Trial granting is server-authoritative. `options.startTrial` is a deprecated
   * compatibility field and cannot override the server's eligibility decision.
   * Prefer omitting it.
   * Host applications may pass `options.deviceId` when their integration
   * requires the corresponding server-side context.
   *
   * @param planId - The plan identifier from {@link getSubscriptionPlans}
   * @param term   - Billing cadence: `'monthly'` or `'annual'`
   * @param options - Optional checkout metadata, redirect target, and trial controls.
   *
   * @example
   * ```typescript
   * const { url } = await sogni.account.createSubscriptionCheckout('unlimited', 'monthly');
   * window.location.href = url;
   * ```
   */
  async createSubscriptionCheckout(
    planId: SubscriptionPlanId,
    term: SubscriptionTerm,
    options: CreateSubscriptionCheckoutOptions = {}
  ): Promise<SubscriptionCheckoutResult> {
    const res = await this.client.rest.post<ApiResponse<SubscriptionCheckoutResult>>(
      '/v1/iap/stripe/subscribe',
      {
        planId,
        term,
        redirectType: options.redirectType ?? 'web',
        ...(options.appSource ? { appSource: options.appSource } : {}),
        ...(options.startTrial !== undefined ? { startTrial: options.startTrial } : {}),
        ...(options.deviceId !== undefined ? { deviceId: options.deviceId } : {})
      }
    );
    return res.data;
  }

  /**
   * Create a Stripe customer portal session for managing an existing subscription.
   *
   * Returns a `url` to which the user should be redirected. The portal lets
   * them update payment methods, cancel, or view invoices.
   *
   * @example
   * ```typescript
   * const { url } = await sogni.account.createSubscriptionPortalSession();
   * window.location.href = url;
   * ```
   */
  async createSubscriptionPortalSession(): Promise<SubscriptionPortalSession> {
    const res = await this.client.rest.post<ApiResponse<SubscriptionPortalSession>>(
      '/v1/subscriptions/stripe/portal',
      {}
    );
    return res.data;
  }

  /**
   * Refresh the cached subscription entitlement on `currentAccount`.
   *
   * Convenience wrapper around {@link getSubscriptionStatus} that makes the
   * intent ("I want to pull fresh entitlement data into the observable
   * account entity") explicit at the call site.
   *
   * @example
   * ```typescript
   * await sogni.account.refreshSubscription();
   * console.log(sogni.account.currentAccount.isUnlimited);
   * ```
   */
  async refreshSubscription(): Promise<SubscriptionEntitlementSnapshot> {
    return this.getSubscriptionStatus();
  }
}

export default AccountApi;
