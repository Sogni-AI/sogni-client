import type { BillingMode } from '../Projects/types/index.js';
import type { WorkloadAttributionInput } from '../types/attribution.js';
import type { TokenType } from '../types/token.js';

export interface ToolFunction {
  name: string;
  description?: string;
  parameters?: Record<string, unknown>;
}

export interface ToolDefinition {
  type: 'function';
  function: ToolFunction;
}

export interface ToolCallFunction {
  name: string;
  arguments: string;
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: ToolCallFunction;
}

export interface ToolCallDelta {
  index: number;
  id?: string;
  type?: string;
  function?: {
    name?: string;
    arguments?: string;
  };
}

export type ToolChoice =
  | 'auto'
  | 'none'
  | 'required'
  | { type: 'function'; function: { name: string } };

export type SogniToolsMode = boolean | 'creative-agent' | 'creative-tools' | 'rich';

/**
 * OpenAI-compatible structured-output controls. Forwarded to the worker
 * unchanged; honored natively by llama-server (compiles JSON Schema → GBNF
 * internally) and vLLM (`xgrammar` / `outlines`). Per-request opt-in — when
 * omitted, the model generates without constraint.
 */
export type ChatResponseFormat =
  | { type: 'text' }
  | { type: 'json_object' }
  | {
      type: 'json_schema';
      json_schema: {
        /** Identifier for cached grammar reuse. */
        name: string;
        /** JSON Schema describing the required output shape. */
        schema: Record<string, unknown>;
        /** When true, only fields named in `schema` may appear. Default: false. */
        strict?: boolean;
        /** Optional description shown to the model. */
        description?: string;
      };
    };

/** Text content part for multimodal messages. */
export interface TextContentPart {
  type: 'text';
  text: string;
}

/** Image URL content part for multimodal messages (vision). */
export interface ImageUrlContentPart {
  type: 'image_url';
  image_url: {
    /** Supports inline base64-encoded JPEG or PNG data URIs only (e.g., `data:image/jpeg;base64,...`) for vision-model inputs. Max 20 images per request, 10MB each, longest side 1024px. */
    url: string;
    /** Controls how the model processes the image: 'auto' (default), 'low' (faster), 'high' (more detail). */
    detail?: 'auto' | 'low' | 'high';
  };
}

/** A single content part in a multimodal message. */
export type ContentPart = TextContentPart | ImageUrlContentPart;

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | ContentPart[] | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
}

export interface ChatCompletionParams {
  /** @internal Document receipt captured for a browser render. Null selects ordinary transport. */
  renderSession?: string | null;
  model: string;
  messages: ChatMessage[];
  /** Optional source label for this request. Defaults to the client appSource when configured. */
  appSource?: string;
  /** Optional workload attribution overriding this client's defaults. */
  attribution?: WorkloadAttributionInput;
  max_tokens?: number;
  temperature?: number;
  top_p?: number;
  top_k?: number;
  min_p?: number;
  stream?: boolean;
  repetition_penalty?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  stop?: string | string[];
  /** Token type to use for billing. Defaults to 'sogni'. */
  tokenType?: 'sogni' | 'spark';
  /** Requested content-filter policy. The server remains authoritative. */
  safeContentFilter?: boolean;
  /**
   * Billing mode for this request. `'subscription'` bills the job against the
   * active subscription entitlement, `'tokens'` forces token billing, and
   * `'auto'` (the server default when omitted) lets the server decide.
   * Explicit `'subscription'` requests the entitlement cannot cover fail with
   * one of the `SUBSCRIPTION_ERROR_CODES` exported from the package root.
   */
  billingMode?: BillingMode;
  /** Tool definitions for function calling. */
  tools?: ToolDefinition[];
  /** Controls which (if any) tool is called by the model. */
  tool_choice?: ToolChoice;
  /**
   * Ask the Sogni API to inject server-side media-generation tool families.
   * `true` or `'creative-tools'` injects the hosted creative media/planning tool family.
   * `'rich'` is accepted as a legacy alias for `'creative-tools'`.
   * `'creative-agent'` adds hosted workflow-control and asset-manifest tools.
   */
  sogni_tools?: SogniToolsMode;
  /**
   * When `sogni_tools` is enabled, ask the Sogni API to execute requested Sogni
   * tools server-side before returning the chat response. Independent of the
   * SDK's client-side `autoExecuteTools` loop.
   */
  sogni_tool_execution?: boolean;
  /**
   * Control thinking/reasoning mode for supported models (e.g. Qwen3/3.5).
   * When `false`, sends `chat_template_kwargs: { enable_thinking: false }` so
   * the model skips its internal reasoning step. When `true`, explicitly enables
   * thinking. When omitted, server defaults apply.
   */
  think?: boolean;
  /** Hint for server-side preset selection. */
  taskProfile?: 'general' | 'coding' | 'reasoning';
  /**
   * Constrain output structure (OpenAI-compatible). Most useful on tool-call
   * rounds where the model must emit a specific argument shape — eliminates
   * JSON drift on quantized models. Forwarded to the worker unchanged.
   */
  response_format?: ChatResponseFormat;
  /**
   * Automatically execute Sogni tool calls (image/video/music generation) when the
   * model requests them. The SDK handles the full multi-round tool calling loop:
   * send completion → execute tools → feed results back → repeat until done.
   *
   * Only supported with `stream: false`. For streaming, use `chat.tools.executeAll()`
   * manually in your own loop.
   */
  autoExecuteTools?: boolean;
  /**
   * Handler for non-Sogni tool calls when `autoExecuteTools` is enabled.
   * Called for any tool call whose name does NOT start with `sogni_`.
   * Must return a string (the tool result content).
   */
  onToolCall?: (toolCall: ToolCall) => Promise<string>;
  /**
   * Progress callback for Sogni tool execution when `autoExecuteTools` is enabled.
   * Fires as each tool call progresses through creation, queuing, processing, and completion.
   */
  onToolProgress?: (toolCall: ToolCall, progress: ToolExecutionProgress) => void;
  /**
   * Maximum number of tool calling rounds when `autoExecuteTools` is enabled.
   * Prevents infinite loops. Default: 5.
   */
  maxToolRounds?: number;
}

export interface ChatRequestMessage extends WorkloadAttributionInput {
  jobID: string;
  type: 'llm';
  model: string;
  messages: ChatMessage[];
  appSource?: string;
  max_tokens?: number;
  temperature?: number;
  top_p?: number;
  top_k?: number;
  min_p?: number;
  stream?: boolean;
  repetition_penalty?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  stop?: string | string[];
  tokenType?: 'sogni' | 'spark';
  /** Safe-content filter state forwarded to the socket server. */
  safeContentFilter?: boolean;
  /** Billing mode read by the socket server (`data.billingMode`) — see {@link ChatCompletionParams.billingMode}. */
  billingMode?: BillingMode;
  tools?: ToolDefinition[];
  tool_choice?: ToolChoice;
  sogni_tools?: SogniToolsMode;
  sogni_tool_execution?: boolean;
  taskProfile?: 'general' | 'coding' | 'reasoning';
  /** Per-request chat template arguments (e.g. `{ enable_thinking: false }` for llama.cpp). */
  chat_template_kwargs?: Record<string, unknown>;
  /** Per-request structured-output constraint (OpenAI-compatible). */
  response_format?: ChatResponseFormat;
}

export interface ChatCompletionChunk {
  jobID: string;
  content: string;
  role?: string;
  finishReason?: string | null;
  usage?: TokenUsage;
  /** Tool call deltas streamed incrementally during function calling. */
  tool_calls?: ToolCallDelta[];
}

export interface TokenUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens?: number;
}

export interface ChatCompletionResult {
  jobID: string;
  content: string;
  role: string;
  finishReason: string;
  usage: TokenUsage;
  timeTaken: number;
  /** Name of the worker that processed this request */
  workerName?: string;
  /** Actual cost of the completed request (from server settlement) */
  cost?: LLMJobCost;
  /** Accumulated tool calls from the model (present when finishReason is 'tool_calls'). */
  tool_calls?: ToolCall[];
  /** History of tool calling rounds when `autoExecuteTools` was used. */
  toolHistory?: ToolHistoryEntry[];
}

export interface HostedChatCompletionMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

export interface HostedChatCompletionChoice {
  index: number;
  message: HostedChatCompletionMessage;
  finish_reason: string | null;
}

export interface HostedCreativeWorkflowReference {
  workflowId: string;
  status: string;
  url: string;
  eventsUrl: string;
  streamUrl: string;
}

export interface HostedChatCompletionResult {
  id: string;
  object: 'chat.completion';
  created: number;
  model: string;
  choices: HostedChatCompletionChoice[];
  usage?: TokenUsage;
  creative_workflows?: HostedCreativeWorkflowReference[];
  sogni_tool_results?: Record<string, unknown>[];
}

export type HostedSynchronousToolName =
  | 'enhance_prompt'
  | 'compose_script'
  | 'compose_lyrics'
  | 'compose_instrumental'
  | 'compose_workflow'
  | 'compose_workflow_template';

export interface HostedToolExecutionParams {
  /** Verify a rewritten draft against the original before use. Adds an independent LLM comparison. */
  referenceFidelity?: boolean;
  /** Synchronous hosted composition/planning tool to execute directly. */
  tool: HostedSynchronousToolName | string;
  /** Exact JSON arguments for the selected tool. */
  arguments: Record<string, unknown>;
  /** Optional source label for this hosted REST request. Defaults to the client appSource when configured. */
  app_source?: string;
  /** camelCase alias for {@link HostedToolExecutionParams.app_source}. */
  appSource?: string;
  /** Optional workload attribution overriding this client's defaults. */
  attribution?: WorkloadAttributionInput;
  /** Token type to use for hosted REST billing. */
  token_type?: 'sogni' | 'spark' | 'auto';
  /** camelCase alias for {@link HostedToolExecutionParams.token_type}. */
  tokenType?: 'sogni' | 'spark' | 'auto';
  /** Public snake_case safe-content filter state. */
  safe_content_filter?: boolean;
  /** camelCase alias for {@link HostedToolExecutionParams.safe_content_filter}. */
  safeContentFilter?: boolean;
}

export interface HostedToolExecutionResult {
  status: 'success';
  data: {
    toolCallId: string;
    tool: string;
    result: Record<string, unknown>;
    message: string | null;
  };
}

export type HostedChatCompletionParams = Omit<
  ChatCompletionParams,
  'stream' | 'autoExecuteTools' | 'onToolCall' | 'onToolProgress' | 'maxToolRounds'
> & {
  stream?: false;
  /** Optional source label for this hosted REST request. Defaults to the client appSource when configured. */
  app_source?: string;
  /** camelCase alias for {@link HostedChatCompletionParams.app_source}. */
  appSource?: string;
  /** Token type to use for hosted REST billing. */
  token_type?: 'sogni' | 'spark';
  /** camelCase alias for {@link HostedChatCompletionParams.token_type}. */
  tokenType?: 'sogni' | 'spark';
  /** Hosted REST task profile hint. */
  task_profile?: 'general' | 'coding' | 'reasoning';
  /** camelCase alias for {@link HostedChatCompletionParams.task_profile}. */
  taskProfile?: 'general' | 'coding' | 'reasoning';
  chat_template_kwargs?: Record<string, unknown>;
  media_references?: unknown[];
  mediaReferences?: unknown[];
  api_media_references?: unknown[];
  apiMediaReferences?: unknown[];
  /** Public snake_case safe-content filter state. */
  safe_content_filter?: boolean;
  /** camelCase alias for {@link HostedChatCompletionParams.safe_content_filter}. */
  safeContentFilter?: boolean;
};

/**
 * Durable hosted chat run status.
 *
 * Mirrors the canonical state machine from
 * `@sogni/creative-agent/backbone` `ChatRunStatus`. The duplicate
 * declaration here keeps the SDK self-contained — the shared package is
 * not a runtime SDK dependency.
 */
export type ChatRunStatus =
  | 'queued'
  | 'running'
  | 'waiting_for_user'
  | 'completed'
  | 'partial_failure'
  | 'failed'
  | 'cancelled';

export interface ChatRunEvent {
  sequence: number;
  type: string;
  at: string;
  payload?: Record<string, unknown>;
}

/** One paused paid tool call's share of a {@link ChatRunCostApprovalPreview}. */
export interface ChatRunCostApprovalPreviewToolBreakdown {
  toolCallId: string;
  toolName: string;
  capacityUnits: number;
}

/**
 * Server-issued cost preview for a durable chat run paused with
 * `waiting.reason === 'cost_approval_required'`.
 *
 * Read it from `run.waiting.details.costApprovalPreview` on a run snapshot
 * (`chat.runs.get()`), or from `event.payload.details.costApprovalPreview` on
 * the `run_waiting_for_user` event yielded by `chat.runs.streamEvents()`.
 * Show it to the user, then pass the same object back unchanged as
 * {@link ConfirmChatRunCostParams.acceptedCostPreview} to confirm.
 */
export interface ChatRunCostApprovalPreview {
  /** Estimated total cost of the paused tool calls, in capacity units. */
  totalEstimatedCapacityUnits: number;
  /** Token type the paused work will be billed in. */
  tokenType: TokenType;
  /** ISO-8601 time after which the preview can no longer be confirmed. */
  validityUntil: string;
  /** Per-tool estimate for display. */
  perToolBreakdown?: ChatRunCostApprovalPreviewToolBreakdown[];
}

/**
 * Details attached to a durable chat run's waiting state. The typed fields are
 * present on cost-approval pauses; other pause reasons may carry other keys.
 */
export interface ChatRunWaitingDetails {
  /** Paused tool call id to send back as `ConfirmChatRunCostParams.toolCallId`. */
  toolCallId?: string;
  /** Every paid tool call held by this pause; one decision applies to all of them. */
  pendingToolCallIds?: string[];
  /**
   * Cost preview to show the user and echo back as `acceptedCostPreview` when
   * confirming. Absent when the pause cannot be confirmed (for example, when
   * credits ran out); cancel the run instead.
   */
  costApprovalPreview?: ChatRunCostApprovalPreview;
  [key: string]: unknown;
}

/** Why a durable chat run is in `waiting_for_user`, and what it needs. */
export interface ChatRunWaitingState {
  /** Pause reason, for example `'cost_approval_required'`. */
  reason: string;
  message?: string;
  details?: ChatRunWaitingDetails;
}

export interface ChatRunRecord {
  runId: string;
  status: ChatRunStatus;
  schemaVersion: string;
  scope: {
    ownerWalletAddress: string;
    tokenType?: string;
    appSource?: string;
  };
  request: {
    sessionId?: string;
    clientMessageId?: string;
    model?: string;
    messages: unknown[];
    [key: string]: unknown;
  };
  messages: unknown[];
  toolCalls: unknown[];
  toolResults: unknown[];
  mediaContext: {
    images: string[];
    videos: string[];
    audio: string[];
    uploadedImages?: string[];
    uploadedVideos?: string[];
    uploadedAudio?: string[];
  };
  artifacts: unknown[];
  events: ChatRunEvent[];
  finalResponse?: {
    content?: string;
    finishReason?: string;
  };
  waiting?: ChatRunWaitingState;
  billingPreview?: unknown;
  billingPreviews?: unknown[];
  failureReason?: string;
  cancellationReason?: string;
  timestamps: {
    createdAt: string;
    updatedAt: string;
    completedAt?: string;
  };
}

export interface StartChatRunParams {
  /** OpenAI-style messages array. Required. */
  messages: unknown[];
  /** OpenAI-style tools array. */
  tools?: unknown[];
  /** OpenAI-style tool choice (`auto`, `none`, or specific tool). */
  toolChoice?: unknown;
  /** Model id requested for the run. */
  model?: string;
  /** Sampling defaults captured with the run for reproducibility. */
  sampling?: Record<string, unknown>;
  /** Inbound media references attached to the run. Durable runs require uploaded HTTP(S) URLs, not inline data URIs. */
  mediaReferences?: unknown[];
  /** Full chat media context snapshot for generated + uploaded source indexing. Durable runs require uploaded HTTP(S) URLs, not inline data URIs. */
  mediaContext?: {
    images: string[];
    videos: string[];
    audio: string[];
    uploadedImages?: string[];
    uploadedVideos?: string[];
    uploadedAudio?: string[];
  };
  /** Cost ceiling for this run (capacity units). */
  maxEstimatedCapacityUnits?: number;
  /** Set true to confirm higher-cost work. */
  confirmCost?: boolean;
  /** Stable session id for browser-side rehydration queries. */
  sessionId?: string;
  /** Stable client message id for pairing with the assistant response. */
  clientMessageId?: string;
  /** Token type for billing. */
  tokenType?: 'sogni' | 'spark';
  /**
   * Billing mode for the run. `'subscription'` bills against the active
   * subscription entitlement, `'tokens'` forces token billing, `'auto'`
   * (server default when omitted) lets the server decide. Serialized as
   * `billing_mode` to match the durable-run body's snake_case convention.
   */
  billingMode?: BillingMode;
  /** Optional source label for attribution. Defaults to the client appSource when configured. */
  appSource?: string;
  /** Optional workload attribution overriding this client's defaults. */
  attribution?: WorkloadAttributionInput;
  /** Idempotency key (also accepted via `Idempotency-Key` header). */
  idempotencyKey?: string;
  /**
   * Host-app runtime config (quality tier, NSFW filter) the cloud
   * executor should apply when tool calls omit the equivalent field —
   * e.g. resolve `qualityTier: "fast"` → `model: "z-turbo"` for
   * `generate_image` so cloud runs match client-mode defaults.
   */
  runtimeConfig?: {
    /** Preserve reference slots and validate opted-in writer output before rendering. */
    referenceFidelity?: boolean;
    qualityTier?: 'fast' | 'hq' | 'pro';
    safeContentFilter?: boolean;
    /** Registered persona names so the cloud executor can apply the same persona-resolution gate as the client. */
    personaNames?: string[];
    /** When true, the cloud emits cost-approval pauses before paid media tools. */
    requireJobConfirmation?: boolean;
    /** Skip the pause for jobs estimated at or below this USD figure. */
    jobConfirmationThresholdUsd?: number;
  };
}

/**
 * Body of a `POST /v1/chat/runs/:id/confirm-cost` call. Resumes a run that
 * paused in `waiting_for_user` with `waiting.reason === 'cost_approval_required'`
 * (announced by the `run_awaiting_cost_confirmation` and `run_waiting_for_user`
 * events).
 *
 * To confirm, read the preview from the paused run and send it back:
 *
 * ```ts
 * const run = await sogni.chat.runs.get(runId);
 * const details = run.waiting?.details;
 * // Show details.costApprovalPreview to the user before continuing.
 * await sogni.chat.runs.confirmCost(runId, {
 *   toolCallId: details!.toolCallId!,
 *   decision: 'confirm',
 *   acceptedCostPreview: details!.costApprovalPreview!,
 *   idempotencyKey: `confirm-${details!.toolCallId}`
 * });
 * ```
 */
export interface ConfirmChatRunCostParams {
  /**
   * Paused tool call id: `run.waiting.details.toolCallId`, or `payload.toolCallId`
   * on the `run_awaiting_cost_confirmation` event.
   */
  toolCallId: string;
  /** Whether the caller approves the job. */
  decision: 'confirm' | 'cancel';
  /**
   * The cost preview the user approved, passed back unchanged. Required by the
   * server when `decision` is `'confirm'` (the request fails with HTTP 400
   * without it); not needed to cancel.
   *
   * Read it from `run.waiting.details.costApprovalPreview` (`chat.runs.get()`)
   * or `event.payload.details.costApprovalPreview` on the `run_waiting_for_user`
   * event. The SDK never fills this in for you: approving whatever preview is
   * current without showing it to the user would bypass the approval. If the
   * preview has expired or changed, the server answers HTTP 409; read the run
   * again and ask the user to approve the new preview.
   */
  acceptedCostPreview?: ChatRunCostApprovalPreview;
  /** Optional override args the caller adjusted in the modal. */
  overrides?: Record<string, unknown>;
  /** Optional reason carried into audit logs. */
  reason?: string;
  /**
   * Sent as the `Idempotency-Key` header. Use one key per decision and reuse it
   * for duplicate submissions (double-clicks, retried requests) so the server
   * can treat a duplicate as success instead of a conflict.
   */
  idempotencyKey?: string;
}

export interface StreamChatRunEventsOptions {
  /** Last event sequence id observed by the caller. */
  lastEventId?: number;
  /** Optional AbortSignal to terminate the stream. */
  signal?: AbortSignal;
}

export interface ChatJobStateEvent {
  jobID: string;
  type: string;
  workerName?: string;
  queuePosition?: number;
  /** Model ID (present in 'pending' and 'queued' states) */
  modelId?: string;
  /** Estimated cost in the requested token type, stringified BigNumber (present in 'pending' and 'queued' states) */
  estimatedCost?: string;
}

export interface LLMParamConstraint {
  min: number;
  max: number;
  decimals?: number;
  default: number;
  thinkingComplexDefault?: number;
}

/** Recommended sampling defaults for a specific thinking mode. */
export interface LLMSamplingDefaults {
  temperature: number;
  top_p: number;
  top_k: number;
  min_p?: number;
  repetition_penalty?: number;
  presence_penalty: number;
}

export interface LLMModelInfo {
  workers: number;
  maxContextLength?: number;
  maxOutputTokens?: LLMParamConstraint;
  temperature?: LLMParamConstraint;
  top_p?: LLMParamConstraint;
  top_k?: LLMParamConstraint;
  min_p?: LLMParamConstraint;
  repetition_penalty?: LLMParamConstraint;
  frequency_penalty?: LLMParamConstraint;
  presence_penalty?: LLMParamConstraint;
  /** Recommended defaults when thinking mode is enabled. */
  defaultsThinking?: LLMSamplingDefaults;
  /** Recommended defaults when thinking mode is enabled for precise coding tasks. */
  defaultsThinkingCoding?: LLMSamplingDefaults;
  /** Recommended defaults when thinking mode is disabled. */
  defaultsNonThinking?: LLMSamplingDefaults;
  /** Recommended defaults when thinking mode is disabled for analytical reasoning tasks. */
  defaultsNonThinkingReasoning?: LLMSamplingDefaults;
}

export interface LLMJobCost {
  /** Actual cost in USD (stringified BigNumber) */
  costInUSD: string;
  /** Actual cost in the requested token type (stringified BigNumber) */
  costInToken: string;
  /** Actual cost in SOGNI tokens (stringified BigNumber) */
  costInSogni: string;
  /** Actual cost in Spark tokens (stringified BigNumber) */
  costInSpark: string;
  /** Input tokens used */
  inputTokens: number;
  /** Output tokens generated */
  outputTokens: number;
}

export interface LLMCostEstimation {
  /** Estimated cost in USD */
  costInUSD: number;
  /** Estimated cost in SOGNI tokens (market rate) */
  costInSogni: number;
  /** Estimated cost in Spark tokens (fixed rate) */
  costInSpark: number;
  /** Estimated cost in the requested token type */
  costInToken: number;
  /** Estimated input token count */
  inputTokens: number;
  /** Maximum output tokens requested */
  outputTokens: number;
}

export interface LLMEstimateResponse {
  request: {
    model: string;
    inputTokens: number;
    maxOutputTokens: number;
    tokenType: string;
    time: string;
  };
  quote: {
    costInUSD: number;
    costInSogni: number;
    costInSpark: number;
    costInToken: number;
    inputTokens: number;
    outputTokens: number;
  };
}

// ============================================================
// Tool Execution Types
// ============================================================

/** Progress update during Sogni tool execution (media generation). */
export interface ToolExecutionProgress {
  /** Current execution status. */
  status: 'creating' | 'queued' | 'processing' | 'completed' | 'failed';
  /** Completion percentage (0-100). */
  percent: number;
  /** Estimated completion time (available during processing). */
  eta?: Date;
  /** Result URLs (populated on completion). */
  resultUrls?: string[];
}

/** Result of executing a single tool call. */
export interface ToolExecutionResult {
  /** The tool_call ID from the model response. */
  toolCallId: string;
  /** Name of the tool that was executed. */
  toolName: string;
  /** Whether execution succeeded. */
  success: boolean;
  /** Generated media URLs (empty for non-Sogni tools or on failure). */
  resultUrls: string[];
  /** JSON string ready to use as the `content` of a `tool` role message. */
  content: string;
  /** Error message if execution failed. */
  error?: string;
}

/** Record of a single tool calling round in an auto-execute session. */
export interface ToolHistoryEntry {
  /** Zero-based round number. */
  round: number;
  /** Tool calls requested by the model in this round. */
  toolCalls: ToolCall[];
  /** Results of executing those tool calls. */
  toolResults: ToolExecutionResult[];
}

/** Options for `chat.tools.execute()` and `chat.tools.executeAll()`. */
export interface ToolExecutionOptions {
  /** Token type to use for billing the generated media. */
  tokenType?: 'sogni' | 'spark';
  /** Network to use for media generation. */
  network?: 'fast' | 'relaxed';
  /** Number of media items to generate per tool call. Default: 1. */
  numberOfMedia?: number;
  /** Optional workload attribution for media projects executed by the tool. */
  attribution?: WorkloadAttributionInput;
  /**
   * Indexed media available to canonical hosted-tool arguments such as
   * `referenceImageIndices`. Non-negative indices address generated media;
   * negative indices address uploaded media (`-1` is the first upload).
   * Values must be inline data URIs or trusted Sogni/S3/CloudFront HTTPS URLs.
   */
  mediaContext?: {
    images?: string[];
    videos?: string[];
    audio?: string[];
    uploadedImages?: string[];
    uploadedVideos?: string[];
    uploadedAudio?: string[];
  };
  /** Progress callback fired during media generation. */
  onProgress?: (progress: ToolExecutionProgress) => void;
  /**
   * Maximum continuous time in milliseconds to wait without an actual worker
   * job processing. The countdown pauses while any job is processing and
   * restarts between jobs, so this is not a total project-duration limit.
   * Actual worker jobs have a separate, non-configurable 30-minute runtime
   * safety limit beginning at jobStart.
   *
   * Default: 5400000 (90 minutes).
   */
  timeout?: number;
}
