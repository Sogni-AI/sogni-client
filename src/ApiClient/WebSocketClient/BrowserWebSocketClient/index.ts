import { IWebSocketClient, SupernetType } from '../types.js';
import {
  AuthManager,
  CookieAuthManager,
  TokenAuthManager
} from '../../../lib/AuthManager/index.js';
import { Logger } from '../../../lib/DefaultLogger.js';
import WebSocketClient from '../index.js';
import RestClient from '../../../lib/RestClient.js';
import { accountChanged, captureRequestSession } from '../../../lib/requestSession.js';
import { isBrowserCookie } from '../../../lib/AuthManager/CookieAuthManager.js';
import { SocketEventMap } from '../events.js';
import { MessageType, SocketMessageMap } from '../messages.js';
import ChannelCoordinator from './ChannelCoordinator.js';
import {
  admissionTransports,
  MessageDeliveryUncertainError,
  recoveryRequests,
  sendPreparedProject,
  cancellableRequests,
  submissionSignals,
  REQUEST_ACK_TIMEOUT_MS,
  submissionConnections
} from '../requestDelivery.js';
import type {
  SocketEventSubscriptionInput,
  SocketEventSubscriptions
} from '../eventSubscriptions.js';
import type { NormalizedConnectionAttribution } from '../../../lib/attribution.js';
import getUUID from '../../../lib/getUUID.js';
import { redactMediaKey } from '../../../lib/mediaEncryption/redact.js';

interface SocketSend<T extends MessageType = MessageType> {
  type: 'socket-send' | 'socket-resend';
  payload: { type: T; data: SocketMessageMap[T] };
  sessionId?: string;
  recovery?: true;
  expectedAccount?: string;
}

interface SocketConnect {
  type: 'connect';
  sessionRequestId?: string;
}

interface SocketDisconnect {
  type: 'disconnect';
}

interface SwitchNetwork {
  type: 'switchNetwork';
  payload: SupernetType;
}

interface SetSocketEventSubscriptions {
  type: 'setSocketEventSubscriptions';
  payload: SocketEventSubscriptionInput;
}

type Message =
  | SocketConnect
  | SocketDisconnect
  | { type: 'renew-connection'; sessionId: string; connectionId: string }
  | SocketSend
  | SwitchNetwork
  | SetSocketEventSubscriptions;

interface EventNotification<T extends keyof SocketEventMap = keyof SocketEventMap> {
  type: 'socket-event';
  payload: { type: T; data: SocketEventMap[T] };
  sessionId?: string;
  connectionId?: string;
  address?: string;
}

interface AuthStateChanged {
  type: 'auth-state-changed';
  payload: boolean;
  sessionChanged?: boolean;
  address?: string;
}

type Notification =
  | EventNotification
  | AuthStateChanged
  | { type: 'session-context'; sessionId: string; sessionRequestId?: string };

type EventInterceptor<T extends keyof SocketEventMap = keyof SocketEventMap> = (
  eventType: T,
  payload: SocketEventMap[T]
) => void;

class WrappedClient extends WebSocketClient {
  private interceptor: EventInterceptor | undefined = undefined;
  intercept(interceptor: EventInterceptor) {
    this.interceptor = interceptor;
  }
  protected emit<T extends keyof SocketEventMap>(event: T, data: SocketEventMap[T]) {
    super.emit(event, data);
    if (this.interceptor) {
      this.interceptor(event, data);
    }
  }
}

class BrowserWebSocketClient extends RestClient<SocketEventMap> implements IWebSocketClient {
  appId: string;
  baseUrl: string;
  private socketClient: WrappedClient;
  private coordinator: ChannelCoordinator<Message, Notification>;
  // Tracks whether the consumer (ApiClient + auth) wants the shared socket to
  // be open. Secondary tabs don't own the WebSocket directly, so they answer
  // `isConnected` from this flag; primaries answer from the live socket.
  // Also used so that a tab promoted to primary on legitimate primary death
  // actually rebinds its WebSocket (`handleRoleChange(true)`).
  private _wantConnected = false;
  private _disposed = false;
  private _applyingPeerAuth = false;
  private _unsubscribeAuth: () => void;
  private _sessionVersion?: number;
  private _sessionId: string | null = null;
  private _sharedConnection?: { primaryId: string; id: string };
  private mismatch?: { connection: string; attempts: number };
  private _staleSessionIds = new Set<string>();
  private _sessionRequestId?: string;
  private _contextRequest?: Promise<void>;
  // Published peers do not attach session markers. They can share this initial
  // session, but cannot prove ownership after a sign-out or account replacement.
  private _legacySessionVersion?: number;
  private _legacySessionUnsafe = false;
  private _supernetType: SupernetType;
  // Last balanceUpdate the primary observed. Socket events are only forwarded
  // to secondaries live, so a tab that joins after the balance arrived would
  // otherwise sit on CurrentAccount's default zero-balance object. Cached here
  // so the primary can replay it when a secondary (re)connects.
  private _lastBalanceUpdate: SocketEventMap['balanceUpdate'] | null = null;
  // Last swarmModels the primary observed. The Projects API builds
  // `availableModels` purely from this live event, so a late-joining tab would
  // show an empty model picker until the next server broadcast — which can be
  // a long wait, since the server skips swarmModels for artists that have
  // active jobs. Cached and replayed like the balance snapshot.
  private _lastSwarmModels: SocketEventMap['swarmModels'] | null = null;
  // Last swarmLLMModels the primary observed. ChatApi builds `models` from
  // this live event, so replay it to late-joining tabs just like swarmModels.
  private _lastSwarmLLMModels: SocketEventMap['swarmLLMModels'] | null = null;
  // Last subscription entitlement snapshot observed on the primary tab. Replayed
  // to late-joining secondaries so CurrentAccount reflects purchases made after
  // the shared socket originally connected.
  private _lastSubscriptionEntitlement: SocketEventMap['subscriptionEntitlementUpdated'] | null =
    null;
  // The current `mediaEncryptionAvailable`, replayed to tabs that join later.
  // Only the boolean is retained: replaying authenticated would also repeat
  // account initialization and active-project recovery in existing consumers.
  private _lastMediaEncryptionAvailable: boolean | null = null;

  constructor(
    baseUrl: string,
    auth: AuthManager,
    appId: string,
    supernetType: SupernetType,
    logger: Logger,
    appSource?: string,
    socketEventSubscriptions?: SocketEventSubscriptions,
    connectionAttribution?: NormalizedConnectionAttribution,
    socketClientVersion?: string
  ) {
    const socketClient = new WrappedClient(
      baseUrl,
      auth,
      appId,
      supernetType,
      logger,
      appSource,
      socketEventSubscriptions,
      connectionAttribution,
      socketClientVersion
    );
    super(socketClient.baseUrl, auth, logger);
    admissionTransports.set(this, this);
    this.socketClient = socketClient;
    this.appId = appId;
    this.baseUrl = socketClient.baseUrl;
    this._supernetType = supernetType;
    this.coordinator = new ChannelCoordinator({
      callbacks: {
        onRoleChange: this.handleRoleChange.bind(this),
        onMessage: this.handleMessage.bind(this),
        onNotification: this.handleNotification.bind(this)
      },
      logger
    });
    const offUpdated = this.auth.on('updated', this.handleAuthUpdated.bind(this));
    const offSession = this.auth.on('sessionChanged', () => {
      // A late tab can join the account the primary already has. Its marker
      // still belongs to that primary, so allow a fresh context request for it.
      if (this.mismatch) this._sessionId = null;
      this.syncSessionContext();
      this.coordinator.notify({
        type: 'auth-state-changed',
        payload: this.auth.isAuthenticated,
        ...(isBrowserCookie(this.auth) && { address: this.auth._expectedAccount }),
        sessionChanged: true
      });
    });
    this._unsubscribeAuth = () => {
      offUpdated();
      offSession();
    };
    this.socketClient.intercept(this.handleSocketEvent.bind(this));
    // Keep this tab's WrappedClient subscription state in sync with the server's authoritative
    // snapshot, even when this tab is currently a secondary. If we get promoted to primary, the
    // next `connect()` will serialize the up-to-date state into the URL query string.
    this.on('socketEventSubscriptionsUpdated', (payload) => {
      if (payload && payload.socketEventSubscriptions) {
        this.socketClient._applySocketEventSubscriptions(payload.socketEventSubscriptions);
      }
    });
  }

  get isConnected() {
    return this.coordinator.isPrimary
      ? this.socketClient.isConnected
      : this._wantConnected && !this.mismatch &&
          (!!this._sessionId ||
            (!this._legacySessionUnsafe &&
              this._legacySessionVersion === this.auth.sessionVersion));
  }

  get supernetType() {
    return this.coordinator.isPrimary ? this.socketClient.supernetType : this._supernetType;
  }

  /** @internal */
  get _admissionConnection(): string | undefined {
    if (this.coordinator.isPrimary) return this.socketClient._admissionConnection;
    const shared = this._sharedConnection;
    return !this.mismatch && shared && shared.primaryId === this.coordinator.currentPrimaryId
      ? shared.id : undefined;
  }

  /** @internal */
  get _admissionPrimaryId() {
    return this.coordinator.currentPrimaryId;
  }

  /** @internal */
  _renewAdmissionConnection(connectionId: string) {
    if (this.coordinator.isPrimary) {
      this.socketClient._renewAdmissionConnection(connectionId);
    } else if (this._sharedConnection?.id === connectionId &&
        this._sharedConnection.primaryId === this.coordinator.currentPrimaryId && this._sessionId) {
      void this.coordinator
        .sendMessage(
          { type: 'renew-connection', sessionId: this._sessionId, connectionId },
          undefined,
          true
        )
        .catch((error) => this._logger.debug('Shared socket renewal did not complete', error));
    }
  }

  /**
   * The shared socket is opened by whichever tab is primary, with that tab's answer.
   * @internal
   */
  _setMediaConnectionCapability(declared: () => boolean) {
    this.socketClient._setMediaConnectionCapability(declared);
  }

  /**
   * Only the primary tab holds the shared socket; it declares when its own key arrives.
   * @internal
   */
  _declareMediaCapability() {
    if (this.coordinator.isPrimary) this.socketClient._declareMediaCapability();
  }

  async connect(): Promise<void> {
    if (this._disposed) throw new Error('WebSocket client disposed');
    const assertSession = captureRequestSession(this.auth);
    this._wantConnected = true;
    await this.coordinator.isReady();
    if (this._disposed) throw new Error('WebSocket client disposed');
    assertSession();
    this.syncSessionContext();
    if (this.coordinator.isPrimary) {
      await this.socketClient.connect();
    } else {
      if (this._contextRequest) return this._contextRequest;
      const sessionRequestId = getUUID();
      this._sessionRequestId = sessionRequestId;
      const request = this.coordinator
        .sendMessage({ type: 'connect', sessionRequestId })
        .then(() => assertSession());
      this._contextRequest = request;
      try {
        await request;
        if (!this._sessionId && !this._legacySessionUnsafe) {
          this._legacySessionVersion = this.auth.sessionVersion;
        }
        if (this.socketClient.socketEventSubscriptions?.projectQueue !== false) {
          // An older primary may have connected before this optional event
          // existed. Negotiate through its existing subscription-update route.
          void this.setSocketEventSubscriptions({ projectQueue: true }).catch((error) => {
            this._logger.debug('Shared socket queue updates are unavailable', error);
          });
        }
      } finally {
        if (this._contextRequest === request) this._contextRequest = undefined;
      }
    }
  }

  async disconnect() {
    if (this._disposed) return;
    this._wantConnected = false;
    if (isBrowserCookie(this.auth) && this.auth._localSignOut) {
      if (this.coordinator.isPrimary) this.socketClient.disconnect();
      return;
    }
    await this.coordinator.isReady();
    if (this._disposed) return;
    if (this.coordinator.isPrimary) {
      this.socketClient.disconnect();
    } else {
      void this.coordinator
        .sendMessage({
          type: 'disconnect'
        })
        .catch((error) => this._logger.debug('Shared socket disconnect did not complete', error));
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._wantConnected = false;
    this._unsubscribeAuth();
    this.coordinator.dispose();
    this.socketClient.dispose();
    this.removeAllListeners();
  }

  async switchNetwork(supernetType: SupernetType): Promise<SupernetType> {
    await this.coordinator.isReady();
    if (this._disposed) throw new Error('WebSocket client disposed');
    if (this.coordinator.isPrimary) {
      return this.socketClient.switchNetwork(supernetType);
    }
    await this.coordinator.sendMessage({
      type: 'switchNetwork',
      payload: supernetType
    });
    this._supernetType = supernetType;
    return supernetType;
  }

  async setSocketEventSubscriptions(update: SocketEventSubscriptionInput): Promise<void> {
    await this.coordinator.isReady();
    if (this._disposed) throw new Error('WebSocket client disposed');
    this.socketClient._rememberSocketEventSubscriptionUpdate(update);
    if (this.coordinator.isPrimary) {
      return this.socketClient.setSocketEventSubscriptions(update);
    }
    return this.coordinator.sendMessage({
      type: 'setSocketEventSubscriptions',
      payload: update
    });
  }

  async send<T extends MessageType>(messageType: T, data: SocketMessageMap[T]): Promise<void> {
    const assertSession = captureRequestSession(this.auth);
    await this.coordinator.isReady();
    if (this._disposed) throw new Error('WebSocket client disposed');
    assertSession();
    this.syncSessionContext();
    const localSignal = cancellableRequests.get(data as object);
    localSignal?.throwIfAborted();
    const signal = messageType === 'jobRequest' && (
      submissionSignals.get(data as object) || (!this.coordinator.isPrimary && localSignal)
    );
    if (signal) {
      return sendPreparedProject(
        this,
        this._logger,
        data as SocketMessageMap['jobRequest'],
        signal,
        assertSession,
        () => this.coordinator.currentPrimaryId ?? undefined
      );
    }
    if (this.coordinator.isPrimary) {
      // send() connects when needed and waits out a reconnect in progress.
      return this.socketClient.send(messageType, data);
    }
    if (!this._sessionId) {
      await this.connect();
      assertSession();
      if (!this._sessionId && this._legacySessionUnsafe) {
        throw new Error(
          'Your account changed while another tab is using an older Sogni version. Reload that tab, then submit again.'
        );
      }
    }
    // The primary may wait out a reconnect before it can send, so the ACK has
    // to outlast that wait. Control messages keep the short default.
    const optedIn =
      messageType === 'jobRequest' &&
      (data as SocketMessageMap['jobRequest']).retainFailureMessage === true;
    const resend = messageType === 'jobRequest' && recoveryRequests.has(data as object);
    // A receipt-capable primary enforces the sender's absolute write deadline.
    // An election below can select a different peer, including an older SDK.
    const boundedPrimary =
      optedIn && this._admissionConnection && this.coordinator.currentPrimaryId;
    const forward: SocketSend<T> = {
      type: 'socket-send',
      payload: { type: messageType, data },
      ...(this._sessionId ? { sessionId: this._sessionId } : {})
    };
    if (isBrowserCookie(this.auth) && this.auth._expectedAccount) {
      if (this.mismatch) {
        if (this.auth._checkingAccount) await this.auth._recheckAccount();
        assertSession();
        throw new Error('Could not connect to the signed-in account.');
      }
      forward.expectedAccount = this.auth._expectedAccount;
    }
    // The coordinator calls this after any election. A primary with no advertised
    // connection can always deliver socket-send. The optional marker also lets an
    // updated primary recognize the retry while its socket is still connecting.
    const recoveryForward = (): SocketSend<T> => {
      if (this._admissionConnection) return { ...forward, type: 'socket-resend' };
      return { ...forward, recovery: true };
    };
    try {
      const connectionId = await this.coordinator.sendMessage(
        resend ? recoveryForward : forward,
        REQUEST_ACK_TIMEOUT_MS,
        optedIn || resend
      );
      if (optedIn && typeof connectionId === 'string')
        submissionConnections.set(data as object, connectionId);
    } catch (error) {
      if (isBrowserCookie(this.auth)) assertSession();
      if (
        boundedPrimary &&
        error instanceof MessageDeliveryUncertainError &&
        error.recipientId === boundedPrimary
      ) {
        submissionConnections.set(data as object, { recipientId: boundedPrimary });
      }
      throw error;
    }
  }

  private async handleMessage(message: Message, deadline?: number) {
    if (this._disposed) throw new Error('WebSocket client disposed');
    this._logger.debug('Received control message', redactMediaKey(message));
    switch (message.type) {
      case 'socket-resend':
      case 'socket-send': {
        this.syncSessionContext();
        if (!message.sessionId && this._legacySessionUnsafe) {
          throw new Error('Your account changed. Reload this tab before submitting more requests.');
        }
        if (message.sessionId && message.sessionId !== this._sessionId) {
          if (isBrowserCookie(this.auth)) throw accountChanged();
          throw new Error('The account changed. Submit this request again.');
        }
        if (message.recovery || message.type === 'socket-resend')
          recoveryRequests.add(message.payload.data as object);
        await this.socketClient.send(message.payload.type, message.payload.data, deadline, message.expectedAccount);
        const receipt = submissionConnections.get(message.payload.data as object);
        return typeof receipt === 'string' ? receipt : undefined;
      }
      case 'renew-connection': {
        this.syncSessionContext();
        if (message.sessionId === this._sessionId)
          this.socketClient._renewAdmissionConnection(message.connectionId);
        return;
      }
      case 'connect': {
        this.syncSessionContext();
        this.coordinator.notify({
          type: 'session-context',
          sessionId: this._sessionId!,
          sessionRequestId: message.sessionRequestId
        });
        if (!this.socketClient.isConnected) {
          await this.socketClient.connect();
        } else {
          // Socket is already open under this primary, so connecting is a
          // no-op and fires no fresh 'connected' event. A secondary tab that
          // joined after the primary was already connected would otherwise
          // never learn the live state: its CurrentAccount stays stuck at the
          // construction-time 'disconnected' default and the app shows an
          // "offline" banner. (Before we stopped forcing a primary handoff on
          // every new tab, the handoff's reconnect emitted this event for
          // free.) Replay current status so the requesting tab syncs.
          this.coordinator.notify({
            type: 'socket-event',
            sessionId: this._sessionId ?? undefined,
            payload: {
              type: 'connected',
              data: { network: this.socketClient.supernetType }
            },
            connectionId: this.socketClient._admissionConnection,
            ...(isBrowserCookie(this.auth) && { address: this.socketClient._socketAddress })
          });
          // Same live-only forwarding applies to balance: replay the last
          // value the primary saw, or the joining tab keeps the default
          // zero-balance object until the next live balanceUpdate.
          if (this._lastBalanceUpdate) {
            this.coordinator.notify({
              type: 'socket-event',
              sessionId: this._sessionId ?? undefined,
              payload: { type: 'balanceUpdate', data: this._lastBalanceUpdate }
            });
          }
          // Likewise replay the model availability snapshot so the joining
          // tab's model picker is populated immediately instead of empty.
          if (this._lastSwarmModels) {
            this.coordinator.notify({
              type: 'socket-event',
              sessionId: this._sessionId ?? undefined,
              payload: { type: 'swarmModels', data: this._lastSwarmModels }
            });
          }
          if (this._lastSwarmLLMModels) {
            this.coordinator.notify({
              type: 'socket-event',
              sessionId: this._sessionId ?? undefined,
              payload: { type: 'swarmLLMModels', data: this._lastSwarmLLMModels }
            });
          }
          if (this._lastSubscriptionEntitlement) {
            this.coordinator.notify({
              type: 'socket-event',
              sessionId: this._sessionId ?? undefined,
              payload: {
                type: 'subscriptionEntitlementUpdated',
                data: this._lastSubscriptionEntitlement
              }
            });
          }
          if (this._lastMediaEncryptionAvailable !== null) {
            this.coordinator.notify({
              type: 'socket-event',
              sessionId: this._sessionId ?? undefined,
              payload: {
                type: 'mediaEncryptionAvailabilityUpdated',
                data: this._lastMediaEncryptionAvailable
              }
            });
          }
        }
        return;
      }
      case 'disconnect': {
        this.socketClient.disconnect();
        return;
      }
      case 'switchNetwork': {
        await this.switchNetwork(message.payload);
        return;
      }
      case 'setSocketEventSubscriptions': {
        await this.socketClient.setSocketEventSubscriptions(message.payload);
        return;
      }
      default: {
        this._logger.error('Received unknown message type:', redactMediaKey(message));
      }
    }
  }

  private async checkSharedAccount(connection: string, auth: CookieAuthManager) {
    if (this.mismatch?.connection === connection) return;
    const mismatch = { connection, attempts: (this.mismatch?.attempts ?? 0) + 1 };
    this.mismatch = mismatch;
    try {
      if (mismatch.attempts === 1) await auth._recheckAccount();
      if (this.mismatch !== mismatch || this._disposed) return;
      if (mismatch.attempts <= 2) {
        this._renewAdmissionConnection(connection);
        return;
      }
    } catch (error) {
      if (this.mismatch !== mismatch || this._disposed) return;
      this._logger.debug('Shared socket account verification failed', error);
    }
    const reason = 'Could not connect to the signed-in account.';
    this._logger.error(reason);
    this.emit('disconnected', { code: 1000, reason });
  }

  private async handleNotification(notification: Notification, senderId: string) {
    if (this._disposed) return;
    this._logger.debug('Received notification', notification.type);
    switch (notification.type) {
      case 'session-context': {
        this.syncSessionContext();
        if (
          !notification.sessionRequestId ||
          notification.sessionRequestId !== this._sessionRequestId
        )
          return;
        if (this._staleSessionIds.has(notification.sessionId)) return;
        this._sessionId = notification.sessionId;
        return;
      }
      case 'socket-event': {
        this.syncSessionContext();
        if (!notification.sessionId) {
          // Legacy primary replay can arrive before its connect ACK. The
          // local auth epoch gates both that replay and subsequent live events.
          if (!this._legacySessionUnsafe && this._wantConnected && this.auth.isAuthenticated) {
            this.emit(notification.payload.type, notification.payload.data);
          }
          return;
        }
        if (this._staleSessionIds.has(notification.sessionId)) return;
        if (notification.sessionId !== this._sessionId) {
          // A tab promoted before learning the old context creates a fresh
          // marker. Verify it through our own request before accepting events.
          if (!this.coordinator.isPrimary && this._wantConnected) {
            void this.connect().catch((error) => {
              this._logger.debug('Shared socket context discovery did not complete', error);
            });
          }
          return;
        }
        if (
          senderId === this.coordinator.currentPrimaryId &&
          ['connected', 'authenticated', 'disconnected'].includes(notification.payload.type)
        ) {
          this._sharedConnection = notification.connectionId
            ? { primaryId: senderId, id: notification.connectionId }
            : undefined;
          if (notification.connectionId && isBrowserCookie(this.auth)) {
            if (this.auth._differentAccount(notification.address)) {
              return this.checkSharedAccount(notification.connectionId, this.auth);
            }
            this.mismatch = undefined;
          }
        }
        if (this.mismatch && notification.payload.type !== 'disconnected') return;
        this.emit(notification.payload.type, notification.payload.data);
        return;
      }
      case 'auth-state-changed': {
        if (notification.sessionChanged && notification.address && isBrowserCookie(this.auth) &&
            this.auth._expectedAccount && !this.auth._differentAccount(notification.address)) return;
        // Auth listeners run synchronously. Apply this notification locally once.
        this._applyingPeerAuth = true;
        try {
          // Even a signed-out tab may still be discovering its cookie session.
          if (
            notification.sessionChanged ||
            (!notification.payload && !this.auth.isAuthenticated)
          ) {
            this.auth._invalidateSession();
            this.syncSessionContext();
            if (notification.payload && this.auth instanceof CookieAuthManager) {
              // Refresh the account even when both sessions are authenticated.
              this.auth.authenticate();
            }
          }
          this.handleAuthChanged(notification.payload);
        } finally {
          this._applyingPeerAuth = false;
        }
        return;
      }
      default: {
        this._logger.error('Received unknown notification type:', notification);
      }
    }
  }

  private handleAuthChanged(isAuthenticated: boolean) {
    if (this.auth instanceof TokenAuthManager) {
      throw new Error('TokenAuthManager is not supported in multi client mode');
    }
    if (this.auth.isAuthenticated !== isAuthenticated) {
      if (isAuthenticated && this.auth instanceof CookieAuthManager) {
        this.auth.authenticate();
      } else if (!isAuthenticated) {
        this.auth.clear();
      }
    }
  }

  private handleSocketEvent(eventType: keyof SocketEventMap, payload: any) {
    if (this._disposed) return;
    if (isBrowserCookie(this.auth) && !this.auth.isAuthenticated && !this._wantConnected) return;
    if (this.coordinator.isPrimary) {
      this.syncSessionContext();
      if (eventType === 'balanceUpdate') {
        this._lastBalanceUpdate = payload;
      } else if (eventType === 'swarmModels') {
        this._lastSwarmModels = payload;
      } else if (eventType === 'swarmLLMModels') {
        this._lastSwarmLLMModels = payload;
      } else if (eventType === 'subscriptionEntitlementUpdated') {
        this._lastSubscriptionEntitlement = payload;
      } else if (eventType === 'authenticated') {
        this._lastMediaEncryptionAvailable = payload?.mediaEncryptionAvailable === true;
        if (payload?.subscriptionEntitlement) {
          this._lastSubscriptionEntitlement = payload.subscriptionEntitlement;
        }
      } else if (eventType === 'mediaEncryptionAvailabilityUpdated') {
        // Availability changed while connected: later tabs get this answer.
        this._lastMediaEncryptionAvailable = payload === true;
      }
      this.coordinator.notify({
        type: 'socket-event',
        sessionId: this._sessionId ?? undefined,
        ...(eventType === 'authenticated' && {
          connectionId: this.socketClient._admissionConnection,
          ...(isBrowserCookie(this.auth) && { address: this.socketClient._socketAddress })
        }),
        payload: { type: eventType, data: payload }
      });
      this.emit(eventType, payload);
    }
  }

  private handleAuthUpdated(isAuthenticated: boolean) {
    this.syncSessionContext();
    if (this._applyingPeerAuth || (isBrowserCookie(this.auth) && this.auth._localSignOut)) return;
    this.coordinator.notify({
      type: 'auth-state-changed',
      payload: isAuthenticated
    });
  }

  private syncSessionContext() {
    const version = this.auth.sessionVersion;
    if (version !== this._sessionVersion) {
      if (this._sessionVersion !== undefined && this._sessionVersion > 0) {
        this._legacySessionUnsafe = true;
      }
      if (this._sessionId) this._staleSessionIds.add(this._sessionId);
      this._sessionVersion = version;
      this._sessionId = null;
      this.mismatch = undefined;
      this._sharedConnection = undefined;
      this._sessionRequestId = undefined;
      this._contextRequest = undefined;
      this._legacySessionVersion = undefined;
      this._lastBalanceUpdate = null;
      this._lastSubscriptionEntitlement = null;
      this._lastMediaEncryptionAvailable = null;
    }
    if (this.coordinator.isPrimary && !this._sessionId) this._sessionId = getUUID();
  }

  private handleRoleChange(isPrimary: boolean) {
    if (this._disposed) return;
    this.mismatch = undefined;
    this._sharedConnection = undefined;
    // Promoted to primary (e.g. previous primary died and we won the
    // re-election): if the consumer wants the session open, open the
    // underlying WebSocket. Without this, the new primary stays silent until
    // somebody calls send(), which auto-connects — but if the consumer never
    // explicitly sends, no socket ever opens and the session goes dark.
    if (isPrimary && !this.socketClient.isConnected && this._wantConnected) {
      void this.socketClient.connect().catch((error) => {
        this._logger.debug('WebSocket connection did not complete after tab handoff', error);
      });
    } else if (!isPrimary) {
      this.socketClient.disconnect();
    }
  }
}

export default BrowserWebSocketClient;
