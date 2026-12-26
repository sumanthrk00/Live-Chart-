# ORBYNTRA IMAGE GENERATION DIAGNOSTIC REPORT

**Project:** Orbyntra – AI Chart, Image & Video Studio  
**Production URL:** https://live-chart-theta.vercel.app/  
**Date:** 2026-12-26

---

## 1. Exact Root Cause

1. **Intent Routing Gaps (`src/features/chat/utils/intent.ts`):** Natural-language image prompts such as `"Create a futuristic city at night."`, `"Generate a 3D robot"`, `"Generate a futuristic car"`, `"Generate a modern building"`, and `"Visualize this idea"` previously fell through to `"chat"` instead of `"image"` because `namesVisual` did not match those subject nouns.
2. **Gemini Image Quota Exhaustion & Pollinations Rate Limits:**
   - `ListModels` on the configured `GEMINI_API_KEY` confirmed `gemini-2.5-flash-image`, `gemini-3.1-flash-lite-image`, `gemini-3.1-flash-image`, and `gemini-3-pro-image` all return **HTTP 429** (`quota exceeded`).
   - Pollinations AI's anonymous tier enforces **1 image every 45 seconds per network IP** (`402 FREE_LIMIT`) / `503 SERVICE_UNAVAILABLE`. Previously `classifyHttpError` did not classify `402`/`503`/`FREE_LIMIT` as `rate_limit`, so the API surfaced Gemini's 429 as a generic `502`.
3. **Production Connectivity:** Direct requests to `https://live-chart-theta.vercel.app` timed out (`UND_ERR_CONNECT_TIMEOUT`) from this environment's network.

## 2. Provider & Model Status

| Provider | Model | Status | Notes |
|---|---|---|---|
| Google Gemini Image | `gemini-2.5-flash-image`, `gemini-3.1-flash-lite-image`, `gemini-3.1-flash-image` | `BLOCKED` (HTTP 429) | Current `GEMINI_API_KEY` has 0 image quota |
| Pollinations AI | `turbo`, `flux` | `PASS` (rate-limited 1/45s) | Works live when not in 45s per-IP cooldown; `POLLINATIONS_API_KEY` supported |
| OpenAI Images | `gpt-image-1` | `BLOCKED` (HTTP 401) | Placeholder key in system env |
| Hugging Face / Fal.ai | `FLUX.1-schnell` / `fal-ai/flux/schnell` | `BLOCKED` | `HF_API_TOKEN` / `FAL_KEY` not configured |

## 3. Files Modified

- `src/features/chat/utils/intent.ts` — Fixed `isExplicitImageRequest` and added `3:4` aspect ratio parsing.
- `src/lib/ai/image-service.ts` — Added structured stage logging (`IMAGE_REQUEST_RECEIVED` through `IMAGE_RESPONSE_SENT`), `isValidImageBuffer` magic-byte checks, `3:4` dimensions, Gemini 3.1 image model candidates, `POLLINATIONS_API_KEY` support, and clear `429` error messages.
- `src/lib/ai/provider-manager.ts` — Classified `402`, `503`, and `FREE_LIMIT` as `rate_limit`.
- `src/app/api/image/generate/route.ts` — Added `/api/image/generate` endpoint alias.
- `src/app/api/image/route.ts`, `src/lib/ai/request-router.ts`, `src/shared/types/chartbot.ts` — Added `3:4` aspect ratio support.
- `src/features/chat/pages/chartbot-app.tsx`, `src/features/chat/components/chat-panel.tsx` — Updated loading/action labels (`"Creating your image..."`, `"Download Image"`, `"Generate Another"`).

## 4. Test Results

| ID | Test | Status | Evidence |
|---|---|---|---|
| INTENT-01..12 | 12 natural-language image prompts (`random`, `mountain`, `lion`, `car`, `cartoon`, `3D robot`, `building`, `space`, `product`, `abstract`, `futuristic city`, `visualize`) | PASS | Verified via `detectIntent()` |
| T001 | Random image (`POST /api/image`) | PASS | HTTP 200 via `Pollinations AI (turbo)` -> `/api/media/ai_my40usct_8okup3.jpg` |
| T012 | Empty prompt (`POST /api/image`) | PASS | HTTP 400 validation error |
| T002..T011 | Burst sequential image generations | BLOCKED | External `429` (Gemini) + `402 FREE_LIMIT` (1/45s Pollinations anonymous tier) |
| T015 | Mobile UI responsiveness | BLOCKED | Chrome DevTools remote debugging unavailable (`DevToolsActivePort ENOENT`) |
| T016 | Production (`https://live-chart-theta.vercel.app`) | BLOCKED | `UND_ERR_CONNECT_TIMEOUT` from local network; requires deploy + Vercel env var |

## 5. Required Configuration

Add at least one dedicated image provider key to `.env.local` and **Vercel → Project Settings → Environment Variables**:
- `HF_API_TOKEN` (https://huggingface.co/settings/tokens), **or**
- `FAL_KEY` (https://fal.ai/dashboard/keys), **or**
- `POLLINATIONS_API_KEY`, **or**
- Billed `GEMINI_API_KEY` / `OPENAI_API_KEY` with active image-generation quota.
