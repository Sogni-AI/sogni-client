import type { AuthManager } from './AuthManager/index.js';

const ACCOUNT_CHANGED_MESSAGE = 'The account changed. Submit this request again.';
const CLIENT_CLOSED_MESSAGE = 'This Sogni client was closed before the request finished.';

/**
 * A request outlived the sign-in session that started it. `reason` says why:
 * the account signed out or changed, or the client itself was disposed. A
 * disposed client never reports an account change that did not happen, and
 * background work can recognise a result that no longer has an owner.
 */
export class RequestSessionError extends Error {
  readonly reason: 'accountChanged' | 'clientClosed';

  constructor(message: string, reason: RequestSessionError['reason']) {
    super(message);
    this.name = 'RequestSessionError';
    this.reason = reason;
  }
}

// Upload fallbacks must distinguish a refusal from a session that ended after acceptance.
const refused = new WeakSet<RequestSessionError>();
export function accountRefusal() {
  const error = new RequestSessionError(ACCOUNT_CHANGED_MESSAGE, 'accountChanged');
  refused.add(error);
  return error;
}
export const isAccountRefusal = (error: unknown) =>
  error instanceof RequestSessionError && refused.has(error);

/** Keeps asynchronous request preparation attached to its initiating sign-in session. */
export function captureRequestSession(
  auth: AuthManager | undefined,
  message = ACCOUNT_CHANGED_MESSAGE
): () => void {
  const session = auth?.sessionVersion;
  return () => {
    if (auth?.sessionVersion === session) return;
    if (auth?.closed) throw new RequestSessionError(CLIENT_CLOSED_MESSAGE, 'clientClosed');
    throw new RequestSessionError(message, 'accountChanged');
  };
}
