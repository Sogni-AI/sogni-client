/** Shared by direct socket sends and requests forwarded by another browser tab. */
export const SEND_READY_TIMEOUT_MS = 30_000;

// Give the socket's readiness failure time to reach the requesting tab. An ACK
// timeout is ambiguous: the socket may already have sent the request.
export const REQUEST_ACK_TIMEOUT_MS = SEND_READY_TIMEOUT_MS + 5_000;

// Local to the SDK. A forwarding tab learns the actual writer's connection
// from its ACK. A null receipt is an expired send addressed exclusively to a
// peer that enforces the sender's deadline. Older peers have no receipt.
export const submissionConnections = new WeakMap<object, string | null>();

// Keep recovery controls private to the SDK transport and ProjectsApi.
export const admissionTransports = new WeakMap<
  object,
  {
    readonly _admissionConnection: string | undefined;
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
