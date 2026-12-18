import { TokenType } from '../types/token.js';
import type { BillingMode } from '../Projects/types/index.js';
import type { TwoFactorProof } from './index.js';
import type { PasswordKdf } from './password.js';

export type TransactionPaymentModel =
  | 'subscription'
  | 'paid_spark'
  | 'free_spark'
  | 'sogni'
  | string;

export interface Nonce {
  nonce: string;
}

export interface AccountCreateParams {
  username: string;
  email: string;
  password: string;
  subscribe: boolean;
  turnstileToken: string;
  referralCode?: string;
  /**
   * Optional client app/source label for signup attribution. Defaults to the
   * SogniClient connection appSource when configured.
   */
  appSource?: string;
}

/** Identity provider for Sign in with Google / Sign in with Apple. */
export type SsoProvider = 'google' | 'apple';

/**
 * How a session or account authenticates. `password` sessions have full
 * capabilities; `sso-*` sessions are capability-restricted (no `withdraw()`,
 * approvals, email changes, or other operations requiring a user wallet
 * signature). A Google/Apple account has no wallet key of its own; it
 * withdraws only to a withdrawal address its owner registers, through the
 * Sogni API.
 */
export type AuthMethod = 'password' | 'sso-google' | 'sso-apple';

export interface SsoSignupParams {
  provider: SsoProvider;
  /** The identity provider's ID token (Google `credential` / Apple `id_token`). */
  idToken: string;
  /** Sogni username to create, 4-20 characters. Validate with {@link AccountApi.validateUsername} first. */
  username: string;
  subscribe?: boolean;
  referralCode?: string;
  /**
   * Optional client app/source label for signup attribution. Defaults to the
   * SogniClient connection appSource when configured.
   */
  appSource?: string;
}

export interface SsoSignupData {
  token: string;
  refreshToken: string;
  username: string;
}

/**
 * API `errorCode` values the SSO flows return. See the FE integration guide
 * for the full decision table (notably: 105 at `/sso/login` → offer signup
 * reusing the SAME id token; 186 → the email belongs to an existing password
 * account, route the user to password login).
 */
export const SSO_ERROR_CODES = {
  /** Signup: identity already registered (use ssoLogin). */
  ACCOUNT_ALREADY_EXISTS: 104,
  /** Login: no account for this identity — offer signup with the same id token. */
  ACCOUNT_DOESNT_EXIST: 105,
  /** Signup: email in use. */
  EMAIL_ALREADY_EXISTS: 141,
  /** Operation not available to SSO-authenticated sessions. */
  SSO_RESTRICTED: 184,
  /** The identity provider token was rejected — restart provider sign-in. */
  INVALID_IDP_TOKEN: 185,
  /** Email belongs to an existing password account — sign in with the username and password. */
  SSO_LINK_REQUIRED: 186,
  /** Password login named a username owned by an SSO-native account — use `details.provider` sign-in. */
  SSO_LOGIN_REQUIRED: 189,
  /** Password signup used an email owned by an SSO account (`details.provider`). */
  EMAIL_REGISTERED_VIA_SSO: 190
} as const;

export type SsoErrorCode = (typeof SSO_ERROR_CODES)[keyof typeof SSO_ERROR_CODES];

/**
 * API `errorCode` values of accounts that change their password: sign-in with a stored password,
 * and the first password change of an older account. They arrive as an `ApiError`.
 */
export const PASSWORD_ERROR_CODES = {
  /**
   * HTTP 400: a wallet signature named an account that now signs in with its new password.
   * `login()` routes such accounts by itself; other clients must be updated.
   */
  PASSWORD_SIGN_IN_REQUIRED: 240,
  /**
   * HTTP 503: the account is being moved to its new password. Try again in a few minutes; this
   * is not a sign-out.
   */
  ACCOUNT_BEING_MOVED: 241,
  /** HTTP 409: the first password change was refused; `details.reason` says why. */
  PASSWORD_CHANGE_REFUSED: 242,
  /** HTTP 503: the first password change is not available right now. Try again later. */
  PASSWORD_CHANGE_UNAVAILABLE: 243,
  /** HTTP 403: a ticket of the first password change is no longer valid. Confirm again. */
  PASSWORD_CHANGE_TICKET_INVALID: 244,
  /** HTTP 400: a signature made for the first password change was not accepted. */
  PASSWORD_CHANGE_SIGNATURE_INVALID: 245,
  /** HTTP 409: what was prepared for the first password change changed. Prepare and sign again. */
  PASSWORD_CHANGE_STALE: 246,
  /** HTTP 409: the first password change is still running. Keep reading its progress. */
  PASSWORD_CHANGE_NOT_DONE: 247
} as const;

export type PasswordErrorCode = (typeof PASSWORD_ERROR_CODES)[keyof typeof PASSWORD_ERROR_CODES];

/**
 * How a username signs in (`sogni.account.getLoginMethod()`): with the stored password of an
 * account that made its first password change, made into a one-way value with `kdf`; or with the
 * wallet signature every other account signs in with.
 */
export type LoginMethod = { method: 'password'; kdf: PasswordKdf } | { method: 'signature' };

/**
 * The owner's password as proof, for a request that asks for it besides the session
 * (`sogni.account.passwordCredential()`): a wallet signature over a fresh sign-in nonce, or the
 * one-way value of a stored password. Spread it into the request body.
 */
export type PasswordCredential =
  | { signature: string }
  | { passwordProof: string; passwordTriesCode?: string };

export interface PasswordCredentialOptions {
  /**
   * The code emailed after too many wrong passwords, asked for by an `ApiError` with
   * `payload.errorCode` 214 and `details.reason` `'password-tries'`. Sent only for an account that
   * signs in with a stored password.
   */
  passwordTriesCode?: string;
}

/** `sogni.account.changePassword()` */
export interface ChangePasswordParams {
  currentPassword: string;
  newPassword: string;
  /**
   * A current second factor, when the account has two-factor authentication on: a code, or a
   * passkey's answer to `getTwoFactorPasskeyOptions()`.
   */
  proof?: string | TwoFactorProof;
  /**
   * The code emailed after too many wrong passwords, asked for by an `ApiError` with
   * `payload.errorCode` 214 and `details.reason` `'password-tries'`.
   */
  emailCode?: string;
}

/** What a right reset code answers (`sogni.account.checkPasswordReset()`). */
export interface PasswordResetCheck {
  /** The account's username: a reset can name the account by its email address. */
  username: string;
  /** The numbers the new password is made with. */
  kdf: PasswordKdf;
  /** The second factors the reset asks for: one of them is needed when either is true. */
  twoFactor: { authenticator: boolean; passkeys: boolean };
  /**
   * The wallet address the account had before its first password change, or `null` when it has
   * not made one (also from older API servers, which do not send it). Pass it to
   * `checkNewPassword()`: the new password must not lead back to it.
   */
  oldWalletAddress: string | null;
}

/** `sogni.account.resetPassword()` */
export interface ResetPasswordParams {
  /** The username, or the account's email address, as given to `forgotPassword()`. */
  identifier: string;
  /** The code from the email. Spaces and dashes are fine. */
  code: string;
  newPassword: string;
  /**
   * A current second factor, when `checkPasswordReset()` says the account has one: a code, or a
   * passkey's answer to `getPasswordResetPasskeyOptions()`.
   */
  proof?: string | TwoFactorProof;
}

export interface AccountCreateData {
  token: string;
  refreshToken: string;
}

export interface LoginData {
  token: string;
  refreshToken: string;
  username: string;
}

/** Optional settings for `sogni.account.login()`. */
export interface LoginOptions {
  /**
   * Restore the account, then sign in, when the account was deleted. Set it
   * after the person confirms they want the account back, usually in answer to
   * an `ACCOUNT_RESTORABLE_ERROR_CODE` error from an earlier `login()` call.
   * It changes nothing for an account that has not been deleted.
   */
  restoreDeletedAccount?: boolean;
  /**
   * The code emailed after too many wrong passwords, for an account that signs in with a stored
   * password. `login()` asks for it by throwing an `ApiError` with `payload.errorCode` 214 and
   * `details.reason` `'password-tries'`; repeat the sign-in with the code. Spaces and dashes are
   * fine. Not sent for other accounts.
   */
  emailCode?: string;
}

export interface MeData {
  referenceFidelity?: true;
  renderSession?: string;
  currentEmail: string;
  discord2FA: boolean;
  discordLinked: boolean;
  discordServerMember: boolean;
  discordUsername: string;
  emailVerified: boolean;
  requestedUpdatedEmail: string;
  username: string;
  walletAddress: string;
  /**
   * How THIS session authenticated. Capability gates key off the session, so
   * UI must be gated on this value: when it starts with `sso-`, hide
   * `withdraw()`, approvals, email editing, and any operation requiring a user
   * wallet signature. A Google/Apple account has no wallet key of its own; it
   * withdraws only to a withdrawal address its owner registers, through the
   * Sogni API. Absent on older API servers — treat as `password`.
   */
  auth?: AuthMethod;
  /**
   * The wallet address the account had before its first password change, or `null` when it has
   * not made one. Absent on older API servers.
   */
  oldWalletAddress?: string | null;
  /**
   * How the account's password works: `'stored'` when the server keeps and checks it (no password
   * makes the wallet's key on the device), `'wallet'` when it makes the wallet's key on the device,
   * `null` for a Google or Apple account, which has none. Absent on older API servers.
   */
  passwordKind?: 'stored' | 'wallet' | null;
}

export interface BalanceData {
  settled: string;
  credit: string;
  debit: string;
  net: string;
  /**
   * Unclaimed worker earnings amount
   * @experimental Socket messages do not provide this field yet, so it may not be available in all cases.
   */
  relaxedUnclaimed?: string;
  /**
   * Unclaimed worker earnings amount
   * @experimental Socket messages do not provide this field yet, so it may not be available in all cases.
   */
  fastUnclaimed?: string;
}

export interface SparkBalanceData extends BalanceData {
  premiumCredit: string;
}

export interface Balances {
  sogni: BalanceData;
  spark: SparkBalanceData;
}

export interface FullBalances {
  sogni: Required<BalanceData>;
  spark: Required<SparkBalanceData>;
}

export interface TxHistoryParams {
  status: 'completed';
  address: string;
  limit: number;
  provider?: string;
  offset?: number;
  /** Include saved Priority labels on plan usage entries. */
  includePriorityAccounting?: boolean;
}

export interface PriorityUsageSummary {
  outputCount: number;
  rate: 1.5;
  coverage: 'complete' | 'partial';
}

export interface TxHistoryData {
  transactions: TxRaw[];
  next: number;
}

export interface TxRaw {
  priorityUsage?: PriorityUsageSummary;
  _id: string;
  id: string;
  SID: number;
  address: string;
  createTime: number;
  updateTime: number;
  status: 'completed';
  role: 'artist' | 'worker';
  clientSID: number;
  addressSID: number;
  amount: number;
  description: string;
  source: 'project' | string;
  sourceSID: string;
  endTime: number;
  type: 'debit' | string;
  tokenType: TokenType;
  billingMode?: BillingMode;
  paymentModel?: TransactionPaymentModel;
  subscriptionTier?: string | null;
  subscriptionTrialing?: boolean;
  subscriptionThrottled?: boolean;
}

export interface TxHistoryEntry {
  priorityUsage?: PriorityUsageSummary;
  id: string;
  address: string;
  createTime: Date;
  updateTime: Date;
  status: 'completed';
  role: 'artist' | 'worker';
  amount: number;
  tokenType: TokenType;
  description: string;
  source: 'project' | string;
  endTime: Date;
  type: 'debit' | string;
  billingMode?: BillingMode;
  paymentModel?: TransactionPaymentModel;
  subscriptionTier?: string | null;
  subscriptionTrialing?: boolean;
  subscriptionThrottled?: boolean;
}

export type RewardType = 'instant' | 'conditioned';

/**
 * Why a reward cannot be claimed right now.
 *
 * - `already_claimed` — claimed for the current period; try again next period.
 * - `requires_verification` — the account is not yet verified for this reward.
 * - `over_free_cap` — the account is not eligible for more free Spark
 *   right now.
 *
 * Treat any non-null value as "not claimable" and render `reward.description`
 * or your own copy for the specific value you recognise: new values may be
 * added, and an unrecognised one must not present as claimable.
 */
export type RewardCantClaimReason = 'already_claimed' | 'requires_verification' | 'over_free_cap';

export interface RewardRaw {
  id: string;
  type: RewardType;
  title: string;
  description: string;
  amount: string;
  tokenType: TokenType;
  claimed: number;
  canClaim: number;
  cantClaimReason?: RewardCantClaimReason | null;
  lastClaimTimestamp: number;
  claimResetFrequencySec: number;
}

export interface RewardsQuery {
  provider?: string;
}

export interface Reward {
  id: string;
  type: RewardType;
  title: string;
  description: string;
  amount: string;
  tokenType: TokenType;
  claimed: boolean;
  canClaim: boolean;
  cantClaimReason?: RewardCantClaimReason | null;
  lastClaim: Date;
  nextClaim: Date | null;
  provider?: string;
}

export interface ClaimOptions {
  turnstileToken?: string;
  provider?: string;
}
