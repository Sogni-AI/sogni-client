'use strict';
const assert = require('node:assert/strict');
const ReusableUploads = require('../dist/Projects/ReusableUploads.js').default;
const ProjectsApi = require('../dist/Projects/index.js').default;
const { isR2UploadUrl, isNetworkUploadError } = require('../dist/Projects/uploadFallback.js');
const { ApiError } = require('../dist/ApiClient/index.js');

const R2_URL =
  'https://sogni-user-assets-production.234df6a88ee221ecac622f8b1a9609e0.r2.cloudflarestorage.com/uploads/owner/asset-1?X-Amz-Signature=r2';
const R2_INPUT_URL =
  'https://generation-input-production.234df6a88ee221ecac622f8b1a9609e0.r2.cloudflarestorage.com/2026-12-14/proj-1/startingImage.png?X-Amz-Signature=r2';
const S3_URL =
  'https://sogni-user-assets-production.s3.us-east-1.amazonaws.com/uploads/owner/asset-1?X-Amz-Signature=s3';
const S3_INPUT_URL =
  'https://artist-upload-production.s3.us-east-1.amazonaws.com/2026-12-14/proj-1/startingImage.png?X-Amz-Signature=s3';

async function main() {
  // 1. Helper predicates
  assert.equal(isR2UploadUrl(R2_URL), true);
  assert.equal(isR2UploadUrl(R2_INPUT_URL), true);
  assert.equal(isR2UploadUrl(S3_URL), false);
  assert.equal(isR2UploadUrl('http://bucket.r2.cloudflarestorage.com/key'), false);
  assert.equal(isR2UploadUrl('https://evil.example/bucket.r2.cloudflarestorage.com/key'), false);
  assert.equal(isR2UploadUrl('not-a-url'), false);

  assert.equal(isNetworkUploadError(new TypeError('Failed to fetch')), true);
  assert.equal(isNetworkUploadError(new Error('HTTP 500')), false);
  const abortErr = new Error('aborted');
  abortErr.name = 'AbortError';
  assert.equal(isNetworkUploadError(abortErr), false);

  const originalFetch = global.fetch;
  try {
    // 2. ReusableUploads falls back to S3 when R2 PUT throws TypeError
    {
      const prepareCalls = [];
      const fetchedUrls = [];
      const record = {
        id: 'asset-spain',
        name: 'ref.png',
        bytes: 5,
        contentType: 'image/png',
        state: 'ready',
        createdAt: 1,
        expiresAt: 2
      };
      const rest = {
        async get() {
          return { data: { enabled: true } };
        },
        async post(path, data) {
          if (path === '/v1/assets/prepare') {
            prepareCalls.push(data);
            return {
              data: {
                ...record,
                state: 'uploading',
                reused: false,
                uploadUrl: data.store === 's3' ? S3_URL : R2_URL,
                uploadHeaders: { 'Content-Type': 'image/png', 'If-None-Match': '*' }
              }
            };
          }
          if (path === '/v1/assets/asset-spain/finalize') {
            return { data: record };
          }
          throw new Error(`Unexpected POST ${path}`);
        }
      };
      global.fetch = async (url) => {
        fetchedUrls.push(url);
        if (url === R2_URL) throw new TypeError('Failed to fetch');
        return { ok: true, status: 200 };
      };
      const assets = new ReusableUploads(rest);
      const saved = await assets.upload(new Blob(['hello'], { type: 'image/png' }), 'image/png');
      assert.equal(saved.id, 'asset-spain');
      assert.equal(prepareCalls.length, 2);
      assert.equal(prepareCalls[0].store, undefined);
      assert.equal(prepareCalls[1].store, 's3');
      assert.deepEqual(fetchedUrls, [R2_URL, S3_URL]);
    }

    // 3. ReusableUploads does NOT fall back on HTTP 403 or AbortError
    {
      let prepares = 0;
      const rest = {
        async post(path) {
          if (path === '/v1/assets/prepare') {
            prepares += 1;
            return {
              data: {
                id: 'asset-403',
                name: 'ref.png',
                bytes: 5,
                contentType: 'image/png',
                state: 'uploading',
                reused: false,
                createdAt: 1,
                expiresAt: 2,
                uploadUrl: R2_URL,
                uploadHeaders: { 'Content-Type': 'image/png', 'If-None-Match': '*' }
              }
            };
          }
          throw new Error(`Unexpected POST ${path}`);
        }
      };
      global.fetch = async () => ({ ok: false, status: 403 });
      const assets = new ReusableUploads(rest);
      await assert.rejects(
        () => assets.upload(new Blob(['hello'], { type: 'image/png' }), 'image/png'),
        (err) => err instanceof ApiError && err.status === 403
      );
      assert.equal(prepares, 1, 'HTTP 403 must never trigger S3 fallback');

      prepares = 0;
      global.fetch = async () => {
        const err = new Error('The operation was aborted.');
        err.name = 'AbortError';
        throw err;
      };
      await assert.rejects(
        () => assets.upload(new Blob(['hello'], { type: 'image/png' }), 'image/png'),
        { name: 'AbortError' }
      );
      assert.equal(prepares, 1, 'AbortError must never trigger S3 fallback');
    }

    // 4. ReusableUploads degrades cleanly when an older API returns R2 again or rejects store=s3
    {
      let fetchCalls = 0;
      const rest = {
        async post(path, data) {
          if (path === '/v1/assets/prepare') {
            if (data.store === 's3') {
              throw new ApiError(400, { status: 'error', errorCode: 102, message: 'Bad request' });
            }
            return {
              data: {
                id: 'asset-old-api',
                name: 'ref.png',
                bytes: 5,
                contentType: 'image/png',
                state: 'uploading',
                reused: false,
                createdAt: 1,
                expiresAt: 2,
                uploadUrl: R2_URL,
                uploadHeaders: { 'Content-Type': 'image/png', 'If-None-Match': '*' }
              }
            };
          }
          throw new Error(`Unexpected POST ${path}`);
        }
      };
      global.fetch = async () => {
        fetchCalls += 1;
        throw new TypeError('Failed to fetch');
      };
      const assets = new ReusableUploads(rest);
      await assert.rejects(
        () => assets.upload(new Blob(['hello'], { type: 'image/png' }), 'image/png'),
        TypeError
      );
      assert.equal(fetchCalls, 1, 'must not retry PUT against R2 when fallback prepare fails');
    }

    // 5. ProjectsApi._putPresignedUpload falls back from R2 to S3 on TypeError only
    {
      const urlRequests = [];
      const fetchedUrls = [];
      const projects = Object.create(ProjectsApi.prototype);
      projects._preparingSessions = new Map();
      projects._projectEncryption = new Map();
      projects._projectSavedUploads = new Map();
      projects._savedUploads = false;
      projects.client = {
        auth: { sessionVersion: 1 },
        rest: {
          async get(path, params) {
            urlRequests.push({ path, params });
            return { data: { uploadUrl: params.store === 's3' ? S3_INPUT_URL : R2_INPUT_URL } };
          }
        }
      };
      global.fetch = async (url) => {
        fetchedUrls.push(url);
        if (url === R2_INPUT_URL) throw new TypeError('Failed to fetch');
        return { ok: true, status: 200 };
      };
      // Minimal valid 1x1 PNG bytes so assertImageUploadBody passes
      const pngBytes = Buffer.from(
        '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
        'hex'
      );
      await projects.uploadGuideImage('proj-spain', new Blob([pngBytes], { type: 'image/png' }));
      assert.equal(urlRequests.length, 2);
      assert.equal(urlRequests[0].path, '/v1/image/uploadUrl');
      assert.equal(urlRequests[0].params.store, undefined);
      assert.equal(urlRequests[1].params.store, 's3');
      assert.deepEqual(fetchedUrls, [R2_INPUT_URL, S3_INPUT_URL]);

      // HTTP 500 does not trigger S3 fallback
      urlRequests.length = 0;
      fetchedUrls.length = 0;
      global.fetch = async (url) => {
        fetchedUrls.push(url);
        return { ok: false, status: 500 };
      };
      await assert.rejects(
        () => projects.uploadGuideImage('proj-500', new Blob([pngBytes], { type: 'image/png' })),
        (err) => err instanceof ApiError && err.status === 500
      );
      assert.equal(urlRequests.length, 1);
      assert.deepEqual(fetchedUrls, [R2_INPUT_URL]);
    }
  } finally {
    global.fetch = originalFetch;
  }

  console.log('PASS: R2 upload S3 fallback checks');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
