/** Details of a 6-digit sign-in code the API emailed to the account. */
export interface EmailedSignInCode {
  /** 'email' when the code to enter was emailed. */
  twoFactorMethod?: 'email';
  /** Where the code went, masked as the API sends it (for example `j***@g***.com`). */
  emailCodeSentTo?: string;
  /** False when no new email went out: the latest code still works. */
  emailCodeSent?: boolean;
}

/**
 * Sign-in needs a second step before a session can begin: an authenticator, backup code or passkey on
 * an account with two-factor, or, when `twoFactorMethod` is 'email', the 6-digit code the API emailed
 * to the account. Either way, finish with `account.verifyTwoFactorLogin(error, code)`.
 */
export default class TwoFactorRequiredError extends Error {
  readonly name = 'TwoFactorRequiredError';
  readonly twoFactorMethod?: 'email';
  readonly emailCodeSentTo?: string;
  readonly emailCodeSent?: boolean;

  constructor(
    public readonly tempToken: string,
    /**
     * The wallet the sign-in signed for. Undefined after a sign-in with a stored password: the
     * session's token names the account.
     */
    public readonly walletAddress: string | undefined,
    public readonly username: string,
    emailed: EmailedSignInCode = {}
  ) {
    const email = emailed.twoFactorMethod === 'email';
    const sentTo =
      email &&
      typeof emailed.emailCodeSentTo === 'string' &&
      /^[^\s<>]{1,254}$/.test(emailed.emailCodeSentTo)
        ? emailed.emailCodeSentTo
        : undefined;
    super(
      email
        ? `Enter the 6-digit code we emailed ${sentTo ? `to ${sentTo} ` : 'you '}to finish signing in.`
        : 'Enter your authenticator code or a backup code to finish signing in.'
    );
    if (email) {
      this.twoFactorMethod = 'email';
      if (sentTo) this.emailCodeSentTo = sentTo;
      if (typeof emailed.emailCodeSent === 'boolean') this.emailCodeSent = emailed.emailCodeSent;
    }
  }
}
