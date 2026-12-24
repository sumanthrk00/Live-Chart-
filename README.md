# Orbyntra — AI Chart, Image & Video Studio

**Orbyntra** is an all-in-one, self-contained AI workspace built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, and **Recharts**. From a single chat interface, users can:

0. **Ask any question** (general Q&A, coding, explanations, math, writing) with automatic multi-provider LLM routing (`GEMINI_API_KEY` → `GROQ_API_KEY` → `OPENROUTER_API_KEY` → `OPENAI_API_KEY`) and safe Demo Mode fallback.
1. **Generate interactive charts** from natural language prompts or uploaded CSV / Excel (`.csv`, `.xlsx`, `.xls`) spreadsheets (`bar`, `line`, `area`, `pie`, `scatter`).
2. **Generate images** from text prompts.
3. **Edit uploaded images** with natural language instructions (remove background to transparency, add soft blue lighting, vintage, neon glow, brightness/contrast, flip, blur, etc.) with a live **before/after comparison slider**.
4. **Generate short videos** from text prompts or images with an interactive timeline player and real playable **WebM** video export.

Orbyntra runs **100% out-of-the-box with zero paid API keys** in Demo Mode and seamlessly upgrades to live cloud AI providers whenever you add keys to `.env.local`.

---

## Project Structure

```text
chartbot/
├── .env.example                 # Optional API key configuration template
├── next.config.ts               # Next.js 15 config
├── tailwind.config.ts           # Tailwind CSS theme tokens (dark/light mode)
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── chart/route.ts   # Chart generation (Gemini Live + local NL/CSV parser)
│   │   │   ├── image/route.ts   # Image generation (Gemini / Hugging Face + Demo Art Studio)
│   │   │   ├── edit/route.ts    # Image editing (Gemini Live + Canvas AI Filter Studio)
│   │   │   ├── video/route.ts   # Video generation (Fal.ai + Animated Canvas Video Studio)
│   │   │   ├── status/route.ts  # Reports live vs. demo status per feature
│   │   │   └── media/[filename]/route.ts  # Serves locally saved media files
│   │   ├── globals.css          # Theme CSS variables, checkerboard transparency, scrollbars
│   │   ├── layout.tsx           # Root layout, Google Fonts, ThemeProvider
│   │   └── page.tsx             # Entry page rendering OrbyntraApp
│   ├── components/
│   │   ├── ui/                  # Reusable Button, Badge, Input primitives
│   │   ├── studios/
│   │   │   ├── chart-studio.tsx       # Recharts studio + type switcher + editable data table + PNG/SVG/CSV export
│   │   │   ├── image-studio.tsx       # High-res image preview + PNG export + Send to Editor / Animate
│   │   │   ├── image-edit-studio.tsx  # Before/after split slider + alpha checkerboard + live sliders
│   │   │   └── video-studio.tsx       # Canvas/video player + scrubber + MediaRecorder WebM export
│   │   ├── chat-panel.tsx       # Chat stream, starter cards, mode pills, CSV/Excel/Image drag-and-drop
│   │   ├── history-sidebar.tsx  # Searchable & filterable history drawer
│   │   ├── preview-panel.tsx    # Studio switcher & empty state
│   │   ├── status-dialog.tsx    # Provider status modal (Live vs Demo Mode)
│   │   └── chartbot-app.tsx     # Main split workspace & state orchestration
│   ├── lib/
│   │   ├── intent.ts            # Intent detection (chart / image / edit / video)
│   │   ├── chart-parser.ts      # Inline NL & CSV/Excel chart builder + insight stats
│   │   ├── chart-export.ts      # PNG, SVG, CSV chart exporters
│   │   ├── image-demo.ts        # Prompt-aware SVG artwork generator & built-in sample image
│   │   ├── image-edit-engine.ts # NL-to-params parser + real Canvas alpha cutout & lighting engine
│   │   ├── video-renderer.ts    # Animated Canvas 2D scenes + WebM MediaRecorder exporter
│   │   ├── storage.ts           # IndexedDB + localStorage persistence for chat & history
│   │   ├── server-storage.ts    # Local `.chartbot-data/` filesystem media persistence
│   │   └── providers.ts         # Server environment detection for live vs demo capabilities
│   └── types/
│       └── chartbot.ts          # Shared TypeScript interfaces
```

---

## Quick Start

### Prerequisites
- Node.js **18.18+** (tested on Node v22)
- npm **9+**

### Install & Run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Other Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server on port 3000 |
| `npm run build` | Build the production bundle |
| `npm run start` | Serve the production build |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint checks |

---

## Optional API Keys (Enable Live AI)

Orbyntra requires **no API keys** for local development or demos. To switch any feature from **Demo Mode** to **Live AI**, copy `.env.example` to `.env.local` and fill in any of the optional keys below:

```bash
cp .env.example .env.local
```

| Feature | Env Variable(s) | Free / Low-Cost Provider |
| --- | --- | --- |
| **Chat Q&A (any question)** | `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, or `OPENAI_API_KEY` | Pick **any one** — checked automatically in priority order on the server only |
| **Charts (NL → JSON)** | `GEMINI_API_KEY` | [Google AI Studio](https://aistudio.google.com/apikey) (`gemini-2.5-flash`) |
| **Image Generation** | `GEMINI_API_KEY` or `HF_API_TOKEN` | Google Gemini Image Gen or [Hugging Face](https://huggingface.co/settings/tokens) (`FLUX.1-schnell`) |
| **Image Editing** | `GEMINI_API_KEY` | Google Gemini Multimodal Image Editing |
| **Video Generation** | `FAL_KEY` (or `REPLICATE_API_TOKEN`) | [Fal.ai](https://fal.ai/dashboard/keys) (`luma-dream-machine`) or [Replicate](https://replicate.com/account/api-tokens) |

Click the **Demo Mode / Live AI Ready** pill in the top header of Orbyntra at any time to verify which providers are active.

> **Security note:** Never commit `.env.local` or hard-code real API keys in source files.

---

## Supported Commands & Example Prompts

Orbyntra automatically detects your intent (or you can pick `Chart`, `Image`, `Edit`, or `Video` mode pills above the composer):

### 1. Charts
- `Create a bar chart of sales by month: Jan 120, Feb 150, Mar 185, Apr 210, May 240`
- `Line chart of website visitors over time: Mon 400, Tue 520, Wed 610, Thu 580, Fri 790`
- `Pie chart of browser share: Chrome 65, Safari 19, Firefox 10, Edge 6`
- `Scatter plot: (10, 22), (18, 35), (25, 48), (33, 61), (42, 74)`
- Drag & drop any `.csv`, `.xlsx`, or `.xls` file onto the chat panel and ask Orbyntra to visualize it.

**Exports:** PNG, SVG, CSV, Copy JSON. Plus live **chart-type switching** and an **editable inline Data Table**.

### 2. Image Generation
- `Generate an image of a futuristic city at night`
- `Create an illustration of a cozy mountain sunset over the ocean`
- `Generate an image of an astronaut cat in deep space`

**Actions:** Download PNG, zoom/fit toggle, **Edit Image** (sends straight to Image Editor), **Animate** (turns into a video clip).

### 3. Image Editing
- Upload any PNG/JPG/WebP image (or use the built-in studio sample) and try:
- `Edit this uploaded image: make the background transparent and add soft blue lighting`
- `Convert to black and white with high contrast`
- `Apply vintage sepia and a subtle vignette`
- `Add neon glow and boost vibrancy`

**Demo Mode note:** Even without an API key, Orbyntra executes real corner-sampled alpha background removal (with edge feathering) and lighting/filter processing directly on an HTML5 Canvas, complete with a **Before / After split slider**, **transparency checkerboard**, and fine-tune sliders.

### 4. Video Generation
- `Generate a 5-second video of a cat walking on the moon`
- `Generate a 6-second video of a futuristic neon city at night`
- `Generate a 5-second video of ocean waves at sunset`
- Attach an image and ask to animate it for a smooth Ken Burns motion clip.

**Exports:** Download real playable `.webm` video (encoded client-side via `MediaRecorder`) in Demo Mode, or `.mp4` when using Fal.ai.

---

## Short User Walkthrough

1. **Open Orbyntra** — Toggle dark/light mode in the header if desired. The left panel is your chat assistant; the right panel is your live interactive studio.
2. **Create a chart** — Click the *Sales bar chart* starter card (or upload a CSV/Excel file). Switch between Bar, Line, Area, Pie, and Scatter, click **Data** to edit any cell, and export as **PNG** or **SVG**.
3. **Generate an image** — Type `"Generate an image of a futuristic city at night"`. Preview the artwork, download **PNG**, or click **Edit Image** to send it straight to the editor.
4. **Edit an image** — Upload a photo (or try the built-in headphones sample) and request `"make the background transparent and add soft blue lighting"`. Drag the **Before / After** slider to inspect the cutout over the checkerboard, tune the **Cutout Threshold** or **Soft Blue Lighting** slider, and export your transparent **PNG**.
5. **Generate a video** — Type `"Generate a 5-second video of a cat walking on the moon"`. Scrub the timeline, pause/play or toggle loop, and click **Download WebM** to save a playable video file.
6. **Revisit past work** — Open the **History** sidebar on the left to search, filter by type (`Charts`, `Images`, `Edits`, `Videos`), reload any creation, or delete items. Everything persists locally in IndexedDB — no database required.

---

## License

MIT
