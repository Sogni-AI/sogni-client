import getUUID from '../../../lib/getUUID.js';
import { Logger } from '../../../lib/DefaultLogger.js';
import { MessageDeliveryUncertainError, SEND_READY_TIMEOUT_MS } from '../requestDelivery.js';
import { redactMediaKey } from '../../../lib/mediaEncryption/redact.js';
import { RequestSessionError } from '../../../lib/requestSession.js';

const PRIMARY_HEARTBEAT_INTERVAL = 2000;
const PRIMARY_TIMEOUT = 4000;
// How long a visible tab waits without a heartbeat from the primary before it
// takes the connection over itself. A primary in a background tab can keep
// answering elections (messages are not throttled) while its timers, and so its
// heartbeats, have all but stopped; requests forwarded to it can then wait on a
// connection that no longer works.
const PRIMARY_TAKEOVER_TIMEOUT = 12000;
const ELECTION_SETTLE_TIMEOUT = 600;
const ACK_TIMEOUT = 5000;

enum MessageType {
  ELECTION = 'election',
  ELECTION_RESPONSE = 'election_response',
  PRIMARY_ANNOUNCE = 'primary_announce',
  PRIMARY_HEARTBEAT = 'primary_heartbeat',
  BROADCAST = 'broadcast',
  REQUEST = 'request',
  REQUEST_ACK = 'request_ack'
}

interface Election {
  type: MessageType.ELECTION;
  payload: { priority: number };
}

interface ElectionResponse {
  type: MessageType.ELECTION_RESPONSE;
  payload: { id: string; priority: number };
}

interface PrimaryAnnounce {
  type: MessageType.PRIMARY_ANNOUNCE;
  payload: { id: string; priority: number };
}

interface PrimaryHeartbeat {
  type: MessageType.PRIMARY_HEARTBEAT;
  payload: { id: string; priority: number };
}

interface BroadcastMessage {
  type: MessageType.BROADCAST;
  payload: any;
}

interface RequestMessage {
  type: MessageType.REQUEST;
  payload: any;
}

interface RequestAckMessage {
  type: MessageType.REQUEST_ACK;
  payload: { id: string; error?: any; connectionId?: string; accountChanged?: true };
}

type Message =
  | Election
  | ElectionResponse
  | PrimaryAnnounce
  | PrimaryHeartbeat
  | BroadcastMessage
  | RequestMessage
  | RequestAckMessage;

interface Envelope {
  id: string;
  senderId: string;
  recipientId?: string;
  timestamp: number;
  message: Message;
}

const CHANNEL_NAME = 'sogni-websocket-channel';

let isActiveTab = false;
if (typeof window !== 'undefined' && window.location.protocol === 'https:') {
  isActiveTab = window.document.visibilityState === 'visible';
  window.addEventListener(
    'visibilitychange',
    () => (isActiveTab = window.document.visibilityState === 'visible')
  );
}

interface Callbacks<M, N> {
  onRoleChange: (isPrimary: boolean) => void;
  onMessage: (message: M, deadline?: number) => Promise<void | string>;
  onNotification: (notification: N, senderId: string) => void;
}

interface Options<M, N> {
  callbacks: Callbacks<M, N>;
  logger: Logger;
}

/**
 * A class responsible for coordinating communication across browser tabs or windows via BroadcastChannel API.
 * It handles the role election of the primary (leader) tab, message broadcasting, heartbeats for primary tab monitoring,
 * and message acknowledgment for reliable communication.
 *
 * The `ChannelCoordinator` ensures that one tab per session is assigned as the primary, while allowing others to act as secondaries,
 * utilizing various message types for communication and coordination.
 *
 * Message is sent by secondary tabs to the primary tab via the `sendMessage` method. By sending message
 * tab can tell primary to connect, disconnect, send message to socket etc.
 *
 * Notification is type of message broadcasted by primary to secondary tabs. This is mostly used to
 * broadcast socket events from primary to secondary tabs.
 *
 * @template M - The type of messages being broadcast to other tabs/windows.
 * @template N - The type of notifications being handled within the coordinator.
 */
class ChannelCoordinator<M extends { type: string }, N> {
  private readonly id: string = getUUID();
  private priority = Date.now();
  private readonly channel = new BroadcastChannel(CHANNEL_NAME);

  private _isPrimary = false;
  private disposed = false;
  private callbacks: Callbacks<M, N>;
  private logger: Logger;

  private ackCallbacks: Record<string, (error?: any, connectionId?: string) => void> = {};

  // User to handle election of primary tab
  private electionInProgress: boolean = false;
  private electionResponses: Map<string, number> = new Map();

  // Heartbeat to detect primary tab death
  private lastPrimaryHeartbeat: number = Date.now();
  // The primary this tab follows, and when it last sent a heartbeat of its own.
  // Unlike lastPrimaryHeartbeat, the primary re-announcing itself in answer to
  // an election does not count.
  private primaryId: string | null = null;
  private lastHeartbeatFromPrimary: number = Date.now();
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private primaryCheckTimer: NodeJS.Timeout | null = null;
  private readyCallback: () => void | null = () => {};
  private readonly readyPromise: Promise<void>;
  private readonly handleBeforeUnload = () => {
    this.priority = 0;
    this.startElections();
  };

  constructor({ callbacks, logger }: Options<M, N>) {
    this.readyPromise = new Promise((resolve) => {
      let called = false;
      this.readyCallback = () => {
        if (!called) {
          called = true;
          resolve();
        }
      };
    });
    this.callbacks = callbacks;
    this.logger = logger;
    this.channel.addEventListener('message', (event) => this.handleMessage(event.data));
    this.startElections();
    this.startPrimaryMonitor();
    // Listen for tab closing to gracefully release primary role
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', this.handleBeforeUnload);
    }
  }

  get isPrimary() {
    return this._isPrimary;
  }

  get currentPrimaryId() {
    return this.primaryId;
  }

  private tabIsVisible() {
    return isActiveTab;
  }

  private get currentPriority() {
    return isActiveTab ? this.priority * 10 : this.priority;
  }

  isReady() {
    return this.readyPromise;
  }

  dispose() {
    if (this.disposed) return;
    this._isPrimary = false;
    this.broadcast({ type: MessageType.ELECTION, payload: { priority: 0 } });
    this.disposed = true;
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', this.handleBeforeUnload);
    }
    this.electionInProgress = false;
    this.stopHeartbeat();
    if (this.primaryCheckTimer) clearInterval(this.primaryCheckTimer);
    this.primaryCheckTimer = null;
    this.readyCallback();
    for (const callback of Object.values(this.ackCallbacks)) {
      callback(new Error('WebSocket client disposed'));
    }
    this.ackCallbacks = {};
    this.channel.close();
  }

  private startElections() {
    if (this.disposed) return;
    this.logger.debug(
      `Start primary elections, my priority is ${this.currentPriority}, tab visibility is ${isActiveTab}`
    );
    this.electionInProgress = true;
    this.electionResponses.clear();
    this.electionResponses.set(this.id, this.currentPriority);
    this.broadcast({
      type: MessageType.ELECTION,
      payload: { priority: this.currentPriority }
    });
    setTimeout(() => {
      this.finishElections();
    }, 500);
  }

  private waitForElectionToSettle(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ELECTION_SETTLE_TIMEOUT));
  }

  /**
   * A visible secondary whose primary has sent no heartbeat for
   * PRIMARY_TAKEOVER_TIMEOUT becomes primary itself. Announcing demotes the
   * silent primary, which closes its connection; this tab opens its own.
   */
  private takeOverFromSilentPrimary(): boolean {
    if (this._isPrimary || !this.tabIsVisible()) return false;
    const silentFor = Date.now() - this.lastHeartbeatFromPrimary;
    if (silentFor <= PRIMARY_TAKEOVER_TIMEOUT) return false;
    this.logger.debug(`Primary sent no heartbeat for ${silentFor}ms, taking over as primary`);
    this.electionInProgress = false;
    this.electionResponses.clear();
    this.becomePrimary();
    return true;
  }

  private async ensureFreshPrimaryBeforeRequest(): Promise<void> {
    if (this._isPrimary || this.takeOverFromSilentPrimary()) {
      return;
    }

    // A secondary tab can be resumed from browser timer throttling while it
    // still remembers an old primary. Elect before sending so a post-approval
    // generation request is not dropped into a stale BroadcastChannel owner.
    const primaryAge = Date.now() - this.lastPrimaryHeartbeat;
    if (primaryAge <= PRIMARY_TIMEOUT && !this.electionInProgress) {
      return;
    }

    if (primaryAge > PRIMARY_TIMEOUT) {
      this.logger.debug(
        `Primary heartbeat is stale (${primaryAge}ms), running elections before sending request`
      );
      this.startElections();
    }

    await this.waitForElectionToSettle();
  }

  private finishElections() {
    if (this.disposed || !this.electionInProgress) {
      return;
    }
    // Find highest priority
    let highestPriority = -Infinity;
    let winnerId: string | null = null;

    for (const [id, priority] of this.electionResponses) {
      if (priority > highestPriority || (priority === highestPriority && id > (winnerId || ''))) {
        highestPriority = priority;
        winnerId = id;
      }
    }

    if (winnerId === this.id) {
      this.becomePrimary();
      this.logger.debug(`Won elections! ${winnerId}`);
    } else {
      this.logger.debug(`Lost elections! Winner is ${winnerId}`);
    }

    this.electionInProgress = false;
    this.electionResponses.clear();
  }

  private becomePrimary() {
    this._isPrimary = true;
    this.primaryId = this.id;
    this.lastPrimaryHeartbeat = Date.now();
    this.broadcast({
      type: MessageType.PRIMARY_ANNOUNCE,
      payload: { id: this.id, priority: this.currentPriority }
    });
    this.startHeartbeat();
    this.callbacks.onRoleChange(true);
    this.readyCallback();
  }

  private startHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
    }

    this.heartbeatTimer = setInterval(() => {
      if (this._isPrimary) {
        this.broadcast({
          type: MessageType.PRIMARY_HEARTBEAT,
          payload: { id: this.id, priority: this.currentPriority }
        });
      } else {
        this.stopHeartbeat();
      }
    }, PRIMARY_HEARTBEAT_INTERVAL);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private startPrimaryMonitor(): void {
    if (this.primaryCheckTimer) {
      clearInterval(this.primaryCheckTimer);
    }
    this.primaryCheckTimer = setInterval(() => {
      if (!this._isPrimary) {
        if (this.takeOverFromSilentPrimary()) return;
        const timeSinceLastHeartbeat = Date.now() - this.lastPrimaryHeartbeat;
        if (timeSinceLastHeartbeat > PRIMARY_TIMEOUT) {
          this.startElections();
        }
      } else {
        this.lastPrimaryHeartbeat = Date.now();
      }
    }, PRIMARY_HEARTBEAT_INTERVAL);
  }

  private handleMessage(envelope: Envelope) {
    if (this.disposed) return;
    const { senderId, recipientId, message } = envelope;
    const isForOtherClient = recipientId && recipientId !== this.id;
    if (senderId === this.id || isForOtherClient) {
      return;
    }
    switch (message.type) {
      case MessageType.ELECTION:
        return this.handleElection(message);
      case MessageType.ELECTION_RESPONSE:
        return this.handleElectionResponse(message);
      case MessageType.PRIMARY_ANNOUNCE:
        return this.handlePrimaryAnnounce(message);
      case MessageType.PRIMARY_HEARTBEAT:
        return this.handlePrimaryHeartbeat(message);
      case MessageType.BROADCAST:
        return this.handleBroadcast(message, senderId);
      case MessageType.REQUEST:
        return this.handleRequest(message, envelope);
      case MessageType.REQUEST_ACK:
        return this.handleRequestAck(message);
    }
  }

  private handleElection(message: Election) {
    // Incumbency: if we're already primary, don't let a newly opened tab force
    // a handoff. Announce ourselves so the new tab adopts us as primary. The
    // new tab's pending finishElections() will then early-return because
    // handlePrimaryAnnounce clears its electionInProgress flag.
    //
    // Why: handoff cleanly closes this tab's WebSocket (code 1000). For LLM
    // requests, the server treats artist disconnect as cancellation (tokens
    // can't forward), so an in-flight chat stream would be murdered every
    // time the user opens a second tab. Stale primaries are still replaced
    // via the heartbeat-timeout path, so liveness is preserved.
    if (this._isPrimary) {
      this.broadcast({
        type: MessageType.PRIMARY_ANNOUNCE,
        payload: { id: this.id, priority: this.currentPriority }
      });
      return;
    }
    this.broadcast({
      type: MessageType.ELECTION_RESPONSE,
      payload: { id: this.id, priority: this.currentPriority }
    });
    if (this.currentPriority > message.payload.priority && !this.electionInProgress) {
      this.startElections();
    }
  }

  private handleElectionResponse(message: ElectionResponse) {
    if (this.electionInProgress) {
      this.electionResponses.set(message.payload.id, message.payload.priority);
    }
  }

  private handlePrimaryAnnounce(message: PrimaryAnnounce) {
    this.logger.debug(`Primary announced: ${message.payload.id}`);
    const wasPrimary = this._isPrimary;
    this._isPrimary = false;
    this.lastPrimaryHeartbeat = Date.now();
    // A new primary starts with a clean record; the same primary answering an
    // election again proves only that its tab still handles messages.
    if (message.payload.id !== this.primaryId) {
      this.primaryId = message.payload.id;
      this.lastHeartbeatFromPrimary = Date.now();
    }
    this.electionInProgress = false;
    this.electionResponses.clear();

    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (wasPrimary) {
      this.callbacks.onRoleChange(false);
    }
    this.readyCallback();
  }

  private handlePrimaryHeartbeat(message: PrimaryHeartbeat) {
    this.lastPrimaryHeartbeat = Date.now();
    this.primaryId = message.payload.id;
    this.lastHeartbeatFromPrimary = Date.now();
  }

  private handleBroadcast(message: BroadcastMessage, senderId: string) {
    this.logger.debug(`Received broadcast from primary`, redactMediaKey(message.payload));
    this.callbacks.onNotification(message.payload, senderId);
  }

  private handleRequest(message: RequestMessage, envelope: Envelope) {
    if (!this.isPrimary) {
      return;
    }
    this.logger.debug(`Received request from secondary`, redactMediaKey(message.payload));
    // Use the sender's clock, not a fresh timeout when a suspended primary
    // finally receives the request. The handler enforces it for socket sends,
    // so an expired request is never forwarded; control messages still apply.
    const deadline = envelope.timestamp + SEND_READY_TIMEOUT_MS;
    Promise.resolve()
      .then(() => this.callbacks.onMessage(message.payload, deadline))
      .then((connectionId) => {
        if (this.disposed) return;
        this.send(
          {
            type: MessageType.REQUEST_ACK,
            payload: { id: envelope.id, ...(connectionId && { connectionId }) }
          },
          envelope.senderId
        );
      })
      .catch((error) => {
        if (this.disposed) return;
        this.send(
          {
            type: MessageType.REQUEST_ACK,
            payload: {
              id: envelope.id,
              error,
              ...(error instanceof RequestSessionError &&
                error.reason === 'accountChanged' && { accountChanged: true as const })
            }
          },
          envelope.senderId
        );
      });
  }

  private handleRequestAck(message: RequestAckMessage) {
    const ackCallback = this.ackCallbacks[message.payload.id];
    if (ackCallback) {
      // Structured cloning an Error loses its custom class and reason.
      const error = message.payload.accountChanged
        ? new RequestSessionError(message.payload.error.message, 'accountChanged')
        : message.payload.error;
      ackCallback(error, message.payload.connectionId);
      delete this.ackCallbacks[message.payload.id];
    }
  }

  private async send(
    message: RequestMessage | RequestAckMessage,
    recipientId?: string,
    ackTimeoutMs = ACK_TIMEOUT
  ): Promise<void | string> {
    if (this.disposed) throw new Error('WebSocket client disposed');
    const envelope: Envelope = {
      id: getUUID(),
      senderId: this.id,
      recipientId,
      timestamp: Date.now(),
      message: message
    };
    if (message.type !== MessageType.REQUEST) {
      this.channel.postMessage(envelope);
      return;
    }
    return new Promise<void | string>((resolve, reject) => {
      const ackTimeout = setTimeout(() => {
        if (this.ackCallbacks[envelope.id]) {
          this.ackCallbacks[envelope.id](new MessageDeliveryUncertainError(recipientId));
          delete this.ackCallbacks[envelope.id];
        }
      }, ackTimeoutMs);
      this.ackCallbacks[envelope.id] = (error, connectionId) => {
        clearTimeout(ackTimeout);
        delete this.ackCallbacks[envelope.id];
        if (error) {
          reject(error);
        } else {
          resolve(connectionId);
        }
      };
      this.channel.postMessage(envelope);
    });
  }

  private broadcast(message: Message) {
    if (this.disposed) return '';
    const envelope: Envelope = {
      id: getUUID(),
      senderId: this.id,
      timestamp: Date.now(),
      message: message
    };
    this.channel.postMessage(envelope);
    return envelope.id;
  }

  public async sendMessage(
    request: M | (() => M),
    ackTimeoutMs = ACK_TIMEOUT,
    addressToPrimary = false
  ): Promise<any> {
    if (this.disposed) throw new Error('WebSocket client disposed');
    await this.ensureFreshPrimaryBeforeRequest();
    if (this.disposed) throw new Error('WebSocket client disposed');
    const message = typeof request === 'function' ? request() : request;
    this.logger.debug(`Sending message to primary`, redactMediaKey(message));
    if (this._isPrimary) {
      this.logger.debug(
        `Became primary before request delivery, handling locally`,
        redactMediaKey(message)
      );
      return this.callbacks.onMessage(message);
    }
    return this.send(
      {
        type: MessageType.REQUEST,
        payload: message
      },
      addressToPrimary ? (this.primaryId ?? undefined) : undefined,
      ackTimeoutMs
    );
  }

  public notify(message: N) {
    this.logger.debug(`Sending notification to secondary tabs`, redactMediaKey(message));
    this.broadcast({
      type: MessageType.BROADCAST,
      payload: message
    });
  }
}

export default ChannelCoordinator;
