import { Logger } from '../DefaultLogger.js';
import TypedEventEmitter from '../TypedEventEmitter.js';
import { ClientOptions } from 'ws';

interface AuthManagerEvents {
  updated: boolean;
  sessionChanged: void;
}

abstract class AuthManagerBase<AuthData = never> extends TypedEventEmitter<AuthManagerEvents> {
  protected _logger: Logger;
  private _sessionVersion = 0;
  protected _sessionIdentity?: string;
  private _closed = false;
  private documentSession?: { version: number; receipt: string };
  private reloading = false;

  /** @internal A browser account response can authorize this document's existing render requests. */
  _setRenderSession(receipt?: string): void {
    this.documentSession = receipt ? { version: this.sessionVersion, receipt } : undefined;
  }

  get renderSession(): string | undefined {
    if (this.reloading) throw new Error('Reloading the studio. Retry your render after it opens.');
    return this.documentSession?.version === this.sessionVersion ? this.documentSession.receipt : undefined;
  }

  /** @internal Mark only first-party render endpoints. Keep the receipt on this origin. */
  renderRequest(path: string, init: RequestInit, renderSession?: string | null): RequestInit {
    if (init.method !== 'POST' || !(
      path === '/v1/render-fidelity/verify' || path === '/v1/chat/completions' ||
      path === '/v1/creative-agent/tools/execute' || path === '/v1/chat/runs' ||
      (path.startsWith('/v1/chat/runs/') && path.endsWith('/confirm-cost')) ||
      path === '/v1/creative-agent/workflows' ||
      (path.startsWith('/v1/creative-agent/workflows/') && (path.endsWith('/resume') || path.endsWith('/reseed')))
    )) return init;
    const receipt = renderSession;
    if (!receipt) return init;
    const headers = new Headers(init.headers);
    headers.set('X-Sogni-Render-Session', receipt);
    return { ...init, headers, redirect: 'error' };
  }

  /** @internal Refusal at a paid boundary. Never replay the refused operation. */
  handleRenderReset(code: unknown): void {
    if (code !== 232 || !this.documentSession || this.reloading) return;
    this.reloading = true;
    if (typeof window !== 'undefined') window.location.reload();
  }
  constructor(logger: Logger) {
    super();
    this._logger = logger;
    let authenticated = false;
    this.on('updated', (next) => {
      if (next !== authenticated) this._sessionVersion += 1;
      authenticated = next;
    });
  }

  /** @internal Distinguishes sign-in sessions without treating token renewal as a new session. */
  get sessionVersion(): number {
    return this._sessionVersion;
  }

  /** @internal Account identity supplied by credentials or the authenticated account response. */
  _setSessionIdentity(identity: string): void {
    if (this._sessionIdentity !== undefined && this._sessionIdentity !== identity) {
      this._sessionVersion += 1;
      this._sessionIdentity = identity;
      this.emit('sessionChanged', undefined);
      return;
    }
    this._sessionIdentity = identity;
  }

  /** @internal A sibling tab changed accounts without a preceding sign-out. */
  _invalidateSession(): void {
    this._sessionVersion += 1;
    this._sessionIdentity = undefined;
  }

  /**
   * @internal True once the owning client was disposed. Its unfinished requests
   * end because the client closed, not because the account changed.
   */
  get closed(): boolean {
    return this._closed;
  }

  /** @internal The owning client was disposed; end its session without an account change. */
  _close(): void {
    this._closed = true;
    this._invalidateSession();
  }

  abstract get isAuthenticated(): boolean;

  abstract authenticateRequest(option: RequestInit): Promise<RequestInit>;

  abstract socketOptions(): Promise<ClientOptions | undefined>;

  /**
   * Get the current authentication data to persist it
   * @returns
   */
  abstract backup(): Promise<AuthData>;

  /**
   * Restore authentication from the data that was previously backed up
   * @param data
   */
  abstract authenticate(data: AuthData): Promise<void>;

  abstract clear(): void;
}

export default AuthManagerBase;
