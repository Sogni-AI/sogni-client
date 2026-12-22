# Sogni Client SDK Examples

Welcome to the Sogni Client SDK examples! This directory contains working examples that demonstrate how to use the Sogni SDK to generate images and videos using various AI models and workflows.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Configuration](#configuration)
- [Running Examples](#running-examples)
- [Available Examples](#available-examples)
  - [Image Generation Workflow Examples](#image-generation-workflow-examples)
  - [Video Generation Workflow Examples](#video-generation-workflow-examples)
  - [LLM Text Chat, Vision & Tool Calling Examples](#llm-text-chat-vision--tool-calling-examples)
  - [Basic Examples](#basic-examples)
  - [Web Application Example](#web-application-example)
- [Featured Models](#featured-models)
- [Command-Line Options](#command-line-options)
- [Token Types and Costs](#token-types-and-costs)
- [Understanding the Output](#understanding-the-output)
- [Troubleshooting](#troubleshooting)

---

## Prerequisites

Before running these examples, you'll need:

### 1. Node.js Installation

**Check if Node.js is already installed:**

```bash
node --version
```

If you see a version number (e.g., `v18.0.0` or higher), you're good to go! If not, follow the installation instructions below.

**Installing Node.js:**

- **macOS:**

  - Using Homebrew: `brew install node`
  - Or download from [nodejs.org](https://nodejs.org/)

- **Windows:**

  - Download the installer from [nodejs.org](https://nodejs.org/)
  - Run the installer and follow the prompts

- **Linux:**

  ```bash
  # Ubuntu/Debian
  curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
  sudo apt-get install -y nodejs

  # Or use your distribution's package manager
  ```

**Verify installation:**

```bash
node --version
npm --version
```

You should see version numbers for both commands. The examples require Node.js version **18.0.0 or higher**.

### 2. Sogni Account

You need an active Sogni account with a positive token balance (SOGNI or Spark tokens) or an eligible Unlimited subscription.

- **Create a free account:** Visit [app.sogni.ai](https://app.sogni.ai) or download the [Mac App](https://www.sogni.ai/studio)
- **Get free tokens:** Confirm your email and claim daily bonus tokens under the Rewards section
- **Purchase more tokens:** Spark tokens can be purchased with a credit card in the Mac or Web app

---

## Installation

### Step 1: Navigate to the Examples Directory

Open your terminal/command prompt and navigate to the examples folder:

```bash
cd /path/to/sogni-client/examples
```

Or if you're already in the project root:

```bash
cd examples
```

### Step 2: Install Dependencies

Run the following command to install all required packages:

```bash
npm install
```

This will install:

- `dotenv` - For managing environment variables
- `image-size` - For detecting image dimensions
- And other required dependencies

**Important:** You must run this command before running any examples!

### Step 3: Build the SDK (If Using Local Version)

If you're working with a local version of the SDK (not installed from npm), you'll need to build it first:

```bash
cd ..
npm install
npm run build
cd examples
```

---

## Configuration

### Setting Up Credentials

The examples need your Sogni account credentials to authenticate with the API.

**Option 1: API Key (Recommended)**

To get your API key, log in to [dashboard.sogni.ai](https://dashboard.sogni.ai) and click your **Username** dropdown in the top-right corner.

Set your API key in a `.env` file in the `examples` directory:

```env
SOGNI_API_KEY=your_api_key_here
```

With an API key, the examples authenticate automatically — no username/password needed.

**Option 2: Username & Password**

```env
SOGNI_USERNAME=your_username
SOGNI_PASSWORD=your_password
```

**Option 3: Interactive Prompt (Easiest for Beginners)**

Simply run any example script, and it will prompt you to enter your credentials:

```bash
node workflow_text_to_image.mjs
```

You'll be asked for username and password, with an option to save them.

**Setting Up the .env File**

Create a file named `.env` in the `examples` directory:

```bash
# In the examples directory
touch .env
```

Edit the `.env` file and add your credentials (choose one method):

```env
# Option 1: API Key (recommended)
SOGNI_API_KEY=your_api_key_here

# Option 2: Username/Password
# SOGNI_USERNAME=your_username
# SOGNI_PASSWORD=your_password

# Optional: Payment Token Type (sogni or spark)
SOGNI_TOKEN_TYPE=spark

# Optional: Billing mode (auto, subscription, or tokens)
SOGNI_BILLING_MODE=auto
```

**Security Note:** The `.env` file contains sensitive information. It's automatically ignored by git and should never be shared or committed to version control.

### Optional Advanced Configuration

For advanced users or testing against custom endpoints:

```env
# Optional: Use testnet (for development/testing)
SOGNI_TESTNET=false

# Optional: Custom endpoints (usually not needed)
# SOGNI_SOCKET_ENDPOINT=wss://socket.sogni.ai
# SOGNI_REST_ENDPOINT=https://api.sogni.ai

# Optional: your own app ID (by default each example creates one on first run and reuses it)
# SOGNI_APP_ID=my-sogni-examples
```

Each example connects with a stable app ID, saved in `examples/.app-ids.json` the first time it
runs (see `app-id.mjs`). Reusing it is what lets the SDK recover a run's projects after a restart,
and a new ID on every run counts against the account's daily app-ID allowance (error 4061). Two
runs of the same example at once need different `SOGNI_APP_ID`s: a second connection with the same
ID closes the first.

---

## Running Examples

All examples are Node.js scripts that can be run directly from the command line.

### Basic Syntax

```bash
node <script-name> [arguments] [options]
```

### Quick Start Examples

**Generate images from text (try the new Z-Turbo model!):**

```bash
node workflow_text_to_image.mjs "A serene mountain landscape"
```

**Generate images using reference images (Qwen Image Edit):**

```bash
node workflow_image_edit.mjs "portrait in this style" --context test-assets/placeholder.jpg
```

**Upscale an image up to 16K (RTX VSR):**

```bash
node workflow_upscale_image.mjs --image test-assets/placeholder.jpg
```

**Generate a video from text:**

```bash
node workflow_text_to_video.mjs "A serene ocean wave"
```

**Animate an image into a video:**

```bash
node workflow_image_to_video.mjs --image test-assets/placeholder.jpg
```

**Transfer motion or replace characters in video:**

```bash
node workflow_video_to_video.mjs  # Animate-Move / Animate-Replace
node workflow_video_to_video.mjs "restyle this as watercolor" --video source.mp4 --model ltx25-v2v-distilled
```

**Chat with an LLM (streaming):**

```bash
node workflow_text_chat_streaming.mjs "Tell me a story about a cat"
```

**Vision chat — analyze images with AI:**

```bash
node workflow_text_chat_vision.mjs --image photo.jpg
```

**Generate images, videos, or music via natural language chat:**

```bash
node workflow_creative_agent_cli.mjs
node workflow_creative_agent_cli.mjs --context ./artist-style.md --subscription
node workflow_text_chat_sogni_tools.mjs "Create an image of a cyberpunk city"
node workflow_text_chat_sogni_tools.mjs "Generate a video of ocean waves at sunset"
node workflow_text_chat_sogni_tools.mjs "Compose a jazz song about the rain"
node workflow_creative_agent_tools.mjs "Create an orbit video plan for a crystal perfume bottle"
node workflow_creative_agent_workflows.mjs "A chrome monorail over neon gardens" --video-model ltx23 --watch
node workflow_partner_seedance_video.mjs "A glass whale swimming through a neon city" --fast --duration 4
```

**LLM tool calling (weather, time, math):**

```bash
node workflow_text_chat_tool_calling.mjs "What's the weather in Austin, TX?"
```

**Generate images (promise-based basic example):**

```bash
node promise_based.mjs
```

---

## Available Examples

### Featured Models

The workflow examples showcase these powerful new models:

| Model ID                             | Name              | Type         | Description                                                                        |
| ------------------------------------ | ----------------- | ------------ | ---------------------------------------------------------------------------------- |
| `z_image_turbo_bf16`                 | Z-Image Turbo     | Image        | Fast 8-step turbo generation - great for quick iterations                          |
| `z_image_bf16`                       | Z-Image           | Image        | High quality 20-step generation with detailed output                               |
| `krea2_turbo_fp8_scaled`             | Krea 2 Turbo      | Image        | Fast 8-step text-to-image + image-to-image, crisp in-image text, up to 2K          |
| `flux3_image_klein_sd_int8_convrot`  | FLUX 3 Image Klein | Image + Edit | Black Forest Labs 16-step text-to-image, image-to-image and 1-10 reference edits, up to 4096px (4K) |
| `krea2_identity_edit_v2`             | Krea 2 Identity Edit V2 | Image Edit | Fast 8-step identity-preserving restaging, poses, lighting, outfits, and character sheets (1-2 refs, up to 2K) |
| `krea2_general_edit_v2`              | Krea 2 General Edit V2 | Image Edit | Fast 8-step instruction-based edits: removals, recolors, relight, background swaps, and restyle (1-2 refs, up to 2K) |
| `krea2_identity_edit_v1_2`           | Krea 2 Identity Edit v1.2 | Image Edit | Previous v1.2 identity-preserving edits with 1-2 reference images                  |
| `chroma1-hd_fp8_scaled`              | Chroma1-HD        | Image        | Final high-res Chroma (uncensored, LoRA-capable)                                   |
| `qwen_image_edit_2511_fp8_lightning` | Qwen Lightning    | Image Edit   | Fast 4-step reference-based generation                                             |
| `qwen_image_edit_2511_fp8`           | Qwen Image Edit   | Image Edit   | High-quality 20-step image editing with context                                    |
| `dark_beast_z_image_turbo_v9_bf16`   | Dark Beast Z-Image Turbo v9 | Image | Community Z-Image Turbo fine-tune (uncensored, fast; 2K needs 24GB VRAM)            |
| `dark_beast_krea2_fp8`               | Dark Beast KREA 2 | Image        | Community Krea 2 fine-tune (uncensored; 2K needs 24GB VRAM)                         |
| `dark_beast_krea2_identity_edit_v2`   | Dark Beast Krea 2 Identity Edit V2 | Image Edit | Uncensored 8-step community identity restaging, stylized portraits, and character sheets (1-2 refs, up to 2K) |
| `dark_beast_krea2_general_edit_v2`    | Dark Beast Krea 2 General Edit V2 | Image Edit | Uncensored 8-step community instruction edits, dark restyling, and wardrobe edits (1-2 refs, up to 2K) |
| `dark_beast_krea2_identity_edit_v1_2` | Dark Beast Krea 2 Identity Edit v1.2 | Image Edit | Previous v1.2 community identity edit LoRA with 1-2 reference images       |
| `one_obsession_v22_fp16`             | One Obsession v22 | Image        | Community Illustrious/anime checkpoint (LoRA-capable)                              |
| `seedance-2-0`                       | Seedance 2.0      | Video        | External API multimodal video at 24fps                                             |
| `seedance-2-0-mini`                  | Seedance 2.0 Mini | Video        | Fastest, lower-cost 720p-capped external API multimodal video at 24fps             |
| `seedance-2-5`                       | Seedance 2.5      | Video        | Newest Seedance: 480p/720p, 4-30s clips, first+last frame, 30/10/10 refs at 24fps  |
| `seedance-2-5-uncensored`            | Seedance 2.5 Uncensored | Video  | Seedance 2.5 under its own id; one-time agreement in a Sogni app first (4103)       |
| `seedance-2-5-flash` | Seedance 2.5 Flash | Video | Provider moderation, 4–30 seconds at 480p or 720p |
| `seedance-2-5-flash-uncensored` | Seedance 2.5 Flash Uncensored | Video | Flash limits with the shared agreement |
| `seedance-2-6`                       | Seedance 2.6      | Video        | 720p/1080p/4K (no 480p), 4-30s clips, MP4/MOV, last-frame export, 30/10/10 refs at 24fps |
| `seedance-2-6-uncensored`            | Seedance 2.6 Uncensored | Video  | Seedance 2.6 under its own id; shared one-time agreement in a Sogni app first (4103) |
| `seedance-2-6-flash`                 | Seedance 2.6 Flash | Video       | 480p/720p/1080p (no 4K), 4-30s clips, MP4/MOV, last-frame export, 10/5/5 refs at 24fps |
| `seedance-2-6-flash-uncensored`      | Seedance 2.6 Flash Uncensored | Video | Seedance 2.6 Flash limits with the shared agreement |
| `seedance-2-0-mini-uncensored`       | Seedance 2.0 Mini Uncensored | Video | Seedance 2.0 Mini under its own id; the same one-time agreement first (4103)   |
| `qwen3.6-35b-a3b-gguf-iq4xs`         | Qwen3.6 35B       | LLM + Vision | Text generation, chat, reasoning, tool calling, and multimodal image understanding |

**Try them out:**

```bash
# Z-Image Turbo - fast and efficient
node workflow_text_to_image.mjs "A cyberpunk city" --model z-turbo

# Z-Image - high quality output
node workflow_text_to_image.mjs "A cyberpunk city" --model z-image

# Krea 2 Turbo - fast 8-step, strong in-image text, up to 2K
node workflow_text_to_image.mjs "A neon sign that reads OPEN" --model krea-2-turbo

# FLUX 3 Image Klein - full scene captions work best
node workflow_text_to_image.mjs "A rainy Tokyo alley at night, wide shot, neon reflections on wet asphalt" --model flux-3-klein

# Chroma1-HD - final high-res Chroma
node workflow_text_to_image.mjs "A detailed oil painting of a harbor at dawn" --model chroma-hd

# Qwen Image Edit Lightning - quick reference-based generation
node workflow_image_edit.mjs "portrait" --context test-assets/placeholder.jpg --model qwen-lightning

# Krea 2 Identity Edit V2 - preserve an identity from one or two references
node workflow_image_edit.mjs "cinematic editorial portrait" --context person.jpg --model krea-identity-edit-v2

# Krea 2 General Edit V2 - instruction-based image edits from one or two references
node workflow_image_edit.mjs "replace the background with a snowy pine forest" --context photo.jpg --model krea-general-edit-v2

```

---

### Image Generation Workflow Examples

#### `workflow_text_to_image.mjs`

Generate images from text prompts with support for multiple cutting-edge models.

**Available Models:**
| Model | Description | Best For |
|-------|-------------|----------|
| `z-turbo` | Z-Image Turbo (8-step, fast) | Quick prototyping, iterations |
| `z-image` | Z-Image (20-step, high quality) | Detailed, high quality output |
| `krea-2-turbo` | Krea 2 Turbo (8-step, strong in-image text, up to 2K) | Text-heavy images, fast iteration |
| `flux-3-klein` | FLUX 3 Image Klein (16-step, up to 4096px) | Full-scene captions, img2img |
| `chroma-v46-flash` | Chroma v.46 Flash (fast high-quality) | Balanced speed/quality |
| `chroma-v48-detail-svd` | Chroma v48 Detail SVD (high detail) | Fine detail rendering |
| `chroma-hd` | Chroma1-HD (final high-res Chroma) | Highest-fidelity Chroma output |
| `flux1-schnell` | Flux.1 Schnell (1-5 steps) | Ultra-fast generation |
| `dark-beast-z-image-turbo` | Dark Beast Z-Image Turbo v9 (community, uncensored, fast) | Uncensored fast generation |
| `dark-beast-krea-2` | Dark Beast KREA 2 (community, uncensored) | Uncensored Krea 2 style |
| `one-obsession-v22` | One Obsession v22 (community, Illustrious/anime) | Anime/illustration |

> Run `node workflow_text_to_image.mjs --help` for the complete, always-current model menu. Any raw model id from `sogni.projects.getAvailableModels()` also works.

**Usage:**

```bash
node workflow_text_to_image.mjs                           # Interactive mode
node workflow_text_to_image.mjs "A beautiful sunset"      # With prompt
node workflow_text_to_image.mjs "Portrait" --model z-turbo --seed 12345
node workflow_text_to_image.mjs "A neon sign that reads OPEN" --model chroma-hd
```

**Options:**

- `--model` - Model key (see the table above; `--help` lists the full menu)
- `--width` / `--height` - Output dimensions
- `--batch` - Number of images (1-10)
- `--steps` - Inference steps
- `--guidance` - Guidance scale
- `--seed` - Random seed for reproducibility
- `--negative` - Negative prompt
- `--style` - Style prompt
- `--sampler` / `--scheduler` - Sampler and scheduler
- `--output` - Output directory (default: ./output)
- `--disable-safe-content-filter` - Request the alternate server-authorized content policy

#### `workflow_image_edit.mjs`

Generate images from reference images with Krea 2 Identity/General Edit V2,
FLUX 3 Image Klein, or Qwen Image Edit.

**Available Models:**
| Model | Description | Best For |
|-------|-------------|----------|
| `krea-identity-edit-v2` | Krea 2 Identity Edit V2 (8-step) | Person restaging, poses, lighting, outfits, character sheets, 2-ref scene+person |
| `krea-general-edit-v2` | Krea 2 General Edit V2 (8-step) | Instruction edits: removals, recolors, relight, background/season swap, restyle, product shots |
| `dark-beast-krea2-identity-edit-v2` | Dark Beast Krea 2 Identity Edit V2 (8-step) | Uncensored identity restaging, horror, stylized portraits, character sheets |
| `dark-beast-krea2-general-edit-v2` | Dark Beast Krea 2 General Edit V2 (8-step) | Uncensored instruction edits, wardrobe removal, dark restyling |
| `krea-identity-edit` | Krea 2 Identity Edit LoRA v1.2 (10-step) | Previous v1.2 identity-preserving edits with 1-2 references |
| `dark-beast-krea2-identity-edit` | Dark Beast Krea 2 Identity Edit v1.2 (10-step) | Previous v1.2 community identity-preserving edits |
| `qwen-lightning` | Qwen Image Edit Lightning (4-step) | Fast reference-based generation (up to 3 refs) |
| `qwen` | Qwen Image Edit (20-step) | High-quality image editing (up to 3 refs) |
| `flux-3-klein` | FLUX 3 Image Klein (16-step) | Edits and compositions from 1-10 references |

**Usage:**

```bash
node workflow_image_edit.mjs                                    # Interactive mode
node workflow_image_edit.mjs "portrait in this style" --context ref.jpg
node workflow_image_edit.mjs "cinematic editorial portrait" --context person.jpg --model krea-identity-edit-v2
node workflow_image_edit.mjs "replace the background with a snowy pine forest" --context photo.jpg --model krea-general-edit-v2
node workflow_image_edit.mjs "place the person in this cafe" --context person.jpg --context2 cafe.jpg --model krea-identity-edit-v2
node workflow_image_edit.mjs "modern artwork" --context ref1.jpg --context2 ref2.jpg
```

**Options:**

- `--context` - Reference image 1 (required)
- `--context2` / `--context3` - Additional reference images (optional; Krea 2 Identity & General Edit models support up to 2)
- `--model` - Model key (see the table above; `--help` lists the full menu)
- `--width` / `--height` - Output dimensions
- `--batch` - Number of images
- `--steps` - Inference steps
- `--guidance` - Guidance scale
- `--seed` - Random seed
- `--negative` - Negative prompt
- `--style` - Style prompt
- `--output` - Output directory (default: ./output)

**How It Works:**
Provide 1-3 reference images (1-2 for Krea 2 Identity/General Edit, up to 10 for FLUX 3 Image Klein) that represent the subject, scene, or style you want. Use `krea-identity-edit-v2` (or uncensored `dark-beast-krea2-identity-edit-v2`) to preserve a person's likeness across new poses, outfits, lighting, or 2-reference scene+person compositions, and `krea-general-edit-v2` (or `dark-beast-krea2-general-edit-v2`) for instruction-based edits such as object removal, recoloring, relighting, background swaps, and restyling (8 steps, 512-2048px). Legacy `krea-identity-edit` and `dark-beast-krea2-identity-edit` remain available for v1.2 runs.

---

#### `workflow_upscale_image.mjs`

Enlarge an existing image up to a 15360px longest edge with NVIDIA RTX Video
Super Resolution (`rtx_vsr_pro`). This is deterministic reconstruction, not a
generative edit: no prompt, no repainting — content, identity, composition,
and colors are preserved while resolution increases.

**Usage:**

```bash
node workflow_upscale_image.mjs                              # Interactive mode
node workflow_upscale_image.mjs --image ./photo.png          # Upscale to the 16K maximum
node workflow_upscale_image.mjs --image ./photo.png --scale 2
node workflow_upscale_image.mjs --image ./photo.png --target 3840   # 4K UHD longest edge
```

**Options:**

- `--image` - Source image to upscale (prompts for selection when omitted)
- `--scale` - Relative enlargement: 2, 3, or 4 (ignored when `--target` is given)
- `--target` - Longest-edge target in pixels, 512-15360 (default: 15360 when `--scale` is not given)
- `--output` - Output directory (default: ./output)

**Output bounds:** the longest output edge is capped at 15360px, every output
edge must be at least 512px, dimensions are aligned down to multiples of 8,
and aspect ratio is always preserved. Sources already at 15360px on their
longest edge cannot be upscaled further.

Note: with neither `--scale` nor `--target`, the script targets the 15360px
maximum, which is a large and correspondingly expensive job. Pass `--target`
or `--scale` to cap it; interactive runs show a cost estimate and confirm
before spending.

---

### Video Generation Workflow Examples

All video workflows support the **Wan 2.2 14B FP8** model family with two variants:

- **Speed/LightX2V** - Faster, 4-8 steps, good quality (recommended for testing)
- **Quality** - Slower, 20-40 steps, best quality

**Using Your Own Media Files:**

All video examples can interactively select files from the `test-assets` folder. To use your own images, videos, or audio files:

```bash
# Add your own files
cp ~/my-photo.jpg test-assets/
cp ~/my-video.mp4 test-assets/
cp ~/my-audio.mp3 test-assets/

# Run the script - it will show your files in the selection menu
node workflow_image_to_video.mjs
```

#### `workflow_text_to_video.mjs`

Generate videos from text prompts.

**Usage:**

```bash
node workflow_text_to_video.mjs                           # Interactive mode
node workflow_text_to_video.mjs "A futuristic city"       # With prompt
node workflow_text_to_video.mjs "Dancing robots" --fps 32 # With options
```

**Options:**

- `--model` - Model: lightx2v (fast) or quality (best)
- `--width` / `--height` - Video dimensions (default: 832x480)
- `--duration` - Duration in seconds (default: 5)
- `--fps` - Frames per second: 16 or 32 (default: 16)
- `--batch` - Number of videos (1-5)
- `--guidance` - Guidance scale
- `--shift` - Motion intensity 1.0-8.0
- `--seed` - Random seed
- `--negative` - Negative prompt
- `--style` - Style prompt
- `--comfy-sampler` / `--comfy-scheduler` - ComfyUI sampler/scheduler
- `--output` - Output directory (default: ./output)

#### `workflow_image_to_video.mjs`

Animate a static image into a video with motion prompts.

**Usage:**

```bash
node workflow_image_to_video.mjs                          # Interactive mode
node workflow_image_to_video.mjs --image photo.jpg
node workflow_image_to_video.mjs --image photo.jpg "camera pans left"
```

**Features:**

- Auto-detects image dimensions
- Optional motion prompt (e.g., "zoom in", "camera pans left")
- Interactive image selection from `test-assets`
- First/Last frame support

**Motion Prompt Examples:**

- "camera pans left" / "camera pans right"
- "zoom in slowly" / "zoom out"
- "camera rotates"
- Or leave blank for automatic animation

#### `workflow_sound_to_video.mjs`

Generate videos synchronized with audio, including lip-sync for characters.

**Usage:**

```bash
node workflow_sound_to_video.mjs                          # Interactive mode
node workflow_sound_to_video.mjs --model lightx2v
```

**Features:**

- Interactive file selection for image and audio
- Lip-sync animation for speaking characters
- Emotion matching from audio
- Automatic audio length detection
- Frame count calculated from audio duration

**Supported Audio Formats:** `.mp3`, `.m4a`, `.wav`

#### `workflow_video_to_video.mjs`

Transform existing videos with **Animate-Move** (motion transfer), **Animate-Replace** (character replacement), and LTX 2.5 V2V controls. LTX 2.3 remains selectable as rollback.

**Usage:**

```bash
node workflow_video_to_video.mjs                          # Interactive mode
node workflow_video_to_video.mjs --video source.mp4
node workflow_video_to_video.mjs "restyle as watercolor" --video source.mp4 --model ltx25-v2v-distilled
```

**Available Modes:**

- **Animate-Move** - Transfer motion and emotion from reference video to your subject image
- **Animate-Replace** - Replace characters in video while preserving original motion
- **LTX 2.5 V2V** - Canny, pose, depth, and detailer in distilled/dev; inpaint/outpaint in distilled
- **LTX 2.3 V2V rollback** - Use `--model ltx23-v2v-distilled` when rollback is required

**Features:**

- Interactive video and image selection
- Auto-detects video dimensions and frame count
- Seamless motion transfer or character replacement

**Use Cases:**

- Apply dance moves from one person to another (Animate-Move)
- Transfer facial expressions and emotions (Animate-Move)
- Replace actors while maintaining action (Animate-Replace)
- Swap video subjects while preserving motion (Animate-Replace)
- Animate illustrations with real human motion (Animate-Move)
- Create puppeteer and motion-capture effects

#### Partner Video Models (external API)

**Seedance 2.0** (ByteDance) and **Wan 3** (Alibaba) run on partner external APIs rather than Sogni GPU workers. They are **Spark-only**, generate at a fixed **24fps**, and have **native audio** (no separate audio params).

- **Seedance 2.0** (`seedance-2-0` / `-mini` / `-fast`) has a dedicated, guided example: `workflow_partner_seedance_video.mjs` (T2V/I2V/IA2V/V2V + multimodal image/video/audio references). Run `node workflow_partner_seedance_video.mjs` with no arguments for the guided picker.
### LLM Text Chat, Vision & Tool Calling Examples

The Sogni SDK provides LLM text generation through the Supernet, with streaming, multi-turn conversations, thinking/reasoning mode, tool calling (function calling), and multimodal vision understanding.

#### `workflow_text_chat.mjs`

Single-turn chat completion (non-streaming). Sends a prompt and receives the full response at once.

**Usage:**

```bash
node workflow_text_chat.mjs "What is the meaning of life?"
node workflow_text_chat.mjs "Explain quantum computing" --model qwen3.6-35b-a3b-gguf-iq4xs
node workflow_text_chat.mjs "Write a haiku" --max-tokens 100 --temperature 0.9
```

#### `workflow_text_chat_streaming.mjs`

Streaming chat with token-by-token real-time output. Shows response speed (tokens/sec) after completion.

**Usage:**

```bash
node workflow_text_chat_streaming.mjs "Tell me a story about a cat"
node workflow_text_chat_streaming.mjs "Write a poem" --max-tokens 500 --temperature 1.0
```

#### `workflow_text_chat_multi_turn.mjs`

Interactive multi-turn conversation with persistent history and in-chat commands.

**Usage:**

```bash
node workflow_text_chat_multi_turn.mjs
node workflow_text_chat_multi_turn.mjs --system "You are a pirate. Respond in pirate speak."
```

**In-Chat Commands:**
| Command | Description |
|---------|-------------|
| `/clear` | Clear conversation history |
| `/history` | Show message history |
| `/system <msg>` | Change system prompt |
| `/think` | Toggle thinking/reasoning mode |
| `/stats` | Show session statistics (tokens, time, throughput) |
| `exit` / `quit` | End the conversation |

#### `workflow_text_chat_vision.mjs`

Multimodal vision chat powered by Qwen3.6 VLM (Vision-Language Model). Load local images and ask questions about them — supports scene description, OCR/text extraction, object detection, structured visual analysis, and multi-image comparison.

**Usage:**

```bash
node workflow_text_chat_vision.mjs                           # Interactive mode
node workflow_text_chat_vision.mjs --image photo.jpg         # Pre-load an image
node workflow_text_chat_vision.mjs --image photo.jpg --max-tokens 8192
```

**In-Chat Commands:**
| Command | Description |
|---------|-------------|
| `/image <path>` | Load a local image (JPEG, PNG, WebP, GIF; max 20MB) |
| `/describe` | Rich detailed description of current image |
| `/ocr` | Extract all visible text with layout preservation |
| `/objects` | Detect and locate objects with spatial relationships |
| `/analyze` | Deep structured analysis (subject, composition, lighting, etc.) |
| `/compare <path>` | Load a second image and compare both in detail |
| `/clear-image` | Remove image from context (text-only mode) |
| `/clear` | Clear conversation history |
| `/history` | Show message history |
| `/system <msg>` | Change system prompt |
| `/stats` | Show session statistics |
| `exit` / `quit` | End the conversation |

**Supported Image Formats:** JPEG, PNG, WebP, GIF (max 20MB)

#### `workflow_text_chat_tool_calling.mjs`

LLM tool calling (function calling) with built-in external tools. The LLM decides when to use a tool, you execute it locally, and feed results back.

**Built-in Tools:**

- **get_weather** - Live weather for any city (via wttr.in, no API key needed)
- **get_time** - Current time in any timezone or city
- **convert_units** - Temperature, distance, weight, and speed conversions
- **calculate** - Math expression evaluator

**Usage:**

```bash
node workflow_text_chat_tool_calling.mjs "What's the weather in Austin, TX?"
node workflow_text_chat_tool_calling.mjs "What time is it in Tokyo and London?"
node workflow_text_chat_tool_calling.mjs "Convert 72°F to celsius"
node workflow_text_chat_tool_calling.mjs "What's 15% of 249.99?"
```

#### `workflow_text_chat_sogni_tools.mjs`

Generate the core text-to-image, text-to-video, and text-to-music flows through natural language via LLM tool calling. The LLM detects media generation intent, enhances prompts, and calls Sogni's generation APIs directly.

**Canonical hosted creative-tool surface** (the full 24-tool family exposed via `SogniTools.all`, executed server-side via `chat.hosted.create()` / `chat.runs.create()`):

- **Generation** — `generate_image` (defaults to `krea2_turbo_fp8_scaled`), `edit_image`, `generate_video` (defaults to `ltx23-22b-fp8_t2v_distilled`), `generate_music` (defaults to `minimax_music3`), `sound_to_video`, `video_to_video`
- **Image adapters** — `restore_photo`, `apply_style`, `refine_result`, `change_angle`, `animate_photo` (image-to-video with multi-source fan-out)
- **Video composition / post-production** — `stitch_video`, `orbit_video`, `dance_montage`, `extend_video`, `replace_video_segment`, `overlay_video`, `add_subtitles`
- **Synchronous composition and planning** — `enhance_prompt`, `compose_script`, `compose_lyrics`, `compose_instrumental`, `compose_workflow`, `compose_workflow_template`

When using `chat.hosted.create()`, the same surface is auto-injected server-side via `sogni_tools` — default `"creative-tools"` for the full media, composition, and planning surface, or `"creative-agent"` to also include workflow control and asset-manifest tools.

Run the server-side API-key example:

```bash
node workflow_creative_agent_tools.mjs "Create an orbit video plan for a crystal perfume bottle"
node workflow_creative_agent_tools.mjs "Plan a cyberpunk skyline video" --tools creative-tools --no-execute
```

#### `workflow_direct_creative_tool.mjs`

Directly execute a known synchronous hosted composition/planning tool without asking the LLM to select the tool first. This is the efficient path for prompt expansion, script/lyrics composition, and workflow planning when your app already has exact JSON arguments.

```bash
node workflow_direct_creative_tool.mjs "A cinematic portrait of a glass robot"
node workflow_direct_creative_tool.mjs --tool compose_script "Make this a 5s LTX video prompt"
node workflow_direct_creative_tool.mjs --tool compose_workflow "Plan a 3-shot neon bakery teaser"
node workflow_direct_creative_tool.mjs --tool compose_lyrics "A synth-pop song about rain"
```

The example calls `sogni.chat.hosted.executeTool()`, which wraps `POST /v1/creative-agent/tools/execute`. Supported direct tools are `enhance_prompt`, `compose_script`, `compose_lyrics`, `compose_instrumental`, `compose_workflow`, and `compose_workflow_template`.

Run the interactive hosted Creative Agent CLI when you want a Claude/Codex-style terminal session powered by Sogni's own LLM and creative-agent tools. It auto-loads local Markdown context such as `AGENTS.md`, `STYLE.md`, and `.sogni/*.md`, supports `/add`, `/reload`, `/billing subscription`, `/subscription`, `/save`, and keeps multi-turn history:

```bash
node workflow_creative_agent_cli.mjs
node workflow_creative_agent_cli.mjs "Create an image of an apple using Chroma Flash model"
node workflow_creative_agent_cli.mjs --context ./artist-style.md --context ./shortcuts.md --subscription
```

This is the right example for customers who want their Unlimited subscription to include local CLI access to Sogni Creative Agent. The separate `sogni-creative-agent-skill` package remains the BYO-agent path for Claude Code, Codex, Hermes, Manus, and other skill loaders.

Run the focused partner Seedance video example. Running it with no arguments starts a guided workflow picker covering T2V, I2V, IA2V, V2V, the full and Mini Seedance tiers where available, hosted workflow execution, native audio, keyframe interpolation, multimodal context, and cost estimation. The command-line path still supports direct scripted calls:

```bash
node workflow_partner_seedance_video.mjs
node workflow_partner_seedance_video.mjs "A glass whale swimming through a neon city" --duration 4
node workflow_partner_seedance_video.mjs "A glass whale swimming through a neon city" --fast --duration 4
node workflow_partner_seedance_video.mjs "slow cinematic reveal" --context test-assets/placeholder.jpg
node workflow_partner_seedance_video.mjs "slow cinematic reveal" --context test-assets/placeholder.jpg --fast
node workflow_partner_seedance_video.mjs "the portrait sings with stage lighting" --mode ia2v --context test-assets/placeholder.jpg --audio test-assets/placeholder.m4a
node workflow_partner_seedance_video.mjs "turn the clip into a polished perfume commercial" --video test-assets/placeholder.mp4
node workflow_partner_seedance_video.mjs "Use @Video1 as the source clip, @Video2 for edit rhythm, @Image1 for product identity, @Image2 for palette, and @Audio1 as the music guide. Preserve the product silhouette and create one launch spot." --workflow --mode v2v --video test-assets/placeholder.mp4 --video https://cdn.example.com/motion-2.mp4 --context test-assets/placeholder.jpg --context test-assets/placeholder2.jpg --audio test-assets/placeholder.m4a
```

Guided mode defaults text-to-video to `/v1/creative-agent/workflows` so the entrypoint exercises the durable workflow API first. Scripted T2V calls without media still default to `/v1/chat/completions` unless `--workflow` is passed. Media modes default to `/v1/creative-agent/workflows` with explicit `input.steps` and upload local media from `test-assets` automatically. Pass `--image`/`--context`, `--audio`, or `--video` repeatedly to use Seedance multimodal context; Seedance 2.5 permits 30 images, 10 videos, 10 audios, and 50 files total, while the 2.0 family retains 9/3/3/12. Use Seedance-style role tags in prompts (`@Image1`, `@Video1`, `@Audio1`) counted independently by modality in attachment order, and prefer positive preservation instructions. `--expand-prompt` is enabled by default and sends `expand_prompt: true` so the API runs the shared `@sogni/creative-agent` Seedance LLM prompt shaper before dispatch; pass `--no-expand-prompt` only when you want to submit the compact prompt directly. `--no-execute` prints the workflow request without submitting it; local media is still uploaded first so the printed request contains real HTTPS media URLs. Seedance is billed by the vendor per render, so scripted runs that submit need `--confirm-vendor-spend` or a yes at the terminal (the guided picker's proceed prompt counts); `workflow_seedance_2_5_r2v.mjs` and `workflow_creative_agent_workflows.mjs` apply the same rule to any vendor model (GPT Image, Seedance, Wan 3). Use `--no-estimate` when you only want to inspect request construction.

For the Seedance 2.5 reference/edit/extend contract specifically, use the non-billable dry-run example. Its direct SDK layer sends `seedanceTaskType`; its Creative Agent layer maps the same intent to semantic workflow tools without leaking that vendor routing field:

```bash
node workflow_seedance_2_5_r2v.mjs "Use @Audio1 to guide a new performance" --task-type reference --audio https://cdn.example.com/voice.mp3 --dry-run
node workflow_seedance_2_5_r2v.mjs "Edit @Video1 while preserving its subject and timing" --task-type edit --video https://cdn.example.com/source.mp4 --duration 5 --dry-run
node workflow_seedance_2_5_r2v.mjs "Extend @Video1 after its ending" --task-type extend --video https://cdn.example.com/source.mp4 --duration 8 --dry-run
node workflow_seedance_2_5_r2v.mjs "Edit @Video1" --task-type edit --video https://cdn.example.com/source.mp4 --creative-agent --dry-run
```

The mappings are `reference` → `generate_video`, `edit` → `video_to_video`, and `extend` → `extend_video`. Seedance 2.5 uses 480p/720p at 24fps for 4-30 seconds. `edit` and `extend` require `@Video1`; direct edit should use the source clip's duration, while extend uses the requested continuation duration. The 2.0 family omits `seedanceTaskType`, stays at 4-15 seconds and 9/3/3/12 references, and does not accept audio-only context.

**Durable Creative Workflows:**
For multi-step workflows that need to survive client disconnect, persist state, or be observed from a second client, use the SDK `sogni.workflows` wrapper:

- `start({ input, tokenType })` or `start({ workflowId, inputs, tokenType })` to run a saved template
- `list()`, `get(workflowId)`, `events(workflowId)`
- `streamEvents(workflowId, { after, lastEventId })`
- `resume(workflowId)` to release a run paused in `waiting_for_user`
- `reseed(workflowId, { seedOverrides })` to clone a run with fresh seeds
- `cancel(workflowId)`
- `templates.{list, get, create, update, delete, fork}` for the saved workflow templates backing `start({ workflowId })`

Run the durable workflow example:

```bash
node workflow_creative_agent_workflows.mjs "A chrome monorail over neon gardens" --watch
node workflow_creative_agent_workflows.mjs "A cinematic robot portrait" --video-model ltx23 --duration 5 --watch
node workflow_creative_agent_workflows.mjs "A kinetic product teaser" --video-model wan22 --duration 5 --watch
node workflow_creative_agent_workflows.mjs --list
node workflow_creative_agent_workflows.mjs --stream <workflowId>
```

See the [durable workflows reference](https://github.com/Sogni-AI/sogni-api/blob/main/docs/llm-api.md#durable-creative-agent-workflows) for full details.

**Usage:**

```bash
node workflow_text_chat_sogni_tools.mjs "Create an image of a cyberpunk city at night"
node workflow_text_chat_sogni_tools.mjs "Generate a video of ocean waves at sunset"
node workflow_text_chat_sogni_tools.mjs "Compose a jazz song about the rain"
node workflow_text_chat_sogni_tools.mjs -n 4 "Create images of fantasy landscapes"
```

**Options (available in `-n` / `--quantity`):**

- `--quantity` / `-n` - Number of media items to generate per request (1-512, default: 1)

#### Common LLM Chat Options

All LLM chat scripts share these options:

| Option          | Description                     | Default                      |
| --------------- | ------------------------------- | ---------------------------- |
| `--model`       | LLM model ID                    | `qwen3.6-35b-a3b-gguf-iq4xs` |
| `--max-tokens`  | Maximum tokens to generate      | from model, or 8192          |
| `--temperature` | Sampling temperature (0-2)      | 0.7                          |
| `--top-p`       | Top-p nucleus sampling (0-1)    | 0.9                          |
| `--system`      | Custom system prompt            | Varies by script             |
| `--think`       | Enable model thinking/reasoning | Off by default               |
| `--no-think`    | Disable model thinking          | Default                      |

---

### Basic Examples

These simpler examples demonstrate core SDK patterns without the full interactive workflow features.

#### `promise_based.mjs`

Demonstrates image generation using promises and async/await syntax.

**Features:**

- Automatic model selection (finds most popular model)
- Promise-based API usage
- Downloads generated images to `./images` directory

**Usage:**

```bash
node promise_based.mjs
```

**What it does:**

1. Connects to Sogni and authenticates
2. Finds the most popular image model
3. Generates 4 images based on the prompt "A cat wearing a hat"
4. Downloads images to the `./images` folder

#### `event_driven.js`

Demonstrates image generation using event listeners for real-time updates.

**Features:**

- Event-driven architecture
- Real-time progress tracking
- Listen to individual project and job events

**Usage:**

```bash
node event_driven.js
```

**What it does:**

1. Connects and authenticates
2. Creates an image generation project
3. Listens for events: `queued`, `progress`, `completed`, `failed`
4. Displays event payloads in real-time

---

### Web Application Example

#### `express/`

A simple Express.js web server demonstrating browser-based usage.

**Setup and Run:**

```bash
cd express
npm install
node index.js
```

Then open your browser to `http://localhost:3000`

**Features:**

- Browser-based client usage
- Simple web interface
- Example of integrating Sogni SDK in a web application

---

## Command-Line Options

### Common Options Across Workflow Examples

The following options are available across most workflow examples. Check the individual script documentation above for specifics.

**Image Workflow Options:**

| Option                 | Description       | Default            | Availability            |
| ---------------------- | ----------------- | ------------------ | ----------------------- |
| `--model`              | Model ID          | Interactive prompt | All image scripts       |
| `--width` / `--height` | Output dimensions | Model-specific     | All image scripts       |
| `--batch`              | Number of outputs | 1                  | All image scripts       |
| `--steps`              | Inference steps   | Model-specific     | All image scripts       |
| `--guidance`           | Guidance scale    | Model-specific     | All image scripts       |
| `--seed`               | Random seed       | -1 (random)        | All image scripts       |
| `--negative`           | Negative prompt   | None               | All image scripts       |
| `--style`              | Style prompt      | None               | All image scripts       |
| `--output`             | Output directory  | ./output           | All image scripts       |
| `--context`            | Reference image   | Interactive prompt | workflow_image_edit.mjs |

**Video Workflow Options:**

| Option                 | Description         | Default            | Availability               |
| ---------------------- | ------------------- | ------------------ | -------------------------- |
| `--model`              | Model ID            | Interactive prompt | All video scripts          |
| `--width` / `--height` | Video dimensions    | 640 or auto-detect | All video scripts          |
| `--duration`           | Duration in seconds | 5                  | workflow_text_to_video.mjs |
| `--fps`                | Frames per second   | 16                 | workflow_text_to_video.mjs |
| `--batch`              | Number of videos    | 1                  | All video scripts          |
| `--guidance`           | Guidance scale      | Model-specific     | All video scripts          |
| `--shift`              | Motion intensity    | Model-specific     | All video scripts          |
| `--seed`               | Random seed         | -1 (random)        | All video scripts          |
| `--output`             | Output directory    | ./output           | All video scripts          |

**Note:** The `workflow_sound_to_video.mjs` and `workflow_video_to_video.mjs` scripts use interactive file selection and automatically detect dimensions and frame counts from reference media.

### Frame and Duration Guide

At **16 FPS** (frames per second):

- 17 frames = ~1 second
- 81 frames = ~5 seconds (default)
- 161 frames = ~10 seconds

At **32 FPS**:

- 33 frames = ~1 second
- 161 frames = ~5 seconds
- 321 frames would be ~10 seconds (but max is 161)

For LTX 2.x examples, prefer `--duration`; the scripts calculate model-correct frame counts. The partner Seedance video example also uses `--duration` and covers Seedance's fixed 24fps paths.

**Cost Note:** Longer videos (more frames) cost more tokens. A 161-frame video costs roughly 2x as much as an 81-frame video.

---

## Token Types and Costs

### Subscription Billing

Every example that can submit a paid job accepts `--billing-mode auto|subscription|tokens`, plus the shortcuts `--subscription` and `--tokens`. You can also set `SOGNI_BILLING_MODE=subscription` in `.env` to make subscription billing the default for the examples.

### Available Token Types

1. **Spark Tokens**

   - Purchased with credit card
   - More widely available
   - Recommended for most users

2. **SOGNI Tokens**
   - Blockchain-based tokens
   - Can be earned through the network
   - Advanced users

### Cost Factors

Video generation costs depend on:

- **Resolution** (width × height): Higher resolution = more expensive
- **Frame count**: More frames = more expensive
- **Model variant**: Quality models cost ~2.5x more than Speed models
- **Network type**: Fast network required for video (more expensive than relaxed)

### Viewing Costs

All video examples show cost estimates before generation:

```
📊 Cost Estimate:
   Spark: 0.45 (Balance remaining: 9.55)
   USD: $0.0023
```

You must confirm before the job runs, so you're always in control of spending.

### Getting More Tokens

- **Free daily tokens**: Claim in the app every 24 hours
- **Purchase Spark tokens**: Available in Mac/Web app with credit card
- **Refer friends**: Earn bonus tokens through referral program

---

## Understanding the Output

### Console Output

When you run a workflow example, you'll see output like:

```
╔══════════════════════════════════════════════════════════╗
║               Text-to-Image Workflow                     ║
╚══════════════════════════════════════════════════════════╝

✓ Credentials loaded from .env file

⚡ Select a model:

  1. Z-Image Turbo       - Fast generation with good quality
  2. Z-Image             - High quality generation (20-50 steps)
  3. Flux.1 Schnell      - Very fast generation (1-5 steps)

Enter choice [1-3] (default: 1): 1
🎨 Selected model: Z-Image Turbo

💳 Using saved payment preference: Spark tokens

💵 Fetching cost estimate...

📊 Cost Estimate:
   Spark: 0.15 (Balance remaining: 9.85)
   USD: $0.0008

Proceed with generation? [Y/n]: y

┌─────────────────────────────────────────────────────────┐
│ Image Generation Configuration                          │
├─────────────────────────────────────────────────────────┤
│ Model:        Z-Image Turbo                             │
│ Resolution:   1024x1024                                 │
│ Batch:        1                                         │
│ Steps:        4                                         │
│ Guidance:     1.0                                       │
│ Seed:         -1                                        │
│ Sampler:      res_multistep                             │
│ Scheduler:    simple                                    │
│ Prompt:       A serene mountain landscape               │
└─────────────────────────────────────────────────────────┘

🔄 Loading available models...
✓ Model ready: Z-Image Turbo

📤 Submitting text-to-image job...
🎨 Generating images...

⏳ Step 3/4 (75%) ETA: 5s
✅ Job completed!

✅ Image generation complete!
💾 Saved: ./output/z_turbo_1024x1024_steps4_1.jpg
🖼️ Opened image in viewer
🎉 Image generated successfully!
```

### Output Files

Generated media are saved to the output directory (default: `./output/`):

```
output/
├── z_turbo_1024x1024_steps4_1.jpg      # Image from workflow_text_to_image.mjs
├── job_abc123_edited.jpg                # Image from workflow_image_edit.mjs
├── video_proj123_1.mp4                  # Video from workflow_text_to_video.mjs
└── ...
```

**Important:** Result links are signed and stay valid for 48 hours, after which the media is automatically deleted. The examples automatically download your generated media!

### Auto-Opening Files

On macOS, Windows, and Linux, the examples will automatically open generated videos in your default video player. If this fails, you can manually open the file from the output directory.

---

## Troubleshooting

### Common Issues and Solutions

#### "Required dependencies not installed"

**Problem:** You see an error about missing dependencies.

**Solution:**

```bash
cd examples
npm install
```

#### "No credentials found in .env file"

**Problem:** The script can't find your credentials.

**Solution:**

1. Create a `.env` file in the `examples` directory
2. Add your API key or credentials:
   ```env
   SOGNI_API_KEY=your_api_key
   ```
   or:
   ```env
   SOGNI_USERNAME=your_username
   SOGNI_PASSWORD=your_password
   ```
3. Or just run the script and it will prompt you interactively

#### "Insufficient balance"

**Problem:** You don't have enough tokens to run the generation.

**Solution:**

- If you have an eligible Unlimited subscription, rerun with `--subscription` or set `SOGNI_BILLING_MODE=subscription`
- Claim your monthly free Spark in the app (under Rewards)
- Purchase more Spark tokens with a credit card
- Try a cheaper configuration (fewer frames, speed model, lower resolution)

### Getting Help

If you encounter issues not covered here:

1. Check the main [Sogni SDK Documentation](https://sdk-docs.sogni.ai)
2. Review the [Sogni Documentation](https://docs.sogni.ai)
3. Check for existing issues on [GitHub](https://github.com/Sogni-AI/sogni-client)
4. Join the Sogni community Discord (link in main README)

---

## Additional Resources

### Documentation Links

- **SDK API Docs:** [sdk-docs.sogni.ai](https://sdk-docs.sogni.ai)
- **Sogni Documentation:** [docs.sogni.ai](https://docs.sogni.ai)
- **Main SDK README:** [Parent directory README.md](../README.md)
- **Sogni Website:** [sogni.ai](https://www.sogni.ai)
- **Sogni Web App:** [app.sogni.ai](https://app.sogni.ai)

### Learning Path for Beginners

1. **Start Simple:** Run `workflow_text_to_image.mjs` with Z-Turbo for fast image generation
2. **Try Reference-Based:** Explore `workflow_image_edit.mjs` with Qwen models
3. **Learn Events:** Try `event_driven.js` to understand real-time SDK events
4. **Try Video:** Start with `workflow_text_to_video.mjs` for video generation
5. **Advanced Workflows:** Explore image-to-video, sound-to-video (lip-sync), and video-to-video (motion transfer/character replacement)
6. **Chat with LLMs:** Try `workflow_text_chat_streaming.mjs` for real-time text generation
7. **Vision Chat:** Explore `workflow_text_chat_vision.mjs` for multimodal image understanding
8. **Tool Calling:** Explore `workflow_text_chat_tool_calling.mjs` for LLM function calling with external tools
9. **AI-Powered Media:** Use `workflow_text_chat_sogni_tools.mjs` for core image/video/music generation through natural language
10. **Build Something:** Use the Express example as a template for your own app

### Tips for Success

- **Try Z-Turbo for images** - Fast 8-step generation is perfect for experimentation
- **Use Qwen Lightning for edits** - Quick reference-based generation with great results
- **Start with Speed/LightX2V models for video** - Faster and cheaper while learning
- **Use smaller resolutions** - 512x512 or 1024x1024 are good starting points
- **Keep video frame counts low initially** - 81 frames (default) is perfect for testing
- **Save your credentials** - Makes running examples much faster
- **Choose the right billing mode** - Use `--subscription` for Unlimited subscription jobs or `--tokens` to force Spark/SOGNI billing
- **Experiment with prompts** - Small changes can make big differences in output

---

## Contributing

Found a bug in an example or want to add a new one? Contributions are welcome!

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

---

**Happy Creating! 🎨🎬**

For questions or support, visit [docs.sogni.ai](https://docs.sogni.ai) or the Sogni community channels.
