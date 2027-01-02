import ApiGroup, { ApiConfig } from '../ApiGroup.js';
import { ApiError } from '../ApiClient/index.js';
import {
  AuthenticatedData,
  JobTokensData,
  LLMJobResultData,
  LLMJobErrorData
} from '../ApiClient/WebSocketClient/events.js';
import type { ApiClientEvents } from '../ApiClient/events.js';
import ErrorCode from '../ApiClient/WebSocketClient/ErrorCode.js';
import ChatJobError, { extractChatJobErrorFields } from './ChatJobError.js';
import ChatStream from './ChatStream.js';
import ChatToolsApi from './ChatTools.js';
import { isSogniToolCall } from './tools.js';
import {
  ChatCompletionParams,
  ChatCompletionChunk,
  ChatCompletionResult,
  ChatJobStateEvent,
  ChatRequestMessage,
  ChatMessage,
  ChatRunEvent,
  ChatRunRecord,
  HostedChatCompletionParams,
  ConfirmChatRunCostParams,
  HostedChatCompletionResult,
  HostedToolExecutionParams,
  HostedToolExecutionResult,
  LLMCostEstimation,
  LLMEstimateResponse,
  LLMModelInfo,
  StartChatRunParams,
  StreamChatRunEventsOptions,
  ToolCall,
  ToolExecutionOptions,
  ToolExecutionResult,
  ToolHistoryEntry
} from './types.js';
import { apiErrorExtras, parseRetryAfterHeader } from '../lib/apiErrorFields.js';
import getUUID from '../lib/getUUID.js';
import { captureRequestSession } from '../lib/requestSession.js';
import { fetchWithCredentials } from '../lib/fetchWithCredentials.js';
import type ProjectsApi from '../Projects/index.js';
import { mediaInputToInlineDataUri } from '../lib/mediaValidation.js';
import { workloadAttributionToWireFields } from '../lib/attribution.js';
import type { WorkloadAttributionInput } from '../types/attribution.js';

/**
 * How long a stream that was open when the socket dropped may stay silent
 * before it is failed as `transport_lost`. The server keeps an in-flight LLM job
 * for 30 s after its artist disconnects and rebinds it if the same app-id
 * returns; after that the job is gone. Newer servers answer sooner by listing
 * the surviving jobs in the `authenticated` frame.
 */
const LLM_TRANSPORT_GRACE_MS = 35000;
const TRANSPORT_LOST_MESSAGE =
  'The connection to Sogni dropped and this request did not survive it. Send it again.';

const MAX_VISION_IMAGE_COUNT = 20;
const MAX_VISION_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VISION_IMAGE_LONGEST_SIDE = 1024;
const EXTERNAL_CHAT_RUN_MEDIA_URL = /^https?:\/\//i;
const INLINE_CHAT_RUN_MEDIA_URL = /^data:/i;
const CHAT_RUN_MEDIA_CONTEXT_FIELDS = [
  'images',
  'videos',
  'audio',
  'uploadedImages',
  'uploadedVideos',
  'uploadedAudio'
] as const;

async function normalizeVisionImageDataUri(input: string): Promise<string> {
  return mediaInputToInlineDataUri(input, 'image', {
    maxBytes: MAX_VISION_IMAGE_BYTES,
    maxImageLongestSide: MAX_VISION_IMAGE_LONGEST_SIDE
  });
}

async function normalizeVisionMessages(messages: ChatMessage[]): Promise<ChatMessage[]> {
  let imageCount = 0;
  return Promise.all(
    messages.map(async (msg) => {
      if (!Array.isArray(msg.content)) {
        return msg;
      }

      return {
        ...msg,
        content: await Promise.all(
          msg.content.map(async (part) => {
            if (part.type !== 'image_url') {
              return part;
            }

            imageCount += 1;
            if (imageCount > MAX_VISION_IMAGE_COUNT) {
              throw new Error(
                `A maximum of ${MAX_VISION_IMAGE_COUNT} vision images is allowed per request`
              );
            }

            return {
              type: 'image_url' as const,
              image_url: {
                url: await normalizeVisionImageDataUri(part.image_url.url),
                ...(part.image_url.detail && { detail: part.image_url.detail })
              }
            };
          })
        )
      };
    })
  );
}

function chatRunMediaUrlViolation(path: string, value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (INLINE_CHAT_RUN_MEDIA_URL.test(trimmed)) return path;
  if (!EXTERNAL_CHAT_RUN_MEDIA_URL.test(trimmed)) return path;
  return null;
}

function collectChatRunMessageMediaViolations(messages: unknown[]): string[] {
  const violations: string[] = [];
  messages.forEach((message, messageIndex) => {
    if (!message || typeof message !== 'object' || Array.isArray(message)) return;
    const content = (message as { content?: unknown }).content;
    if (!Array.isArray(content)) return;
    content.forEach((part, partIndex) => {
      if (!part || typeof part !== 'object' || Array.isArray(part)) return;
      if ((part as { type?: unknown }).type !== 'image_url') return;
      const imageUrl = (part as { image_url?: unknown }).image_url;
      if (!imageUrl || typeof imageUrl !== 'object' || Array.isArray(imageUrl)) return;
      const violation = chatRunMediaUrlViolation(
        `messages[${messageIndex}].content[${partIndex}].image_url.url`,
        (imageUrl as { url?: unknown }).url
      );
      if (violation) violations.push(violation);
    });
  });
  return violations;
}

function collectChatRunMediaReferenceViolations(mediaReferences: unknown[] | undefined): string[] {
  if (!Array.isArray(mediaReferences)) return [];
  const violations: string[] = [];
  mediaReferences.forEach((reference, index) => {
    if (!reference || typeof reference !== 'object' || Array.isArray(reference)) return;
    const record = reference as { url?: unknown; dataUri?: unknown; data_uri?: unknown };
    const urlViolation = chatRunMediaUrlViolation(`mediaReferences[${index}].url`, record.url);
    if (urlViolation) violations.push(urlViolation);
    if (typeof record.dataUri === 'string' && record.dataUri.trim()) {
      violations.push(`mediaReferences[${index}].dataUri`);
    }
    if (typeof record.data_uri === 'string' && record.data_uri.trim()) {
      violations.push(`mediaReferences[${index}].data_uri`);
    }
  });
  return violations;
}

function collectChatRunMediaContextViolations(
  mediaContext: StartChatRunParams['mediaContext'] | undefined
): string[] {
  if (!mediaContext) return [];
  const violations: string[] = [];
  for (const field of CHAT_RUN_MEDIA_CONTEXT_FIELDS) {
    const values = mediaContext[field];
    if (!Array.isArray(values)) continue;
    values.forEach((value, index) => {
      const violation = chatRunMediaUrlViolation(`mediaContext.${field}[${index}]`, value);
      if (violation) violations.push(violation);
    });
  }
  return violations;
}

function assertChatRunUsesExternalMedia(params: StartChatRunParams): void {
  const violations = [
    ...collectChatRunMessageMediaViolations(params.messages),
    ...collectChatRunMediaReferenceViolations(params.mediaReferences),
    ...collectChatRunMediaContextViolations(params.mediaContext)
  ];
  if (violations.length === 0) return;
  throw new Error(
    `Durable chat runs do not support inline base64/data URI media. Upload media first and pass HTTP(S) URLs instead. Offending field(s): ${violations.join(', ')}`
  );
}

function createAutoToolMediaContext(
  messages: ChatMessage[]
): NonNullable<ToolExecutionOptions['mediaContext']> {
  const uploadedImages: string[] = [];
  for (const message of messages) {
    if (!Array.isArray(message.content)) continue;
    for (const part of message.content) {
      if (part.type === 'image_url' && part.image_url.url.trim()) {
        uploadedImages.push(part.image_url.url);
      }
    }
  }
  return { images: [], videos: [], audio: [], uploadedImages };
}

function appendAutoToolMediaResults(
  mediaContext: NonNullable<ToolExecutionOptions['mediaContext']>,
  results: ToolExecutionResult[]
): void {
  const imageTools = new Set(['generate_image', 'edit_image']);
  const videoTools = new Set(['generate_video', 'sound_to_video', 'video_to_video']);
  for (const result of results) {
    if (!result.success || result.resultUrls.length === 0) continue;
    if (imageTools.has(result.toolName)) {
      mediaContext.images!.push(...result.resultUrls);
    } else if (videoTools.has(result.toolName)) {
      mediaContext.videos!.push(...result.resultUrls);
    } else if (result.toolName === 'generate_music') {
      mediaContext.audio!.push(...result.resultUrls);
    }
  }
}

export interface ChatApiEvents {
  /** Emitted for each token chunk received during streaming */
  token: ChatCompletionChunk;
  /** Emitted when a chat completion finishes */
  completed: ChatCompletionResult;
  /** Emitted when a chat completion fails */
  error: {
    jobID: string;
    error: string;
    /**
     * Server error code as a string (e.g. `'4080'`) when the failure carries
     * one — see `SUBSCRIPTION_ERROR_CODES` for subscription denials.
     */
    errorCode?: string;
    message: string;
    workerName?: string;
  };
  /** Emitted when the job state changes (queued, assigned to worker, started, etc.) */
  jobState: ChatJobStateEvent;
  /** Emitted when the available LLM models list is updated from the network */
  modelsUpdated: Record<string, LLMModelInfo>;
}

/**
 * Chat API for LLM text generation via the Sogni Supernet.
 *
 * Provides OpenAI-compatible chat completion interface using Sogni's
 * decentralized LLM worker network.
 *
 * Usage:
 * ```typescript
 * // Streaming
 * const stream = await sogni.chat.completions.create({
 *   model: 'qwen3.6-35b-a3b-gguf-iq4xs',
 *   messages: [{ role: 'user', content: 'Hello!' }],
 *   stream: true,
 * });
 * for await (const chunk of stream) {
 *   process.stdout.write(chunk.content);
 * }
 *
 * // Non-streaming
 * const result = await sogni.chat.completions.create({
 *   model: 'qwen3.6-35b-a3b-gguf-iq4xs',
 *   messages: [{ role: 'user', content: 'Hello!' }],
 * });
 * console.log(result.content);
 * ```
 */
class ChatApi extends ApiGroup<ChatApiEvents> {
  private activeStreams = new Map<string, ChatStream>();
  /** Jobs whose request has not reached the socket yet (`send` may be waiting out a reconnect). */
  private unsentJobs = new Set<string>();
  /** Jobs that were in flight when the transport dropped and have not been confirmed alive since. */
  private jobsAwaitingReconnect = new Set<string>();
  private transportGraceTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * Transport-recovery timing. Overridable so regression scripts can run the
   * flow in milliseconds.
   * @internal
   */
  _transportTuning = { graceMs: LLM_TRANSPORT_GRACE_MS };
  private availableLLMModels: Record<string, LLMModelInfo> = {};

  /**
   * Tool execution API for Sogni platform tools (image, video, music generation).
   *
   * @example
   * ```typescript
   * // Execute a single Sogni tool call
   * const result = await sogni.chat.tools.execute(toolCall);
   *
   * // Execute all tool calls from a completion
   * const results = await sogni.chat.tools.executeAll(toolCalls, {
   *   onToolCall: async (tc) => customHandler(tc), // for non-Sogni tools
   * });
   * ```
   */
  tools: ChatToolsApi;

  completions: {
    create: ((params: ChatCompletionParams & { stream: true }) => Promise<ChatStream>) &
      ((params: ChatCompletionParams & { stream?: false }) => Promise<ChatCompletionResult>) &
      ((params: ChatCompletionParams) => Promise<ChatStream | ChatCompletionResult>);
  };

  /**
   * Hosted REST chat completion (`POST /v1/chat/completions`). The API
   * executes any eligible hosted tools server-side and returns the
   * final result within the request lifetime.
   */
  hosted: {
    create: (params: HostedChatCompletionParams) => Promise<HostedChatCompletionResult>;
    executeTool: (params: HostedToolExecutionParams) => Promise<HostedToolExecutionResult>;
  };

  /**
   * Durable hosted chat runs (`POST /v1/chat/runs`). A run is submitted
   * and persisted server-side; the executor drives the LLM/tool loop
   * without requiring the client to stay connected. Clients can
   * disconnect and reattach via SSE `Last-Event-ID` replay or fetch
   * the final snapshot.
   *
   * - `create` returns the persisted run record immediately (202).
   * - `get` reads the current run state.
   * - `cancel` flips the run to `cancelled` and aborts in-flight work.
   * - `streamEvents` yields `ChatRunEvent`s via SSE.
   */
  runs: {
    create: (params: StartChatRunParams) => Promise<ChatRunRecord>;
    get: (runId: string) => Promise<ChatRunRecord>;
    cancel: (runId: string, reason?: string) => Promise<ChatRunRecord>;
    /**
     * Resume a run paused for cost approval (`status: 'waiting_for_user'`,
     * `waiting.reason: 'cost_approval_required'`). Pass the user's decision
     * and optional override args. The cloud either dispatches the paused
     * tool calls (confirm) or short-circuits them with a cancelled result.
     *
     * To confirm, send `toolCallId` and `acceptedCostPreview` from
     * `run.waiting.details` (or `payload.details` on the
     * `run_waiting_for_user` event) after showing the preview to the user.
     * The server rejects a confirm without the preview (HTTP 400) or with a
     * stale one (HTTP 409). Cancel needs only `toolCallId`.
     */
    confirmCost: (runId: string, params: ConfirmChatRunCostParams) => Promise<ChatRunRecord>;
    streamEvents: (
      runId: string,
      options?: StreamChatRunEventsOptions
    ) => AsyncIterableIterator<ChatRunEvent>;
  };

  constructor(config: ApiConfig, projects?: ProjectsApi) {
    super(config);

    // Bind the socket events — use llmJobResult/llmJobError to avoid conflicting with ProjectsApi handlers
    this.client.socket.on('jobTokens', this.handleJobTokens.bind(this));
    this.client.socket.on('llmJobResult', this.handleJobResult.bind(this));
    this.client.socket.on('llmJobError', this.handleJobError.bind(this));
    this.client.socket.on('jobState', this.handleJobState.bind(this));
    this.client.socket.on('swarmLLMModels', this.handleSwarmLLMModels.bind(this));
    this.client.socket.on('authenticated', this.handleSocketAuthenticated.bind(this));
    this.client.on('connecting', this.handleTransportLost.bind(this));
    this.client.on('disconnected', this.handleTransportClosed.bind(this));
    let sessionVersion = this.client.auth?.sessionVersion;
    const clearPreviousSession = () => {
      if (sessionVersion === this.client.auth?.sessionVersion) return;
      sessionVersion = this.client.auth?.sessionVersion;
      for (const jobID of this.activeStreams.keys()) {
        this.handleJobError({
          jobID,
          error: 'session_ended',
          error_message: 'The account session ended before this chat request completed.'
        } as LLMJobErrorData);
      }
      this.jobsAwaitingReconnect.clear();
      this.clearTransportGraceTimer();
    };
    this.client.auth?.on('updated', clearPreviousSession);
    this.client.auth?.on('sessionChanged', clearPreviousSession);

    // Set up the completions namespace (mimics OpenAI SDK structure)
    this.completions = {
      create: this.createCompletion.bind(this) as any
    };
    this.hosted = {
      create: this.createHostedCompletion.bind(this),
      executeTool: this.executeHostedTool.bind(this)
    };
    this.runs = {
      create: this.createChatRun.bind(this),
      get: this.getChatRun.bind(this),
      cancel: this.cancelChatRun.bind(this),
      confirmCost: this.confirmChatRunCost.bind(this),
      streamEvents: this.streamChatRunEvents.bind(this)
    };

    // Set up the tools API (requires ProjectsApi for media generation).
    // When ProjectsApi is not provided, tool execution methods will throw at runtime.
    this.tools = new ChatToolsApi(projects!, this.client.auth);
  }

  /** Available LLM models and their worker counts */
  get models(): Record<string, LLMModelInfo> {
    return { ...this.availableLLMModels };
  }

  /**
   * Wait for available LLM models to be received from the network.
   * Resolves immediately if models are already available.
   * @param timeout - timeout in milliseconds until the promise is rejected (default: 10000)
   */
  waitForModels(timeout = 10000): Promise<Record<string, LLMModelInfo>> {
    if (Object.keys(this.availableLLMModels).length > 0) {
      return Promise.resolve({ ...this.availableLLMModels });
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const timeoutId = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.off('modelsUpdated', handler);
          reject(new Error('Timeout waiting for LLM models'));
        }
      }, timeout);

      const handler = (models: Record<string, LLMModelInfo>) => {
        if (Object.keys(models).length > 0 && !settled) {
          settled = true;
          clearTimeout(timeoutId);
          this.off('modelsUpdated', handler);
          resolve(models);
        }
      };

      this.on('modelsUpdated', handler);
    });
  }

  /**
   * Estimate the cost of a chat completion request before submitting it.
   *
   * Uses the same token estimation formula as the server:
   * input tokens ≈ ceil(JSON.stringify(messages).length / 4)
   *
   * @example
   * ```typescript
   * const estimate = await sogni.chat.estimateCost({
   *   model: 'qwen3.6-35b-a3b-gguf-iq4xs',
   *   messages: [{ role: 'user', content: 'Hello!' }],
   *   think: true,
   *   taskProfile: 'reasoning',
   * });
   * console.log(`Estimated cost: ${estimate.costInToken.toFixed(6)}`);
   * ```
   */
  async estimateCost(params: {
    model: string;
    messages: ChatMessage[];
    max_tokens?: number;
    tokenType?: 'sogni' | 'spark';
    think?: boolean;
    taskProfile?: 'general' | 'coding' | 'reasoning';
  }): Promise<LLMCostEstimation> {
    const assertSession = captureRequestSession(this.client.auth);
    const normalizedMessages = await normalizeVisionMessages(params.messages);
    assertSession();
    const tokenType = params.tokenType || 'sogni';
    const inputTokens = Math.ceil(
      JSON.stringify(this.stripImageDataForEstimation(normalizedMessages)).length / 4
    );
    const maxOutputTokens = this.resolveEstimatedMaxOutputTokens(params);
    const pathParams = [tokenType, params.model, inputTokens, maxOutputTokens];
    const path = pathParams.map((p) => encodeURIComponent(p)).join('/');
    const r = await this.client.socket.get<LLMEstimateResponse>(`/api/v1/job-llm/estimate/${path}`);
    return {
      costInUSD: r.quote.costInUSD,
      costInSogni: r.quote.costInSogni,
      costInSpark: r.quote.costInSpark,
      costInToken: r.quote.costInToken,
      inputTokens: r.quote.inputTokens,
      outputTokens: r.quote.outputTokens
    };
  }

  private resolveEstimatedMaxOutputTokens(params: {
    model: string;
    max_tokens?: number;
    think?: boolean;
    taskProfile?: 'general' | 'coding' | 'reasoning';
  }): number {
    if (typeof params.max_tokens === 'number' && Number.isFinite(params.max_tokens)) {
      return params.max_tokens;
    }

    const modelInfo = this.availableLLMModels[params.model];
    const defaultFromModel = modelInfo?.maxOutputTokens?.default;
    const thinkingComplexDefault = modelInfo?.maxOutputTokens?.thinkingComplexDefault;
    const isComplexThinking =
      params.think === true &&
      (params.taskProfile === 'coding' || params.taskProfile === 'reasoning');

    if (
      isComplexThinking &&
      typeof thinkingComplexDefault === 'number' &&
      Number.isFinite(thinkingComplexDefault)
    ) {
      return thinkingComplexDefault;
    }

    if (typeof defaultFromModel === 'number' && Number.isFinite(defaultFromModel)) {
      return defaultFromModel;
    }

    return 4096;
  }

  private handleSwarmLLMModels(data: Record<string, number | LLMModelInfo>): void {
    const models: Record<string, LLMModelInfo> = {};
    for (const [modelId, value] of Object.entries(data)) {
      if (typeof value === 'number') {
        // Legacy format: { modelId: workerCount }
        models[modelId] = { workers: value };
      } else {
        models[modelId] = value;
      }
    }
    this.availableLLMModels = models;
    this.emit('modelsUpdated', this.availableLLMModels);
  }

  /**
   * Strip base64 image data from messages before token estimation.
   * Prevents megabytes of base64 data from inflating the JSON.stringify().length / 4 calculation.
   */
  private stripImageDataForEstimation(messages: ChatMessage[]): ChatMessage[] {
    return messages.map((msg) => {
      if (!Array.isArray(msg.content)) return msg;
      return {
        ...msg,
        content: msg.content.map((part) => {
          if (part.type === 'image_url') {
            return {
              type: 'image_url' as const,
              image_url: {
                url: '[image]',
                ...(part.image_url.detail && { detail: part.image_url.detail })
              }
            };
          }
          return part;
        })
      };
    });
  }

  /**
   * Build `chat_template_kwargs` from the `think` parameter.
   * Returns `undefined` when `think` is omitted (server defaults apply).
   */
  private buildChatTemplateKwargs(think?: boolean): Record<string, unknown> | undefined {
    if (think === undefined) return undefined;
    return { enable_thinking: think };
  }

  private normalizeSogniToolsMode(
    value: ChatCompletionParams['sogni_tools'] | string | undefined
  ): ChatRequestMessage['sogni_tools'] | undefined {
    return typeof value === 'string' && value.trim().toLowerCase() === 'rich'
      ? 'creative-tools'
      : (value as ChatRequestMessage['sogni_tools']);
  }

  private async createCompletion(
    params: ChatCompletionParams
  ): Promise<ChatStream | ChatCompletionResult> {
    // Handle autoExecuteTools (non-streaming only)
    if (params.autoExecuteTools) {
      if (params.stream) {
        throw new Error(
          'autoExecuteTools is not supported with stream: true. ' +
            'Use chat.tools.executeAll() manually in your streaming loop instead.'
        );
      }
      return this.createCompletionWithAutoTools(params);
    }

    return this.createSingleCompletion(params);
  }

  private async createHostedCompletion(
    params: HostedChatCompletionParams
  ): Promise<HostedChatCompletionResult> {
    const assertSession = captureRequestSession(this.client.auth);
    if (params.stream) {
      throw new Error('chat.hosted.create currently supports non-streaming requests only.');
    }

    const normalizedMessages = await normalizeVisionMessages(params.messages);
    assertSession();
    const chatTemplateKwargs =
      params.chat_template_kwargs ?? this.buildChatTemplateKwargs(params.think);
    const appSource = params.app_source ?? params.appSource ?? this.client.appSource;
    const attributionHeaders = this.attributionHeaders(appSource, params.attribution, getUUID());
    try {
      return await this.client.rest.post<HostedChatCompletionResult>(
        '/v1/chat/completions',
        {
          model: params.model,
          messages: normalizedMessages,
          app_source: appSource,
          max_tokens: params.max_tokens,
          temperature: params.temperature,
          top_p: params.top_p,
          top_k: params.top_k,
          min_p: params.min_p,
          repetition_penalty: params.repetition_penalty,
          frequency_penalty: params.frequency_penalty,
          presence_penalty: params.presence_penalty,
          stop: params.stop,
          token_type: params.token_type ?? params.tokenType,
          ...(params.billingMode && { billingMode: params.billingMode }),
          tools: params.tools,
          tool_choice: params.tool_choice,
          sogni_tools: this.normalizeSogniToolsMode(params.sogni_tools),
          sogni_tool_execution: params.sogni_tool_execution,
          task_profile: params.task_profile ?? params.taskProfile,
          media_references: params.media_references ?? params.mediaReferences,
          api_media_references: params.api_media_references ?? params.apiMediaReferences,
          ...(params.safe_content_filter !== undefined || params.safeContentFilter !== undefined
            ? { safe_content_filter: params.safe_content_filter ?? params.safeContentFilter }
            : {}),
          ...(chatTemplateKwargs && { chat_template_kwargs: chatTemplateKwargs }),
          ...(params.response_format && { response_format: params.response_format })
        },
        { timeoutMs: 300000, headers: attributionHeaders }
      );
    } catch (error) {
      // Re-throw recognized chat-job error bodies (e.g. subscription
      // denials) as ChatJobError so apps can branch on code/errorType.
      // Unrecognized failures pass through as the original ApiError.
      if (error instanceof ApiError) {
        const extracted = extractChatJobErrorFields(error.payload);
        if (extracted) {
          throw new ChatJobError(error.message || extracted.message || 'Chat completion failed', {
            code: extracted.code,
            errorType: extracted.errorType,
            status: error.status,
            payload: error.payload,
            subscriptionLimit: extracted.subscriptionLimit,
            requiredPlans: extracted.requiredPlans,
            feature: extracted.feature,
            limitation: extracted.limitation
          });
        }
      }
      throw error;
    }
  }

  private async executeHostedTool(
    params: HostedToolExecutionParams
  ): Promise<HostedToolExecutionResult> {
    const appSource = params.app_source ?? params.appSource ?? this.client.appSource;
    return this.client.rest.post<HostedToolExecutionResult>(
      '/v1/creative-agent/tools/execute',
      {
        tool: params.tool,
        arguments: params.arguments,
        ...(params.referenceFidelity === true ? { referenceFidelity: true } : {}),
        app_source: appSource,
        token_type: params.token_type ?? params.tokenType,
        ...(params.safe_content_filter !== undefined || params.safeContentFilter !== undefined
          ? { safe_content_filter: params.safe_content_filter ?? params.safeContentFilter }
          : {})
      },
      {
        timeoutMs: 300000,
        headers: this.attributionHeaders(appSource, params.attribution, getUUID())
      }
    );
  }

  private async chatRunFetch(path: string, options: RequestInit = {}): Promise<Response> {
    const assertSession = captureRequestSession(this.client.auth);
    const url = new URL(path, this.client.rest.baseUrl).toString();
    const controller = new AbortController();
    const cancelChangedSession = () => {
      try {
        assertSession();
      } catch (error) {
        controller.abort(error);
      }
    };
    const cancelRequested = () => controller.abort(options.signal?.reason);
    const offAuth = this.client.auth?.on('updated', cancelChangedSession);
    const offSession = this.client.auth?.on('sessionChanged', cancelChangedSession);
    if (options.signal?.aborted) cancelRequested();
    else options.signal?.addEventListener('abort', cancelRequested, { once: true });
    try {
      const request = this.client.auth.renderRequest?.(path, options) ?? options;
      const authenticated = await this.authenticateApiRequest(url, request);
      assertSession();
      const response = await fetchWithCredentials(url, {
        ...authenticated,
        signal: controller.signal
      });
      try {
        assertSession();
      } catch (error) {
        void response.body?.cancel().catch(() => undefined);
        throw error;
      }
      return response;
    } finally {
      offAuth?.();
      offSession?.();
      options.signal?.removeEventListener('abort', cancelRequested);
    }
  }

  private async chatRunJson<T>(path: string, options: RequestInit = {}): Promise<T> {
    const assertSession = captureRequestSession(this.client.auth);
    const response = await this.chatRunFetch(path, options);
    if (!response.ok) {
      const text = await response.text();
      assertSession();
      let payload: Record<string, unknown> | undefined;
      try {
        payload = text ? (JSON.parse(text) as Record<string, unknown>) : undefined;
      } catch {
        payload = { message: text };
      }
      const changed = this.client.rest._checkAccountError?.(payload?.errorCode);
      if (changed) return changed;
      this.client.auth.handleRenderReset?.(payload?.errorCode);
      const message =
        (payload && typeof payload.message === 'string' && payload.message) ||
        response.statusText ||
        `Chat run request failed with status ${response.status}`;
      // Same message as before; recognized chat-job error bodies (e.g.
      // subscription denials) additionally surface typed code/errorType.
      const extracted = extractChatJobErrorFields(payload);
      if (extracted) {
        throw new ChatJobError(message, {
          code: extracted.code,
          errorType: extracted.errorType,
          status: response.status,
          payload,
          subscriptionLimit: extracted.subscriptionLimit,
          requiredPlans: extracted.requiredPlans,
          feature: extracted.feature,
          limitation: extracted.limitation
        });
      }
      const err = new Error(message) as Error & {
        status?: number;
        retryAfter?: number;
        details?: Record<string, unknown>;
      };
      err.status = response.status;
      // Same contract as ApiError: the server's wait in seconds (body first,
      // then the Retry-After header) and any structured context it attached.
      const extras = apiErrorExtras(payload);
      const retryAfter =
        extras.retryAfter ?? parseRetryAfterHeader(response.headers.get('retry-after'));
      if (retryAfter !== undefined) err.retryAfter = retryAfter;
      if (extras.details) err.details = extras.details;
      throw err;
    }
    const body = (await response.json()) as T;
    assertSession();
    return body;
  }

  /**
   * Submit a durable hosted chat run. Returns the persisted run record;
   * the executor drives the LLM/tool loop server-side.
   */
  private async createChatRun(params: StartChatRunParams): Promise<ChatRunRecord> {
    assertChatRunUsesExternalMedia(params);
    const appSource = params.appSource ?? this.client.appSource;
    const operationId = getUUID();
    const body: Record<string, unknown> = {
      messages: params.messages,
      ...(params.tools ? { tools: params.tools } : {}),
      ...(params.toolChoice !== undefined ? { tool_choice: params.toolChoice } : {}),
      ...(params.model ? { model: params.model } : {}),
      ...(params.sampling ? { sampling: params.sampling } : {}),
      ...(params.mediaReferences ? { media_references: params.mediaReferences } : {}),
      ...(params.mediaContext ? { media_context: params.mediaContext } : {}),
      ...(params.maxEstimatedCapacityUnits !== undefined
        ? { max_estimated_capacity_units: params.maxEstimatedCapacityUnits }
        : {}),
      ...(params.confirmCost !== undefined ? { confirm_cost: params.confirmCost } : {}),
      ...(params.sessionId ? { session_id: params.sessionId } : {}),
      ...(params.clientMessageId ? { client_message_id: params.clientMessageId } : {}),
      ...(params.tokenType ? { token_type: params.tokenType } : {}),
      ...(params.billingMode ? { billing_mode: params.billingMode } : {}),
      ...(appSource ? { app_source: appSource } : {}),
      ...(params.runtimeConfig ? { runtime_config: params.runtimeConfig } : {})
    };
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...this.attributionHeaders(appSource, params.attribution, operationId)
    };
    if (params.idempotencyKey) headers['Idempotency-Key'] = params.idempotencyKey;
    const response = await this.chatRunJson<{
      status: string;
      data: { run: ChatRunRecord; idempotent?: boolean };
    }>('/v1/chat/runs', {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });
    return response.data.run;
  }

  /** Read a persisted chat run record. */
  private async getChatRun(runId: string): Promise<ChatRunRecord> {
    const response = await this.chatRunJson<{ status: string; data: { run: ChatRunRecord } }>(
      `/v1/chat/runs/${encodeURIComponent(runId)}`
    );
    return response.data.run;
  }

  /** Cancel an in-flight chat run. */
  private async cancelChatRun(runId: string, reason?: string): Promise<ChatRunRecord> {
    const response = await this.chatRunJson<{ status: string; data: { run: ChatRunRecord } }>(
      `/v1/chat/runs/${encodeURIComponent(runId)}/cancel`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reason ? { reason } : {})
      }
    );
    return response.data.run;
  }

  /**
   * Resume a chat run paused for cost approval. Posts the user's decision
   * (confirm/cancel + optional override args) and returns the updated run
   * record. `acceptedCostPreview` is forwarded exactly as the caller passed
   * it; the SDK never reads the current preview and accepts it on the
   * user's behalf. Errors with HTTP 4xx when the run isn't awaiting cost
   * approval, the `toolCallId` doesn't match the pending tool, or a confirm
   * is missing or carries a stale `acceptedCostPreview`.
   */
  private async confirmChatRunCost(
    runId: string,
    params: ConfirmChatRunCostParams
  ): Promise<ChatRunRecord> {
    const body: Record<string, unknown> = {
      tool_call_id: params.toolCallId,
      decision: params.decision,
      ...(params.acceptedCostPreview ? { acceptedCostPreview: params.acceptedCostPreview } : {}),
      ...(params.overrides ? { overrides: params.overrides } : {}),
      ...(params.reason ? { reason: params.reason } : {})
    };
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.idempotencyKey) headers['Idempotency-Key'] = params.idempotencyKey;
    const response = await this.chatRunJson<{ status: string; data: { run: ChatRunRecord } }>(
      `/v1/chat/runs/${encodeURIComponent(runId)}/confirm-cost`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
      }
    );
    return response.data.run;
  }

  /**
   * SSE iterator over chat-run events. Honors `Last-Event-ID` for replay.
   * Yields events as `ChatRunEvent`. Caller is responsible for breaking
   * the loop when they see a terminal `run_*` event type they care about.
   */
  private async *streamChatRunEvents(
    runId: string,
    options: StreamChatRunEventsOptions = {}
  ): AsyncIterableIterator<ChatRunEvent> {
    const checkSession = captureRequestSession(this.client.auth);
    const assertSession = () => {
      checkSession();
      if (options.signal?.aborted) {
        throw options.signal.reason ?? new DOMException('The request was aborted', 'AbortError');
      }
    };
    const headers: Record<string, string> = { Accept: 'text/event-stream' };
    if (options.lastEventId !== undefined && Number.isFinite(options.lastEventId)) {
      headers['Last-Event-ID'] = String(options.lastEventId);
    }
    const response = await this.chatRunFetch(
      `/v1/chat/runs/${encodeURIComponent(runId)}/events/stream`,
      { headers, signal: options.signal }
    );
    if (!response.ok || !response.body) {
      throw new Error(`Chat run event stream failed with status ${response.status}`);
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    const cancelChangedSession = () => {
      try {
        assertSession();
      } catch {
        // Cancel an idle read as well as rejecting buffered events. Merely
        // checking after read() leaves callers waiting when no event arrives.
        void reader.cancel().catch(() => undefined);
      }
    };
    const offAuth = this.client.auth?.on('updated', cancelChangedSession);
    const offSession = this.client.auth?.on('sessionChanged', cancelChangedSession);
    options.signal?.addEventListener('abort', cancelChangedSession, { once: true });

    const findFrameBoundary = (source: string): { index: number; length: number } | null => {
      const lf = source.indexOf('\n\n');
      const crlf = source.indexOf('\r\n\r\n');
      if (lf === -1 && crlf === -1) return null;
      if (lf === -1) return { index: crlf, length: 4 };
      if (crlf === -1 || lf < crlf) return { index: lf, length: 2 };
      return { index: crlf, length: 4 };
    };

    const yieldFrame = (frame: string): ChatRunEvent | null => {
      if (!frame.trim() || frame.startsWith(':')) return null;
      let eventName = 'message';
      let data = '';
      for (const rawLine of frame.split(/\r?\n/)) {
        if (rawLine.startsWith('event:')) eventName = rawLine.slice(6).trim();
        else if (rawLine.startsWith('data:')) data += (data ? '\n' : '') + rawLine.slice(5).trim();
      }
      if (eventName === 'run_status' || !data) return null;
      try {
        return JSON.parse(data) as ChatRunEvent;
      } catch {
        return null;
      }
    };

    try {
      assertSession();
      while (true) {
        const { value, done } = await reader.read();
        assertSession();
        if (done) {
          const remaining = buffer.trim();
          if (remaining) {
            const parsed = yieldFrame(remaining);
            if (parsed) yield parsed;
          }
          return;
        }
        buffer += decoder.decode(value, { stream: true });
        let boundary = findFrameBoundary(buffer);
        while (boundary !== null) {
          const frame = buffer.slice(0, boundary.index);
          buffer = buffer.slice(boundary.index + boundary.length);
          boundary = findFrameBoundary(buffer);
          const parsed = yieldFrame(frame);
          if (parsed) {
            assertSession();
            yield parsed;
          }
        }
      }
    } finally {
      offAuth?.();
      offSession?.();
      options.signal?.removeEventListener('abort', cancelChangedSession);
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  }

  /**
   * Send a single chat completion request (no auto tool execution).
   */
  private async createSingleCompletion(
    params: ChatCompletionParams
  ): Promise<ChatStream | ChatCompletionResult> {
    const jobID = getUUID();
    const checkSession = captureRequestSession(this.client.auth);
    const assertSession = () => {
      try {
        checkSession();
      } catch {
        throw new ChatJobError('The account session ended before this chat request completed.', {
          errorType: 'session_ended',
          jobID
        });
      }
    };
    const renderSession = params.renderSession;
    const normalizedMessages = await normalizeVisionMessages(params.messages);
    assertSession();

    // Build chat_template_kwargs from think parameter
    const chatTemplateKwargs = this.buildChatTemplateKwargs(params.think);

    const request: ChatRequestMessage = {
      jobID,
      type: 'llm',
      ...(renderSession ? { renderSession } : {}),
      model: params.model,
      messages: normalizedMessages,
      appSource: params.appSource || this.client.appSource,
      max_tokens: params.max_tokens,
      temperature: params.temperature,
      top_p: params.top_p,
      top_k: params.top_k,
      min_p: params.min_p,
      stream: params.stream,
      repetition_penalty: params.repetition_penalty,
      frequency_penalty: params.frequency_penalty,
      presence_penalty: params.presence_penalty,
      stop: params.stop,
      tokenType: params.tokenType,
      ...(params.safeContentFilter !== undefined
        ? { safeContentFilter: params.safeContentFilter }
        : {}),
      ...(params.billingMode && { billingMode: params.billingMode }),
      tools: params.tools,
      tool_choice: params.tool_choice,
      sogni_tools: this.normalizeSogniToolsMode(params.sogni_tools),
      sogni_tool_execution: params.sogni_tool_execution,
      taskProfile: params.taskProfile,
      ...(chatTemplateKwargs && { chat_template_kwargs: chatTemplateKwargs }),
      ...(params.response_format && { response_format: params.response_format }),
      ...workloadAttributionToWireFields(this.resolveWorkloadAttribution(params.attribution, jobID))
    };

    const stream = new ChatStream(jobID);
    this.activeStreams.set(jobID, stream);

    // Send the job request via socket
    let sendFailure: ChatJobError | undefined;
    const offSendError = this.on('error', (error) => {
      if (!params.stream && error.jobID === jobID) {
        sendFailure = new ChatJobError(`${error.error}: ${error.message}`, {
          code: error.errorCode,
          errorType: error.error,
          jobID
        });
      }
    });
    this.unsentJobs.add(jobID);
    try {
      await this.client.socket.send('llmJobRequest', request as any);
      assertSession();
    } catch (error: any) {
      this.activeStreams.delete(jobID);
      assertSession();
      // Nothing reached the server, so nothing was charged: safe to send again.
      throw new ChatJobError(`${TRANSPORT_LOST_MESSAGE} (${error?.message || error})`, {
        errorType: 'transport_lost',
        jobID
      });
    } finally {
      this.unsentJobs.delete(jobID);
      offSendError();
    }
    if (sendFailure) throw sendFailure;

    if (params.stream) {
      return stream;
    }

    // Non-streaming: wait for completion and return the full result
    return new Promise<ChatCompletionResult>((resolve, reject) => {
      const cleanup = () => {
        clearInterval(interval);
        clearTimeout(timeout);
        errorOff();
        this.activeStreams.delete(jobID);
      };

      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error(`Chat completion timed out after 300s (jobID: ${jobID})`));
      }, 300000);

      // Poll for completion (the stream will be completed by socket events)
      const interval = setInterval(() => {
        if (stream.finalResult) {
          cleanup();
          resolve(stream.finalResult);
        }
      }, 50);

      // Also listen for the error case
      const errorOff = this.on('error', (err) => {
        if (err.jobID === jobID) {
          cleanup();
          // Same composed message as before; typed fields added so callers
          // can branch on subscription denial codes.
          reject(
            new ChatJobError(`${err.error}: ${err.message}`, {
              code: err.errorCode,
              errorType: err.error,
              jobID
            })
          );
        }
      });
    });
  }

  /**
   * Multi-round auto tool execution loop (non-streaming).
   * Sends completion, executes tool calls, feeds results back, repeats.
   */
  private async createCompletionWithAutoTools(
    params: ChatCompletionParams
  ): Promise<ChatCompletionResult> {
    const assertSession = captureRequestSession(this.client.auth);
    const maxRounds = params.maxToolRounds || 5;
    const toolHistory: ToolHistoryEntry[] = [];
    let messages = [...params.messages];
    const mediaContext = createAutoToolMediaContext(messages);
    const logicalOperation = this.resolveWorkloadAttribution(params.attribution, getUUID());
    const autoToolChildAttribution = this.createAutoToolChildAttribution(logicalOperation);

    for (let round = 0; round < maxRounds; round++) {
      assertSession();
      const result = (await this.createSingleCompletion({
        ...params,
        messages,
        stream: false,
        autoExecuteTools: false,
        // The first LLM admission represents the logical auto-tool request.
        // Later rounds and tool/media work are compute children of that root.
        attribution: round === 0 ? logicalOperation : autoToolChildAttribution
      })) as ChatCompletionResult;
      assertSession();

      // If model didn't request tools, return final result
      if (result.finishReason !== 'tool_calls' || !result.tool_calls?.length) {
        if (toolHistory.length > 0) {
          result.toolHistory = toolHistory;
        }
        return result;
      }

      // Execute tool calls
      const toolResults = await this.tools.executeAll(result.tool_calls, {
        tokenType: params.tokenType,
        attribution: autoToolChildAttribution,
        mediaContext,
        onToolCall: params.onToolCall,
        onToolProgress: params.onToolProgress
      });
      assertSession();
      appendAutoToolMediaResults(mediaContext, toolResults);

      // Record history
      toolHistory.push({
        round,
        toolCalls: result.tool_calls,
        toolResults
      });

      // Build messages for next round
      messages = [
        ...messages,
        {
          role: 'assistant' as const,
          content: result.content || null,
          tool_calls: result.tool_calls
        },
        ...result.tool_calls.map((tc, i) => ({
          role: 'tool' as const,
          content: toolResults[i].content,
          tool_call_id: tc.id,
          name: tc.function.name
        }))
      ];
    }

    throw new Error(`Max tool calling rounds (${maxRounds}) exceeded`);
  }

  /**
   * Build attribution for compute spawned by one logical auto-tool operation.
   * Each child receives its own transport operation ID while retaining the
   * logical operation as its immediate parent.
   */
  private createAutoToolChildAttribution(
    attribution: WorkloadAttributionInput | undefined
  ): WorkloadAttributionInput | undefined {
    const logicalOperation = this.resolveWorkloadAttribution(attribution, getUUID());
    if (!logicalOperation?.operationId) return undefined;
    const rootOperationId = logicalOperation.rootOperationId ?? logicalOperation.operationId;
    return {
      ...logicalOperation,
      operationScope: 'child',
      operationId: undefined,
      rootOperationId,
      parentOperationId: logicalOperation.operationId
    };
  }

  /**
   * The socket dropped and a reconnect is scheduled. The server may keep each
   * in-flight job and hand it back (same app-id, inside its grace window), or it
   * may be gone (the socket restarted). Wait for the reconnect to say which;
   * never wait longer than the server would have kept the job.
   */
  private handleTransportLost(): void {
    for (const jobID of this.activeStreams.keys()) {
      if (!this.unsentJobs.has(jobID)) this.jobsAwaitingReconnect.add(jobID);
    }
    if (this.jobsAwaitingReconnect.size && !this.transportGraceTimer) {
      this.transportGraceTimer = setTimeout(() => {
        this.transportGraceTimer = null;
        this.failJobsAwaitingReconnect();
      }, this._transportTuning.graceMs);
    }
  }

  private handleTransportClosed(data: ApiClientEvents['disconnected']): void {
    // A tab handoff keeps the app-id alive on another tab, which forwards this
    // job's events; treat it like a reconnect. Any other terminal close ends
    // the session, and no event will ever finish these streams.
    this.handleTransportLost();
    if (data?.code !== ErrorCode.SWITCH_CONNECTION) this.failJobsAwaitingReconnect();
  }

  private handleSocketAuthenticated(data: AuthenticatedData): void {
    if (!Array.isArray(data?.activeLLMJobIDs)) return;
    const live = new Set(data.activeLLMJobIDs.map((id) => String(id).toUpperCase()));
    // Every job already sent, not only those a 'connecting' put on watch: a tab
    // that takes the connection over from another tab gets no 'connecting', and
    // a job queued on the old connection was cancelled when it closed.
    const gone: string[] = [];
    for (const jobID of this.activeStreams.keys()) {
      if (!this.unsentJobs.has(jobID) && !live.has(jobID.toUpperCase())) gone.push(jobID);
    }
    this.jobsAwaitingReconnect.clear();
    this.clearTransportGraceTimer();
    gone.forEach((jobID) => this.failTransportLost(jobID));
  }

  private failJobsAwaitingReconnect(): void {
    const jobIDs = Array.from(this.jobsAwaitingReconnect);
    this.jobsAwaitingReconnect.clear();
    this.clearTransportGraceTimer();
    jobIDs.forEach((jobID) => this.failTransportLost(jobID));
  }

  private failTransportLost(jobID: string): void {
    this.handleJobError({
      jobID,
      error: 'transport_lost',
      error_message: TRANSPORT_LOST_MESSAGE
    } as LLMJobErrorData);
  }

  /** The job produced a frame, so it survived the gap; stop watching it. */
  private markJobAlive(jobID: string): void {
    if (!this.jobsAwaitingReconnect.delete(jobID)) return;
    if (!this.jobsAwaitingReconnect.size) this.clearTransportGraceTimer();
  }

  private clearTransportGraceTimer(): void {
    if (this.transportGraceTimer) {
      clearTimeout(this.transportGraceTimer);
      this.transportGraceTimer = null;
    }
  }

  private handleJobTokens(data: JobTokensData): void {
    const stream = this.activeStreams.get(data.jobID);
    if (!stream) return;
    this.markJobAlive(data.jobID);

    const chunk: ChatCompletionChunk = {
      jobID: data.jobID,
      content: data.content || '',
      role: data.role,
      finishReason: data.finishReason,
      usage: data.usage,
      tool_calls: data.tool_calls
    };

    stream._pushChunk(chunk);
    this.emit('token', chunk);
  }

  private handleJobResult(data: LLMJobResultData): void {
    const stream = this.activeStreams.get(data.jobID);
    if (!stream) return;
    this.markJobAlive(data.jobID);

    // Update worker name from result if available (may contain proper username/nftTokenId)
    if (data.workerName) {
      stream._setWorkerName(data.workerName);
    }

    // Capture actual cost breakdown from server settlement
    if (data.cost) {
      stream._setCost(data.cost);
    }

    stream._complete(data.timeTaken || 0, data.usage);

    if (stream.finalResult) {
      this.emit('completed', stream.finalResult);
    }

    // Clean up from activeStreams — finalResult is computed from stream state, not the map entry
    this.activeStreams.delete(data.jobID);
  }

  private handleJobState(data: any): void {
    const stream = this.activeStreams.get(data.jobID);
    if (!stream) return;
    this.markJobAlive(data.jobID);

    // Track worker name on the stream for inclusion in finalResult
    if (data.workerName) {
      stream._setWorkerName(data.workerName);
    }

    // Emit jobState event for consumers
    this.emit('jobState', {
      jobID: data.jobID,
      type: data.type,
      workerName: data.workerName,
      queuePosition: data.queuePosition,
      modelId: data.modelId,
      estimatedCost: data.estimatedCost
    });

    if (data.type === 'pending') {
      this.client.logger.debug(`Chat job ${data.jobID} pending authorization`);
    } else if (data.type === 'queued') {
      this.client.logger.debug(`Chat job ${data.jobID} queued`);
    } else if (data.type === 'assigned') {
      this.client.logger.debug(`Chat job ${data.jobID} assigned to worker`);
    } else if (data.type === 'jobStarted') {
      this.client.logger.debug(`Chat job ${data.jobID} started on worker`);
    }
  }

  private handleJobError(data: LLMJobErrorData): void {
    const stream = this.activeStreams.get(data.jobID);
    if (!stream) return;
    if (data.error === 'render_session_reset') this.client.auth.handleRenderReset?.(232);
    this.markJobAlive(data.jobID);

    // Capture worker name if available (worker may have been assigned before error)
    if (data.workerName) {
      stream._setWorkerName(data.workerName);
    }

    const errorMsg = data.error_message || String(data.error);
    // Preserve the server's error contract (error / error_code / error_message)
    // so apps can branch on machine-readable fields — e.g. subscription
    // denials ('4078'/'4080') — instead of string-matching the message.
    stream._fail(
      new ChatJobError(errorMsg, {
        code: data.error_code,
        errorType: data.error !== undefined ? String(data.error) : undefined,
        jobID: data.jobID,
        payload: data,
        subscriptionLimit: data.subscriptionLimit,
        requiredPlans: data.requiredPlans,
        feature: data.feature,
        limitation: data.limitation
      })
    );
    this.activeStreams.delete(data.jobID);

    this.emit('error', {
      jobID: data.jobID,
      error: String(data.error),
      ...(data.error_code !== undefined && { errorCode: data.error_code }),
      message: errorMsg,
      workerName: data.workerName
    });
  }
}

export default ChatApi;
