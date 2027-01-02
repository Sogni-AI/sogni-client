import { MessageType, SocketMessageMap } from './messages.js';
import { SocketEventMap } from './events.js';
import RestClient from '../../lib/RestClient.js';
import { IWebSocketClient, SupernetType } from './types.js';
import WebSocket, { CloseEvent, ErrorEvent, MessageEvent } from 'isomorphic-ws';
import { base64Decode, base64Encode } from '../../lib/base64.js';
import isNodejs from '../../lib/isNodejs.js';
import { isNotRecoverable } from './ErrorCode.js';
import { SOCKET_CLIENT_VERSION } from '../../version.js';
import {
  admissionTransports,
  recoveryRequests,
  sendPreparedProject,
  cancellableRequests,
  submissionSignals,
  SEND_READY_TIMEOUT_MS,
  submissionConnections
} from './requestDelivery.js';
import getUUID from '../../lib/getUUID.js';
import { Logger } from '../../lib/DefaultLogger.js';
import { AuthManager } from '../../lib/AuthManager/index.js';
import { accountChanged, captureRequestSession } from '../../lib/requestSession.js';
import CookieAuthManager, { isBrowserCookie } from '../../lib/AuthManager/CookieAuthManager.js';
import {
  normalizeSocketEventSubscriptionUpdate,
  serializeSocketEventSubscriptions,
  resolveProjectQueueSubscription
} from './eventSubscriptions.js';
import type {
  SocketEventSubscriptionInput,
  SocketEventSubscriptions
} from './eventSubscriptions.js';
import {
  appendConnectionAttributionQuery,
  normalizeConnectionAttribution,
  type NormalizedConnectionAttribution
} from '../../lib/attribution.js';
import { redactMediaKey } from '../../lib/mediaEncryption/redact.js';
import { MEDIA_CAPABILITY, MEDIA_CAPABILITY_QUERY } from '../../lib/mediaEncryption/capability.js';

const PROTOCOL_VERSION = '3.0.0';

const PING_INTERVAL = 15000;

/**
 * The server drops frames that arrive before its `authenticated` handshake.
 * Every current server sends that frame within milliseconds; if an open socket
 * stays silent this long, send anyway rather than stall on an older server.
 */
const AUTHENTICATED_FALLBACK_MS = 10000;
const READY_POLL_MS = 100;
const RECOVERY_CLOSE_CODE = 3001;
const RECOVERY_CLOSE_TIMEOUT_MS = 4_000;
const RECOVERY_DUPLICATE_WINDOW_MS = 60_000;
const lastRecoveryWrite = new WeakMap<WebSocket, number>();

class WebSocketClient extends RestClient<SocketEventMap> implements IWebSocketClient {
  appId: string;
  appSource?: string;
  connectionAttribution?: NormalizedConnectionAttribution;
  baseUrl: string;
  socketEventSubscriptions?: SocketEventSubscriptions;
  private projectQueueSubscription = true;
  private socket: WebSocket | null = null;
  /** Blob decoding must preserve wire order, independently for each connection. */
  private readonly messageQueues = new WeakMap<WebSocket, Promise<void>>();
  private _supernetType: SupernetType;
  private _pingInterval: NodeJS.Timeout | null = null;
  /** The socket the server has sent `authenticated` on, i.e. one that accepts work. */
  private _authenticatedSocket: WebSocket | null = null;
  private authenticatedAddress?: string;
  private mismatchSession?: number;
  private mismatchAttempts = 0;
  private _connectionId?: string;
  private _renewalTimer?: ReturnType<typeof setTimeout>;
  private _connectionSessionVersion?: number;
  private _connectPromise?: Promise<void>;
  private _connectGeneration = 0;
  private _disposed = false;
  private _openedAt = 0;
  /**
   * Set when the last close was recoverable while the session is
   * authenticated: the ApiClient owns the reconnect, so `send` waits for it
   * instead of racing it with a connection of its own (which would also reset
   * the reconnect backoff on every failed attempt).
   */
  private _reconnectExpected = false;
  private _mediaConnectionCapability?: () => boolean;
  /** Whether the current connection declared the media capability. */
  private _connectionMediaDeclared = false;

  constructor(
    baseUrl: string,
    auth: AuthManager,
    appId: string,
    supernetType: SupernetType,
    logger: Logger,
    appSource?: string,
    socketEventSubscriptions?: SocketEventSubscriptions,
    connectionAttribution?: NormalizedConnectionAttribution,
    private readonly socketClientVersion = SOCKET_CLIENT_VERSION
  ) {
    const _baseUrl = new URL(baseUrl);
    switch (_baseUrl.protocol) {
      case 'http:':
      case 'ws:':
        _baseUrl.protocol = 'http:';
        break;
      case 'https:':
      case 'wss:':
        _baseUrl.protocol = 'https:';
        break;
      default:
        _baseUrl.protocol = 'https:';
    }
    super(_baseUrl.toString(), auth, logger);
    admissionTransports.set(this, this);
    this.appId = appId;
    this.appSource = appSource?.trim() || undefined;
    this.connectionAttribution = normalizeConnectionAttribution(connectionAttribution);
    this.projectQueueSubscription = resolveProjectQueueSubscription(true, {
      subscriptions: socketEventSubscriptions
    });
    this.socketEventSubscriptions = {
      ...socketEventSubscriptions,
      projectQueue: this.projectQueueSubscription
    };
    this.baseUrl = _baseUrl.toString();
    this._supernetType = supernetType;
    // Mirror the server's authoritative subscriptions snapshot so reconnects keep any
    // runtime updates applied via `setSocketEventSubscriptions` after the initial connect.
    this.on('socketEventSubscriptionsUpdated', (payload) => {
      if (payload && payload.socketEventSubscriptions) {
        this._applySocketEventSubscriptions(payload.socketEventSubscriptions);
      }
    });
  }

  get supernetType(): SupernetType {
    return this._supernetType;
  }

  /**
   * Whether new connections declare the media capability.
   * @internal
   */
  _setMediaConnectionCapability(declared: () => boolean) {
    this._mediaConnectionCapability = declared;
  }

  /**
   * Declare the media capability on the open connection.
   * @internal
   */
  _declareMediaCapability() {
    if (this._disposed || !this._mediaConnectionCapability?.()) return;
    // Not connected: the next connection declares it at its handshake.
    if (this._connectionMediaDeclared || (!this.socket && !this._connectPromise)) return;
    this._connectionMediaDeclared = true;
    this.send('mediaCapability', { sogniMedia: MEDIA_CAPABILITY }).catch((error) => {
      this._logger.debug('Media capability declaration did not reach the server', error);
    });
  }

  /** @internal */
  _applySocketEventSubscriptions(subscriptions: SocketEventSubscriptions) {
    if (typeof subscriptions.projectQueue === 'boolean')
      this.projectQueueSubscription = subscriptions.projectQueue;
    this.socketEventSubscriptions = {
      ...subscriptions,
      projectQueue: this.projectQueueSubscription
    };
  }

  /** @internal */
  _rememberSocketEventSubscriptionUpdate(update: SocketEventSubscriptionInput) {
    this.projectQueueSubscription = resolveProjectQueueSubscription(
      this.projectQueueSubscription,
      normalizeSocketEventSubscriptionUpdate(update)
    );
    this.socketEventSubscriptions = {
      ...this.socketEventSubscriptions,
      projectQueue: this.projectQueueSubscription
    };
  }

  get isConnected(): boolean {
    return !!this.socket && this._connectionSessionVersion === this.auth.sessionVersion;
  }

  async connect() {
    if (this._disposed) throw new Error('WebSocket client disposed');
    if (this._connectPromise && this._connectionSessionVersion === this.auth.sessionVersion) {
      return this._connectPromise;
    }
    this.disconnect();
    this._connectionSessionVersion = this.auth.sessionVersion;
    const connection = this.openConnection(this._connectGeneration);
    this._connectPromise = connection;
    try {
      await connection;
    } finally {
      if (this._connectPromise === connection) this._connectPromise = undefined;
    }
  }

  private async openConnection(generation: number) {
    const assertSession = captureRequestSession(this.auth);
    this._reconnectExpected = false;
    this._authenticatedSocket = null;
    this._connectionId = undefined;
    const userAgent = `Sogni/${PROTOCOL_VERSION} (sogni-client) ${this.socketClientVersion}`;
    const url = new URL(this.baseUrl);
    const isNotSecure = url.protocol === 'http:' || url.protocol === 'ws:';
    url.protocol = isNotSecure ? 'ws:' : 'wss:';
    url.searchParams.set('appId', this.appId);
    if (this.appSource) {
      url.searchParams.set('appSource', this.appSource);
    }
    appendConnectionAttributionQuery(url, this.connectionAttribution);
    const socketEventSubscriptions = serializeSocketEventSubscriptions(
      this.socketEventSubscriptions
    );
    if (socketEventSubscriptions) {
      url.searchParams.set('socketEventSubscriptions', socketEventSubscriptions);
    }
    url.searchParams.set('clientName', userAgent);
    url.searchParams.set('clientType', 'artist');
    //At this point 'relaxed' does not work as expected, so we use 'fast' or empty
    url.searchParams.set('forceWorkerId', this._supernetType === 'fast' ? 'fast' : '');
    this._connectionMediaDeclared = !!this._mediaConnectionCapability?.();
    if (this._connectionMediaDeclared) {
      url.searchParams.set(MEDIA_CAPABILITY_QUERY, MEDIA_CAPABILITY);
    }
    const params = await this.auth.socketOptions();
    assertSession();
    if (generation !== this._connectGeneration) throw new Error('WebSocket connection cancelled');
    this._connectionSessionVersion = this.auth.sessionVersion;
    this.socket = new WebSocket(url.toString(), params);
    this.socket.onerror = this.handleError.bind(this);
    this.socket.onmessage = this.handleMessage.bind(this);
    this.socket.onopen = this.handleOpen.bind(this);
    this.socket.onclose = this.handleClose.bind(this);
    this.startPing(this.socket);
  }

  disconnect() {
    this._connectGeneration += 1;
    this._connectPromise = undefined;
    if (!this.socket) {
      return;
    }
    const socket = this.socket;
    this.detachSocket(socket);
    socket.close(1000, 'Client disconnected');
  }

  private detachSocket(socket: WebSocket) {
    clearTimeout(this._renewalTimer);
    this._renewalTimer = undefined;
    this.socket = null;
    socket.onmessage = null;
    socket.onopen = null;
    // Keep an error handler attached across close(). Closing a socket that is
    // still CONNECTING makes `ws` emit 'error' ("WebSocket was closed before the
    // connection was established"), and an 'error' event with no listener is
    // rethrown by EventEmitter, which takes the whole host process down. That is
    // reachable from any dispose() that lands before the handshake completes.
    // Log at debug, not error: tearing down a pending connection is expected.
    socket.onerror = () => {
      this._logger.debug('WebSocket error while closing a pending connection');
    };
    this.stopPing();
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.disconnect();
    this._reconnectExpected = false;
    // Settle pending readiness waits before the owner removes socket listeners.
    // The native close event arrives later, after teardown has finished.
    this.emit('disconnected', { code: 1000, reason: 'Client disposed' });
    this.removeAllListeners();
  }

  private startPing(socket: WebSocket) {
    if (!isNodejs) {
      return;
    }
    this._pingInterval = setInterval(() => {
      // ws throws from ping() while the handshake is still in progress, and a
      // throw inside this timer is an uncaught exception that ends the host
      // process. A reconnect handshake can outlast PING_INTERVAL, so only an
      // open socket is pinged; a closing or closed one has nothing to keep alive.
      if (socket.readyState === WebSocket.OPEN) socket.ping();
    }, PING_INTERVAL);
  }

  private stopPing() {
    if (this._pingInterval) {
      clearInterval(this._pingInterval);
      this._pingInterval = null;
    }
  }

  switchNetwork(supernetType: SupernetType): Promise<SupernetType> {
    return new Promise<SupernetType>(async (resolve) => {
      this.once('changeNetwork', ({ network }) => {
        this._supernetType = network;
        resolve(network);
      });
      await this.send('changeNetwork', supernetType);
    });
  }

  async setSocketEventSubscriptions(update: SocketEventSubscriptionInput): Promise<void> {
    const normalizedUpdate = normalizeSocketEventSubscriptionUpdate(update);
    this._rememberSocketEventSubscriptionUpdate(normalizedUpdate);
    await this.send('setSocketEventSubscriptions', normalizedUpdate);
  }

  /** The current socket is open and the server has accepted it for work. */
  private isReadyForWork(): boolean {
    return (
      !!this.socket &&
      this.socket.readyState === WebSocket.OPEN &&
      this._authenticatedSocket === this.socket
    );
  }

  /** @internal */
  get _socketAddress() {
    return this.isReadyForWork() ? this.authenticatedAddress : undefined;
  }

  /** @internal */
  get _admissionConnection(): string | undefined {
    return this.isReadyForWork() ? (this._connectionId ??= getUUID()) : undefined;
  }

  /** @internal */
  _renewAdmissionConnection(connection: string) {
    if (this._connectionId === connection && this.socket?.readyState === WebSocket.OPEN) {
      // A browser permits application close codes from 3000. The normal
      // recoverable-close handler owns backoff and the subsequent snapshot.
      const socket = this.socket;
      this._renewalTimer = setTimeout(() => {
        if (socket !== this.socket) return;
        // A silent peer may never complete the closing handshake. Ignore its
        // eventual close, including if it arrives while a replacement opens.
        socket.onclose = null;
        this.detachSocket(socket);
        this._authenticatedSocket = null;
        this._reconnectExpected = this.auth.isAuthenticated;
        this.emit('disconnected', { code: RECOVERY_CLOSE_CODE, reason: 'Reconnecting' });
      }, RECOVERY_CLOSE_TIMEOUT_MS);
      socket.close(RECOVERY_CLOSE_CODE, 'Reconnecting');
    }
  }

  /**
   * Wait until the socket can carry work. An open socket is not enough: the
   * server drops frames that arrive before its `authenticated` handshake. A
   * recoverable close (a socket deploy, a network blip) keeps the wait alive
   * while the ApiClient reconnects, so work submitted during the gap goes out
   * on the next connection instead of failing. A terminal close, a signed-out
   * session, or the deadline ends it.
   * @private
   */
  private waitForConnection(
    timeoutMs = SEND_READY_TIMEOUT_MS,
    requireAuth = false
  ): Promise<WebSocket> {
    if (this.socket && this.isReadyForWork()) return Promise.resolve(this.socket);
    if (!this.socket && !this._reconnectExpected) {
      return Promise.reject(new Error('WebSocket not connected'));
    }
    return new Promise<WebSocket>((resolve, reject) => {
      let settled = false;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(deadline);
        clearInterval(poll);
        offAuthenticated();
        offDisconnected();
        offSession?.();
        if (error) reject(error);
        else if (this.socket) resolve(this.socket);
        else reject(new Error('WebSocket not connected'));
      };
      const deadline = setTimeout(
        () => finish(new Error('WebSocket connection timeout')),
        timeoutMs
      );
      const poll = setInterval(() => {
        if (this.isReadyForWork()) {
          finish();
        } else if (
          !requireAuth &&
          this.socket?.readyState === WebSocket.OPEN &&
          Date.now() - this._openedAt >= AUTHENTICATED_FALLBACK_MS
        ) {
          finish();
        }
      }, READY_POLL_MS);
      const offAuthenticated = this.on('authenticated', () => {
        if (this.isReadyForWork()) finish();
      });
      const offDisconnected = this.on('disconnected', () => {
        if (!this._reconnectExpected) finish(new Error('WebSocket connection failed'));
      });
      const offSession = isBrowserCookie(this.auth) ? this.auth._watchSession(finish) : undefined;
    });
  }

  private handleOpen() {
    this._openedAt = Date.now();
    this.emit('connected', { network: this._supernetType });
  }

  private handleClose(e: CloseEvent) {
    const socket = e.target;
    socket.onerror = null;
    socket.onmessage = null;
    socket.onopen = null;
    // A refusal is often the last frame before the server closes, and in a
    // browser it is still being decoded when the close arrives. Finishing the
    // close first dropped it, and the project was reported lost instead.
    const received = this.messageQueues.get(socket);
    if (received && socket === this.socket) void received.then(() => this.finishClose(e));
    else this.finishClose(e);
  }

  private finishClose(e: CloseEvent) {
    const socket = e.target;
    if (socket === this.socket || !this.socket) {
      this._logger.info('WebSocket disconnected, cleanup', { code: e.code, wasClean: e.wasClean });
      if (socket === this.socket) {
        clearTimeout(this._renewalTimer);
        this._renewalTimer = undefined;
        this.stopPing();
        this.socket = null;
      }
      this._authenticatedSocket = null;
      const lastRecovery = lastRecoveryWrite.get(socket);
      // Classify this at the physical writer so even older follower tabs
      // receive a normal reconnect event for a duplicate recovery write.
      const recoveryDuplicate =
        e.code === 4037 &&
        lastRecovery !== undefined &&
        performance.now() - lastRecovery <= RECOVERY_DUPLICATE_WINDOW_MS;
      const code = recoveryDuplicate ? RECOVERY_CLOSE_CODE : e.code;
      this._reconnectExpected =
        this.auth.isAuthenticated && !!code && code !== 1000 && !isNotRecoverable(code);
      this.emit('disconnected', {
        code,
        reason: recoveryDuplicate ? 'Reconnecting' : e.reason
      });
    }
  }

  private handleError(e: ErrorEvent) {
    // Node's ws ErrorEvent retains the ClientRequest, including authentication
    // headers. Never send the event, target, request, stack or raw message to a
    // logger. Preserve only the bounded HTTP upgrade status when available.
    const match =
      typeof e.message === 'string'
        ? /^Unexpected server response: (\d{3})$/.exec(e.message)
        : null;
    this._logger.error('WebSocket connection error', match ? { status: Number(match[1]) } : {});
  }

  private async rejectConnection(source: WebSocket, auth: CookieAuthManager) {
    // Retire the writer immediately, including the open-socket fallback and queued frames.
    source.onclose = null;
    this.disconnect();
    this._reconnectExpected = true;
    const generation = this._connectGeneration;
    const session = auth.sessionVersion;
    if (this.mismatchSession !== session) this.mismatchAttempts = 0;
    this.mismatchSession = session;
    try {
      if (!this.mismatchAttempts) await auth._recheckAccount();
      // A new session owns its own connection. Never carry these sends across.
      if (generation !== this._connectGeneration || session !== auth.sessionVersion) return;
      if (this.mismatchAttempts++ < 2) {
        await this.connect();
        return;
      }
    } catch (error) {
      if (this._disposed || session !== auth.sessionVersion) return;
      this._logger.debug('Socket account verification failed', error);
    }
    this._reconnectExpected = false;
    const reason = 'Could not connect to the signed-in account.';
    this._logger.error(reason);
    this.emit('disconnected', { code: 1000, reason });
  }

  private handleMessage(e: MessageEvent) {
    const source = this.socket;
    if (!source || e.target !== source || !this.isConnected) return;
    // Decode concurrently, but capture rejection immediately: this frame may
    // have to wait behind an earlier read before its result can be delivered.
    const decoded = Promise.resolve()
      .then(() => (isNodejs ? e.data.toString() : (e.data as unknown as Blob).text()))
      .then(
        (text: string) => ({ ok: true as const, text }),
        (error: unknown) => ({ ok: false as const, error })
      );
    const previous = this.messageQueues.get(source) ?? Promise.resolve();
    const next = previous
      .then(async () => {
        if (source !== this.socket || !this.isConnected) return;
        // Independent Blob.text() promises can finish out of order, including
        // a terminal frame overtaking earlier tokens. Emit in arrival order.
        const result = await decoded;
        if (source !== this.socket || !this.isConnected) return;
        if (!result.ok) throw result.error;
        const data = JSON.parse(result.text);
        let payload = null;
        if (data.data) {
          payload = JSON.parse(base64Decode(data.data));
        }
        // Convert jobID and imgID to uppercase for consistency
        ['jobID', 'imgID'].forEach((idKey) => {
          if (payload[idKey]) {
            payload[idKey] = payload[idKey].toUpperCase();
          }
        });
        if (data.type === 'authenticated' && isBrowserCookie(this.auth)) {
          if (this.auth._differentAccount(payload.address)) {
            await this.rejectConnection(source, this.auth);
            return;
          }
          this.mismatchAttempts = 0;
          this.authenticatedAddress = payload.address;
        }
        this._logger.debug('WebSocket:', data.type, payload);
        if (data.type === 'authenticated' && source === this.socket) {
          this._authenticatedSocket = this.socket;
        }
        this.emit(data.type, payload);
      })
      .catch((err: any) => {
        this._logger.error('Failed to parse WebSocket message:', err);
      });
    // A failed frame must not poison later frames. A new socket has its own
    // queue, so a pending decode on an old connection cannot stall reconnect.
    this.messageQueues.set(source, next);
  }

  async send<T extends MessageType>(
    messageType: T,
    data: SocketMessageMap[T],
    deadline = Date.now() + SEND_READY_TIMEOUT_MS,
    expectedAccount?: string
  ): Promise<void> {
    const assertSession = captureRequestSession(this.auth);
    const signal = messageType === 'jobRequest' && submissionSignals.get(data as object);
    if (signal) {
      return sendPreparedProject(
        this,
        this._logger,
        data as SocketMessageMap['jobRequest'],
        signal,
        assertSession
      );
    }
    const remaining = () => {
      const ms = deadline - Date.now();
      if (ms <= 0) throw new Error('WebSocket connection timeout');
      return ms;
    };
    remaining();
    if (!this.isConnected && !this._reconnectExpected) {
      await this.connect();
    }
    const frame = JSON.stringify({ type: messageType, data: base64Encode(JSON.stringify(data)) });
    const recoverAdmission =
      messageType === 'jobRequest' &&
      (data as SocketMessageMap['jobRequest']).retainFailureMessage === true;
    let socket: WebSocket;
    do {
      const needsAddress =
        isBrowserCookie(this.auth) && !!(this.auth._expectedAccount || expectedAccount);
      socket = await this.waitForConnection(remaining(), recoverAdmission || needsAddress);
      if (this._disposed) throw new Error('WebSocket client disposed');
      assertSession();
      remaining();
      // A close or a replacement can win the promise continuation. Sending on
      // CLOSING silently discards the frame and acknowledges it to a forwarding tab.
    } while (socket !== this.socket || socket.readyState !== WebSocket.OPEN);
    if (
      expectedAccount &&
      this._socketAddress &&
      expectedAccount.toLowerCase() !== this._socketAddress.toLowerCase()
    )
      throw accountChanged();
    this._logger.debug('WebSocket send:', messageType, redactMediaKey(data));
    cancellableRequests.get(data as object)?.throwIfAborted();
    socket.send(frame);
    if (messageType === 'jobRequest' && recoveryRequests.has(data as object))
      lastRecoveryWrite.set(socket, performance.now());
    if (recoverAdmission) submissionConnections.set(data as object, this._admissionConnection!);
  }
}

export default WebSocketClient;
