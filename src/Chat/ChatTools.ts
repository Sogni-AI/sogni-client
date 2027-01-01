import { MING_LAYER_MODEL_ID } from '../Projects/utils/mingLayers.js';
import type ProjectsApi from '../Projects/index.js';
import type { AuthManager } from '../lib/AuthManager/index.js';
import { captureRequestSession } from '../lib/requestSession.js';
import type { AvailableModel } from '../Projects/types/index.js';
import {
  getMaxContextImages,
  isSeedreamModel,
  KANDINSKY_IMAGESR2_MODEL_ID,
  MING_IMAGE_DESIGN_MODEL_ID,
  MOSS_IMAGE_STEPPE_2X_MODEL_ID,
  validateMingImageSize
} from '../lib/validation.js';
import {
  getMinimaxH3FramesForAudioDuration,
  isHappywanModel,
  isMinimaxH3AudioGuideModel,
  isPixverseModel
} from '../Projects/utils/index.js';
import { mediaInputToInlineDataUri, parseInlineMediaDataUri } from '../lib/mediaValidation.js';
import type { MediaType } from '../lib/mediaValidation.js';
import {
  assertHostedToolArguments,
  asBooleanValue,
  asFiniteNumber,
  asStringArray,
  calculateVideoFrames,
  getHostedVariationCount,
  getVideoDefaults,
  getVideoWorkflowType,
  isEditImageModel,
  isExternalApiVideoModel,
  isMinimaxH3Model,
  isNonEmptyString,
  MINIMAX_MUSIC3_MAX_DURATION_SECONDS,
  MUSIC_MODEL_IDS,
  normalizeTimeSignature,
  normalizeVideoControlMode,
  isPixverseSelector,
  PREFERRED_MODEL_IDS,
  resolveHostedToolModelSelector,
  selectBackboneModel,
  serializeUnknownError,
  VideoWorkflow
} from './modelRouting.js';
import { SogniTools, isSogniToolCall, parseToolCallArguments } from './tools.js';
import {
  ToolCall,
  ToolExecutionOptions,
  ToolExecutionProgress,
  ToolExecutionResult
} from './types.js';

const DEFAULT_TIMEOUT = 90 * 60 * 1000;
const MAX_SOGNI_TOOL_CALLS_PER_ROUND = 8;

const DIRECT_PROJECT_DISPATCH_TOOL_NAMES: ReadonlySet<string> = new Set([
  'generate_image',
  'edit_image',
  'generate_video',
  'sound_to_video',
  'video_to_video',
  'generate_music'
]);

function hasDirectProjectDispatch(toolCall: ToolCall): boolean {
  return DIRECT_PROJECT_DISPATCH_TOOL_NAMES.has(toolCall.function.name);
}

const MAX_INPUT_MEDIA_BYTES: Record<MediaType, number> = {
  image: 20 * 1024 * 1024,
  audio: 50 * 1024 * 1024,
  video: 100 * 1024 * 1024
};

function getVariationCount(args: Record<string, unknown>, options?: ToolExecutionOptions): number {
  return getHostedVariationCount(args, options?.numberOfMedia);
}

function asIntegerArray(value: unknown, argumentName: string): number[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((entry) => !Number.isInteger(entry))) {
    throw new Error(`${argumentName} must contain only integer media indices`);
  }
  return value as number[];
}

function resolveMediaIndices(
  indices: number[],
  mediaType: MediaType,
  options?: ToolExecutionOptions
): string[] {
  if (indices.length === 0) return [];

  const context = options?.mediaContext;
  if (!context) {
    throw new Error(
      `Indexed ${mediaType} arguments require ToolExecutionOptions.mediaContext when using chat.tools.execute()`
    );
  }

  const generated =
    mediaType === 'image' ? context.images : mediaType === 'video' ? context.videos : context.audio;
  const uploaded =
    mediaType === 'image'
      ? context.uploadedImages
      : mediaType === 'video'
        ? context.uploadedVideos
        : context.uploadedAudio;

  return indices.map((index) => {
    const source = index >= 0 ? generated : uploaded;
    const sourceIndex = index >= 0 ? index : Math.abs(index) - 1;
    const resolved = source?.[sourceIndex];
    if (!isNonEmptyString(resolved)) {
      throw new Error(
        `${mediaType} media index ${index} is unavailable in ToolExecutionOptions.mediaContext`
      );
    }
    return resolved;
  });
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

async function mediaInputToBlob(input: string, mediaType: MediaType): Promise<Blob> {
  const dataUri = await mediaInputToInlineDataUri(input, mediaType, {
    maxBytes: MAX_INPUT_MEDIA_BYTES[mediaType]
  });
  return parseInlineMediaDataUri(dataUri, mediaType, {
    maxBytes: MAX_INPUT_MEDIA_BYTES[mediaType]
  }).blob;
}

function getStringArg(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function normalizeImageOutputFormat(value: unknown): string | undefined {
  const outputFormat = getStringArg(value)?.toLowerCase();
  if (!outputFormat) return undefined;
  if (outputFormat === 'jpeg') return 'jpg';
  return outputFormat === 'png' || outputFormat === 'jpg' || outputFormat === 'webp'
    ? outputFormat
    : undefined;
}

/**
 * Seedream, Ming and Steppe require a named request. Kandinsky needs an upscale workflow.
 */
function imageModelFilter(
  requestedModel: string | undefined,
  filter?: (modelId: string) => boolean
): (modelId: string) => boolean {
  return (modelId) =>
    (!filter || filter(modelId)) &&
    modelId !== MING_LAYER_MODEL_ID &&
    modelId !== KANDINSKY_IMAGESR2_MODEL_ID &&
    (modelId === requestedModel ||
      (modelId !== MING_IMAGE_DESIGN_MODEL_ID &&
        modelId !== MOSS_IMAGE_STEPPE_2X_MODEL_ID &&
        !isSeedreamModel(modelId)));
}

function applyHostedImageOptions(
  projectParams: Record<string, unknown>,
  args: Record<string, unknown>
) {
  const gptImageQuality = getStringArg(args.gpt_image_quality ?? args.gptImageQuality);
  if (gptImageQuality) projectParams.gptImageQuality = gptImageQuality.toLowerCase();

  if (args.mask_image_url != null) projectParams.gptImageMaskUrl = args.mask_image_url;
  const background = getStringArg(args.gpt_image_background ?? args.gptImageBackground);
  if (background) projectParams.gptImageBackground = background.toLowerCase();
  const compression = args.gpt_image_output_compression ?? args.gptImageOutputCompression;
  if (compression != null) projectParams.gptImageOutputCompression = compression;

  const outputFormat = normalizeImageOutputFormat(args.output_format ?? args.outputFormat);
  if (outputFormat) projectParams.outputFormat = outputFormat;
}

/**
 * Ming Image 0.2 Design accepts text-to-image on generate_image and opaque single-image edits
 * on edit_image, and refuses canvases off its grid. Direct tool paths would otherwise drop
 * unsupported fields or a lone/exact-pixel size and submit a different job, so refuse them
 * with the SDK's own errors. A zero index selects the first result; an empty list supplies no
 * images.
 */
function validateMingImageToolInputs(
  args: Record<string, unknown>,
  mode: 'generate' | 'edit' = 'generate'
): void {
  const hasValue = (input: unknown) => (Array.isArray(input) ? input.length > 0 : input != null);
  if (mode === 'generate') {
    const imageInputs = [
      args.sourceImageIndex,
      args.sourceImageIndices,
      args.sourceImageUrl,
      args.source_image_url,
      args.startingImage,
      args.starting_image_strength,
      args.referenceImageIndex,
      args.referenceImageIndices,
      args.referenceImage,
      args.referenceImages,
      args.referenceImageUrl,
      args.referenceImageUrls,
      args.reference_image_url,
      args.reference_image_urls,
      args.contextImages,
      args.contextImageIndices,
      args.contextImageUrls,
      args.controlNet,
      args.mask_image_url,
      args.markup_image_url
    ];
    if (imageInputs.some(hasValue)) {
      throw new Error(
        'Ming Image 0.2 Design generate_image takes text only; use edit_image with 1 reference image to edit.'
      );
    }
  } else {
    if (args.transparentBackground === true || args.transparent_background === true) {
      throw new Error(
        'Ming Image 0.2 Design edits are opaque; transparent background is text to image only'
      );
    }
    const unsupportedEditInputs = [
      args.startingImage,
      args.starting_image_strength,
      args.controlNet,
      args.mask_image_url,
      args.markup_image_url
    ];
    if (unsupportedEditInputs.some(hasValue)) {
      throw new Error(
        'Ming Image 0.2 Design does not support startingImage, controlNet, masks, or markup.'
      );
    }
    if (
      isNonEmptyString(args.negative_prompt) ||
      isNonEmptyString(args.negativePrompt) ||
      (Array.isArray(args.loras) && args.loras.length > 0) ||
      (Array.isArray(args.loraStrengths) && args.loraStrengths.length > 0)
    ) {
      throw new Error('Ming Image 0.2 Design does not support negative prompts or LoRAs.');
    }
  }
  validateMingImageSize({ width: asFiniteNumber(args.width), height: asFiniteNumber(args.height) });
  // aspectRatio also accepts exact pixel dimensions. Validate these independently of width/height.
  const pixels = getStringArg(args.aspectRatio)?.match(
    /^([+-]?\d+(?:\.\d+)?)\s*[xX×]\s*([+-]?\d+(?:\.\d+)?)$/
  );
  if (pixels) validateMingImageSize({ width: Number(pixels[1]), height: Number(pixels[2]) });
}

class ChatToolsApi {
  private projects: ProjectsApi;
  private requestSessions = new WeakMap<ToolExecutionOptions, () => void>();

  constructor(
    projects: ProjectsApi,
    private auth?: AuthManager
  ) {
    this.projects = projects;
  }

  async execute(toolCall: ToolCall, options?: ToolExecutionOptions): Promise<ToolExecutionResult> {
    options = { ...options };
    const assertSession = captureRequestSession(this.auth);
    const onProgress = options.onProgress;
    if (onProgress)
      options.onProgress = (progress) => {
        try {
          assertSession();
        } catch {
          return;
        }
        onProgress(progress);
      };
    this.requestSessions.set(options, assertSession);
    if (!this.projects) {
      throw new Error(
        'ChatToolsApi requires ProjectsApi. Ensure SogniClient was properly initialized via SogniClient.createInstance().'
      );
    }
    if (!isSogniToolCall(toolCall)) {
      throw new Error(
        `Not a Sogni tool call: ${toolCall.function.name}. Use isSogniToolCall() to check first.`
      );
    }

    const args = parseToolCallArguments(toolCall);
    const name = toolCall.function.name;

    if (!hasDirectProjectDispatch(toolCall)) {
      return this.makeErrorResult(
        toolCall,
        `Tool '${name}' must be executed via chat.hosted.create() or chat.runs.create().`
      );
    }

    try {
      // The tool schema lists exact model IDs, so resolve PixVerse's short names before checking it.
      if (isPixverseSelector(args.videoModel)) {
        args.videoModel = PREFERRED_MODEL_IDS.video.pixverseV7;
      }
      assertHostedToolArguments(SogniTools.all, name, args);

      let result: ToolExecutionResult;
      switch (name) {
        case 'generate_image':
          result = await this.executeImageGeneration(toolCall, args, options);
          break;
        case 'edit_image':
          result = await this.executeImageEdit(toolCall, args, options);
          break;
        case 'generate_video':
          result = await this.executeVideoGeneration(toolCall, args, options);
          break;
        case 'sound_to_video':
          result = await this.executeSoundToVideo(toolCall, args, options);
          break;
        case 'video_to_video':
          result = await this.executeVideoToVideo(toolCall, args, options);
          break;
        case 'generate_music':
          result = await this.executeMusicGeneration(toolCall, args, options);
          break;
        default:
          return this.makeErrorResult(toolCall, `Unknown Sogni tool: ${name}`);
      }
      assertSession();
      return result;
    } catch (err) {
      const error = serializeUnknownError(err);
      return this.makeErrorResult(toolCall, error);
    }
  }

  async executeAll(
    toolCalls: ToolCall[],
    options?: ToolExecutionOptions & {
      onToolCall?: (toolCall: ToolCall) => Promise<string>;
      onToolProgress?: (toolCall: ToolCall, progress: ToolExecutionProgress) => void;
    }
  ): Promise<ToolExecutionResult[]> {
    const assertSession = captureRequestSession(this.auth);
    const sogniToolCallCount = toolCalls.filter(hasDirectProjectDispatch).length;
    if (sogniToolCallCount > MAX_SOGNI_TOOL_CALLS_PER_ROUND) {
      throw new Error(
        `Too many Sogni tool calls in a single round (${sogniToolCallCount}); maximum is ${MAX_SOGNI_TOOL_CALLS_PER_ROUND}`
      );
    }

    const results: ToolExecutionResult[] = [];

    for (const toolCall of toolCalls) {
      assertSession();
      if (isSogniToolCall(toolCall)) {
        const execOptions: ToolExecutionOptions = {
          tokenType: options?.tokenType,
          network: options?.network,
          numberOfMedia: options?.numberOfMedia,
          attribution: options?.attribution,
          mediaContext: options?.mediaContext,
          timeout: options?.timeout,
          onProgress: options?.onToolProgress
            ? (progress: ToolExecutionProgress) => options.onToolProgress!(toolCall, progress)
            : options?.onProgress
        };
        results.push(await this.execute(toolCall, execOptions));
      } else if (options?.onToolCall) {
        try {
          const content = await options.onToolCall(toolCall);
          results.push({
            toolCallId: toolCall.id,
            toolName: toolCall.function.name,
            success: true,
            resultUrls: [],
            content
          });
        } catch (err) {
          const error = serializeUnknownError(err);
          results.push(this.makeErrorResult(toolCall, error));
        }
      } else {
        results.push(
          this.makeErrorResult(
            toolCall,
            `No handler for non-Sogni tool: ${toolCall.function.name}. Provide an onToolCall callback.`
          )
        );
      }
    }

    assertSession();
    return results;
  }

  private async getAvailableModels(): Promise<AvailableModel[]> {
    return this.projects.waitForModels(10000);
  }

  private async selectModel(options: {
    mediaType: MediaType;
    requestedModel?: string;
    workflows?: VideoWorkflow[];
    filter?: (modelId: string) => boolean;
    preferredModelIds?: string[];
  }): Promise<string> {
    const models = await this.getAvailableModels();
    return selectBackboneModel(models, options).modelId;
  }

  private async executeProject(
    toolCall: ToolCall,
    mediaType: MediaType,
    modelId: string,
    projectParams: Record<string, unknown>,
    prompt: string,
    options?: ToolExecutionOptions
  ): Promise<ToolExecutionResult> {
    options?.onProgress?.({ status: 'creating', percent: 0 });
    if (options) this.requestSessions.get(options)?.();

    const project = await this.projects.create({
      ...projectParams,
      ...(options?.attribution ? { attribution: options.attribution } : {})
    } as any);
    if (options) this.requestSessions.get(options)?.();
    const timeout = options?.timeout ?? DEFAULT_TIMEOUT;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let rejectQueueTimeout: ((error: Error) => void) | null = null;
    let jobsCompleted = 0;
    let jobsFailed = 0;
    const totalJobs = (projectParams.numberOfMedia as number) || 1;
    const watchedJobs = new Map<(typeof project.jobs)[number], (keys: string[]) => void>();
    let hadProcessingJob = project.jobs.some((job) => job.status === 'processing');

    const clearQueueTimeout = () => {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };
    const hasProcessingJob = () => project.jobs.some((job) => job.status === 'processing');
    const armQueueTimeout = () => {
      clearQueueTimeout();
      if (project.finished || hasProcessingJob() || !rejectQueueTimeout) return;
      timeoutId = setTimeout(() => {
        timeoutId = null;
        // A job may have started on the same turn as the timer fired. Active
        // worker jobs are governed by their own non-resetting 30-minute limit.
        if (project.finished || hasProcessingJob() || !rejectQueueTimeout) return;
        rejectQueueTimeout(
          new Error(
            `${mediaType} generation waited ${Math.round(timeout / 1000)}s without an active job ` +
              `(project: ${project.id}, jobs: ${jobsCompleted}/${totalJobs} completed, ${jobsFailed} failed). ` +
              `Increase the timeout option or check network worker availability.`
          )
        );
      }, timeout);
    };
    const syncQueueTimeout = () => {
      if (hasProcessingJob()) {
        hadProcessingJob = true;
        clearQueueTimeout();
      } else if (hadProcessingJob) {
        // Only a real processing interval earns a fresh queue window. Pending
        // or initiating status changes must not extend one continuous wait.
        hadProcessingJob = false;
        armQueueTimeout();
      }
    };
    const watchJob = (job: (typeof project.jobs)[number]) => {
      if (watchedJobs.has(job)) return;
      const onUpdated = (keys: string[]) => {
        if (keys.includes('status')) syncQueueTimeout();
      };
      watchedJobs.set(job, onUpdated);
      job.on('updated', onUpdated);
    };
    const onJobAdded = (job: (typeof project.jobs)[number]) => watchJob(job);

    const onJobCompleted = () => {
      jobsCompleted++;
      const percent = Math.round((jobsCompleted / totalJobs) * 100);
      options?.onProgress?.({ status: 'processing', percent });
    };
    const onJobFailed = () => {
      jobsFailed++;
    };

    const onProgress = (percent: number) => {
      options?.onProgress?.({
        status: 'processing',
        percent: Number.isFinite(percent) ? percent : 0
      });
    };

    project.on('progress', onProgress);
    project.on('jobCompleted', onJobCompleted);
    project.on('jobFailed', onJobFailed);
    project.on('jobStarted', onJobAdded);
    project.jobs.forEach(watchJob);

    options?.onProgress?.({ status: 'queued', percent: 0 });

    try {
      const resultUrls = await Promise.race<string[]>([
        project.waitForCompletion(),
        new Promise<never>((_, reject) => {
          rejectQueueTimeout = reject;
          armQueueTimeout();
        })
      ]);
      if (options) this.requestSessions.get(options)?.();

      options?.onProgress?.({ status: 'completed', percent: 100, resultUrls });

      return {
        toolCallId: toolCall.id,
        toolName: toolCall.function.name,
        success: true,
        resultUrls,
        content: JSON.stringify({
          success: true,
          media_type: mediaType,
          urls: resultUrls,
          ...(project.jobs.some((job) => job.lastFrameUrl)
            ? { lastFrameUrls: project.jobs.map((job) => job.lastFrameUrl ?? null) }
            : {}),
          model: modelId,
          prompt
        })
      };
    } catch (err) {
      // Do not send an old project's cancellation using a replacement account.
      if (options) this.requestSessions.get(options)?.();
      try {
        await project.cancel();
      } catch {
        // best-effort cleanup
      }

      options?.onProgress?.({ status: 'failed', percent: 0 });
      throw err;
    } finally {
      rejectQueueTimeout = null;
      clearQueueTimeout();
      project.off('progress', onProgress);
      project.off('jobCompleted', onJobCompleted);
      project.off('jobFailed', onJobFailed);
      project.off('jobStarted', onJobAdded);
      watchedJobs.forEach((onUpdated, job) => job.off('updated', onUpdated));
    }
  }

  private async executeImageGeneration(
    toolCall: ToolCall,
    args: Record<string, unknown>,
    options?: ToolExecutionOptions
  ): Promise<ToolExecutionResult> {
    const requestedModel = resolveHostedToolModelSelector('generate_image', args);
    if (requestedModel === MING_LAYER_MODEL_ID) {
      throw new Error('Use decompose_image with a source image for Ming Image 0.2 Design-Layer');
    }
    const modelId = await this.selectModel({
      mediaType: 'image',
      requestedModel,
      filter: imageModelFilter(requestedModel)
    });
    if (modelId === MING_IMAGE_DESIGN_MODEL_ID) validateMingImageToolInputs(args);
    // Seedream takes no negative prompt, seed or steps.
    const takesSampling = !isSeedreamModel(modelId);

    const projectParams: Record<string, unknown> = {
      type: 'image' as const,
      modelId,
      positivePrompt: args.prompt as string,
      numberOfMedia: getVariationCount(args, options)
    };

    if (takesSampling && args.negative_prompt) projectParams.negativePrompt = args.negative_prompt;
    if (args.width && args.height) {
      projectParams.width = args.width;
      projectParams.height = args.height;
      projectParams.sizePreset = 'custom';
    }
    if (takesSampling && args.steps !== undefined) projectParams.steps = args.steps;
    if (takesSampling && args.seed !== undefined) projectParams.seed = args.seed;
    if (args.transparentBackground === true) {
      if (modelId !== MING_IMAGE_DESIGN_MODEL_ID) {
        throw new Error('Transparent background is only available for Ming Image 0.2 Design');
      }
      projectParams.transparentBackground = true;
    }
    applyHostedImageOptions(projectParams, args);
    if (options?.tokenType) projectParams.tokenType = options.tokenType;
    if (options?.network) projectParams.network = options.network;

    return this.executeProject(
      toolCall,
      'image',
      modelId,
      projectParams,
      args.prompt as string,
      options
    );
  }

  private async executeImageEdit(
    toolCall: ToolCall,
    args: Record<string, unknown>,
    options?: ToolExecutionOptions
  ): Promise<ToolExecutionResult> {
    const sourceImageUrl = isNonEmptyString(args.source_image_url) ? args.source_image_url : null;
    const referenceImageUrls = asStringArray(args.reference_image_urls);
    const inputUrls = [...(sourceImageUrl ? [sourceImageUrl] : []), ...referenceImageUrls];

    if (inputUrls.length === 0) {
      throw new Error('edit_image requires source_image_url or reference_image_urls');
    }

    const requestedModel = resolveHostedToolModelSelector('edit_image', args);
    const modelId = await this.selectModel({
      mediaType: 'image',
      requestedModel,
      filter: imageModelFilter(requestedModel, isEditImageModel)
    });
    // Seedream takes no negative prompt or seed.
    const takesSampling = !isSeedreamModel(modelId);
    const maxContextImages = getMaxContextImages(modelId);
    // A model never receives more references than it accepts; none are dropped.
    if (inputUrls.length > maxContextImages) {
      throw new Error(
        `${modelId} accepts at most ${maxContextImages} reference images; this request supplies ${inputUrls.length}`
      );
    }
    if (modelId === MING_IMAGE_DESIGN_MODEL_ID) {
      validateMingImageToolInputs(args, 'edit');
    } else if (args.transparentBackground === true || args.transparent_background === true) {
      throw new Error('Transparent background is only available for Ming Image 0.2 Design');
    }
    const contextImages = await Promise.all(
      inputUrls.map(
        (url) =>
          parseInlineMediaDataUri(url, 'image', {
            maxBytes: MAX_INPUT_MEDIA_BYTES.image
          }).blob
      )
    );

    const projectParams: Record<string, unknown> = {
      type: 'image' as const,
      modelId,
      positivePrompt: args.prompt as string,
      numberOfMedia: getVariationCount(args, options),
      contextImages
    };

    if (takesSampling && args.negative_prompt) projectParams.negativePrompt = args.negative_prompt;
    if (args.width && args.height) {
      projectParams.width = args.width;
      projectParams.height = args.height;
      projectParams.sizePreset = 'custom';
    }
    if (takesSampling && args.seed !== undefined) projectParams.seed = args.seed;
    applyHostedImageOptions(projectParams, args);
    if (options?.tokenType) projectParams.tokenType = options.tokenType;
    if (options?.network) projectParams.network = options.network;

    return this.executeProject(
      toolCall,
      'image',
      modelId,
      projectParams,
      args.prompt as string,
      options
    );
  }

  private async executeVideoGeneration(
    toolCall: ToolCall,
    args: Record<string, unknown>,
    options?: ToolExecutionOptions
  ): Promise<ToolExecutionResult> {
    const referenceImageIndices = asIntegerArray(
      args.referenceImageIndices,
      'referenceImageIndices'
    );
    const referenceVideoIndices = asIntegerArray(
      args.referenceVideoIndices,
      'referenceVideoIndices'
    );
    const referenceAudioIndices = asIntegerArray(
      args.referenceAudioIndices,
      'referenceAudioIndices'
    );
    const indexedReferenceImages = resolveMediaIndices(referenceImageIndices, 'image', options);
    const indexedReferenceVideos = resolveMediaIndices(referenceVideoIndices, 'video', options);
    const indexedReferenceAudio = resolveMediaIndices(referenceAudioIndices, 'audio', options);
    const legacyReferenceImage = isNonEmptyString(args.reference_image_url)
      ? args.reference_image_url
      : undefined;
    const legacyReferenceImageEnd = isNonEmptyString(args.reference_image_end_url)
      ? args.reference_image_end_url
      : undefined;
    if (indexedReferenceImages.length > 0 && (legacyReferenceImage || legacyReferenceImageEnd)) {
      throw new Error(
        'Use either referenceImageIndices with mediaContext or legacy inline reference_image_url arguments, not both'
      );
    }

    const hasReferenceImages =
      indexedReferenceImages.length > 0 || !!legacyReferenceImage || !!legacyReferenceImageEnd;
    if (
      hasReferenceImages &&
      typeof args.videoModel === 'string' &&
      ['minimax-h3-t2v', 'minimax-h3-t2v-turbo'].includes(args.videoModel.trim().toLowerCase())
    ) {
      const selectedModel = args.videoModel.trim().toLowerCase();
      throw new Error(
        `${selectedModel} does not accept reference images; use the matching MiniMax H3 i2v or flf2v project workflow`
      );
    }
    const routingArgs =
      hasReferenceImages && referenceImageIndices.length === 0
        ? { ...args, referenceImageIndices: [0] }
        : args;
    // MiniMax H3 r2v is schema-valid but has no direct-execution route yet: no
    // selector maps the alias, so it used to fall through model selection as a
    // soft preference and silently render on LTX i2v — the user paid for the
    // wrong model. Until reference-index mapping to the H3 upload slots is
    // implemented here, fail loudly like the hosted-only tools do.
    if ((args.videoModel as string | undefined) === 'minimax-h3-r2v') {
      return this.makeErrorResult(
        toolCall,
        "generate_video with videoModel 'minimax-h3-r2v' is not supported by direct SDK tool execution. " +
          'Execute it via chat.hosted.create() / chat.runs.create(), or submit the render directly with ' +
          "projects.create({ type: 'video', modelId: 'minimax-h3-ref2va-fp8_r2v', referenceImage, contextImages, ... })."
      );
    }
    const requestedModel = resolveHostedToolModelSelector('generate_video', routingArgs);
    const requestedWorkflow = requestedModel ? getVideoWorkflowType(requestedModel) : null;
    const workflowPreference: VideoWorkflow[] =
      requestedWorkflow === 'flf2v' || requestedWorkflow === 'r2v'
        ? [requestedWorkflow]
        : hasReferenceImages
          ? ['i2v']
          : ['t2v'];
    const preferredModelIds =
      requestedWorkflow === 'flf2v'
        ? [PREFERRED_MODEL_IDS.video.minimaxH3Flf2v]
        : requestedWorkflow === 'r2v'
          ? [PREFERRED_MODEL_IDS.video.minimaxH3R2v]
          : hasReferenceImages
            ? [PREFERRED_MODEL_IDS.video.i2v]
            : [PREFERRED_MODEL_IDS.video.t2v];

    const modelId = await this.selectModel({
      mediaType: 'video',
      requestedModel,
      workflows: workflowPreference,
      preferredModelIds
    });
    const defaults = getVideoDefaults(modelId);
    const isExternalApiModel = isExternalApiVideoModel(modelId);

    const projectParams: Record<string, unknown> = {
      type: 'video' as const,
      ...(args.outputFormat !== undefined ? { outputFormat: args.outputFormat } : {}),
      ...(args.returnLastFrame !== undefined ? { returnLastFrame: args.returnLastFrame } : {}),
      ...(args.forecastCache !== undefined ? { forecastCache: args.forecastCache } : {}),
      ...(args.referenceTaskType !== undefined
        ? { referenceTaskType: args.referenceTaskType }
        : {}),
      ...(args.ratio !== undefined ? { ratio: args.ratio } : {}),
      modelId,
      positivePrompt: args.prompt as string,
      numberOfMedia: getVariationCount(args, options),
      width: (args.width as number) || defaults.width,
      height: (args.height as number) || defaults.height,
      fps: (args.fps as number) || defaults.fps
    };

    // A named resolution selects the PixVerse billing tier. Explicit pixels take precedence.
    if (modelId === PREFERRED_MODEL_IDS.video.pixverseV7 && !args.width && !args.height) {
      const target = Number(args.targetResolution);
      const width = { 480: 854, 720: 1280, 1080: 1920, 1440: 2560 }[target];
      if (width) Object.assign(projectParams, { width, height: target });
    }

    if (args.negativePrompt && isMinimaxH3Model(modelId)) {
      throw new Error('MiniMax H3 has no negative-prompt input; put exclusions in prompt');
    }
    if (args.negativePrompt && !isExternalApiModel) {
      projectParams.negativePrompt = args.negativePrompt;
    }
    const requestedDuration = asFiniteNumber(args.duration);
    if (requestedDuration !== undefined) {
      if (isMinimaxH3Model(modelId)) {
        projectParams.frames = calculateVideoFrames(modelId, requestedDuration, 24);
      } else {
        projectParams.duration = requestedDuration;
      }
    }
    if (args.seed !== undefined) projectParams.seed = args.seed;
    if (legacyReferenceImage) {
      projectParams.referenceImage = parseInlineMediaDataUri(legacyReferenceImage, 'image', {
        maxBytes: MAX_INPUT_MEDIA_BYTES.image
      }).blob;
    }
    if (legacyReferenceImageEnd) {
      projectParams.referenceImageEnd = parseInlineMediaDataUri(legacyReferenceImageEnd, 'image', {
        maxBytes: MAX_INPUT_MEDIA_BYTES.image
      }).blob;
    }
    if (indexedReferenceImages.length > 0) {
      if (isExternalApiModel) {
        const remoteUrls = indexedReferenceImages.filter(isHttpsUrl);
        const localInputs = indexedReferenceImages.filter((input) => !isHttpsUrl(input));
        if (localInputs.length > 1) {
          throw new Error(
            'Direct external-API video execution supports at most one inline image; use HTTPS references for additional images'
          );
        }
        if (isHappywanModel(modelId)) {
          if (localInputs.length > 0 && remoteUrls.length > 0) {
            throw new Error(
              'HappyWan cannot mix an inline frame-anchor image with HTTPS referenceImageUrls in one direct call; pass all loose image references as HTTPS URLs'
            );
          }
          if (
            localInputs.length > 0 &&
            (indexedReferenceVideos.length > 0 || indexedReferenceAudio.length > 0)
          ) {
            throw new Error(
              'HappyWan cannot combine an inline frame-anchor image with reference video or audio; pass images as HTTPS URLs so they are sent as loose references'
            );
          }
        }
        if (localInputs[0]) {
          projectParams.referenceImage = await mediaInputToBlob(localInputs[0], 'image');
        }
        if (remoteUrls.length > 0) projectParams.referenceImageUrls = remoteUrls;
      } else {
        const maxImages = requestedWorkflow === 'flf2v' ? 2 : 1;
        if (indexedReferenceImages.length > maxImages) {
          throw new Error(
            `${requestedWorkflow ?? 'video'} accepts at most ${maxImages} image input(s)`
          );
        }
        projectParams.referenceImage = await mediaInputToBlob(indexedReferenceImages[0], 'image');
        if (indexedReferenceImages[1]) {
          projectParams.referenceImageEnd = await mediaInputToBlob(
            indexedReferenceImages[1],
            'image'
          );
        }
      }
    }
    if (indexedReferenceVideos.length > 0 || indexedReferenceAudio.length > 0) {
      if (!isExternalApiModel) {
        throw new Error(
          'Loose referenceVideoIndices/referenceAudioIndices require an external video model'
        );
      }
      const applyExternalReferences = async (
        inputs: string[],
        mediaType: 'video' | 'audio',
        localKey: 'referenceVideo' | 'referenceAudio',
        urlsKey: 'referenceVideoUrls' | 'referenceAudioUrls'
      ) => {
        const remoteUrls = inputs.filter(isHttpsUrl);
        const localInputs = inputs.filter((input) => !isHttpsUrl(input));
        if (localInputs.length > 1) {
          throw new Error(
            `Direct external-API video execution supports at most one inline ${mediaType}; use HTTPS references for additional ${mediaType} inputs`
          );
        }
        // PixVerse numbers the uploaded clip before every URL of the same kind.
        if (
          modelId === PREFERRED_MODEL_IDS.video.pixverseV7 &&
          localInputs[0] &&
          inputs[0] !== localInputs[0]
        ) {
          throw new Error(
            `PixVerse V7 requires the inline ${mediaType} first to preserve reference order. Use HTTPS URLs for all ${mediaType} references to keep this order.`
          );
        }
        if (localInputs[0])
          projectParams[localKey] = await mediaInputToBlob(localInputs[0], mediaType);
        if (remoteUrls.length > 0) projectParams[urlsKey] = remoteUrls;
      };
      await applyExternalReferences(
        indexedReferenceVideos,
        'video',
        'referenceVideo',
        'referenceVideoUrls'
      );
      await applyExternalReferences(
        indexedReferenceAudio,
        'audio',
        'referenceAudio',
        'referenceAudioUrls'
      );
    }
    if (isNonEmptyString(args.reference_audio_identity_url)) {
      projectParams.referenceAudioIdentity = parseInlineMediaDataUri(
        args.reference_audio_identity_url,
        'audio',
        {
          maxBytes: MAX_INPUT_MEDIA_BYTES.audio
        }
      ).blob;
    }
    if (args.audio_identity_strength !== undefined) {
      projectParams.audioIdentityStrength = args.audio_identity_strength;
    }
    if (args.first_frame_strength !== undefined) {
      projectParams.firstFrameStrength = args.first_frame_strength;
    }
    if (args.last_frame_strength !== undefined) {
      projectParams.lastFrameStrength = args.last_frame_strength;
    }
    const generateAudio = asBooleanValue(args.generateAudio);
    if (generateAudio !== undefined) {
      projectParams.generateAudio = generateAudio;
    }
    if (options?.tokenType) projectParams.tokenType = options.tokenType;
    if (options?.network) projectParams.network = options.network;

    return this.executeProject(
      toolCall,
      'video',
      modelId,
      projectParams,
      args.prompt as string,
      options
    );
  }

  private async executeSoundToVideo(
    toolCall: ToolCall,
    args: Record<string, unknown>,
    options?: ToolExecutionOptions
  ): Promise<ToolExecutionResult> {
    if (!isNonEmptyString(args.reference_audio_url)) {
      throw new Error('sound_to_video requires reference_audio_url');
    }

    const hasReferenceImage = isNonEmptyString(args.reference_image_url);
    const hasReferenceImageEnd = isNonEmptyString(args.reference_image_end_url);
    if (hasReferenceImageEnd && !hasReferenceImage) {
      throw new Error(
        'sound_to_video reference_image_end_url needs reference_image_url as the first frame'
      );
    }
    // The supplied images pick the audio mode: first and last frame (flfa2v,
    // MiniMax H3 FastH3 only), first frame (ia2v/s2v; LTX preferred), or none
    // (a2v; LTX preferred).
    const workflows: VideoWorkflow[] = hasReferenceImageEnd
      ? ['flfa2v']
      : hasReferenceImage
        ? ['ia2v', 's2v']
        : ['a2v'];
    const preferredModelIds = hasReferenceImageEnd
      ? [PREFERRED_MODEL_IDS.video.minimaxH3FastH3TurboFlfa2v]
      : hasReferenceImage
        ? [PREFERRED_MODEL_IDS.video.ia2v, PREFERRED_MODEL_IDS.video.s2v]
        : [PREFERRED_MODEL_IDS.video.a2v];
    const requestedModel = resolveHostedToolModelSelector('sound_to_video', args);
    // An explicitly chosen H3 audio mode must match the supplied images rather
    // than quietly rendering on another model.
    if (requestedModel && isMinimaxH3AudioGuideModel(requestedModel)) {
      const requestedWorkflow = getVideoWorkflowType(requestedModel);
      if (!requestedWorkflow || !workflows.includes(requestedWorkflow)) {
        const needs =
          requestedWorkflow === 'flfa2v'
            ? 'reference_image_url and reference_image_end_url'
            : requestedWorkflow === 'ia2v'
              ? 'reference_image_url and no reference_image_end_url'
              : 'no reference images';
        throw new Error(`${requestedModel} (MiniMax H3 ${requestedWorkflow}) needs ${needs}`);
      }
    }
    const modelId = await this.selectModel({
      mediaType: 'video',
      requestedModel,
      workflows,
      preferredModelIds
    });
    const defaults = getVideoDefaults(modelId);
    const duration = asFiniteNumber(args.duration) ?? 5;
    const referenceAudio = parseInlineMediaDataUri(args.reference_audio_url, 'audio', {
      maxBytes: MAX_INPUT_MEDIA_BYTES.audio
    }).blob;
    const generateAudio = asBooleanValue(args.generateAudio);
    const exportOptions = {
      ...(args.outputFormat !== undefined ? { outputFormat: args.outputFormat } : {}),
      ...(args.returnLastFrame !== undefined ? { returnLastFrame: args.returnLastFrame } : {})
    };

    let projectParams: Record<string, unknown>;
    if (isMinimaxH3AudioGuideModel(modelId)) {
      // The H3 audio guide runs on the 124 + n*17 grid at a fixed 24fps and
      // trims the uploaded audio to the video length itself: it takes frames,
      // not duration/audioDuration, and its output always keeps that audio.
      if (generateAudio === false) {
        throw new Error(
          `${modelId} output always carries the uploaded audio; generateAudio: false is not supported`
        );
      }
      projectParams = {
        type: 'video' as const,
        ...exportOptions,
        modelId,
        positivePrompt: args.prompt as string,
        numberOfMedia: getVariationCount(args, options),
        referenceAudio,
        width: defaults.width,
        height: defaults.height,
        fps: 24,
        frames: getMinimaxH3FramesForAudioDuration(duration)
      };
      const audioStart = args.audioStart ?? args.audio_start;
      if (audioStart !== undefined) projectParams.audioStart = audioStart;
    } else {
      projectParams = {
        type: 'video' as const,
        ...exportOptions,
        ...(args.ratio !== undefined ? { ratio: args.ratio } : {}),
        modelId,
        positivePrompt: args.prompt as string,
        numberOfMedia: getVariationCount(args, options),
        referenceAudio,
        width: (args.width as number) || defaults.width,
        height: (args.height as number) || defaults.height,
        fps: defaults.fps,
        duration,
        audioDuration: duration
      };
      if (args.audio_start !== undefined) projectParams.audioStart = args.audio_start;
      if (generateAudio !== undefined) {
        projectParams.generateAudio = generateAudio;
      }
    }

    if (isHappywanModel(modelId)) {
      const happywanImageInputs = [
        ...(hasReferenceImage ? [args.reference_image_url as string] : []),
        ...(hasReferenceImageEnd ? [args.reference_image_end_url as string] : [])
      ];
      if (happywanImageInputs.length > 0) {
        if (!happywanImageInputs.every(isHttpsUrl)) {
          throw new Error(
            'HappyWan sound-to-video cannot combine a local inline image with referenceAudio; pass HTTPS image URLs so they can be sent as loose references'
          );
        }
        projectParams.referenceImageUrls = happywanImageInputs;
      }
    } else {
      if (hasReferenceImage) {
        projectParams.referenceImage = parseInlineMediaDataUri(
          args.reference_image_url as string,
          'image',
          { maxBytes: MAX_INPUT_MEDIA_BYTES.image }
        ).blob;
      }
      if (hasReferenceImageEnd) {
        projectParams.referenceImageEnd = parseInlineMediaDataUri(
          args.reference_image_end_url as string,
          'image',
          { maxBytes: MAX_INPUT_MEDIA_BYTES.image }
        ).blob;
      }
    }
    if (args.seed !== undefined) projectParams.seed = args.seed;
    if (options?.tokenType) projectParams.tokenType = options.tokenType;
    if (options?.network) projectParams.network = options.network;

    return this.executeProject(
      toolCall,
      'video',
      modelId,
      projectParams,
      args.prompt as string,
      options
    );
  }

  private async executeVideoToVideo(
    toolCall: ToolCall,
    args: Record<string, unknown>,
    options?: ToolExecutionOptions
  ): Promise<ToolExecutionResult> {
    if (!isNonEmptyString(args.reference_video_url)) {
      throw new Error('video_to_video requires reference_video_url');
    }

    const requestedModel = resolveHostedToolModelSelector('video_to_video', args);
    const isHappywanRequested = requestedModel ? isHappywanModel(requestedModel) : false;
    const isPixverseRequested = requestedModel ? isPixverseModel(requestedModel) : false;
    const controlMode = normalizeVideoControlMode(args.control_mode);
    const isAnimateMode =
      !isHappywanRequested &&
      !isPixverseRequested &&
      (controlMode === 'animate-move' || controlMode === 'animate-replace');
    const isSeedanceMode = controlMode === 'seedance-v2v';
    const workflows: VideoWorkflow[] = isAnimateMode ? [controlMode] : ['v2v'];
    const preferredModelIds = isAnimateMode
      ? [
          controlMode === 'animate-move'
            ? PREFERRED_MODEL_IDS.video.animateMove
            : PREFERRED_MODEL_IDS.video.animateReplace
        ]
      : isSeedanceMode
        ? [PREFERRED_MODEL_IDS.video.seedanceV2v, PREFERRED_MODEL_IDS.video.v2v]
        : [PREFERRED_MODEL_IDS.video.v2v];
    const modelId = await this.selectModel({
      mediaType: 'video',
      requestedModel,
      workflows,
      preferredModelIds
    });
    const defaults = getVideoDefaults(modelId);
    const isExternalApiModel = isExternalApiVideoModel(modelId);
    const isHappywan = isHappywanModel(modelId);

    if (isAnimateMode && !isNonEmptyString(args.reference_image_url)) {
      throw new Error(`${controlMode} requires reference_image_url`);
    }

    const projectParams: Record<string, unknown> = {
      type: 'video' as const,
      ...(args.outputFormat !== undefined ? { outputFormat: args.outputFormat } : {}),
      ...(args.returnLastFrame !== undefined ? { returnLastFrame: args.returnLastFrame } : {}),
      ...(args.forecastCache !== undefined ? { forecastCache: args.forecastCache } : {}),
      ...(isHappywan
        ? { referenceTaskType: args.referenceTaskType ?? 'edit' }
        : args.referenceTaskType !== undefined
          ? { referenceTaskType: args.referenceTaskType }
          : {}),
      ...(args.ratio !== undefined ? { ratio: args.ratio } : {}),
      modelId,
      positivePrompt: args.prompt as string,
      numberOfMedia: getVariationCount(args, options),
      referenceVideo: parseInlineMediaDataUri(args.reference_video_url, 'video', {
        maxBytes: MAX_INPUT_MEDIA_BYTES.video
      }).blob,
      width: (args.width as number) || defaults.width,
      height: (args.height as number) || defaults.height,
      fps: defaults.fps,
      duration: asFiniteNumber(args.duration) ?? 5
    };

    if (args.negativePrompt && !isExternalApiModel) {
      projectParams.negativePrompt = args.negativePrompt;
    }
    if (args.seed !== undefined) projectParams.seed = args.seed;
    if (isNonEmptyString(args.reference_image_url)) {
      if (isHappywan) {
        if (!isHttpsUrl(args.reference_image_url)) {
          throw new Error(
            'HappyWan video editing cannot combine a local inline image with referenceVideo; pass an HTTPS image URL so it can be sent as a loose reference'
          );
        }
        projectParams.referenceImageUrls = [args.reference_image_url];
      } else {
        projectParams.referenceImage = parseInlineMediaDataUri(args.reference_image_url, 'image', {
          maxBytes: MAX_INPUT_MEDIA_BYTES.image
        }).blob;
      }
    }
    if (isNonEmptyString(args.reference_audio_identity_url)) {
      projectParams.referenceAudioIdentity = parseInlineMediaDataUri(
        args.reference_audio_identity_url,
        'audio',
        {
          maxBytes: MAX_INPUT_MEDIA_BYTES.audio
        }
      ).blob;
    }
    if (args.audio_identity_strength !== undefined) {
      projectParams.audioIdentityStrength = args.audio_identity_strength;
    }
    if (args.video_start !== undefined) {
      projectParams.videoStart = args.video_start;
    }
    const generateAudio = asBooleanValue(args.generateAudio);
    if (generateAudio !== undefined) {
      projectParams.generateAudio = generateAudio;
    }
    if (!isAnimateMode && !isExternalApiModel) {
      projectParams.controlNet = {
        name: controlMode,
        strength: controlMode === 'detailer' ? 1 : 0.85
      };
    }
    if (!isExternalApiModel && args.detailer_strength !== undefined) {
      projectParams.detailerStrength = args.detailer_strength;
    }
    if (options?.tokenType) projectParams.tokenType = options.tokenType;
    if (options?.network) projectParams.network = options.network;

    return this.executeProject(
      toolCall,
      'video',
      modelId,
      projectParams,
      args.prompt as string,
      options
    );
  }

  private async executeMusicGeneration(
    toolCall: ToolCall,
    args: Record<string, unknown>,
    options?: ToolExecutionOptions
  ): Promise<ToolExecutionResult> {
    const requestedModel = resolveHostedToolModelSelector('generate_music', args);
    // Music models only, MiniMax Music 3 first: a model-less call gets Music 3,
    // and a song request never lands on a speech model. A model-less track
    // longer than Music 3's 300 s ceiling goes to ACE-Step (10-600 s), the only
    // models that can render it; a Music 3 request over 300 s is refused upstream.
    const duration = asFiniteNumber(args.duration);
    const candidates =
      !requestedModel && duration !== undefined && duration > MINIMAX_MUSIC3_MAX_DURATION_SECONDS
        ? MUSIC_MODEL_IDS.filter((id) => id !== PREFERRED_MODEL_IDS.audio.minimaxMusic3)
        : MUSIC_MODEL_IDS;
    const modelId = await this.selectModel({
      mediaType: 'audio',
      requestedModel,
      filter: (id) => candidates.includes(id),
      preferredModelIds: candidates
    });
    // MiniMax Music 3 has no tempo, key, time-signature, language, composer or
    // creativity controls (tempo and key belong in its prompt), so those
    // ACE-Step arguments are not sent with it.
    const aceControls = modelId !== PREFERRED_MODEL_IDS.audio.minimaxMusic3;

    const projectParams: Record<string, unknown> = {
      type: 'audio' as const,
      modelId,
      positivePrompt: args.prompt as string,
      numberOfMedia: getVariationCount(args, options)
    };

    if (args.duration !== undefined) projectParams.duration = args.duration;
    if (aceControls && args.bpm !== undefined) projectParams.bpm = args.bpm;
    if (aceControls && args.keyscale) projectParams.keyscale = args.keyscale;
    if (args.lyrics) projectParams.lyrics = args.lyrics;
    if (aceControls && args.language) projectParams.language = args.language;
    if (args.output_format) projectParams.outputFormat = args.output_format;

    const timeSignature = normalizeTimeSignature(args.timesignature);
    if (aceControls && timeSignature) projectParams.timesignature = timeSignature;

    const composerMode = asBooleanValue(args.composer_mode);
    if (aceControls && composerMode !== undefined) projectParams.composerMode = composerMode;

    const promptStrength = asFiniteNumber(args.prompt_strength);
    if (promptStrength !== undefined) projectParams.promptStrength = promptStrength;

    const creativity = asFiniteNumber(args.creativity);
    if (aceControls && creativity !== undefined) projectParams.creativity = creativity;

    if (args.seed !== undefined) projectParams.seed = args.seed;
    if (options?.tokenType) projectParams.tokenType = options.tokenType;
    if (options?.network) projectParams.network = options.network;

    return this.executeProject(
      toolCall,
      'audio',
      modelId,
      projectParams,
      args.prompt as string,
      options
    );
  }

  private makeErrorResult(toolCall: ToolCall, error: string): ToolExecutionResult {
    return {
      toolCallId: toolCall.id,
      toolName: toolCall.function.name,
      success: false,
      resultUrls: [],
      content: JSON.stringify({ success: false, error }),
      error
    };
  }
}

export default ChatToolsApi;
