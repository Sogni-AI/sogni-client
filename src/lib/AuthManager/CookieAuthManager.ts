import AuthManagerBase from './AuthManagerBase.js';
import type RestClient from '../RestClient.js';

class CookieAuthManager extends AuthManagerBase<undefined> {
  private _isAuthenticated = false;
  /** @internal Unlike the identity used to detect a later switch, this expires at logout. */
  _expectedAccount?: string;

  override _setSessionIdentity(identity: string) {
    this._expectedAccount = identity;
    super._setSessionIdentity(identity);
  }

  override _invalidateSession() {
    this._expectedAccount = undefined;
    super._invalidateSession();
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
    this._expectedAccount = undefined;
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

export const EXPECTED_ACCOUNT_HEADER = 'X-Sogni-Expected-Account';
// /me and the refresh find out who is signed in. Sign-out must leave the browser signed out, whoever
// it belongs to by now: on a shared computer people click it and walk away.
const UNCHECKED = new Set(['/v1/account/me', '/v1/account/session/refresh', '/v1/account/logout']);
const ISSUING_GETS = new Set(['/v1/image/uploadurl', '/v1/media/uploadurl', '/v1/account/media-key']);

/** @internal Capture the address before authentication yields. Socket transports have no handler. */
export function withExpectedAccount(
  rest: Pick<RestClient, 'auth' | 'baseUrl' | '_checkAccountError'>,
  url: string,
  init: RequestInit
): RequestInit {
  const address = rest.auth instanceof CookieAuthManager && rest.auth._expectedAccount;
  if (!address || !rest._checkAccountError) return init;
  const { origin, hostname, protocol, pathname } = new URL(url);
  const path = pathname.toLowerCase().replace(/\/+$/, '');
  const method = init.method?.toUpperCase() || 'GET';
  // The shared cookie belongs to sogni.ai. Any other host may not allow the header.
  const ours = protocol === 'https:' && (hostname === 'sogni.ai' || hostname.endsWith('.sogni.ai'));
  if (
    !ours ||
    origin !== new URL(rest.baseUrl).origin ||
    UNCHECKED.has(path) ||
    !(method === 'GET' ? ISSUING_GETS.has(path) : ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method))
  )
    return init;
  // Sites that wrap fetch may spread the headers, so a plain object stays one.
  if (!(init.headers instanceof Headers) && !Array.isArray(init.headers)) {
    return { ...init, headers: { ...init.headers, [EXPECTED_ACCOUNT_HEADER]: address } };
  }
  const headers = new Headers(init.headers);
  headers.set(EXPECTED_ACCOUNT_HEADER, address);
  return { ...init, headers };
}
