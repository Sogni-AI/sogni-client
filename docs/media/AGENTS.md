# AGENTS.md

This file provides guidance to AI coding assistants (Claude Code, Codex, etc.) when working with code in this repository.

## LLM Documentation Resources

For AI coding assistants working with this SDK, the following resources are available:

- **`llms.txt`** - Indexed quick reference with code examples
- **`llms-full.txt`** - Comprehensive documentation (~25KB) with complete API reference
- **`dist/index.d.ts`** - TypeScript type definitions (after build)
- **API Docs**: https://sdk-docs.sogni.ai

When helping users with Sogni SDK tasks, consult `llms-full.txt` for complete parameter references, especially for video generation where WAN 2.2 and LTX-2.3 models have different behaviors.

These are public agent-facing docs shipped with the npm package. They are kept aligned with:

- `package.json` for package version, runtime engines, npm scripts, exports, and published files.
- `src/index.ts` for public SDK namespaces and root exports.
- `src/Projects/types/index.ts`, `src/Projects/utils/index.ts`, and `src/Projects/createJobRequestMessage.ts` for media-generation parameters and video frame behavior.
- `src/Chat/types.ts`, `src/Chat/index.ts`, `src/Chat/tools.ts`, and `src/Chat/hostedToolValidation.generated.ts` for chat, hosted tools, structured outputs, and durable runs.
- `src/CreativeWorkflows/` and `src/Replay/` for durable workflow and RunRecord APIs.

Current public API anchors:

- The SDK runtime requirement is **Node.js >=22** (`package.json#engines`).
- Socket-native LLM chat uses `sogni.chat.completions.create()`.
- Durable creative workflows use `sogni.workflows`.
- Project cost helpers are `sogni.projects.estimateCost()`, `estimateVideoCost()`, and `estimateAudioCost()`.
- `sogni.projects.assets` manages private subscriber uploads (`upload`, `list`, `remove`, `bind`). Supported servers automatically reuse matching files passed to `projects.create()`; saved IDs do not replace file parameters. Pass `savedUploads: false` to `createInstance()` or `projects.create()` to skip automatic saved uploads and use direct one-off presigned uploads instead.
- `checkAuth()` is only for cookie-auth browser flows. API-key auth auto-authenticates during `createInstance()`, and token auth uses `login()` or `setTokens()`.
- Optional media encryption: `createInstance({ mediaEncryption: 'auto' })` encrypts eligible new projects once encryption is available for the account (`sogni.mediaEncryption.available`). Unset, nothing changes. Read results through `job.getResultData()` or `sogni.mediaEncryption.fetchDecrypted()`, which return the media either way. `declareMediaCapability: false` keeps encrypting but has result links serve the media itself.
- `ChatCompletionResult` is SDK-shaped (`content`, `role`, `finishReason`, `tool_calls`, `usage`, `cost`). Streaming chunks expose `chunk.content` and optional `chunk.tool_calls`.

## Public Release Security

This repository, its history, npm tarballs, generated declarations, documentation,
examples, tests, and release notes are public and may be inspected by adversarial
automation. Treat every committed or published byte as externally visible.

- Publish only the minimum client contract needed for interoperability. Do not
  expose private enforcement logic, diagnostic classifications, thresholds,
  control state, administrative behavior, or instructions for evading controls.
- Keep authorization, billing, eligibility, abuse prevention, and content-policy
  enforcement server-authoritative. Client-provided values are untrusted and may
  be omitted, forged, replayed, or varied deliberately.
- Public responses and types should use coarse, stable, user-actionable results.
  Detailed diagnostics belong in private service logs and authenticated internal
  administration surfaces.
- Before changing a sensitive public surface, inspect all consumers and generated
  artifacts, preserve required wire compatibility, and review the packed release
  for accidental disclosure.
- If implementation details have already been published, assume they are known.
  Fix or rotate the server-side control instead of relying on deletion or renaming.

## Sogni Intelligence APIs

The SDK wraps the public Sogni Intelligence endpoints used for text chat, hosted creative tools, durable chat turns, and deterministic multi-step workflows.

- `sogni.chat.completions.create()` maps to socket-native chat completions and supports text, streaming, vision input, custom function tools, Sogni tool injection, structured outputs, and `think` / `taskProfile` controls.
- `sogni.chat.hosted.create()` maps to `POST /v1/chat/completions`, the OpenAI-compatible REST chat endpoint. It can execute Sogni media-generation and composition tools server-side.
- `sogni.chat.hosted.executeTool()` maps to `POST /v1/creative-agent/tools/execute` for direct execution of known synchronous composition/planning tools (`enhance_prompt`, `compose_script`, `compose_lyrics`, `compose_instrumental`, `compose_workflow`, `compose_workflow_template`) without an LLM dispatcher round.
- `sogni.chat.runs` maps to `/v1/chat/runs`, a durable hosted-chat turn with persisted state, event replay, cancellation, and recovery across client disconnects.
- `sogni.workflows` maps to `/v1/creative-agent/workflows`, where callers submit exact multi-step creative plans and observe durable execution through snapshots, event logs, or SSE.
- `sogni.workflows.templates` maps to `/v1/creative-agent/workflows/templates`, the CRUD and fork API for saved, parameterized workflow recipes.
- `sogni.replay` maps to `/v1/replay/records`, the RunRecord write/list/get surface for replay viewers and audit tooling.

Public chat and workflow media rules:

- Vision chat accepts inline PNG or JPEG `data:` URIs through OpenAI-style `image_url` content parts.
- Durable chat runs and creative workflows use retrievable HTTP(S) media references, often produced by Sogni upload/download URL helpers.
- Request media references are addressable by media index in hosted tool and workflow calls, so later steps can reuse uploaded or generated images, videos, and audio without copying URLs into prompts.

## Overview

This is the **Sogni SDK for JavaScript/Node.js** - a TypeScript client library for the Sogni Supernet, a DePIN protocol for creative AI inference. The SDK supports image generation (Stable Diffusion, Flux, Z-Image / Z-Image Turbo, Krea 2 Turbo, Krea 2 Identity Edit V2 / General Edit V2 and v1.2, Chroma v.46 Flash / v.48 Detail / Chroma1-HD, Qwen image-edit models, GPT Image 2 and 2.5, Seedream 5.0 Pro and 5.5 (Standard and Uncensored), plus community fine-tunes such as Dark Beast Z-Image Turbo v9, Dark Beast KREA 2, Dark Beast Krea 2 Identity Edit V2 / General Edit V2 and v1.2, and One Obsession v22), video generation (WAN 2.2, Wan 3, LTX-2.3, Seedance 2.0 and 2.5, HappyHorse 1.1, MiniMax H3, and MiniMax H3 Turbo), promptless video upscaling (FlashVSR v1.1), audio generation (MiniMax Music 3 by default, ACE-Step 1.5), LLM chat with tool calling, hosted creative tools, durable creative workflows, replay records, and multimodal vision chat (Qwen3.6 35B VLM, default `qwen3.6-35b-a3b-gguf-iq4xs`). The model catalog is discovered dynamically at runtime (`sogni.projects.getAvailableModels()`); model ids listed here are illustrative.

Choosing an image-edit model: pick by what the edit has to preserve, not by step count or quality tier. When a person or character must stay recognisable through the edit — person restaging, poses, lighting, outfits, character sheets, 2-ref scene+person — use Krea 2 Identity Edit V2 (`krea2_identity_edit_v2`, or `dark_beast_krea2_identity_edit_v2` uncensored; v1.2 `krea2_identity_edit_v1_2` and `dark_beast_krea2_identity_edit_v1_2` remain callable) with 1-2 context images, 8 steps, and guidance 1. For instruction-based edits — removals, recolors, relighting, background/season swaps, restyle, product shots, wardrobe edits — use Krea 2 General Edit V2 (`krea2_general_edit_v2`, or `dark_beast_krea2_general_edit_v2` uncensored) with 1-2 context images, 8 steps, and guidance 1. For general-purpose editing with 3 references or in-image text use Qwen image-edit models; for 1-10 references or 4K compositions use FLUX 3 Image Klein. A higher-step general-purpose editor does not beat the identity model at a likeness task; it reinterprets the subject instead of preserving it. See `llms.txt` for parameters.

Runtime and packaging:

- Node.js `>=22` is required by `package.json`.
- CommonJS build: `dist/index.js`; ESM build: `dist-esm/index.js`; type declarations: `dist/index.d.ts`.
- Published package files include `README.md`, `AGENTS.md`, `llms.txt`, `llms-full.txt`, `dist/`, `dist-esm/`, and `src/`.

## Build & Development Commands

```bash
# Build the project (compiles TypeScript to dist/)
npm run build

# Watch mode for development
npm run watch

# Format code with Prettier
npm run prettier:fix

# Check formatting
npm run prettier

# Build and run chat model-routing checks
npm run test:chat-routing

# Generate API documentation
npm run docs
```

Generated artifacts:

- `src/Chat/_hostedToolsManifest.generated.ts` (gitignored) is written from `@sogni-ai/sogni-protocol` by `npm run codegen`, which `prepare`, `build` and `watch` run.
- `docs/` is generated by TypeDoc via `npm run docs`.
- `dist/` and `dist-esm/` are generated by `npm run build`.

## Architecture

### Entry Point & Main Classes

**SogniClient** (`src/index.ts`) - Main entry point, created via `SogniClient.createInstance()`:
- `account: AccountApi` - Authentication, balance, rewards
- `projects: ProjectsApi` - Create/track AI generation jobs
- `stats: StatsApi` - Leaderboard data
- `chat: ChatApi` - Unified chat namespace:
  - `chat.completions.create` - Socket-native synchronous chat
  - `chat.hosted.create` - Hosted synchronous chat via `/v1/chat/completions`
  - `chat.runs.{create, get, cancel, confirmCost, streamEvents}` - Durable hosted chat runs via `/v1/chat/runs` with SSE replay; `confirmCost` echoes `waiting.details.costApprovalPreview` as `acceptedCostPreview`
  - `chat.tools` - Tool helpers (build, parse, validate)
- `workflows: CreativeWorkflowsApi` - Durable explicit creative workflows via `/v1/creative-agent/workflows`
  - `workflows.{start, list, get, events, streamEvents, resume, reseed, cancel}`
  - `workflows.templates.{list, get, create, update, delete, fork}`
- `replay: ReplayApi` - RunRecord write/list/get via `/v1/replay/records`
- `changelog: ChangelogApi` - Public platform changelog via `/v1/changelog`, no sign-in needed
  - `changelog.{list, get, products}`
- `apiClient: ApiClient` - Internal REST + WebSocket communication

### Core Entity Hierarchy

**DataEntity** (`src/lib/DataEntity.ts`) - Base class for reactive entities with event emission:
- `Project` (`src/Projects/Project.ts`) - Represents an image/video generation request
- `Job` (`src/Projects/Job.ts`) - Individual generation task within a project

### Communication Layer

**ApiClient** (`src/ApiClient/index.ts`) orchestrates:
- `RestClient` (`src/lib/RestClient.ts`) - HTTP requests with auth
- `WebSocketClient` (`src/ApiClient/WebSocketClient/`) - Real-time events
- `AuthManager` (`src/lib/AuthManager/`) - Token or cookie-based authentication

### Module Structure

```
src/
├── index.ts              # SogniClient + public exports
├── ApiClient/            # REST + WebSocket communication
│   └── WebSocketClient/  # Real-time protocol (includes browser multi-tab support)
├── Projects/             # Project/Job management
│   ├── types/            # ProjectParams, RawProject, events
│   └── utils/            # Samplers, schedulers
├── Account/              # User auth & balance (CurrentAccount entity)
├── Stats/                # Leaderboard API
├── Chat/                 # Socket chat, hosted REST chat, durable runs, hosted tools
├── CreativeWorkflows/    # Durable explicit workflow API + template CRUD
├── Replay/               # RunRecord ingest/list/get API
├── lib/                  # Shared utilities
│   ├── AuthManager/      # Token/Cookie auth strategies
│   ├── DataEntity.ts     # Base reactive entity
│   ├── TypedEventEmitter.ts
│   └── RestClient.ts
└── types/                # Global types (ErrorData, token)
```

### Key Patterns

- **Event-driven architecture**: TypedEventEmitter for reactive updates throughout
- **Strategy pattern**: AuthManager with swappable TokenAuthManager/CookieAuthManager
- **Factory pattern**: `SogniClient.createInstance()` for initialization
- **Observer pattern**: Project/Job emit 'updated', 'completed', 'failed' events

### Data Flow

1. User calls `sogni.projects.create()` → Project entity created → 'jobRequest' sent via WebSocket
2. Server sends `jobState`, `jobProgress`, `jobResult` events → Updates Project/Job entities
3. Entities emit events → User code receives 'progress', 'completed', 'failed'

LLM chat flow:

1. User calls `sogni.chat.completions.create()` → SDK sends `llmJobRequest` via WebSocket.
2. Server streams `jobTokens` and terminal `llmJobResult` / `llmJobError` events.
3. Streaming callers iterate `ChatStream`; non-streaming callers receive `ChatCompletionResult`.
4. Hosted REST chat uses `sogni.chat.hosted.create()`; durable chat runs use `sogni.chat.runs`.

Durable workflow flow:

1. User calls `sogni.workflows.start()` with either an inline `input` plan or `workflowId` + `inputs`.
2. REST API persists the workflow and returns a `CreativeWorkflowRecord`.
3. Callers inspect `get()` / `events()` or consume `streamEvents()` with SSE resume support.

### Network Types

- `fast` - High-end GPUs, faster but more expensive. Required for video generation.
- `relaxed` - Mac devices, cheaper. Image generation only.

## Video Model Architecture

The SDK supports two families of video models with **fundamentally different FPS and frame count behavior**.

### Standard Behavior (LTX-2.3 and future models)

**LTX-2.3 Models (`ltx2-*`, `ltx23-*`)** represent the standard behavior going forward. **LTX-2.3 (22B)** is the recommended video model family:
- **Generate at the actual specified FPS** (1-60 fps range)
- No post-render interpolation - fps directly affects generation
- **Frame calculation**: `duration * fps + 1`
- **Frame step constraint**: Frame count must follow pattern `1 + n*8` (i.e., 1, 9, 17, 25, 33, ...)
- Example: 5 seconds at 24fps = 121 frames (snapped to 1 + 15*8 = 121)

### WAN 2.2 Behavior

**WAN 2.2 Models (`wan_v2.2-*`)** use a fixed internal generation rate:
- **Always generate at 16fps internally**, regardless of the user's fps setting
- The `fps` parameter (16 or 32) controls **post-render frame interpolation only**
- `fps=16`: No interpolation, output matches generation (16fps)
- `fps=32`: Frames are doubled via interpolation after generation
- **Frame calculation**: `duration * 16 + 1` (always uses 16, ignores fps)
- Example: 5 seconds at 32fps = 81 frames generated → interpolated to 161 output frames

### External-API Partner Models (Seedance, Happy Horse, Wan 3)

**Seedance 2.0**, **Happy Horse 1.1**, and **Wan 3** (`wan3.0-video`) run on partner external APIs, not Sogni GPU workers:
- **Premium Spark-only** billing and provider-owned fixed frame rates: Seedance/Happy Horse use 24fps, while Wan 3 uses 30fps. All can produce native audio; Wan 3 also supports silent output.
- No local diffusion steps — progress is provider/ETA-derived (still a finite 0-100). Results can arrive as direct hosted URLs, preserved on `job.resultUrl` / `job.getResultUrl()`.
- **Seedance** accepts image + video + audio references (up to 9 / 3 / 3, 12 total) via `referenceImage*` / `referenceImageUrls` / `referenceVideoUrls` / `referenceAudioUrls`. **Happy Horse** accepts **image-only** references (r2v takes 1-9 images via `referenceImage` / `referenceImageUrls`).
- **Wan 3** is one fixed-30fps model for 2-30s T2V/I2V/FLF/R2V/A2V/IA2V generation. It accepts up to 10 loose images, 5 videos, and 5 audios, but native frame mode cannot mix with loose references. Video inputs are loose conditioning, not provider-backed edit/extend tasks.
- Family predicates: `isSeedanceModel()`, `isHappyhorseModel()`, `isExternalApiVideoModel()` in `src/Projects/utils/index.ts`.

### Video Upscaling (FlashVSR)

**Kandinsky ImageSR 2.0** (`KANDINSKY_IMAGESR2_MODEL_ID`, `kandinsky_imagesr2_int8_convrot`) is an opt-in 1x/2x/4x image upscaler: `startingImage` required, `width`/`height` are the SOURCE size (the SDK refuses past 9 tiles at x1, 25 at x2 or 121 at x4, at least 64 px each side, when both are given; timed up to 2048x2048 at x1, x2 and x4), `templateVariant` `x1` (original size), `x2` (default for this id only) or `x4`. Other models refuse `templateVariant` except Pixal3D.

**FlashVSR v1.1** (`FLASHVSR_VIDEO_UPSCALE_MODEL_ID`, `flashvsr_v1.1_tiny_long_bf16`) is a standalone, promptless upscale job, not a generation model:
- Exactly one `referenceVideo`, `numberOfMedia: 1`, empty prompt; the SDK fixes steps to 1 and seed to 0 and rejects generation controls.
- Output short edge is `upscaleResolution` (1080 or 1440); the aspect ratio, every frame, the exact (possibly fractional) fps, and the original audio are preserved.
- Minimal call: `referenceVideo` + `upscaleResolution` + `numberOfMedia: 1` + empty prompt. `frames`, `fps`, `width` and `height` are optional; the server probes the upload and adopts the verified source values, and rejects only values a caller sent that conflict with the source. The SDK sets no frame-count or duration limit: the server enforces the maximum clip length and returns a clear error for a source that is too long. Estimates take the output size, the source's `frames`/`fps`, and `sourceWidth`/`sourceHeight`.
- `isVideoUpscaleModel()` detects it; `getVideoWorkflowType()` returns `'upscale'`. Hosted chat/workflows expose it as the `upscale_video` tool.

**RelayVSR** (`RELAYVSR_X2_VIDEO_UPSCALE_MODEL_ID`, `RELAYVSR_X4_VIDEO_UPSCALE_MODEL_ID`) takes the same request and adds `upscaleResolution: 2160`:
- Opt-in by model id; FlashVSR stays the `upscale_video` default. `model: 'relayvsr'` on the hosted tool selects it.
- X2 takes sources up to 1080x1920 and delivers at most twice their size; X4 takes sources up to 768x1344 and delivers at most four times. Output long edge at most 3840px. The server checks these against the probed source.
- The SDK refuses `detailPreference`, `processingSpeed` and `seed`, fixes seed to 0, and sends neither option on the wire. `isRelayVsrModel()` detects both; `isVideoUpscaleModel()` covers them.

### Key Files
- `src/Projects/utils/index.ts` - `isWanModel()`, `isLtx2Model()`, `calculateVideoFrames()`
- `src/Projects/createJobRequestMessage.ts` - Uses `calculateVideoFrames()` for duration→frames conversion
- `src/Projects/types/index.ts` - `VideoProjectParams` interface with detailed documentation

## Git Safety Rules

**CRITICAL: Before running ANY destructive git command (`git reset --hard`, `git checkout .`, `git clean`, etc.):**

1. **ALWAYS run `git status` first** to check for uncommitted changes
2. **ALWAYS run `git stash` to preserve uncommitted work** before reset operations
3. After the operation, offer to `git stash pop` to restore the changes

Uncommitted working directory changes are NOT recoverable after `git reset --hard`. Never assume the working directory is clean.

## Commit Message Conventions

This repository uses **conventional commits** for semantic versioning of the npm package:

- **`feat:`** - New features. Triggers a **minor** version bump (e.g., 4.0.0 → 4.1.0)
- **`fix:`** - Bug fixes. Triggers a **patch** version bump (e.g., 4.0.0 → 4.0.1)
- **`chore:`** - Maintenance tasks, documentation, examples. **No version bump** - won't publish a new SDK version

**Examples:**
```
feat: Add support for new video model
fix: Correct frame calculation for LTX-2.3 models
chore: Update example scripts for video generation
```

**Important:** Changes that only affect the `/examples` folder should typically use `chore:` since they don't affect the published SDK package.

## Python Client Parity

There is a second official client, [`sogni-client-python`](https://github.com/Sogni-AI/sogni-client-python),
which is a hand-maintained port of this SDK — not a generated artifact. It does
not update itself when this package publishes.

**Whenever this package publishes a release, port the same change to the Python
client.** A release here that changes the client contract — model IDs and their
validation, request/keyframe shape, event or job fields, socket/recovery
behavior, hosted tool schemas — leaves Python callers on a stale contract until
someone does. The drift is silent: the Python client keeps working and simply
does not know about the new surface.

That has already bitten us. The Python client sat at `5.21.3` while this package
reached `5.27.1`, so it rejected the FastH3 `minimax-h3-fastvideo-int8_*_turbo`
checkpoints as non-video models after they became the default Turbo engine, and
it still failed every in-flight project on a socket drop — behavior removed here
in 5.24.0.

How to port:
1. Read this repo's `CHANGELOG.md` between the Python client's
   `pyproject.toml` version and the new one; each entry is one port.
2. Mirror the change in `sogni-client-python`, matching validation messages and
   wire field names exactly so both clients fail the same way.
3. Sync `sogni_client/data/hosted_tools.json` from
   `src/Chat/_hostedToolsManifest.generated.ts` when tool schemas moved, then
   re-pin `tests/fixtures/hosted-tool-alias-parity.generated.json`.
4. Set the Python version to match this package's version and tag `v<version>`.

Not every release needs a port — a `chore:` release or a Node-only change does
not. Judge by whether the client contract moved.

## Common Tasks Quick Reference

### Generate an Image

Ming Image 0.2 Design uses `ming_image_02_design_int8_convrot` (selector
`ming-image-design`). Use a text prompt, 12 steps and the 1 MP presets.
For transparent PNG or WebP cutouts, set `transparentBackground: true` and send
the artist's prompt verbatim. The server supplies the alpha prefix.

MOSS-Image SFT uses `moss_image_sft_int8_convrot` (hosted `moss-image`),
50 steps, guidance 3, Euler / `sgm_uniform`, 512–2048 px aligned to 16.
It is text-to-image only; no guide or context images. Preserve JSON layout prompts.
The fast preset is `moss_image_sft_dmd8_int8_convrot` (hosted `moss-image-8step`):
exactly 8 steps and guidance 1, with the same sampler/scheduler and bounds.
Both support compatible Personal LoRAs; the fast preset applies them after DMD.
Opt-in `moss_image_sft_int8_convrot_steppe_2x` (`MOSS_IMAGE_STEPPE_2X_MODEL_ID`) renders
the SFT recipe at half size and upscales 2x with Steppe: `width`/`height` are the DELIVERED
size, only 1024x1024 or 2048x2048 (the SDK refuses others), same LoRAs, no rope scales.

```javascript
const project = await sogni.projects.create({
  type: 'image',
  modelId: 'flux1-schnell-fp8',
  positivePrompt: 'Your prompt here',
  numberOfMedia: 1,
  steps: 4,
  guidance: 1
});
const urls = await project.waitForCompletion();
```

### Generate a Video (LTX-2.3)
```javascript
const project = await sogni.projects.create({
  type: 'video',
  network: 'fast',  // Required for video
  modelId: 'ltx23-22b-fp8_t2v_distilled',
  positivePrompt: 'Your prompt here',
  numberOfMedia: 1,
  duration: 5,  // seconds
  fps: 24
});
const urls = await project.waitForCompletion();
```

### Generate Music (MiniMax Music 3, the default)
```javascript
const project = await sogni.projects.create({
  type: 'audio',
  modelId: 'minimax_music3',
  positivePrompt:
    'Global Metadata: upbeat electronic dance music at 128 BPM in C major, building to a euphoric drop. ' +
    'Vocal Details: none, purely instrumental. ' +
    'Arrangement: bright synth leads, driving bass, four-on-the-floor kick, rising risers into each chorus.',
  // An instrumental still needs a skeleton of plain section tags, or it ends early.
  lyrics: '[Intro]\n[Verse]\n[Chorus]\n[Verse]\n[Chorus]\n[Bridge]\n[Outro]',
  numberOfMedia: 1,
  duration: 60, // 10-300 seconds; a ceiling, the song may end earlier
  steps: 30,
  outputFormat: 'mp3'
});
const urls = await project.waitForCompletion();
```

MiniMax Music 3 has no `bpm`, `keyscale`, `timesignature`, `language`, `shift`, `composerMode` or `creativity` parameters: write the tempo and key into the prompt. Lyrics use plain section tags on their own lines (`[Intro]`, `[Verse]`, `[Pre-Chorus]`, `[Chorus]`, `[Post-Chorus]`, `[Bridge]`, `[Solo]`, `[Outro]`) with nothing else inside the brackets. `steps` is 10-100 (default 30), `guidance` 1-5 (default 1.7) and `promptStrength` 0-10 (default 1.7).

### Generate Music (ACE-Step 1.5, when named)
```javascript
const project = await sogni.projects.create({
  type: 'audio',
  modelId: 'ace_step_1.5_xl_turbo',  // or 'ace_step_1.5_xl_sft'
  positivePrompt: 'Upbeat electronic dance music with synth leads',
  numberOfMedia: 1,
  duration: 30,       // 10-600 seconds
  bpm: 128,           // 30-300
  keyscale: 'C major',
  timesignature: '4', // 4/4 time
  steps: 8,
  outputFormat: 'mp3'
});
const urls = await project.waitForCompletion();
```

### Audio Model Variants
| Model ID | Name | Description |
|----------|------|-------------|
| `minimax_music3` | MiniMax Music 3 | Default. Best vocals, lyric adherence and song structure; 10-300 s, duration is a ceiling |
| `ace_step_1.5_xl_turbo` | ACE-Step 1.5 XL Turbo | Fast, low-cost drafts |
| `ace_step_1.5_xl_sft` | ACE-Step 1.5 XL SFT | XL quality model with CFG guidance |
| `ace_step_1.5_turbo` | ACE-Step 1.5 Turbo (legacy) | Legacy fast generation |
| `ace_step_1.5_sft` | ACE-Step 1.5 SFT (legacy) | Legacy SFT model |

### Video Workflow Asset Requirements
| Workflow | Model Pattern | Required Assets |
|----------|---------------|-----------------|
| Text-to-Video | `*_t2v*` | None |
| Image-to-Video | `*_i2v*` | `referenceImage` (and/or `referenceImageEnd`) |
| First/Last-Frame Video | `*_flf2v*` (MiniMax H3) | `referenceImage` + `referenceImageEnd` |
| MiniMax H3 intermediate keyframes | every H3 id except `*_t2v*` and `*_v2v_controlnet`: `*_i2v*`, `*_flf2v*`, `*_ia2v*`, `*_flfa2v*`, `*_a2v*`, `*_r2v*` (`isMinimaxH3KeyframeModel`, 27 ids) | optional `keyframes: [{ image, frameIndex }]`, up to 8, alongside the workflow's own uploads; `frameIndex` is a 0-based 24 fps frame from 1 to `frames - 2` (pass `frames`: `duration` snaps to the 124 + n*17 grid); images upload to `keyframeImage1..N` in order (r2v references keep their `contextImage` slots); the prompt names each keyframe `<Picture N>` after the workflow's own pictures, lists it in the alignment line (r2v: keyframe entry, `keyframe completion` task, retention entry), describes what it shows, and cuts to a new shot where framing or light changes (see `llms.txt`) |
| Reference-to-Video | `*_r2v*` (Happy Horse) | 1-9 images via `referenceImage`/`referenceImageUrls` |
| Video-to-Video | `*_v2v*` (LTX-2.3) | `referenceVideo` + `controlNet` |
| Sound-to-Video | `*_s2v*` (WAN only) | `referenceImage` + `referenceAudio` |
| Image+Audio-to-Video | `*_ia2v*` (LTX-2.3, MiniMax H3 FastH3) | `referenceImage` + `referenceAudio` |
| First/Last-Frame+Audio-to-Video | `*_flfa2v*` (MiniMax H3 FastH3) | `referenceImage` + `referenceImageEnd` + `referenceAudio` |
| Audio-to-Video | `*_a2v*` (LTX-2.3, MiniMax H3 FastH3) | `referenceAudio` |
| Animate-Move | `*_animate-move*` | `referenceImage` + `referenceVideo` |
| Animate-Replace | `*_animate-replace*` | `referenceImage` + `referenceVideo` |
| Video Upscale | `flashvsr_*`, `relayvsr_*` | exactly one `referenceVideo` (promptless) |

## LLM Chat — Thinking Models & Tool Calling

### Model Capabilities via `sogni.chat.waitForModels()`

The SDK receives `LLMModelInfo` per model including `maxContextLength`, `maxOutputTokens` (min/max/default), and parameter constraints. Use these to configure `max_tokens` and display limits to users.

Use the returned model constraints as request guidance, and prefer each model's advertised `maxOutputTokens.default` when a caller has not chosen `max_tokens`.

### Thinking Models (Qwen3.x) — `chat_template_kwargs`

Thinking mode is controlled via llama.cpp's `chat_template_kwargs: { enable_thinking }` per-request parameter. The SDK's `think` param maps to this:
- `think: false` → `chat_template_kwargs: { enable_thinking: false }` (no thinking)
- `think: true` → `chat_template_kwargs: { enable_thinking: true }` (explicit thinking)
- `think: undefined` → omitted (server defaults apply)

The llama-server should run with default `--reasoning-budget -1` (unrestricted) so per-request control works.

`ChatCompletionChunk` exposes generated text through `content` and tool invocations through optional `tool_calls`.

**The solution for structured output**: Use **tool calling** (`tools` + `tool_choice: 'required'`). Tool call arguments are always forwarded by the worker regardless of thinking mode. The `workflow_text_chat_sogni_tools.mjs` example uses this pattern for all composition pipelines (video/image/audio prompt engineering).

### Composition Pipeline Architecture

The example's composition pipelines (composeVideo, composeImage, composeSong) use:
1. **Tool calling as the primary output mechanism** — `tool_choice: 'required'` with a structured tool schema
2. **Trimmed system prompts** — Creative guidance only; structural/format info is in the tool schema (reduces input tokens for tight context windows)
3. **Model info from `waitForModels()`** — `maxOutputTokens.default` for `max_tokens`
