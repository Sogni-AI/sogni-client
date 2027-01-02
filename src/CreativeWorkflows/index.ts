import ApiGroup, { ApiConfig } from '../ApiGroup.js';
import { ApiError, ApiResponse } from '../ApiClient/index.js';
import { apiErrorExtras } from '../lib/apiErrorFields.js';
import { fetchApi } from '../lib/RestClient.js';
import { isBrowserCookie } from '../lib/AuthManager/CookieAuthManager.js';
import { captureRequestSession } from '../lib/requestSession.js';
import CreativeWorkflowTemplatesApi from './Templates/index.js';
import {
  CreativeWorkflowRecord,
  CreativeWorkflowEvent,
  CreativeWorkflowSseEvent,
  ListCreativeWorkflowOptions,
  ReseedCreativeWorkflowOptions,
  ReseedCreativeWorkflowParams,
  ReseedCreativeWorkflowResult,
  ResumeCreativeWorkflowOptions,
  ResumeCreativeWorkflowParams,
  ResumeCreativeWorkflowResult,
  StartCreativeWorkflowOptions,
  StartCreativeWorkflowParams,
  StreamCreativeWorkflowEventsOptions
} from './types.js';
import getUUID from '../lib/getUUID.js';

interface CreativeWorkflowEnvelope {
  workflow?: CreativeWorkflowRecord;
  workflows?: CreativeWorkflowRecord[];
  events?: CreativeWorkflowEvent[];
  cancelled?: boolean;
  [key: string]: unknown;
}

const TERMINAL_STATUSES = new Set(['completed', 'failed', 'cancelled']);
const EXTERNAL_DURABLE_MEDIA_URL = /^https?:\/\//i;
const INLINE_DURABLE_MEDIA_URL = /^data:/i;

function toQuery(params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      query.set(key, String(value));
    }
  }
  const serialized = query.toString();
  return serialized ? `?${serialized}` : '';
}

function isTerminalWorkflowStatus(value: unknown): boolean {
  return typeof value === 'string' && TERMINAL_STATUSES.has(value);
}

function mediaReferenceViolation(path: string, value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (INLINE_DURABLE_MEDIA_URL.test(trimmed)) return path;
  if (!EXTERNAL_DURABLE_MEDIA_URL.test(trimmed)) return path;
  return null;
}

function assertWorkflowUsesExternalMedia(mediaReferences: unknown): void {
  if (!Array.isArray(mediaReferences)) return;
  const violations: string[] = [];
  mediaReferences.forEach((reference, index) => {
    if (!reference || typeof reference !== 'object' || Array.isArray(reference)) return;
    const record = reference as { url?: unknown; dataUri?: unknown; data_uri?: unknown };
    const urlViolation = mediaReferenceViolation(`mediaReferences[${index}].url`, record.url);
    if (urlViolation) violations.push(urlViolation);
    if (typeof record.dataUri === 'string' && record.dataUri.trim()) {
      violations.push(`mediaReferences[${index}].dataUri`);
    }
    if (typeof record.data_uri === 'string' && record.data_uri.trim()) {
      violations.push(`mediaReferences[${index}].data_uri`);
    }
  });
  if (violations.length === 0) return;
  throw new Error(
    `Durable creative workflows do not support inline base64/data URI media. Upload media first and pass HTTP(S) URLs instead. Offending field(s): ${violations.join(', ')}`
  );
}

function parseJsonResponse(text: string): unknown {
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { status: 'error', message: text, errorCode: 0 };
  }
}

function parseEnvelope<T>(response: ApiResponse<CreativeWorkflowEnvelope>, key: string): T {
  const data = response.data;
  if (!data || typeof data !== 'object') {
    throw new Error('Creative workflow response did not include data');
  }
  if (!(key in data)) {
    throw new Error(`Creative workflow response did not include data.${key}`);
  }
  return data[key] as T;
}

export function parseCreativeWorkflowSseChunk(chunk: string): CreativeWorkflowSseEvent[] {
  return chunk
    .split(/\r?\n\r?\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const frame: CreativeWorkflowSseEvent = {
        event: 'message',
        data: null,
        raw: block
      };
      const dataLines: string[] = [];

      for (const line of block.split(/\r?\n/)) {
        if (!line || line.startsWith(':')) continue;
        const separator = line.indexOf(':');
        const field = separator === -1 ? line : line.slice(0, separator);
        const value = separator === -1 ? '' : line.slice(separator + 1).replace(/^ /, '');

        if (field === 'id') {
          frame.id = value;
        } else if (field === 'event') {
          frame.event = value || 'message';
        } else if (field === 'data') {
          dataLines.push(value);
        }
      }

      const data = dataLines.join('\n');
      if (data) {
        try {
          frame.data = JSON.parse(data);
        } catch {
          frame.data = data;
        }
      }

      return frame;
    });
}

class CreativeWorkflowsApi extends ApiGroup {
  /**
   * Workflow template CRUD + fork (`/v1/creative-agent/workflows/templates`).
   * Templates are the savable blueprints behind workflow runs.
   */
  templates: CreativeWorkflowTemplatesApi;

  constructor(config: ApiConfig) {
    super(config);
    this.templates = new CreativeWorkflowTemplatesApi(config);
  }

  async start(
    params: StartCreativeWorkflowParams,
    options: StartCreativeWorkflowOptions = {}
  ): Promise<CreativeWorkflowRecord> {
    const tokenType = params.tokenType ?? params.token_type;
    const billingMode = params.billingMode ?? params.billing_mode;
    const appSource = params.appSource ?? params.app_source ?? this.client.appSource;
    const idempotencyKey = params.idempotencyKey ?? params.idempotency_key;
    const mediaReferences = params.mediaReferences ?? params.media_references;
    assertWorkflowUsesExternalMedia(mediaReferences);
    const maxEstimatedCapacityUnits =
      params.maxEstimatedCapacityUnits ?? params.max_estimated_capacity_units;
    const confirmCost = params.confirmCost ?? params.confirm_cost;
    const safeContentFilter = params.safeContentFilter ?? params.safe_content_filter;
    const workflowId = params.workflowId ?? params.workflow_id;

    if (!params.input && !workflowId) {
      throw new Error(
        'CreativeWorkflowsApi.start requires either `input` (inline plan) or `workflowId` (saved template id)'
      );
    }
    if (params.input && workflowId) {
      throw new Error('CreativeWorkflowsApi.start accepts `input` or `workflowId`, not both');
    }

    const body: Record<string, unknown> = {};
    if (params.input) body.input = params.input;
    if (workflowId) {
      body.workflow_id = workflowId;
      if (params.inputs) body.inputs = params.inputs;
    }
    if (tokenType) body.token_type = tokenType;
    if (billingMode) body.billing_mode = billingMode;
    if (appSource) body.app_source = appSource;
    if (maxEstimatedCapacityUnits !== undefined) {
      body.max_estimated_capacity_units = maxEstimatedCapacityUnits;
    }
    if (confirmCost !== undefined) body.confirm_cost = confirmCost;
    if (safeContentFilter !== undefined) body.safe_content_filter = safeContentFilter;
    if (params.referenceFidelity === true) body.reference_fidelity = true;
    if (mediaReferences !== undefined) body.media_references = mediaReferences;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...this.attributionHeaders(appSource, params.attribution, getUUID())
    };
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }

    const response = await this.request<CreativeWorkflowEnvelope>('/v1/creative-agent/workflows', {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: options.signal
    });
    return parseEnvelope<CreativeWorkflowRecord>(response, 'workflow');
  }

  /**
   * Resume a durable workflow that paused in `waiting_for_user`. The api
   * has already received the user's interactive content through whatever
   * upstream chat path the durable step was waiting on; this call is the
   * "kick the executor back into motion" knob. Returns the workflow
   * record at resume time plus a `resumed: true` flag.
   */
  async resume(
    workflowId: string,
    params: ResumeCreativeWorkflowParams = {},
    options: ResumeCreativeWorkflowOptions = {}
  ): Promise<ResumeCreativeWorkflowResult> {
    const tokenType = params.tokenType ?? params.token_type;
    const billingMode = params.billingMode ?? params.billing_mode;
    const appSource = params.appSource ?? params.app_source ?? this.client.appSource;
    const body: Record<string, unknown> = {};
    if (tokenType) body.token_type = tokenType;
    if (billingMode) body.billing_mode = billingMode;
    if (appSource) body.app_source = appSource;

    const response = await this.request<CreativeWorkflowEnvelope>(
      `/v1/creative-agent/workflows/${encodeURIComponent(workflowId)}/resume`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...this.attributionHeaders(appSource, params.attribution, getUUID())
        },
        body: JSON.stringify(body),
        signal: options.signal
      }
    );
    const workflow = parseEnvelope<CreativeWorkflowRecord>(response, 'workflow');
    const data = response.data as Record<string, unknown> | undefined;
    return { workflow, resumed: data?.resumed === true };
  }

  /**
   * Clone a completed (or partial-failure) workflow with fresh seeds.
   * Per-step seed overrides are sent via `seedOverrides`; any step not
   * listed receives a new random seed. Returns the new workflow record
   * plus the `clonedFromRunId` so callers can correlate the two runs.
   */
  async reseed(
    workflowId: string,
    params: ReseedCreativeWorkflowParams = {},
    options: ReseedCreativeWorkflowOptions = {}
  ): Promise<ReseedCreativeWorkflowResult> {
    const seedOverrides = params.seedOverrides ?? params.seed_overrides;
    const tokenType = params.tokenType ?? params.token_type;
    const billingMode = params.billingMode ?? params.billing_mode;
    const appSource = params.appSource ?? params.app_source ?? this.client.appSource;
    const body: Record<string, unknown> = {};
    if (seedOverrides) body.seed_overrides = seedOverrides;
    if (tokenType) body.token_type = tokenType;
    if (billingMode) body.billing_mode = billingMode;
    if (appSource) body.app_source = appSource;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...this.attributionHeaders(appSource, params.attribution, getUUID())
    };
    if (params.idempotencyKey) {
      headers['Idempotency-Key'] = params.idempotencyKey;
    }

    const response = await this.request<CreativeWorkflowEnvelope>(
      `/v1/creative-agent/workflows/${encodeURIComponent(workflowId)}/reseed`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: options.signal
      }
    );
    const workflow = parseEnvelope<CreativeWorkflowRecord>(response, 'workflow');
    const data = response.data as Record<string, unknown> | undefined;
    const reseedRaw =
      data && typeof data === 'object' && 'reseed' in data
        ? (data.reseed as Record<string, unknown>)
        : undefined;
    const clonedFromRunId =
      reseedRaw && typeof reseedRaw.cloned_from_run_id === 'string'
        ? (reseedRaw.cloned_from_run_id as string)
        : '';
    const steps = reseedRaw && Array.isArray(reseedRaw.steps) ? reseedRaw.steps : [];
    return {
      workflow,
      ...(data?.idempotent === true ? { idempotent: true } : {}),
      reseed: { clonedFromRunId, steps }
    };
  }

  async list(options: ListCreativeWorkflowOptions = {}): Promise<CreativeWorkflowRecord[]> {
    const response = await this.request<CreativeWorkflowEnvelope>(
      `/v1/creative-agent/workflows${toQuery({
        limit: options.limit,
        offset: options.offset
      })}`
    );
    return parseEnvelope<CreativeWorkflowRecord[]>(response, 'workflows');
  }

  async get(workflowId: string): Promise<CreativeWorkflowRecord> {
    const response = await this.request<CreativeWorkflowEnvelope>(
      `/v1/creative-agent/workflows/${encodeURIComponent(workflowId)}`
    );
    return parseEnvelope<CreativeWorkflowRecord>(response, 'workflow');
  }

  async events(workflowId: string): Promise<CreativeWorkflowEvent[]> {
    const response = await this.request<CreativeWorkflowEnvelope>(
      `/v1/creative-agent/workflows/${encodeURIComponent(workflowId)}/events`
    );
    return parseEnvelope<CreativeWorkflowEvent[]>(response, 'events');
  }

  async cancel(workflowId: string): Promise<CreativeWorkflowRecord> {
    const response = await this.request<CreativeWorkflowEnvelope>(
      `/v1/creative-agent/workflows/${encodeURIComponent(workflowId)}/cancel`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      }
    );
    return parseEnvelope<CreativeWorkflowRecord>(response, 'workflow');
  }

  async *streamEvents(
    workflowId: string,
    options: StreamCreativeWorkflowEventsOptions = {}
  ): AsyncIterableIterator<CreativeWorkflowSseEvent> {
    const after = options.after ?? options.lastEventId;
    const query = toQuery({ after });
    const headers: Record<string, string> = {
      Accept: 'text/event-stream'
    };
    if (options.lastEventId !== undefined) {
      headers['Last-Event-ID'] = String(options.lastEventId);
    }

    const response = await this.fetch(
      `/v1/creative-agent/workflows/${encodeURIComponent(workflowId)}/events/stream${query}`,
      {
        method: 'GET',
        headers,
        signal: options.signal
      }
    );

    if (!response.ok) {
      throw await this.toApiError(response);
    }
    if (!response.body) {
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split(/\r?\n\r?\n/);
        buffer = parts.pop() ?? '';

        for (const frame of parseCreativeWorkflowSseChunk(parts.join('\n\n'))) {
          yield frame;
          const data = frame.data as { status?: unknown } | null;
          if (data && isTerminalWorkflowStatus(data.status)) {
            await reader.cancel();
            return;
          }
        }
      }

      buffer += decoder.decode();
      for (const frame of parseCreativeWorkflowSseChunk(buffer)) {
        yield frame;
      }
    } finally {
      reader.releaseLock();
    }
  }

  private async request<T = CreativeWorkflowEnvelope>(
    path: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    const response = await this.fetch(path, options);
    if (!response.ok) {
      throw await this.toApiError(response);
    }
    return (await response.json()) as ApiResponse<T>;
  }

  private async fetch(path: string, options: RequestInit = {}): Promise<Response> {
    const check = isBrowserCookie(this.client.auth) && captureRequestSession(this.client.auth);
    const url = new URL(path, this.client.rest.baseUrl).toString();
    const authenticated = await this.client.auth.authenticateRequest(this.client.auth.renderRequest?.(path, options) ?? options);
    if (check) check();
    return fetchApi(this.client.rest, url, authenticated);
  }

  private async toApiError(response: Response): Promise<ApiError> {
    if (response.status === 401 && this.client.auth.isAuthenticated) {
      this.client.auth.clear();
    }
    const body = parseJsonResponse(await response.text()) as Record<string, unknown>;
    const payload =
      body.status === 'error' ? body : ((body.data as Record<string, unknown>) ?? body);
    this.client.auth.handleRenderReset?.(payload.errorCode);
    return new ApiError(
      response.status,
      {
        status: 'error',
        message: typeof payload.message === 'string' ? payload.message : response.statusText,
        errorCode: typeof payload.errorCode === 'number' ? payload.errorCode : 0,
        ...apiErrorExtras(payload)
      },
      response.headers.get('retry-after')
    );
  }
}

export default CreativeWorkflowsApi;
export * from './types.js';
