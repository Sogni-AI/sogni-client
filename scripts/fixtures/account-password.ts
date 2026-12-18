import {
  ApiError,
  PASSWORD_ERROR_CODES,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PasswordRuleError,
  TwoFactorRequiredError,
  checkLeakedPassword,
  makePasswordProof,
  newPasswordProblems
} from '@sogni-ai/sogni-client';
import type {
  ChangePasswordParams,
  LeakCheck,
  LoginMethod,
  PasswordCredential,
  PasswordErrorCode,
  PasswordKdf,
  PasswordResetCheck,
  PasswordRule,
  ResetPasswordParams,
  SogniClient
} from '@sogni-ai/sogni-client';

// Sign in, and repeat with the emailed code when too many wrong passwords stopped the account.
export async function signIn(
  sogni: SogniClient,
  username: string,
  password: string,
  askCode: () => Promise<string>
): Promise<void> {
  try {
    await sogni.account.login(username, password);
  } catch (error) {
    if (error instanceof TwoFactorRequiredError) {
      const wallet: string | undefined = error.walletAddress;
      void wallet;
      return;
    }
    if (
      error instanceof ApiError &&
      error.payload.errorCode === 214 &&
      error.details?.reason === 'password-tries'
    ) {
      await sogni.account.login(username, password, false, undefined, {
        emailCode: await askCode()
      });
      return;
    }
    if (
      error instanceof ApiError &&
      error.payload.errorCode === PASSWORD_ERROR_CODES.ACCOUNT_BEING_MOVED
    ) {
      return;
    }
    throw error;
  }
}

export async function changeThenReset(
  sogni: SogniClient,
  change: ChangePasswordParams,
  reset: ResetPasswordParams
): Promise<boolean> {
  try {
    const old: string | null | undefined = sogni.account.currentAccount.oldWalletAddress;
    const kind: 'stored' | 'wallet' | null | undefined = sogni.account.currentAccount.passwordKind;
    void [old, kind];
    const { otherSessionsEnded } = await sogni.account.changePassword(change);
    await sogni.account.forgotPassword(reset.identifier);
    const check: PasswordResetCheck = await sogni.account.checkPasswordReset(
      reset.identifier,
      reset.code
    );
    const factor = check.twoFactor.authenticator || check.twoFactor.passkeys;
    const oldWallet: string | null = check.oldWalletAddress;
    await sogni.account.checkNewPassword(check.username, reset.newPassword, oldWallet);
    const { sessionsEnded } = await sogni.account.resetPassword({
      ...reset,
      proof: factor ? '123456' : undefined
    });
    return otherSessionsEnded && sessionsEnded;
  } catch (error) {
    if (error instanceof PasswordRuleError) {
      const rule: PasswordRule = error.rule;
      void rule;
    }
    return false;
  }
}

export async function proveOwner(
  sogni: SogniClient,
  username: string,
  password: string
): Promise<string> {
  const method: LoginMethod = await sogni.account.getLoginMethod(username);
  const kdf: PasswordKdf | undefined = method.method === 'password' ? method.kdf : undefined;
  const proof = kdf ? await makePasswordProof(password, kdf) : '';
  const options = { passwordTriesCode: 'ABCDE-FGHIJ' };
  const credential: PasswordCredential = await sogni.account.passwordCredential(
    username,
    password,
    options
  );
  await sogni.account.setupTwoFactor(username, password, undefined, options);
  await sogni.account.disableTwoFactor(username, password, '123456', options);
  const leaked: 'leaked' | LeakCheck = await checkLeakedPassword(password);
  const problems: ('length' | 'username')[] = newPasswordProblems(password, username);
  const passed: { required: boolean } = await sogni.account.loginHumanCheck(
    username,
    password,
    'token'
  );
  void [credential, leaked, problems, passed];
  return proof;
}

const moved: 241 = PASSWORD_ERROR_CODES.ACCOUNT_BEING_MOVED;
const code: PasswordErrorCode = PASSWORD_ERROR_CODES.PASSWORD_SIGN_IN_REQUIRED;
const lengths: number[] = [PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH];
// @ts-expect-error A sign-in with a stored password knows no wallet.
const always: string = (null as unknown as TwoFactorRequiredError).walletAddress;
// @ts-expect-error A rule is one of the four names.
const notARule: PasswordRule = 'strength';
void [moved, code, lengths, always, notARule];
