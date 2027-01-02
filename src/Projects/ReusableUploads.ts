import type RestClient from '../lib/RestClient.js';
import { isBrowserCookie } from '../lib/AuthManager/CookieAuthManager.js';
import { RequestSessionError } from '../lib/requestSession.js';
import { ApiError, type ApiResponse } from '../ApiClient/index.js';
import { isNetworkUploadError, isR2UploadUrl } from './uploadFallback.js';

export interface SavedUpload {
  id: string;
  name: string;
  bytes: number;
  contentType: string;
  state: 'uploading' | 'ready';
  createdAt: number;
  expiresAt: number;
}
export interface SavedUploadBinding {
  projectId: string;
  type: string;
  id?: string;
}
interface PreparedUpload extends SavedUpload {
  reused: boolean;
  uploadUrl?: string;
  uploadHeaders?: Record<string, string>;
}
const SUPPORTED_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/flac',
  'audio/wav',
  'audio/x-wav',
  'audio/wave'
]);
const MAX_UPLOAD_LANES = 2;
const QUOTA_RETRY_DELAY_MS = 15 * 60 * 1000;
const QUOTA_MESSAGE = 'Your saved upload library is full.';
class AutomaticSaveBlockedError extends Error {}

/** Private subscriber uploads that can be reused across projects. */
export default class ReusableUploads {
  private pending = new Map<string, { upload: Promise<SavedUpload>; users: number }>();
  private bindings = new Map<string, Promise<void>>();
  // Bound concurrent hashing and transfer memory even when a project has many reference files.
  private activeLanes = 0;
  private laneWaiters: Array<() => void> = [];
  private fallbackSession = 0;
  private lastSession = -1;
  private availability?: { expiresAt: number; result: Promise<boolean> };
  private automaticSaveBlockedUntil = 0;
  private preparationFailures = new WeakSet<Error>();
  constructor(private readonly rest: RestClient) {
    rest.auth?.on('updated', (authenticated) => {
      if (!authenticated) this.fallbackSession += 1;
    });
  }

  private get session(): number {
    const session = this.rest.auth?.sessionVersion ?? this.fallbackSession;
    if (session !== this.lastSession) {
      this.lastSession = session;
      this.pending.clear();
      this.bindings.clear();
      this.availability = undefined;
      this.automaticSaveBlockedUntil = 0;
    }
    return session;
  }

  private assertSession(session: number) {
    if (session === this.session) return;
    const message = 'The account changed. Select the upload again.';
    if (isBrowserCookie(this.rest.auth)) throw new RequestSessionError(message, 'accountChanged');
    throw new Error(message);
  }

  private canAutomaticallySave(): Promise<boolean> {
    const session = this.session;
    if (this.automaticSaveBlockedUntil > Date.now()) return Promise.resolve(false);
    if (this.availability && this.availability.expiresAt > Date.now())
      return this.availability.result;
    const result = this.rest
      .get<ApiResponse<{ enabled: boolean }>>('/v1/assets/capabilities')
      .then((response) => response.data.enabled === true)
      .catch((error) => {
        this.assertSession(session);
        if (error instanceof ApiError && [403, 404, 503].includes(error.status)) return false;
        this.availability = undefined;
        throw error;
      });
    this.availability = { expiresAt: Date.now() + 60000, result };
    return result;
  }

  async list() {
    const result = await this.rest.get<
      ApiResponse<{
        assets: SavedUpload[];
        limits: {
          entries: number;
          bytes: number;
          fileBytes: number;
          idleDays: number;
          copyBytesPerDay: number;
          bindingsPerDay: number;
        };
      }>
    >('/v1/assets');
    return result.data;
  }

  async remove(id: string): Promise<void> {
    await this.rest.delete(`/v1/assets/${encodeURIComponent(id)}`);
    this.automaticSaveBlockedUntil = 0;
  }

  async bind(id: string, binding: SavedUploadBinding): Promise<void> {
    const session = this.session;
    // The server holds a per-file lock while copying. Queue only this file;
    // unrelated files still use the two upload lanes concurrently.
    const previous = this.bindings.get(id) ?? Promise.resolve();
    const operation = previous
      .catch(() => undefined)
      .then(async () => {
        await this.retryBusy(() => {
          this.assertSession(session);
          return this.rest.post(`/v1/assets/${encodeURIComponent(id)}/bind`, { ...binding });
        });
        this.assertSession(session);
      });
    this.bindings.set(id, operation);
    try {
      await operation;
    } finally {
      if (this.bindings.get(id) === operation) this.bindings.delete(id);
    }
  }

  private async retryBusy<T>(operation: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await operation();
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 423 || attempt >= 4) throw error;
        await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
      }
    }
  }

  /** Upload once; the API verifies the file before making it reusable. */
  upload(file: Blob | Buffer, contentType: string, name = 'Saved upload'): Promise<SavedUpload> {
    return this.uploadInternal(file, contentType, name, false);
  }

  private acquireLane(): Promise<void> {
    if (this.activeLanes < MAX_UPLOAD_LANES) {
      this.activeLanes += 1;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.laneWaiters.push(resolve);
    });
  }

  private releaseLane(): void {
    const next = this.laneWaiters.shift();
    if (next) {
      next();
      return;
    }
    if (this.activeLanes > 0) this.activeLanes -= 1;
  }

  private async uploadInternal(
    file: Blob | Buffer,
    contentType: string,
    name: string,
    automatic: boolean,
    binding?: SavedUploadBinding
  ): Promise<SavedUpload> {
    const session = this.session;
    const size = file instanceof Blob ? file.size : file.byteLength;
    if (!size || size > 100 * 1024 * 1024)
      throw new ApiError(400, {
        status: 'error',
        errorCode: 0,
        message: 'Choose a saved upload no larger than 100 MiB.'
      });
    await this.acquireLane();
    let pending: { upload: Promise<SavedUpload>; users: number };
    let key: string;
    let ownsLaneForTransfer = false;
    try {
      this.assertSession(session);
      // Concurrent project helpers can all pass the capability check before
      // the first quota response arrives. Recheck once this lane reaches the
      // front so queued automatic saves fall back without hashing or probing.
      if (automatic && this.automaticSaveBlockedUntil > Date.now())
        throw new AutomaticSaveBlockedError();
      const bytes = file instanceof Blob ? await file.arrayBuffer() : file;
      const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes as BufferSource);
      this.assertSession(session);
      const sha256 = Array.from(new Uint8Array(digest), (value) =>
        value.toString(16).padStart(2, '0')
      ).join('');
      key = `${sha256}:${contentType}`;
      const existing = this.pending.get(key);
      if (existing) {
        pending = existing;
      } else {
        // Only the caller that initiates the transfer holds a lane until the
        // upload settles. Duplicate callers joining an in-flight upload release
        // their lane after hashing so repeated submissions of one stalled file
        // never wedge both global lanes against unrelated uploads.
        ownsLaneForTransfer = true;
        const upload = this.performUpload(
          file,
          bytes.byteLength,
          sha256,
          contentType,
          name,
          session
        );
        void upload.then(
          () => this.releaseLane(),
          (error) => {
            // Record a full-library 409 before waking the next queued automatic
            // save so waiters observe the block without hashing or probing.
            if (
              automatic &&
              error instanceof ApiError &&
              this.preparationFailures.has(error) &&
              error.status === 409 &&
              error.message.startsWith(QUOTA_MESSAGE)
            ) {
              this.automaticSaveBlockedUntil = Date.now() + QUOTA_RETRY_DELAY_MS;
            }
            this.releaseLane();
          }
        );
        pending = { upload, users: 0 };
        this.pending.set(key, pending);
      }
      pending.users += 1;
    } finally {
      if (!ownsLaneForTransfer) this.releaseLane();
    }
    try {
      const saved = await pending.upload;
      this.assertSession(session);
      if (binding) await this.bind(saved.id, binding);
      return saved;
    } finally {
      pending.users -= 1;
      if (pending.users === 0 && this.pending.get(key) === pending) this.pending.delete(key);
    }
  }

  private async performUpload(
    file: Blob | Buffer,
    bytes: number,
    sha256: string,
    contentType: string,
    name: string,
    session: number
  ): Promise<SavedUpload> {
    const result = await this.retryBusy(() => {
      this.assertSession(session);
      return this.rest.post<ApiResponse<PreparedUpload>>('/v1/assets/prepare', {
        sha256,
        bytes,
        contentType,
        name
      });
    }).catch((error) => {
      if (error instanceof Error) this.preparationFailures.add(error);
      throw error;
    });
    this.assertSession(session);
    let prepared = result.data;
    if (prepared.state === 'ready') return prepared;
    if (!prepared.uploadUrl || !prepared.uploadHeaders)
      throw new Error('The saved upload could not be prepared.');
    const body = file instanceof Blob ? file : new Blob([new Uint8Array(file)]);
    const putBytes = (uploadUrl: string, uploadHeaders: Record<string, string>) =>
      fetch(uploadUrl, {
        method: 'PUT',
        body,
        headers: uploadHeaders,
        redirect: 'error',
        credentials: 'omit',
        signal: AbortSignal.timeout(300000)
      });
    let response: Response;
    try {
      response = await putBytes(prepared.uploadUrl, prepared.uploadHeaders);
    } catch (error) {
      if (!isR2UploadUrl(prepared.uploadUrl) || !isNetworkUploadError(error)) {
        throw error;
      }
      this.assertSession(session);
      let fallbackResult: ApiResponse<PreparedUpload>;
      try {
        fallbackResult = await this.retryBusy(() => {
          this.assertSession(session);
          return this.rest.post<ApiResponse<PreparedUpload>>('/v1/assets/prepare', {
            sha256,
            bytes,
            contentType,
            name,
            store: 's3'
          });
        });
      } catch {
        this.assertSession(session);
        throw error;
      }
      this.assertSession(session);
      const fallback = fallbackResult.data;
      if (fallback.state === 'ready') return fallback;
      if (!fallback.uploadUrl || !fallback.uploadHeaders || isR2UploadUrl(fallback.uploadUrl)) {
        throw error;
      }
      prepared = fallback;
      response = await putBytes(fallback.uploadUrl, fallback.uploadHeaders);
    }
    this.assertSession(session);
    // A concurrent/retried write-once upload may already have finished. The
    // server still verifies the stored bytes before acknowledging completion.
    if (!response.ok && response.status !== 412)
      throw new ApiError(response.status, {
        status: 'error',
        errorCode: 0,
        message: 'Could not upload the selected file.'
      });
    const finalized = await this.retryBusy(() => {
      this.assertSession(session);
      return this.rest.post<ApiResponse<SavedUpload>>(
        `/v1/assets/${encodeURIComponent(prepared.id)}/finalize`
      );
    });
    this.assertSession(session);
    return finalized.data;
  }

  /** Existing project uploads remain available when saved uploads cannot be used. */
  async tryBindFile(
    file: Blob | Buffer,
    contentType: string | undefined,
    binding: SavedUploadBinding
  ): Promise<boolean> {
    const size = file instanceof Blob ? file.size : file.byteLength;
    if (!contentType || !SUPPORTED_TYPES.has(contentType) || !size || size > 100 * 1024 * 1024)
      return false;
    const session = this.session;
    const enabled = await this.canAutomaticallySave();
    this.assertSession(session);
    if (!enabled) return false;
    try {
      await this.uploadInternal(
        file,
        contentType,
        file instanceof Blob && 'name' in file && typeof file.name === 'string'
          ? file.name
          : 'Saved upload',
        true,
        binding
      );
      this.assertSession(session);
      return true;
    } catch (error) {
      this.assertSession(session);
      if (error instanceof AutomaticSaveBlockedError) return false;
      // Fallback is permitted only before a transfer was prepared. Checksum,
      // storage-access and binding failures must surface before job submission.
      if (
        error instanceof ApiError &&
        this.preparationFailures.has(error) &&
        [400, 403, 404, 409, 410, 503].includes(error.status)
      ) {
        // A full automatic library still permits the ordinary project-upload
        // path. Avoid hashing and probing every remaining file in the batch;
        // retry later in case expiry or an explicit removal released space.
        if (error.status === 409 && error.message.startsWith(QUOTA_MESSAGE))
          this.automaticSaveBlockedUntil = Date.now() + QUOTA_RETRY_DELAY_MS;
        return false;
      }
      throw error;
    }
  }
}
