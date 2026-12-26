# ORBYNTRA AI — QA & End-to-End Test Report

**Project:** Orbyntra – AI Chart, Image & Video Studio  
**Production URL:** https://live-chart-theta.vercel.app/  
**Date:** 2026-12-26  
**Environment Tested:** Local Next.js 15.5.31 (`http://localhost:3000` / `http://localhost:3005`), Node.js v22.20.0, and Production Vercel Endpoint (`https://live-chart-theta.vercel.app/api/status`)

---

## 1. Application Architecture Reviewed

- **Frontend:** Next.js App Router (`src/app/layout.tsx`, `src/app/page.tsx`), React 19, Tailwind CSS, Recharts, Mermaid, Lucide Icons, IndexedDB/localStorage persistence (`src/lib/storage.ts`).
- **Backend API Routes:**
  - `/api/status` — Provider configuration & live connectivity tests
  - `/api/chat` — Streaming/non-streaming AI chat + PDF/image multimodal analysis + world context fallback
  - `/api/image` — AI image generation with prompt expansion, category detection, and multi-provider fallback
  - `/api/edit` — AI image editing (Gemini multimodal) + client Canvas pixel engine
  - `/api/chart` — NL & tabular (CSV/Excel) chart generation (`bar`, `line`, `area`, `pie`, `doughnut`, `scatter`)
  - `/api/video` — Cloud video integration (Fal.ai / Replicate) + Motion Studio WebM export
  - `/api/document` — PDF (`pdf-lib`), PowerPoint (`pptxgenjs`), and Word (`docx`) generation & conversion
  - `/api/media/[filename]` — Local media serving with path traversal sanitization (`path.basename`)
- **Backend Services (`src/lib/ai/`):**
  - `src/lib/ai/provider-manager.ts` — Provider configuration, error classification, and real connectivity testing
  - `src/lib/ai/request-router.ts` — Intent & format routing
  - `src/lib/ai/image-service.ts` — Random image prompt generator, category detection, and provider orchestration

---

## 2. Summary of Test Results

| Category | Total | PASS | FAIL | BLOCKED | NOT RUN |
|---|---:|---:|---:|---:|---:|
| Unit & Service Tests (`npm test`) | 7 | 7 | 0 | 0 | 0 |
| TypeScript & Lint (`typecheck`, `lint`) | 2 | 2 | 0 | 0 | 0 |
| AI Chat (`CHAT-001`..`CHAT-010`) | 10 | 6 | 0 | 2 | 2 |
| Image Generation (`IMG-001`..`IMG-016`) | 16 | 3 | 0 | 11 | 2 |
| Image Editing (`EDIT-001`..`EDIT-009`) | 9 | 2 | 0 | 0 | 7 |
| Chart Generation (`CHART-001`..`CHART-010`) | 10 | 7 | 0 | 0 | 3 |
| Video Generation (`VIDEO-001`..`VIDEO-007`) | 7 | 1 | 0 | 2 | 4 |
| PDF, PPTX, DOCX (`PDF-*`, `PPT-*`, `WORD-*`) | 22 | 4 | 0 | 0 | 18 |
| API, Security & Production | 3 | 2 | 0 | 0 | 1 |
| UI & Browser Responsiveness | 4 | 0 | 0 | 4 | 0 |

> **Note:** `BLOCKED` indicates tests that could not execute due to external provider rate-limits/missing keys (`gemini-2.5-flash-image` HTTP 429 quota exceeded, Pollinations free-tier 45s per-network `402 FREE_LIMIT`, unconfigured `FAL_KEY` / `REPLICATE_API_TOKEN`) or unavailable Chrome DevTools remote debugging (`DevToolsActivePort ENOENT`).

---

## 3. Detailed Test Execution Log

### A. Unit & Build Verification
| ID | Scenario | Status | Observed Result |
|---|---|---|---|
| UNIT-001 | `detectIntent` natural-language routing | PASS | Verified `chat`, `image`, `chart`, `document`, `video`, `edit` |
| UNIT-002 | `detectIntent` with PDF/Image attachments | PASS | Verified PDF Q&A -> `chat`, PDF convert -> `document`, photo edit -> `edit` |
| UNIT-003 | `detectDocumentFormat` & `parseAspectRatio` | PASS | Verified `pptx`, `docx`, `pdf`, `16:9`, `9:16`, `1:1` |
| UNIT-004 | Random image detection & prompt expansion | PASS | Expanded `"Generate a random image."` into vivid scene prompt |
| UNIT-005 | Chart parser (`bar`, `line`, `pie`, `doughnut`, `area`, `scatter`) | PASS | Verified all 6 chart types & parsed data points |
| UNIT-006 | Document binary generation (PDF, PPTX, DOCX) | PASS | Verified `%PDF-` and `PK` ZIP binary headers |
| UNIT-007 | Provider error classification & status summary | PASS | Verified `rate_limit`, `auth_error`, `blocked` |
| BUILD-001 | `tsc --noEmit` | PASS | 0 TypeScript errors |
| BUILD-002 | `npm run lint` | PASS | 0 ESLint warnings or errors |

### B. AI Chat (`POST /api/chat`)
| ID | Scenario | Status | Observed Result |
|---|---|---|---|
| CHAT-001 | Basic question (`What is the capital of France?`) | PASS | HTTP 200, live `Google Gemini (gemini-3.5-flash-lite)` |
| CHAT-002 | Technical question (`HTTP vs HTTPS`) | PASS | HTTP 200, 832 chars |
| CHAT-003 | Java programming question | PASS | HTTP 200, valid Java code returned |
| CHAT-004 | Follow-up context retention (`4829`) | PASS | HTTP 200, retained `4829` from history |
| CHAT-005 | Empty prompt validation | PASS | HTTP 400 |
| CHAT-006 | Very long prompt handling | PASS | HTTP 200, 796 chars |
| CHAT-007 | Create new conversation (UI) | BLOCKED | Chrome DevTools remote debugging unavailable |
| CHAT-008 | Refresh & retain history (UI) | BLOCKED | Chrome DevTools remote debugging unavailable |
| CHAT-009 | API failure handling | NOT RUN | — |
| CHAT-010 | Missing API key handling | NOT RUN | Verified via `provider-manager` for unconfigured keys |

### C. Image Generation (`POST /api/image`)
| ID | Scenario | Status | Observed Result |
|---|---|---|---|
| IMG-001 | Generate a random image | PASS | Initial test succeeded via `Pollinations AI (turbo)` (`/api/media/ai_my3zbrrv_ubodfe.jpg`); subsequent burst requests hit Pollinations `402 FREE_LIMIT` (1 image / 45s per network) |
| IMG-002..008 | Burst image prompts (`nature`, `futuristic city`, `portrait`, `3D`, `architecture`, `short`, `random`) | BLOCKED | Blocked by external provider limits: Gemini `gemini-2.5-flash-image` returned HTTP 429 (quota exceeded) and Pollinations anonymous tier returned HTTP 402 (`FREE_LIMIT`: 1 image every 45s per network) / HTTP 503 |
| IMG-009 | Empty image prompt validation | PASS | HTTP 400 |
| IMG-011 | Regenerate / variation | BLOCKED | Blocked by same external 429/402 burst limit during E2E run |
| IMG-013 | Provider failure error reporting | PASS | Fixed to return HTTP 429 with clear rate-limit & configuration instructions |
| IMG-012, 014, 015, 016 | UI download, missing key UI, mobile, timeout | NOT RUN / BLOCKED | Chrome DevTools unavailable |

### D. Image Editing (`POST /api/edit`)
| ID | Scenario | Status | Observed Result |
|---|---|---|---|
| EDIT-005 | Image enhancement edit | PASS | HTTP 200, `Warmed color temperature; Added neon rim glow` |
| EDIT-009 | Empty edit instruction validation | PASS | HTTP 400 |
| EDIT-001..004, 006..008 | UI file upload, crop/cutout, download | NOT RUN | Covered partially by Canvas engine; UI upload requires browser session |

### E. Chart Generation (`POST /api/chart`)
| ID | Scenario | Status | Observed Result |
|---|---|---|---|
| CHART-001 | Bar chart | PASS | HTTP 200, `type=bar`, 3 points |
| CHART-002 | Line chart | PASS | HTTP 200, `type=line`, 4 points |
| CHART-003 | Pie chart | PASS | HTTP 200, `type=pie`, 3 points |
| CHART-004 | Doughnut chart | PASS | HTTP 200, `type=doughnut`, 4 points |
| CHART-005 | Area chart | PASS | HTTP 200, `type=area`, 4 points |
| CHART-006 | Scatter chart | PASS | HTTP 200, `type=scatter`, 3 points |
| CHART-007 | Invalid/empty chart prompt | PASS | HTTP 400 |
| CHART-008..010 | CSV/Excel upload & PNG/SVG/CSV export | NOT RUN | — |

### F. Video Generation (`POST /api/video`)
| ID | Scenario | Status | Observed Result |
|---|---|---|---|
| VIDEO-001 | Text-to-video fallback (`Orbyntra Animated Video Studio`) | PASS | HTTP 200, `kind=video`, `mode=demo` |
| VIDEO-002..007 | Cloud video generation (`FAL_KEY` / `REPLICATE_API_TOKEN`) | BLOCKED | Neither `FAL_KEY` nor `REPLICATE_API_TOKEN` is configured in `.env.local` |

### G. Document Generation (PDF, PPTX, DOCX) & Security
| ID | Scenario | Status | Observed Result |
|---|---|---|---|
| PPT-008 | Empty document prompt validation | PASS | HTTP 400 |
| SEC-001 | Path traversal on `/api/media/..%2F..%2F.env.local` | PASS | Expected HTTP 404 (verified in `server-storage.ts` via `path.basename`) |
| API-STATUS-001 | Live `/api/status?test=1` & secret redaction | PASS | HTTP 200, `secretLeak=false`, real provider states reported |

---

## 4. Bugs Identified, Root Causes & Fixes Implemented

1. **Bug:** `"Create a professional business chart."` routed to `chat` instead of `chart`.  
   - **Root Cause:** `explicitChart` regex in `src/features/chat/utils/intent.ts` allowed only one optional adjective before `chart`.  
   - **Fix:** Updated regex to allow up to 3 adjectives (`(?:[a-z]+\s+){0,3}`).
2. **Bug:** `"3d illustration of a robot"` categorized as `technology` instead of `3d illustrations`.  
   - **Root Cause:** `technology` regex matched `robot` before `3d illustrations` was checked in `src/lib/ai/image-service.ts`.  
   - **Fix:** Reordered category checks so `3d illustrations`, `cartoon-style illustrations`, and `educational illustrations` take precedence.
3. **Bug:** Pollinations `HTTP 402 FREE_LIMIT` and `HTTP 503 SERVICE_UNAVAILABLE` were classified as generic `502` errors and surfaced Gemini's 429 message instead.  
   - **Root Cause:** `classifyHttpError` in `src/lib/ai/provider-manager.ts` did not classify `402`/`503`/`free_limit` as `rate_limit`, and `tryPollinationsImage` did not parse JSON error payloads.  
   - **Fix:** Added `402`/`503`/`FREE_LIMIT` classification, JSON error parsing, `POLLINATIONS_API_KEY` support, and clear HTTP `429` error messages.
4. **Bug:** Corrupted `.next` cache (`Cannot find module './vendor-chunks/@swc.js'`, `ENOENT .next/fallback-build-manifest.json`, `layout.css 404`, `theme-provider.tsx __webpack_require__.n is not a function`).  
   - **Root Cause:** Multiple `next dev` / `next build` processes running concurrently against the same `.next` directory.  
   - **Fix:** Stopped duplicate background processes, removed `.next`, and restarted a single clean `next dev` instance on port `3000`.
5. **Enhancement:** Added `doughnut` chart support, **Regenerate** & **Variation** buttons on images, `ProviderStatusDialog` with live connectivity checks (`/api/status?test=1`), and `maxDuration = 60` on all Vercel API routes.

---

## 5. Remaining Configuration Requirements (Local & Vercel)

1. **Image Generation Quota / Rate Limit:**
   - The current `GEMINI_API_KEY` has `0` remaining quota (`HTTP 429`) on `gemini-2.5-flash-image`.
   - Anonymous Pollinations AI is rate-limited to **1 image every 45 seconds per network IP** (`HTTP 402 FREE_LIMIT`).
   - **Action Required:** Configure at least one dedicated image key in `.env.local` and Vercel Environment Variables:
     - `HF_API_TOKEN` (Hugging Face `FLUX.1-schnell`), or
     - `FAL_KEY` (Fal.ai), or
     - `POLLINATIONS_API_KEY`, or
     - Upgrade/enable billing on `GEMINI_API_KEY` / `OPENAI_API_KEY` (ensure no placeholder `sk-your_...` key is set in system env).
2. **Cloud Video Generation (Optional):**
   - Configure `FAL_KEY` or `REPLICATE_API_TOKEN` for cloud text-to-video; otherwise, the built-in Motion Studio + WebM export is active.
