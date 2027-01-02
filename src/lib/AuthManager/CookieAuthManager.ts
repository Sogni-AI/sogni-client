import AuthManagerBase from './AuthManagerBase.js';
import isNodejs from '../isNodejs.js';
import { accountChanged, captureRequestSession } from '../requestSession.js';

export const EXPECTED_ACCOUNT_HEADER = 'X-Sogni-Expected-Account';

class CookieAuthManager extends AuthManagerBase<undefined> {
  private _isAuthenticated = false;
  /** @internal */
  _localSignOut = false;
  /** @internal */
  _readAccount?: () => Promise<unknown>;
  private checking?: { session: number; promise: Promise<unknown> };

  /** @internal */
  get _expectedAccount() {
    return isNodejs ? undefined : this._sessionIdentity;
  }

  /** @internal */
  _differentAccount(address?: string) {
    const expected = this._expectedAccount;
    return !!expected && !!address && expected.toLowerCase() !== address.toLowerCase();
  }

  /** @internal Stop a socket wait as soon as its owner changes, even during reconnect. */
  _watchSession(end: (error: Error) => void) {
    const version = this.sessionVersion;
    const changed = () => {
      if (version !== this.sessionVersion) end(accountChanged());
    };
    const offSession = this.on('sessionChanged', changed);
    const offUpdated = this.on('updated', changed);
    return () => {
      offSession();
      offUpdated();
    };
  }

  /** @internal Share one cookie lookup across REST refusals and socket handshakes. */
  _recheckAccount() {
    const session = this.sessionVersion;
    if (this.checking?.session === session) return this.checking.promise;
    const assertSession = captureRequestSession(this);
    const promise = Promise.resolve()
      .then(() => {
        assertSession();
        if (!this._readAccount) throw new Error('Could not verify the signed-in account.');
        return this._readAccount();
      })
      .finally(() => {
        if (this.checking?.promise === promise) this.checking = undefined;
      });
    this.checking = { session, promise };
    return promise;
  }

  /** @internal A refused render click may itself be waiting for this read. */
  get _checkingAccount() {
    return this.checking?.session === this.sessionVersion;
  }

  /**
   * For cookie authentication, there is no way to detect if the user is authenticated or not,
   * except when a call to API was successful. So the REST client will set this property to true.
   */
  async authenticate(): Promise<void> {
    this._isAuthenticated = true;
    this.emit('updated', true);
  }

  clear() {
    if (!isNodejs) this._sessionIdentity = undefined;
    this._isAuthenticated = false;
    this.emit('updated', false);
  }

  get isAuthenticated() {
    return this._isAuthenticated;
  }

  backup(): Promise<undefined> {
    throw new Error('Not supported with cookie authentication');
  }

  async authenticateRequest(options: RequestInit): Promise<RequestInit> {
    return {
      ...options,
      credentials: 'include'
    };
  }

  async socketOptions(): Promise<undefined> {
    return undefined;
  }
}

export default CookieAuthManager;

export function isBrowserCookie(auth: unknown): auth is CookieAuthManager {
  return !isNodejs && auth instanceof CookieAuthManager;
}
