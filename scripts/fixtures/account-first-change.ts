import { ApiError, PASSWORD_ERROR_CODES } from '@sogni-ai/sogni-client';
import type {
  FinishMovingConfirmParams,
  FinishMovingPrepared,
  FinishMovingStatus,
  FirstChangePrepared,
  FirstChangePreview,
  FirstChangeProgress,
  FirstChangeSignKind,
  FirstChangeStarted,
  LeakCheck,
  PasswordKdf,
  SogniClient
} from '@sogni-ai/sogni-client';

// The whole first password change, as a page runs it.
export async function firstChange(
  sogni: SogniClient,
  oldPassword: string,
  newPassword: string,
  emailCode: string
): Promise<void> {
  const preview: FirstChangePreview = await sogni.account.getFirstChangePreview();
  if (!preview.allowed || !preview.newPasswordKdf) return;
  const kdf: PasswordKdf = preview.newPasswordKdf;
  const { username, walletAddress } = sogni.account.currentAccount;
  const { leakCheck } = await sogni.account.checkNewPassword(
    username ?? '',
    newPassword,
    walletAddress
  );
  const { ticket, expiresAt } = await sogni.account.proveFirstChange({ oldPassword, emailCode });
  const prepared: FirstChangePrepared = await sogni.account.prepareFirstChange(ticket);
  const kinds: FirstChangeSignKind[] = prepared.toSign.map((item) => item.kind);
  const usdcTo: string | null = prepared.confirm.usdcTo;
  const started: FirstChangeStarted & { leakCheck: LeakCheck } =
    await sogni.account.startFirstChange({
      ticket,
      prepared,
      oldPassword,
      newPassword,
      newPasswordKdf: kdf
    });
  void [leakCheck, expiresAt, kinds, usdcTo, started.progressTicket];
  const progress: FirstChangeProgress = await sogni.account.getFirstChangeProgress();
  try {
    if (progress.canSignIn) await sogni.account.finishFirstChange(true);
  } catch (error) {
    if (
      !(error instanceof ApiError) ||
      error.payload.errorCode !== PASSWORD_ERROR_CODES.PASSWORD_CHANGE_NOT_DONE
    ) {
      throw error;
    }
  }
}

// The item a refusal is about, such as the licence or USDC that cannot be moved now.
export function refusedItems(preview: FirstChangePreview): string[] {
  return preview.refusals.flatMap(({ reason, id }) => (id ? [`${reason}: ${id}`] : []));
}

export function startWithoutNumbers(sogni: SogniClient, prepared: FirstChangePrepared) {
  // @ts-expect-error The new password's numbers come from the preview.
  return sogni.account.startFirstChange({
    ticket: 't',
    prepared,
    oldPassword: 'a',
    newPassword: 'b'
  });
}

// Signing again while the change runs (also after a reload), and finish moving after it: its
// checked items are shown first, then the old password signs them.
export async function signAgainAndFinish(sogni: SogniClient, oldPassword: string): Promise<void> {
  const progress = await sogni.account.getFirstChangeProgress();
  const left: string[] = progress.left;
  if (progress.resign) {
    await sogni.account.resignFirstChange({ oldPassword, round: progress.resign });
  }
  const status: FinishMovingStatus = await sogni.account.getFinishMoving();
  const prepared: FinishMovingPrepared | null = await sogni.account.prepareFinishMoving();
  if (!prepared) return;
  const shown: string[] = prepared.items.map((item) => `${item.id}: ${item.text}`);
  const payoutWallet: string | null = prepared.payoutWallet;
  const params: FinishMovingConfirmParams = { prepared, oldPassword };
  const moved: { finishId: string; state: string } =
    await sogni.account.confirmFinishMoving(params);
  void [left, status.oldWallet, shown, payoutWallet, moved.state];
}

export function resignWithPrepared(
  sogni: SogniClient,
  prepared: FirstChangePrepared,
  round: { id: string; items: FirstChangePrepared['toSign'] }
) {
  // @ts-expect-error A round is checked against what this tab kept at the start, not a `prepared`.
  return sogni.account.resignFirstChange({ oldPassword: 'a', prepared, round });
}
