// The manifest is sourced from `@sogni-ai/sogni-protocol/manifests/openai-tools.json`,
// patched by `scripts/generate-hosted-tools-manifest.mjs`, and inlined into the
// .gitignored `_hostedToolsManifest.generated.ts`. This avoids the Node ESM
// JSON-import-attribute requirement that TypeScript cannot emit conditionally
// for the dual CJS+ESM build.
import { SOGNI_HOSTED_TOOLS_MANIFEST } from './_hostedToolsManifest.generated.js';
import { ToolDefinition, ToolCall } from './types.js';

/**
 * Canonical hosted creative-tool names. The manifest data is the canonical
 * source — derived from `@sogni-ai/sogni-protocol/manifests/openai-tools.json`
 * (the language-neutral protocol package) plus SDK-local compatibility
 * patches. The legacy `sogni_*`-prefixed names were retired; tool names are
 * now flat.
 */
export type SogniHostedToolName =
  | 'image_to_3d'
  | 'remove_background'
  | 'segment_image'
  | 'decompose_image'
  | 'generate_image'
  | 'generate_video'
  | 'generate_music'
  | 'generate_speech'
  | 'generate_audio'
  | 'edit_image'
  | 'apply_style'
  | 'restore_photo'
  | 'upscale_image'
  | 'upscale_video'
  | 'refine_result'
  | 'animate_photo'
  | 'change_angle'
  | 'video_to_video'
  | 'segment_video'
  | 'stitch_video'
  | 'orbit_video'
  | 'dance_montage'
  | 'sound_to_video'
  | 'extend_video'
  | 'replace_video_segment'
  | 'overlay_video'
  | 'add_subtitles'
  | 'enhance_prompt'
  | 'compose_lyrics'
  | 'compose_instrumental'
  | 'compose_script'
  | 'compose_workflow'
  | 'compose_workflow_template';

const hostedTools = (SOGNI_HOSTED_TOOLS_MANIFEST as { tools: ToolDefinition[] }).tools;
const HOSTED_TOOL_NAMES = new Set<string>(hostedTools.map((tool) => tool.function.name));

function getHostedTool(name: SogniHostedToolName): ToolDefinition {
  const tool = hostedTools.find((candidate) => candidate.function.name === name);
  if (!tool) {
    throw new Error(`Missing hosted Sogni tool definition: ${name}`);
  }
  return tool;
}

/**
 * Built-in Sogni platform tool definitions for use with LLM tool calling.
 *
 * Sourced from `@sogni-ai/sogni-protocol/manifests/openai-tools.json` (the
 * language-neutral protocol artifact package), patched locally where needed,
 * and inlined at build time via the codegen script; see
 * `_hostedToolsManifest.generated.ts`.
 */

// Generation tools (image / video / audio).
export const generateImageTool: ToolDefinition = getHostedTool('generate_image');
export const editImageTool: ToolDefinition = getHostedTool('edit_image');
export const generateVideoTool: ToolDefinition = getHostedTool('generate_video');
export const soundToVideoTool: ToolDefinition = getHostedTool('sound_to_video');
export const videoToVideoTool: ToolDefinition = getHostedTool('video_to_video');
export const segmentVideoTool: ToolDefinition = getHostedTool('segment_video');
export const generateMusicTool: ToolDefinition = getHostedTool('generate_music');
export const generateSpeechTool: ToolDefinition = getHostedTool('generate_speech');
export const imageTo3dTool: ToolDefinition = getHostedTool('image_to_3d');
export const removeBackgroundTool: ToolDefinition = getHostedTool('remove_background');
export const segmentImageTool: ToolDefinition = getHostedTool('segment_image');

// Image adapters (style / restore / refine / re-angle / animate).
export const applyStyleTool: ToolDefinition = getHostedTool('apply_style');
export const restorePhotoTool: ToolDefinition = getHostedTool('restore_photo');
export const refineResultTool: ToolDefinition = getHostedTool('refine_result');
export const changeAngleTool: ToolDefinition = getHostedTool('change_angle');
export const animatePhotoTool: ToolDefinition = getHostedTool('animate_photo');

// Promptless upscalers (RTX VSR image enlargement, FlashVSR and RelayVSR video).
export const upscaleImageTool: ToolDefinition = getHostedTool('upscale_image');
export const upscaleVideoTool: ToolDefinition = getHostedTool('upscale_video');

// Video composition / post-production tools.
export const stitchVideoTool: ToolDefinition = getHostedTool('stitch_video');
export const orbitVideoTool: ToolDefinition = getHostedTool('orbit_video');
export const danceMontageTool: ToolDefinition = getHostedTool('dance_montage');
export const extendVideoTool: ToolDefinition = getHostedTool('extend_video');
export const replaceVideoSegmentTool: ToolDefinition = getHostedTool('replace_video_segment');
export const overlayVideoTool: ToolDefinition = getHostedTool('overlay_video');
export const addSubtitlesTool: ToolDefinition = getHostedTool('add_subtitles');

// Synchronous composition tools (text-only outputs).
export const enhancePromptTool: ToolDefinition = getHostedTool('enhance_prompt');
export const composeLyricsTool: ToolDefinition = getHostedTool('compose_lyrics');
export const composeInstrumentalTool: ToolDefinition = getHostedTool('compose_instrumental');
export const composeScriptTool: ToolDefinition = getHostedTool('compose_script');
export const composeWorkflowTool: ToolDefinition = getHostedTool('compose_workflow');
export const composeWorkflowTemplateTool: ToolDefinition = getHostedTool(
  'compose_workflow_template'
);

export const SogniTools = {
  imageTo3d: imageTo3dTool,
  removeBackground: removeBackgroundTool,
  segmentImage: segmentImageTool,
  /** Include explicitly when offering image layer decomposition through hosted chat. */
  get decomposeImage(): ToolDefinition {
    return getHostedTool('decompose_image');
  },
  generateImage: generateImageTool,
  editImage: editImageTool,
  generateVideo: generateVideoTool,
  soundToVideo: soundToVideoTool,
  videoToVideo: videoToVideoTool,
  segmentVideo: segmentVideoTool,
  generateMusic: generateMusicTool,
  generateSpeech: generateSpeechTool,
  /** Include explicitly when offering Seed Audio 1.5 generation, stem separation, or video translation through hosted chat. */
  get generateAudio(): ToolDefinition {
    return getHostedTool('generate_audio');
  },
  applyStyle: applyStyleTool,
  restorePhoto: restorePhotoTool,
  refineResult: refineResultTool,
  changeAngle: changeAngleTool,
  animatePhoto: animatePhotoTool,
  upscaleImage: upscaleImageTool,
  upscaleVideo: upscaleVideoTool,
  stitchVideo: stitchVideoTool,
  orbitVideo: orbitVideoTool,
  danceMontage: danceMontageTool,
  extendVideo: extendVideoTool,
  replaceVideoSegment: replaceVideoSegmentTool,
  overlayVideo: overlayVideoTool,
  addSubtitles: addSubtitlesTool,
  enhancePrompt: enhancePromptTool,
  composeLyrics: composeLyricsTool,
  composeInstrumental: composeInstrumentalTool,
  composeScript: composeScriptTool,
  composeWorkflow: composeWorkflowTool,
  composeWorkflowTemplate: composeWorkflowTemplateTool,
  /**
   * Default hosted creative-tools surface — generation
   * tools, image adapters, video composition / post-production, and
   * synchronous composition tools. Sourced from
   * `@sogni-ai/sogni-protocol/manifests/openai-tools.json` plus SDK-local
   * compatibility patches. Route tool calls through `chat.hosted.create()` or
   * `chat.runs.create()` for server-side execution. Server-side enforcement
   * validates per-account model access, so the manifest's model enums are
   * advisory hints to the LLM, not access control.
   */
  get all(): ToolDefinition[] {
    return hostedTools.filter(
      (tool) => tool.function.name !== 'decompose_image' && tool.function.name !== 'generate_audio'
    );
  }
};

/**
 * True if the tool call targets a canonical Sogni hosted creative tool.
 * Replaces the legacy `sogni_` prefix check; tool names are now flat and
 * verified against the manifest in
 * `@sogni-ai/sogni-protocol/manifests/openai-tools.json` plus SDK-local
 * compatibility patches.
 */
export function isSogniToolCall(toolCall: ToolCall): boolean {
  return HOSTED_TOOL_NAMES.has(toolCall.function.name);
}

export function parseToolCallArguments(toolCall: ToolCall): Record<string, unknown> {
  try {
    return JSON.parse(toolCall.function.arguments);
  } catch {
    return {};
  }
}
