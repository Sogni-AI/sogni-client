/**
 * True when a presigned upload URL targets Cloudflare R2 (`*.r2.cloudflarestorage.com`).
 * Used only to decide whether a failed direct PUT should request an AWS S3 fallback URL
 * from Sogni API — never to trust an arbitrary host.
 */
export function isR2UploadUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase().endsWith('.r2.cloudflarestorage.com')
    );
  } catch {
    return false;
  }
}

/**
 * True when `fetch()` rejected due to a transport, CORS, or ISP-blocking error (`TypeError`),
 * excluding intentional aborts and timeouts. HTTP 4xx/5xx responses resolve `fetch()` rather
 * than throwing and never trigger S3 fallback.
 */
export function isNetworkUploadError(error: unknown): boolean {
  if (!(error instanceof TypeError)) return false;
  return error.name !== 'AbortError' && error.name !== 'TimeoutError';
}
