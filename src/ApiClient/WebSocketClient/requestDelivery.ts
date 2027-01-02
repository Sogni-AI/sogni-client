import type { IWebSocketClient } from './types.js';
import type { SocketMessageMap } from './messages.js';
import type { SocketEventMap } from './events.js';
import type { Logger } from '../../lib/DefaultLogger.js';
import getUUID from '../../lib/getUUID.js';
import { isBrowserCookie } from '../../lib/AuthManager/CookieAuthManager.js';

/** Shared by direct socket sends and requests forwarded by another browser tab. */
export const SEND_READY_TIMEOUT_MS = 30_000;

// Give the socket's readiness failure time to reach the requesting tab. An ACK
// timeout is ambiguous: the socket may already have sent the request.
export const REQUEST_ACK_TIMEOUT_MS = SEND_READY_TIMEOUT_MS + 5_000;

// Local to the SDK. A forwarding tab learns the actual writer's connection
// from its ACK. An expired forward identifies the primary that could have
// written it. Older peers have no receipt.
export const submissionConnections = new WeakMap<object, string | { recipientId: string }>();

// A signal controls the local write; it is never serialized in a project.
export const submissionSignals = new WeakMap<object, AbortSignal>();

// A caller that only needs cancellation can use the ordinary socket write when
// this tab owns it. A secondary needs sender-owned admission after forwarding.
export const cancellableRequests = new WeakMap<object, AbortSignal>();

// The same jobRequest is written on retry. Keep that distinction off the
// server wire, including when a browser tab asks its primary to do the write.
export const recoveryRequests = new WeakSet<object>();

// Keep recovery controls private to the SDK transport and ProjectsApi.
export const admissionTransports = new WeakMap<
  object,
  {
    readonly _admissionConnection: string | undefined;
    readonly _admissionPrimaryId?: string | null;
    _renewAdmissionConnection(connection: string): void;
  }
>();

export class MessageDeliveryUncertainError extends Error {
  readonly recipientId?: string;
  constructor(recipientId?: string) {
    // Keeps the message of the plain Error it replaces: consumers match on it.
    super('Message delivery timeout');
    this.name = 'MessageDeliveryUncertainError';
    if (recipientId) this.recipientId = recipientId;
  }
}

// Only readiness metadata crosses the shared transport before the submitting
// client owns the final authenticated write. Direct SDK clients do the same.
export async function sendPreparedProject(
  transport: IWebSocketClient,
  logger: Logger,
  request: SocketMessageMap['jobRequest'],
  signal: AbortSignal,
  assertSession: () => void,
  primaryId?: () => string | undefined
) {
  signal.throwIfAborted();
  const attempt = getUUID();
  const jobID = request.jobID;
  let removeReady = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let rejectReady: (reason: unknown) => void = () => {};
  const offSession = isBrowserCookie(transport.auth)
    ? transport.auth._watchSession((error) => rejectReady(error))
    : undefined;
  const abort = () => {
    rejectReady(signal.reason);
    try {
      assertSession();
    } catch {
      return;
    }
    void transport
      .send('jobError', {
        jobID,
        error: 'artistCanceled',
        error_message: 'artistCanceled',
        isFromWorker: false
      })
      .catch((error) => logger.debug('Project cancellation could not reach its socket', error));
  };
  try {
    const ready = new Promise<SocketEventMap['projectSubmissionReady']>((resolve, reject) => {
      rejectReady = reject;
      timer = setTimeout(
        () => reject(new Error('Project submission readiness timed out')),
        REQUEST_ACK_TIMEOUT_MS
      );
      removeReady = transport.on('projectSubmissionReady', (event) => {
        if (event.jobID === jobID && event.attempt === attempt) resolve(event);
      });
    });
    signal.addEventListener('abort', abort, { once: true });
    const [peer] = await Promise.all([
      ready,
      transport.send('prepareProjectSubmission', { jobID, attempt, referenceFidelity: true })
    ]);
    const init = await transport.auth.authenticateRequest({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'error',
      body: JSON.stringify({
        attempt,
        clientId: peer.clientId,
        connection: peer.connection,
        referenceFidelity: true,
        request
      }),
      signal
    });
    const url = new URL('/api/v1/artist/projects/submit-prepared', transport.baseUrl);
    assertSession();
    signal.throwIfAborted();
    let response: Response;
    try {
      response = await fetch(url, init);
    } catch {
      signal.throwIfAborted();
      throw new MessageDeliveryUncertainError(primaryId?.());
    }
    if (response.status === 412) transport.auth.handleRenderReset?.(232);
    if (!response.ok) throw new Error(`Project submission refused (HTTP ${response.status})`);
  } finally {
    clearTimeout(timer);
    offSession?.();
    removeReady();
    signal.removeEventListener('abort', abort);
  }
}
