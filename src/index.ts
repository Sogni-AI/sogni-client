export { default as TwoFactorRequiredError } from './Account/TwoFactorRequiredError.js';
export type { EmailedSignInCode } from './Account/TwoFactorRequiredError.js';
// Account API
import AccountApi from './Account/index.js';
import CurrentAccount from './Account/CurrentAccount.js';
// ApiClient
import ApiClient, { ApiError, ApiResponse } from './ApiClient/index.js';
import { SupernetType } from './ApiClient/WebSocketClient/types.js';
import type {
  AuthenticatedData,
  SocketEventName,
  SocketEventSubscriptionsUpdatedData,
  SocketSubscriptionEntitlementData,
  SocketSubscriptionFairUseState,
  SocketSubscriptionLimitNoticeData
} from './ApiClient/WebSocketClient/events.js';
import type {
  SocketEventSubscriptionInput,
  SocketEventSubscriptionName,
  SocketEventSubscriptions,
  SocketEventSubscriptionUpdate
} from './ApiClient/WebSocketClient/eventSubscriptions.js';
import { ApiConfig } from './ApiGroup.js';
import { captureRequestSession } from './lib/requestSession.js';
// Utils
import { DefaultLogger, Logger, LogLevel } from './lib/DefaultLogger.js';
import EIP712Helper from './lib/EIP712Helper.js';
// Projects API
import {
  BIREFNET_BACKGROUND_REMOVAL_MODEL_ID,
  FLASHVSR_VIDEO_UPSCALE_MODEL_ID,
  MINIMAX_H3_FASTH3_A2V_MODEL_ID,
  MINIMAX_H3_FASTH3_FLFA2V_MODEL_ID,
  MINIMAX_H3_FASTH3_IA2V_MODEL_ID,
  MINIMAX_H3_MAX_KEYFRAMES,
  PIXAL3D_IMAGE_TO_3D_MODEL_ID,
  PIXAL3D_MULTIVIEW_IMAGE_TO_3D_MODEL_ID,
  RELAYVSR_X2_VIDEO_UPSCALE_MODEL_ID,
  RELAYVSR_X4_VIDEO_UPSCALE_MODEL_ID,
  PIXAL3D_ORBIT_VIEW_SLOTS,
  SAM3_IMAGE_SEGMENT_MODEL_ID,
  SAM3_VIDEO_SEGMENT_MODEL_ID,
  calculateVideoFrames,
  countSeedTtsCharacters,
  getMinimaxH3FramesForAudioDuration,
  getPixal3dOrbitViewSlots,
  isMinimaxH3AudioGuideModel,
  isMinimaxH3KeyframeModel,
  isAudioModel,
  isHappywanModel,
  isHappywanUncensoredModel,
  isModelArtifactModel,
  isPixal3dModel,
  isPixal3dMultiViewModel,
  isRelayVsrModel,
  isSegmentationModel,
  isVideoModel,
  isVideoUpscaleModel,
  isVideoSegmentationModel,
  requiresStartingImage
} from './Projects/utils/index.js';
import {
  SEEDREAM_5_PRO_MODEL_ID,
  SEEDREAM_5_5_MODEL_ID,
  SEEDREAM_5_PRO_UNCENSORED_MODEL_ID,
  SEEDREAM_5_5_UNCENSORED_MODEL_ID,
  isSeedreamModel
} from './lib/validation.js';
import ProjectsApi from './Projects/index.js';
import Job, { JobStatus } from './Projects/Job.js';
import Project, { ProjectStatus } from './Projects/Project.js';
import {
  AudioOutputFormat,
  AudioProjectParams,
  SeedAudioArtifact,
  SeedAudioDubbing,
  SeedAudioInclude,
  AvailableModel,
  BillingMode,
  ImageProjectParams,
  ImageOutputFormat,
  ImageLayer,
  MingLayerOptions,
  MingLayerPart,
  MingLayerPlanRequest,
  MingLayerSet,
  ImageLayerBoundingBox,
  ImageLayerTextLine,
  ImageLayerTextRecognition,
  ImageLayerTextRun,
  ImageLayerTextStyle,
  SeedreamBackground,
  SeedreamLayerSize,
  Pixal3dGenerationOptions,
  Pixal3dMultiViewImages,
  Pixal3dTemplateVariant,
  KandinskyImageSr2Variant,
  Sam3ImagePrompt,
  Sam3VideoPrompt,
  Sam3VideoSelection,
  Sam3VideoFramePrompt,
  Sam3PromptBox,
  Sam3PromptMask,
  Sam3PromptPoint,
  Sam3Selection,
  ProjectParams,
  VideoProjectParams,
  AudioFormat,
  VideoFormat,
  VideoOutputFormat,
  VideoWorkflowType,
  HappywanRatio,
  HappywanTaskType,
  ReferenceTaskType,
  SizePreset,
  EstimateRequest,
  CostEstimation,
  InputMedia,
  MinimaxH3Keyframe,
  WorldGenerationReceiptRequest
} from './Projects/types/index.js';
import type { JobProvenance } from './Projects/types/JobProvenance.js';
export type { WaitingReason, JobWaitingReason } from './Projects/types/WaitingReason.js';
export type {
  PayAsYouGoOffer,
  PayAsYouGoRefusalReason,
  PayAsYouGoUnknownReason,
  PayAsYouGoSwitched,
  PayAsYouGoRefused,
  PayAsYouGoUnknown,
  PayAsYouGoSwitchResult
} from './Projects/types/PayAsYouGo.js';
export type { ProjectQueueChanged } from './Projects/types/events.js';
import type {
  AvailableLorasParams,
  LoraCatalog,
  LoraCatalogEntry,
  LoraConstraints,
  LoraUi
} from './Projects/types/LoraCatalog.js';
import type {
  ProjectEvent,
  JobEvent,
  JobPreparation,
  CompletedRecoveredProject,
  ProjectSyncReason,
  ProjectSyncResult
} from './Projects/types/events.js';
import type { RawProject } from './Projects/types/RawProject.js';
import type {
  ProjectRecoverySnapshot,
  RecoveredProject,
  RecoveredWorkerJob
} from './ApiClient/WebSocketClient/events.js';
import type {
  ListRecentProjectsOptions,
  ProjectLookupStatus,
  ProjectResolution,
  ProjectFailure,
  ProjectResult,
  ProjectResultJob,
  ProjectStatusSnapshot,
  RecentProject,
  RecentProjectJob
} from './Projects/index.js';
import {
  PROJECT_LOST_ORIGINAL_CODE,
  isProjectLostError,
  projectParamsFromRecoveredProject
} from './Projects/recovery.js';
import type {
  AuthMethod,
  Balances,
  ChangePasswordParams,
  LoginMethod,
  LoginOptions,
  PasswordCredential,
  PasswordCredentialOptions,
  PasswordErrorCode,
  PasswordResetCheck,
  ResetPasswordParams,
  Reward,
  RewardCantClaimReason,
  SsoErrorCode,
  SsoProvider,
  SsoSignupData,
  SsoSignupParams,
  TxHistoryEntry
} from './Account/types.js';
import { PASSWORD_ERROR_CODES, SSO_ERROR_CODES } from './Account/types.js';
import {
  checkLeakedPassword,
  makePasswordProof,
  newPasswordProblems,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PasswordRuleError
} from './Account/password.js';
import type { LeakCheck, PasswordKdf, PasswordRule } from './Account/password.js';
import type {
  FinishMovingConfirmParams,
  FinishMovingPrepared,
  FinishMovingStatus,
  FirstChangePrepared,
  FirstChangePreview,
  FirstChangeProgress,
  FirstChangeProofsParams,
  FirstChangeResignParams,
  FirstChangeSignItem,
  FirstChangeSignKind,
  FirstChangeStarted,
  FirstChangeStartParams,
  FirstChangeTicket,
  FirstChangeTransaction,
  FirstChangeTypedData
} from './Account/firstChange.js';
import type {
  CreateSubscriptionCheckoutOptions,
  SubscriptionCheckoutResult,
  SubscriptionEntitlementSnapshot,
  SubscriptionFairUseState,
  SubscriptionPlanId,
  SubscriptionPlanInterval,
  SubscriptionPlan,
  SubscriptionPortalSession,
  SubscriptionRedirectType,
  SubscriptionStatus,
  SubscriptionTerm,
  SubscriptionUsage,
  TrialEligibility,
  TrialReasonCode
} from './Account/subscription.types.js';
import type { AppAlert, AppAlertAction, ToastMessage } from './ApiClient/WebSocketClient/events.js';
import type DataEntity from './lib/DataEntity.js';
import {
  ControlNetName,
  ControlNetParams,
  ControlNetMode,
  VideoControlNetName,
  VideoControlNetParams
} from './Projects/types/ControlNetParams.js';
// Chat API
import ChatApi from './Chat/index.js';
import ChatJobError, {
  ChatJobErrorFields,
  isRetryableChatError,
  RETRYABLE_CHAT_ERROR_TYPES
} from './Chat/ChatJobError.js';
import ChatStream from './Chat/ChatStream.js';
import ChatToolsApi from './Chat/ChatTools.js';
import {
  ChatMessage,
  ChatCompletionParams,
  ChatCompletionChunk,
  ChatCompletionResult,
  ChatJobStateEvent,
  ChatResponseFormat,
  ChatRunCostApprovalPreview,
  ChatRunCostApprovalPreviewToolBreakdown,
  ChatRunEvent,
  ChatRunRecord,
  ChatRunStatus,
  ChatRunWaitingDetails,
  ChatRunWaitingState,
  ConfirmChatRunCostParams,
  StartChatRunParams,
  StreamChatRunEventsOptions,
  ContentPart,
  HostedChatCompletionParams,
  HostedChatCompletionResult,
  HostedChatCompletionChoice,
  HostedChatCompletionMessage,
  HostedCreativeWorkflowReference,
  HostedSynchronousToolName,
  HostedToolExecutionParams,
  HostedToolExecutionResult,
  TextContentPart,
  ImageUrlContentPart,
  TokenUsage as ChatTokenUsage,
  LLMCostEstimation,
  LLMJobCost,
  LLMModelInfo,
  LLMParamConstraint,
  LLMSamplingDefaults,
  ToolDefinition,
  ToolCall,
  ToolCallDelta,
  ToolCallFunction,
  ToolChoice,
  ToolFunction,
  SogniToolsMode,
  ToolExecutionProgress,
  ToolExecutionResult,
  ToolHistoryEntry,
  ToolExecutionOptions
} from './Chat/types.js';
import { SogniTools, isSogniToolCall, parseToolCallArguments } from './Chat/tools.js';
// Creative Workflows API
import CreativeWorkflowsApi, { parseCreativeWorkflowSseChunk } from './CreativeWorkflows/index.js';
import CreativeWorkflowTemplatesApi from './CreativeWorkflows/Templates/index.js';
import {
  CreativeWorkflowArtifact,
  CreativeWorkflowEvent,
  CreativeWorkflowRecord,
  CreativeWorkflowSseEvent,
  CreativeWorkflowStatus,
  CreativeWorkflowWaitingReason,
  CreativeWorkflowHostedToolName,
  ListCreativeWorkflowOptions,
  ReseedCreativeWorkflowOptions,
  ReseedCreativeWorkflowParams,
  ReseedCreativeWorkflowResult,
  ResumeCreativeWorkflowOptions,
  ResumeCreativeWorkflowParams,
  ResumeCreativeWorkflowResult,
  StartCreativeWorkflowOptions,
  StartCreativeWorkflowParams,
  StartCreativeWorkflowDependency,
  StartCreativeWorkflowInput,
  StartCreativeWorkflowStep,
  StreamCreativeWorkflowEventsOptions
} from './CreativeWorkflows/types.js';
import {
  ForkWorkflowTemplateBody,
  ListWorkflowTemplatesOptions,
  ListWorkflowTemplatesResult,
  WorkflowTemplate,
  WorkflowTemplateAuthor,
  WorkflowTemplateRequestOptions,
  WorkflowTemplateStability,
  WorkflowTemplateVisibility,
  WorkflowTemplateVisibilityFilter
} from './CreativeWorkflows/Templates/types.js';
// Stats API
import StatsApi from './Stats/index.js';
// Replay records
import ReplayApi from './Replay/index.js';
import WorldsApi from './Worlds/index.js';
import AnnouncementsApi from './Announcements/index.js';
import ChangelogApi from './Changelog/index.js';
import MediaEncryptionApi from './MediaEncryption/index.js';
import { MediaEncryptionError } from './lib/mediaEncryption/index.js';
import {
  GetReplayRecordResult,
  ListReplayRecordsOptions,
  ListReplayRecordsResult,
  ReplayRecordSummary,
  ReplayRequestOptions,
  ReplayWriteResult,
  RunRecord
} from './Replay/types.js';
// Base Types
import ErrorData, {
  ACCOUNT_RESTORABLE_ERROR_CODE,
  MEDIA_ENCRYPTION_ERROR_CODES,
  MODEL_CONSENT_REQUIRED_ERROR_CODE,
  MODEL_NOT_YET_AVAILABLE_ERROR_CODE,
  SUBSCRIPTION_ERROR_CODES
} from './types/ErrorData.js';
import type {
  MediaEncryptionErrorCode,
  ModelConsentRequirement,
  SubscriptionErrorCode
} from './types/ErrorData.js';
import isModelConsentRequiredError from './lib/isModelConsentRequiredError.js';
import isSubscriptionLimitError from './lib/isSubscriptionLimitError.js';
import { TokenType } from './types/token.js';
import {
  ApiKeyAuthManager,
  CookieAuthManager,
  TokenAuthData,
  TokenAuthManager
} from './lib/AuthManager/index.js';
import { MeData } from './Account/types.js';
import type {
  AgentAttributionMetadata,
  AgentSurface,
  ConnectionAttribution,
  ExecutionMode,
  InteractionKind,
  OperationLineage,
  OperationScope,
  SogniAttributionConfig,
  WorkloadAttribution,
  WorkloadAttributionDefaults,
  WorkloadAttributionInput,
  WorkloadKind
} from './types/attribution.js';

export type {
  AudioFormat,
  AudioOutputFormat,
  AudioProjectParams,
  SeedAudioArtifact,
  SeedAudioDubbing,
  SeedAudioInclude,
  AvailableModel,
  BillingMode,
  ChatCompletionChunk,
  ChatCompletionParams,
  ChatCompletionResult,
  ChatJobErrorFields,
  ChatJobStateEvent,
  ChatMessage,
  ChatResponseFormat,
  ChatRunCostApprovalPreview,
  ChatRunCostApprovalPreviewToolBreakdown,
  ChatRunEvent,
  ChatRunRecord,
  ChatRunStatus,
  ChatRunWaitingDetails,
  ChatRunWaitingState,
  ChatTokenUsage,
  ConfirmChatRunCostParams,
  StartChatRunParams,
  StreamChatRunEventsOptions,
  ContentPart,
  HostedChatCompletionChoice,
  HostedChatCompletionMessage,
  HostedChatCompletionParams,
  HostedChatCompletionResult,
  HostedCreativeWorkflowReference,
  HostedSynchronousToolName,
  HostedToolExecutionParams,
  HostedToolExecutionResult,
  CreativeWorkflowArtifact,
  CreativeWorkflowEvent,
  CreativeWorkflowRecord,
  CreativeWorkflowSseEvent,
  CreativeWorkflowStatus,
  CreativeWorkflowWaitingReason,
  ImageUrlContentPart,
  ListCreativeWorkflowOptions,
  LLMCostEstimation,
  LLMJobCost,
  LLMModelInfo,
  LLMParamConstraint,
  LLMSamplingDefaults,
  AvailableLorasParams,
  LoraCatalog,
  LoraCatalogEntry,
  LoraConstraints,
  LoraUi,
  ControlNetMode,
  ControlNetName,
  ControlNetParams,
  TextContentPart,
  ErrorData,
  ImageProjectParams,
  ImageOutputFormat,
  ImageLayer,
  MingLayerOptions,
  MingLayerPart,
  MingLayerPlanRequest,
  MingLayerSet,
  ImageLayerBoundingBox,
  ImageLayerTextLine,
  ImageLayerTextRecognition,
  ImageLayerTextRun,
  ImageLayerTextStyle,
  SeedreamBackground,
  SeedreamLayerSize,
  MinimaxH3Keyframe,
  ModelConsentRequirement,
  Pixal3dGenerationOptions,
  Pixal3dMultiViewImages,
  Pixal3dTemplateVariant,
  KandinskyImageSr2Variant,
  Sam3ImagePrompt,
  Sam3VideoPrompt,
  Sam3VideoSelection,
  Sam3VideoFramePrompt,
  Sam3PromptBox,
  Sam3PromptMask,
  Sam3PromptPoint,
  Sam3Selection,
  JobStatus,
  Logger,
  LogLevel,
  ProjectParams,
  ProjectStatus,
  CreativeWorkflowHostedToolName,
  StartCreativeWorkflowOptions,
  StartCreativeWorkflowParams,
  StartCreativeWorkflowDependency,
  StartCreativeWorkflowInput,
  StartCreativeWorkflowStep,
  StreamCreativeWorkflowEventsOptions,
  ResumeCreativeWorkflowOptions,
  ResumeCreativeWorkflowParams,
  ResumeCreativeWorkflowResult,
  ReseedCreativeWorkflowOptions,
  ReseedCreativeWorkflowParams,
  ReseedCreativeWorkflowResult,
  ForkWorkflowTemplateBody,
  ListWorkflowTemplatesOptions,
  ListWorkflowTemplatesResult,
  WorkflowTemplate,
  WorkflowTemplateAuthor,
  WorkflowTemplateRequestOptions,
  WorkflowTemplateStability,
  WorkflowTemplateVisibility,
  WorkflowTemplateVisibilityFilter,
  RunRecord,
  ReplayWriteResult,
  ReplayRecordSummary,
  ReplayRequestOptions,
  ListReplayRecordsOptions,
  ListReplayRecordsResult,
  GetReplayRecordResult,
  SupernetType,
  TokenType,
  ToolCall,
  ToolCallDelta,
  ToolCallFunction,
  ToolChoice,
  ToolDefinition,
  ToolExecutionOptions,
  ToolExecutionProgress,
  ToolExecutionResult,
  ToolFunction,
  ToolHistoryEntry,
  SogniToolsMode,
  AuthenticatedData,
  SocketEventName,
  SocketEventSubscriptionInput,
  SocketEventSubscriptionName,
  SocketEventSubscriptions,
  SocketEventSubscriptionsUpdatedData,
  SocketEventSubscriptionUpdate,
  SocketSubscriptionEntitlementData,
  SocketSubscriptionFairUseState,
  SocketSubscriptionLimitNoticeData,
  VideoControlNetName,
  VideoControlNetParams,
  VideoFormat,
  VideoOutputFormat,
  VideoProjectParams,
  VideoWorkflowType,
  HappywanRatio,
  HappywanTaskType,
  ReferenceTaskType,
  // Primitives promoted from deep paths so consumers can import from the
  // package root rather than reaching into `./dist/*`.
  AuthMethod,
  Balances,
  ChangePasswordParams,
  FinishMovingConfirmParams,
  FinishMovingPrepared,
  FinishMovingStatus,
  FirstChangePrepared,
  FirstChangePreview,
  FirstChangeProgress,
  FirstChangeProofsParams,
  FirstChangeResignParams,
  FirstChangeSignItem,
  FirstChangeSignKind,
  FirstChangeStarted,
  FirstChangeStartParams,
  FirstChangeTicket,
  FirstChangeTransaction,
  FirstChangeTypedData,
  LoginMethod,
  LoginOptions,
  PasswordCredential,
  PasswordCredentialOptions,
  PasswordErrorCode,
  LeakCheck,
  PasswordKdf,
  PasswordResetCheck,
  PasswordRule,
  ResetPasswordParams,
  Reward,
  RewardCantClaimReason,
  SsoErrorCode,
  SsoProvider,
  SsoSignupData,
  SsoSignupParams,
  TxHistoryEntry,
  CreateSubscriptionCheckoutOptions,
  SubscriptionCheckoutResult,
  SubscriptionEntitlementSnapshot,
  SubscriptionFairUseState,
  SubscriptionPlanId,
  SubscriptionPlanInterval,
  SubscriptionPlan,
  SubscriptionErrorCode,
  MediaEncryptionErrorCode,
  SubscriptionPortalSession,
  SubscriptionRedirectType,
  SubscriptionStatus,
  SubscriptionTerm,
  SubscriptionUsage,
  TrialEligibility,
  TrialReasonCode,
  SizePreset,
  EstimateRequest,
  CostEstimation,
  ProjectEvent,
  JobEvent,
  JobPreparation,
  RawProject,
  ToastMessage,
  AppAlert,
  AppAlertAction,
  DataEntity,
  InputMedia,
  AgentAttributionMetadata,
  AgentSurface,
  ConnectionAttribution,
  ExecutionMode,
  InteractionKind,
  OperationLineage,
  OperationScope,
  SogniAttributionConfig,
  WorkloadAttribution,
  WorkloadAttributionDefaults,
  WorkloadAttributionInput,
  WorkloadKind,
  JobProvenance,
  WorldGenerationReceiptRequest
};

export type {
  CompletedRecoveredProject,
  ListRecentProjectsOptions,
  ProjectLookupStatus,
  ProjectRecoverySnapshot,
  ProjectResolution,
  ProjectFailure,
  ProjectResult,
  ProjectResultJob,
  ProjectStatusSnapshot,
  RecentProject,
  RecentProjectJob,
  ProjectSyncReason,
  ProjectSyncResult,
  RecoveredProject,
  RecoveredWorkerJob
};
export type { SavedUpload, SavedUploadBinding } from './Projects/ReusableUploads.js';
export type { ProjectLoraSource } from './Projects/types/RawProject.js';
export type {
  PersonalLora,
  PersonalLoraLibrary,
  ImportPersonalLoraParams
} from './Projects/PersonalLoras.js';
export type { Pixal3dOrbitView } from './Projects/utils/index.js';
export type { MediaEncryptionApiEvents } from './MediaEncryption/index.js';
export type { DecryptedMediaReader } from './lib/mediaEncryption/remote.js';
export type { MediaEncryptionHeader } from './lib/mediaEncryption/index.js';

export { MOSS_IMAGE_STEPPE_2X_MODEL_ID } from './lib/validation.js';
export {
  KANDINSKY_IMAGESR2_MODEL_ID,
  KANDINSKY_IMAGESR2_VARIANTS,
  KANDINSKY_IMAGESR2_MAX_TILES
} from './lib/validation.js';
export {
  BIREFNET_BACKGROUND_REMOVAL_MODEL_ID,
  FLASHVSR_VIDEO_UPSCALE_MODEL_ID,
  MINIMAX_H3_FASTH3_A2V_MODEL_ID,
  MINIMAX_H3_FASTH3_FLFA2V_MODEL_ID,
  MINIMAX_H3_FASTH3_IA2V_MODEL_ID,
  MINIMAX_H3_MAX_KEYFRAMES,
  PIXAL3D_IMAGE_TO_3D_MODEL_ID,
  PIXAL3D_MULTIVIEW_IMAGE_TO_3D_MODEL_ID,
  PIXAL3D_ORBIT_VIEW_SLOTS,
  SAM3_IMAGE_SEGMENT_MODEL_ID,
  SAM3_VIDEO_SEGMENT_MODEL_ID,
  RELAYVSR_X2_VIDEO_UPSCALE_MODEL_ID,
  RELAYVSR_X4_VIDEO_UPSCALE_MODEL_ID,
  SEEDREAM_5_PRO_MODEL_ID,
  SEEDREAM_5_5_MODEL_ID,
  SEEDREAM_5_PRO_UNCENSORED_MODEL_ID,
  SEEDREAM_5_5_UNCENSORED_MODEL_ID,
  calculateVideoFrames,
  countSeedTtsCharacters,
  getMinimaxH3FramesForAudioDuration,
  getPixal3dOrbitViewSlots,
  isMinimaxH3AudioGuideModel,
  isMinimaxH3KeyframeModel,
  isAudioModel,
  isHappywanModel,
  isHappywanUncensoredModel,
  isModelArtifactModel,
  isPixal3dModel,
  isPixal3dMultiViewModel,
  isRelayVsrModel,
  isSegmentationModel,
  isSeedreamModel,
  isVideoModel,
  isVideoUpscaleModel,
  isVideoSegmentationModel,
  requiresStartingImage,
  ApiError,
  ApiKeyAuthManager,
  ChatJobError,
  isRetryableChatError,
  RETRYABLE_CHAT_ERROR_TYPES,
  ChatStream,
  ChatToolsApi,
  CreativeWorkflowsApi,
  CreativeWorkflowTemplatesApi,
  ReplayApi,
  CurrentAccount,
  Job,
  MediaEncryptionApi,
  MediaEncryptionError,
  MEDIA_ENCRYPTION_ERROR_CODES,
  Project,
  PROJECT_LOST_ORIGINAL_CODE,
  SogniTools,
  SSO_ERROR_CODES,
  PASSWORD_ERROR_CODES,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PasswordRuleError,
  checkLeakedPassword,
  makePasswordProof,
  newPasswordProblems,
  SUBSCRIPTION_ERROR_CODES,
  ACCOUNT_RESTORABLE_ERROR_CODE,
  MODEL_CONSENT_REQUIRED_ERROR_CODE,
  MODEL_NOT_YET_AVAILABLE_ERROR_CODE,
  isModelConsentRequiredError,
  isProjectLostError,
  isSubscriptionLimitError,
  isSogniToolCall,
  parseCreativeWorkflowSseChunk,
  parseToolCallArguments,
  projectParamsFromRecoveredProject
};

export interface SogniClientConfig {
  /**
   * Stable ID for this application installation. Reuse it across process restarts and page reloads.
   * It only needs to be unique among simultaneous connections for the same account; a second live
   * connection with the same ID replaces the first one.
   */
  appId: string;
  /**
   * Optional client app/source label to attach to this connection for server-side attribution.
   * The socket server uses this as the default source for project and chat requests from this client.
   */
  appSource?: string;
  /** Retain the host's previously deployed Socket handshake during a coordinated upgrade. */
  socketClientVersion?: string;
  /**
   * Optional immutable connection and per-workload attribution defaults.
   *
   * Individual project, chat, tool, and workflow calls can override workload
   * fields without mutating other concurrent requests.
   */
  attribution?: SogniAttributionConfig;
  /**
   * Initial WebSocket event subscriptions for this connection.
   *
   * Omit this option to receive the default socket event stream. To reduce socket traffic for
   * proxy or headless clients that do not need live worker counts, set
   * `{ modelAvailability: false }` to opt out of `swarmModels` and `swarmLLMModels` updates.
   * Subscription limit notices are opt-in; set `{ subscriptionLimitNotice: true }` when the
   * client needs user-facing queue, concurrency, or fair-use updates.
   * Current project queue details subscribe automatically. Set `{ projectQueue: false }`
   * to opt out; a runtime subscription reset also disables this optional stream.
   */
  socketEventSubscriptions?: SocketEventSubscriptions;
  /**
   * Override the default REST API endpoint
   * @internal
   */
  restEndpoint?: string;
  /**
   * Override the default WebSocket API endpoint
   * @internal
   */
  socketEndpoint?: string;
  /**
   * Disable the WebSocket connection for REST-only clients. Socket-backed project generation and
   * chat completions are unavailable in this mode. An `appId` is optional when this is `true`.
   * @default false
   */
  disableSocket?: boolean;
  /**
   * Which network to use after logging in. Can be 'fast' or 'relaxed'
   * @default 'fast'
   */
  network?: SupernetType;
  /**
   * Logger to use. If not provided, a default console logger will be used
   */
  logger?: Logger;
  /**
   * Log level to use. This option is ignored if a logger is provided
   * @default 'warn'
   **/
  logLevel?: LogLevel;
  /**
   * If true, the client will connect to the testnet. Ignored if jsonRpcUrl is provided
   */
  testnet?: boolean;
  /**
   * API key for authentication. When provided, the client will use API key authentication
   * instead of username/password login. API keys support both socket-based operations
   * (image generation, LLM chat) and most REST API calls (balance, profile, etc.).
   * Sensitive account operations (withdrawals, staking, 2FA) are not available with API key auth.
   */
  apiKey?: string;
  /**
   * Authentication type to use. Can be 'token', 'cookie', or 'apiKey'. If not provided, 'token'
   * will be used. When `apiKey` is provided in the config, this is automatically set to 'apiKey'.
   * `token` authentication relies on a token stored in the client instance. This is what 3rd party
   * Node.js apps should use.
   * `cookie` authentication relies on htmlOnly cookie, set by the server. This will only work for
   * browser apps located on .sogni.ai subdomains due to CORS restrictions.
   * `apiKey` authentication uses a pre-generated API key.
   * @default 'token'
   * @experimental
   */
  authType?: 'token' | 'cookies' | 'apiKey';
  /**
   * Browser only. If true, the client will use a single WebSocket connection shared across multiple
   * tabs. This is useful for browser apps that need to process multiple projects at the same time.
   * Only works in browser environment and with cookie authentication.
   * @default false
   * @experimental
   */
  multiInstance?: boolean;
  /**
   * `'auto'` turns on optional media encryption: once it is available for the
   * account ({@link MediaEncryptionApi.available}), every eligible new project
   * is encrypted. Until then the client works exactly as without this option.
   *
   * Result, preview and download URLs of encrypted projects may then serve
   * encrypted media. Read them with {@link Job.getResultData},
   * {@link MediaEncryptionApi.fetchDecrypted} or
   * {@link MediaEncryptionApi.openDecrypted}; do not hand them to an `<img>` or
   * `<video>` directly.
   *
   * A project is sent unencrypted when encryption is not available for it: for
   * the account at that moment, for its model, or for its network (Fast only,
   * for now), or when an input is `true` (uploaded outside the SDK). Set
   * `mediaEncryption` on a project to override.
   *
   * Leave unset for the behaviour of earlier versions.
   */
  mediaEncryption?: 'auto';
  /**
   * With `mediaEncryption: 'auto'`, `false` keeps encrypting new projects but
   * has result, preview and download URLs serve the media itself, as for a
   * client without `mediaEncryption`. For services that pass those links on.
   * Result readers such as {@link Job.getResultData} return either kind.
   * @default true
   */
  declareMediaCapability?: boolean;
  /**
   * Automatically save and reuse project input uploads through the account's
   * saved-uploads library when available. Set to `false` to skip `/v1/assets/*`
   * and upload each project's inputs directly via one-off presigned URLs
   * (recommended for multi-user server workers that do not need a shared
   * upload library). Explicit calls to {@link ProjectsApi.assets} still work.
   * @default true
   */
  savedUploads?: boolean;
}

/** Configuration for a client that uses only REST APIs and never opens an artist WebSocket. */
export type RestOnlySogniClientConfig = Omit<SogniClientConfig, 'appId' | 'disableSocket'> & {
  disableSocket: true;
  appId?: string;
};

export class SogniClient {
  account: AccountApi;
  projects: ProjectsApi;
  stats: StatsApi;
  /**
   * Chat surfaces.
   * - `chat.completions.create` — socket-native chat completion.
   * - `chat.hosted.create` — hosted REST chat completion (synchronous).
   * - `chat.runs.{create, get, cancel, confirmCost, streamEvents}` — durable hosted
   *   chat runs that survive client disconnect, browser close, network
   *   drop, and API worker restart. See `/v1/chat/runs` REST surface.
   * - `chat.tools.execute*` — execute Sogni platform tools surfaced by
   *   the chat completion (image / video / music generation).
   */
  chat: ChatApi;
  /**
   * Durable creative workflows (`/v1/creative-agent/workflows`). Submit
   * an explicit step sequence and follow its progress without keeping
   * the client connected.
   */
  workflows: CreativeWorkflowsApi;
  /**
   * Sogni Worlds (`/v1/world-builds`). `worlds.builds` starts a hosted world
   * build from a signed-in session, answers its quote, reviews its takes and
   * follows it over SSE; sogni-api renders in the background with the
   * account's own key.
   */
  worlds: WorldsApi;
  /**
   * Replay records (`/v1/replay/records`). Writes one RunRecord per
   * chat / harness turn and exposes list + get for the replay viewer.
   * Per-owner isolation is enforced server-side via the SDK auth
   * identity.
   */
  replay: ReplayApi;
  /**
   * Admin-authored in-app announcements (`/v1/announcements`). Live delivery is
   * the `appAlert` socket event — opt in with
   * `socketEventSubscriptions: { appAlert: true }`. This group covers the two
   * moments the socket cannot: reading what is live at launch, and dismissing an
   * announcement per account so it stays dismissed on every device.
   */
  announcements: AnnouncementsApi;
  /**
   * The public Sogni changelog (`/v1/changelog`): what changed for artists,
   * developers and worker operators. `changelog.list(options)` reads one page
   * of entries with filters and a cursor, `changelog.get(id)` one entry, and
   * `changelog.products()` the products entries can name. No sign-in needed.
   */
  changelog: ChangelogApi;
  /**
   * Optional media encryption: read encrypted results, video and
   * audio. Create the client with `mediaEncryption: 'auto'` to encrypt every
   * eligible project.
   */
  mediaEncryption: MediaEncryptionApi;

  apiClient: ApiClient;

  private constructor(config: ApiConfig) {
    this.account = new AccountApi(config);
    this.mediaEncryption = new MediaEncryptionApi(config);
    this.projects = new ProjectsApi(config, this.mediaEncryption);
    // An API-key session learns its address from the socket's authenticated
    // frame; before that arrives, `me()` answers it.
    this.projects._setAccountAddressResolver(
      async () =>
        this.account.currentAccount.walletAddress || (await this.account.me()).walletAddress
    );
    this.stats = new StatsApi(config);
    this.chat = new ChatApi(config, this.projects);
    this.workflows = new CreativeWorkflowsApi(config);
    this.worlds = new WorldsApi(config);
    this.replay = new ReplayApi(config);
    this.announcements = new AnnouncementsApi(config);
    this.changelog = new ChangelogApi(config);

    this.apiClient = config.client;
  }

  get currentAccount() {
    return this.account.currentAccount;
  }

  /**
   * When using token authentication, this method can be used to set the tokens.
   * This is useful when the tokens are stored in a secure location and you want to resume the session.
   * @param tokens
   */
  async setTokens(tokens: TokenAuthData): Promise<void> {
    const auth = this.apiClient.auth;
    if (!(auth instanceof TokenAuthManager)) {
      throw new Error('setTokens can only be used with token authentication');
    }
    await auth.authenticate(tokens);
    await this.account.me();
  }

  /**
   * When using cookie authentication, client has no way to detect if the user is authenticated or not.
   * This method can be used to check if the user is authenticated and populate the currentAccount.
   * @returns
   */
  async checkAuth(): Promise<boolean> {
    const auth = this.apiClient.auth;
    if (!(auth instanceof CookieAuthManager)) {
      throw Error('This method should only be called when using cookie auth');
    }
    const initialSession = auth.sessionVersion;
    const initiallyUnknown = !auth.isAuthenticated && initialSession === 0;
    for (let attempt = 0; attempt < 2; attempt++) {
      const assertSession = captureRequestSession(auth);
      try {
        const read = this.account._beginAccountRead();
        const res = await this.apiClient.rest.get<ApiResponse<MeData>>('/v1/account/me');
        assertSession();
        auth._setSessionIdentity(res.data.walletAddress.toLowerCase());
        const authentication = auth.authenticate();
        const assertAuthenticatedSession = captureRequestSession(auth);
        await authentication;
        assertAuthenticatedSession();
        this.account._applyAccountRead(read, res.data);
        return true;
      } catch (e) {
        // A peer can establish the first cookie session while this tab's /me
        // is in flight. Verify that joined session afresh rather than reporting
        // a sign-out. Known sessions and later account changes still reject.
        if (
          attempt === 0 &&
          initiallyUnknown &&
          auth.isAuthenticated &&
          auth.sessionVersion === 1
        ) {
          continue;
        }
        this.apiClient.logger.info('Client is not authenticated');
        return false;
      }
    }
    return false;
  }

  /**
   * Dispose of this client instance, disconnecting the socket and cleaning up resources.
   * After calling this method, the instance should not be used.
   */
  dispose() {
    this.apiClient.dispose();
  }

  /**
   * Update WebSocket event subscriptions for this live client.
   *
   * This is useful when a process needs the initial model availability snapshot for startup, but
   * does not need ongoing worker count updates afterward.
   */
  async setSocketEventSubscriptions(update: SocketEventSubscriptionInput): Promise<void> {
    await this.apiClient.setSocketEventSubscriptions(update);
  }

  /**
   * Create client instance, with default configuration
   * @param config
   */
  static async createInstance(
    config: SogniClientConfig | RestOnlySogniClientConfig
  ): Promise<SogniClient> {
    const restEndpoint = config.restEndpoint || 'https://api.sogni.ai';
    const socketEndpoint = config.socketEndpoint || 'wss://socket.sogni.ai';
    const network = config.network || 'fast';
    const logger = config.logger || new DefaultLogger(config.logLevel || 'warn');
    const isTestnet = config.testnet !== undefined ? config.testnet : false;
    const authType = config.apiKey ? 'apiKey' : config.authType || 'token';
    const appId = config.appId?.trim();
    if (!appId && !config.disableSocket) {
      throw new Error('appId is required when WebSocket connections are enabled');
    }
    // Anything but 'auto' leaves encryption off, as it always was.
    const mediaEncryption = config.mediaEncryption === 'auto' ? 'auto' : undefined;
    if (config.mediaEncryption !== undefined && !mediaEncryption) {
      logger.warn("mediaEncryption accepts only 'auto'; media encryption stays off");
    }

    const client = new ApiClient({
      baseUrl: restEndpoint,
      socketUrl: socketEndpoint,
      appId: appId || 'rest-only',
      appSource: config.appSource,
      socketClientVersion: config.socketClientVersion,
      attribution: config.attribution,
      socketEventSubscriptions: config.socketEventSubscriptions,
      networkType: network,
      logger,
      authType,
      disableSocket: config.disableSocket,
      multiInstance: config.multiInstance,
      mediaEncryption,
      declareMediaCapability: config.declareMediaCapability !== false
    });
    const eip712 = new EIP712Helper({
      name: isTestnet ? 'Sogni-testnet' : 'Sogni AI',
      version: '1',
      chainId: isTestnet ? '84532' : '8453'
    });
    const sogniClient = new SogniClient({
      client,
      eip712,
      testnet: isTestnet,
      savedUploads: config.savedUploads
    });

    // Auto-authenticate with API key if provided
    if (config.apiKey) {
      const auth = client.auth as ApiKeyAuthManager;
      await auth.authenticate(config.apiKey);
    }

    return sogniClient;
  }
}
export type {
  ConfirmWorldBuildCostParams,
  ListWorldBuildsOptions,
  ReviewWorldBuildTaskParams,
  StartWorldBuildParams,
  StreamWorldBuildEventsOptions,
  WorldBuildAction,
  WorldBuildCostLine,
  WorldBuildCostPreview,
  WorldBuildEvent,
  WorldBuildHotspotInput,
  WorldBuildHotspotKind,
  WorldBuildRecord,
  WorldBuildStatus,
  WorldBuildTask,
  WorldBuildTaskSelection,
  WorldBuildTaskStep,
  WorldBuildWaiting,
  WorldBuildWaitingReason
} from './Worlds/types.js';
export type {
  ChangelogAudience,
  ChangelogEntry,
  ChangelogEntryType,
  ChangelogLink,
  ChangelogProduct,
  ListChangelogOptions,
  ListChangelogResult
} from './Changelog/types.js';

export {
  getGptImageGifLayouts,
  getGptImageGifFrameBounds,
  getGptImageGifSheet,
  resolveGptImageGifSize
} from './lib/gptImageGif.js';
export type { TwoFactorProof, TwoFactorStatus } from './Account/index.js';

export type { LiveSpeechAudio, PrivateSpeechVoice, SeedVoicePage, SpeechDictionary } from './Projects/SeedSpeech.js';
