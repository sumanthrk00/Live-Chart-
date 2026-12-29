import type {
  ProviderConnectionState,
  ProviderStatus,
  ProviderTestResult,
} from "@/shared/types/chartbot";

export type ProviderErrorCode =
  | "missing_key"
  | "auth_error"
  | "rate_limit"
  | "timeout"
  | "blocked"
  | "error";

export interface ProviderAttemptError {
  provider: string;
  code: ProviderErrorCode;
  status: number;
  detail: string;
}

export function classifyHttpError(status: number, detail: string): ProviderErrorCode {
  const lower = detail.toLowerCase();
  if (status === 401 || status === 403 || /invalid api key|unauthorized|permission|incorrect api key/i.test(lower)) {
    return "auth_error";
  }
  if (
    status === 429 ||
    status === 402 ||
    status === 503 ||
    /quota|rate limit|too many requests|resource_exhausted|free_limit|limit reached|retry after/i.test(lower)
  ) {
    return "rate_limit";
  }
  if (/safety|blocked|policy|prohibited|nsfw|content/i.test(lower)) {
    return "blocked";
  }
  return "error";
}

export function getGeminiCandidateModels(): string[] {
  const configured = process.env.GEMINI_TEXT_MODEL?.trim();
  return Array.from(
    new Set(
      [
        configured,
        "gemini-3.5-flash-lite",
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
        "gemini-2.0-flash",
      ].filter((m): m is string => Boolean(m))
    )
  );
}

export function getConfiguredProviderSummary(): ProviderStatus {
  const geminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const geminiDocKey = Boolean(
    process.env.GEMINI_DOCUMENT_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim()
  );
  const groqKey = Boolean(process.env.GROQ_API_KEY?.trim());
  const openrouterKey = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  const openaiKey = Boolean(process.env.OPENAI_API_KEY?.trim());
  const anthropicKey = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  const hfKey = Boolean(process.env.HF_API_TOKEN?.trim());
  const falKey = Boolean(process.env.FAL_KEY?.trim());
  const replicateKey = Boolean(process.env.REPLICATE_API_TOKEN?.trim());

  const geminiTextModel = process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.5-flash-lite";
  const geminiImageModel = process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-2.5-flash-image";
  const groqModel = process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile";
  const openrouterModel =
    process.env.OPENROUTER_MODEL?.trim() || "meta-llama/llama-3.3-70b-instruct:free";
  const openaiModel = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  const anthropicModel = process.env.ANTHROPIC_MODEL?.trim() || "claude-3-5-sonnet-latest";
  const hfImageModel =
    process.env.HF_IMAGE_MODEL?.trim() || "black-forest-labs/FLUX.1-schnell";

  const chatCapability = geminiKey
    ? { mode: "live" as const, provider: `Google Gemini (${geminiTextModel})` }
    : groqKey
      ? { mode: "live" as const, provider: `Groq (${groqModel})` }
      : openrouterKey
        ? { mode: "live" as const, provider: `OpenRouter (${openrouterModel})` }
        : openaiKey
          ? { mode: "live" as const, provider: `OpenAI (${openaiModel})` }
          : {
              mode: "demo" as const,
              provider: "Local Assistant (Configuration required for full LLM)",
            };

  return {
    geminiConfigured: geminiKey,
    geminiTextModel,
    geminiImageModel,
    groqConfigured: groqKey,
    groqModel,
    openrouterConfigured: openrouterKey,
    openrouterModel,
    openaiConfigured: openaiKey,
    openaiModel,
    anthropicConfigured: anthropicKey,
    anthropicModel,
    hfConfigured: hfKey,
    hfImageModel,
    falConfigured: falKey,
    replicateConfigured: replicateKey,
    tested: false,
    capabilities: {
      chat: chatCapability,
      chart: geminiKey
        ? { mode: "live", provider: `Google Gemini (${geminiTextModel})` }
        : groqKey
          ? { mode: "live", provider: `Groq (${groqModel})` }
          : { mode: "demo", provider: "Local NL & CSV/Excel Parser" },
      image: openaiKey
        ? { mode: "live", provider: `OpenAI (${process.env.OPENAI_IMAGE_MODEL?.trim() || "gpt-image-2.6-flare"})` }
        : geminiKey
          ? { mode: "live", provider: `Google Gemini (${geminiImageModel})` }
          : hfKey
            ? { mode: "live", provider: `Hugging Face (${hfImageModel})` }
            : { mode: "demo", provider: "Configuration required (add OPENAI_API_KEY, GEMINI_API_KEY, FAL_KEY, or HF_API_TOKEN)" },
      edit: geminiKey
        ? { mode: "live", provider: `Google Gemini (${geminiImageModel}) + Canvas Studio` }
        : { mode: "demo", provider: "Client-side Canvas AI Filter Studio" },
      video: falKey
        ? { mode: "live", provider: `Fal.ai (${process.env.FAL_VIDEO_MODEL || "luma-dream-machine"})` }
        : replicateKey
          ? { mode: "live", provider: `Replicate (${process.env.REPLICATE_VIDEO_MODEL || "luma/ray"})` }
          : { mode: "live", provider: "Orbyntra Motion Studio (WebM Export)" },
      document: geminiDocKey
        ? { mode: "live", provider: `Google Gemini (${geminiTextModel}) + PDF/PPTX/DOCX Studio` }
        : { mode: "live", provider: "Orbyntra PDF · PPTX · DOCX Studio" },
      embedding: openaiKey
        ? { mode: "live", provider: "OpenAI (text-embedding-3-small)" }
        : geminiKey
          ? { mode: "live", provider: "Google Gemini (text-embedding-004)" }
          : { mode: "demo", provider: "Local TF-IDF / Keyword Search" },
    },
  };
}

async function testGeminiText(): Promise<ProviderTestResult> {
  const testedAt = new Date().toISOString();
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.5-flash-lite";
  if (!apiKey) {
    return {
      id: "gemini-text",
      name: "Google Gemini (Text & Multimodal)",
      capabilities: ["Chat", "Charts", "PDF Analysis", "Documents"],
      configured: false,
      status: "configuration_required",
      model,
      message: "GEMINI_API_KEY is not set.",
      setupInstructions:
        "Add GEMINI_API_KEY to .env.local (local) or Vercel Project Settings -> Environment Variables. Get a key at https://aistudio.google.com/apikey",
      testedAt,
    };
  }

  const start = Date.now();
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(7000),
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: "Reply with OK" }] }],
          generationConfig: { maxOutputTokens: 8, temperature: 0 },
        }),
      }
    );
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      const detail = errJson?.error?.message || res.statusText;
      return {
        id: "gemini-text",
        name: "Google Gemini (Text & Multimodal)",
        capabilities: ["Chat", "Charts", "PDF Analysis", "Documents"],
        configured: true,
        status: "request_failed",
        model,
        message: `HTTP ${res.status}: ${detail.slice(0, 140)}`,
        latencyMs,
        testedAt,
      };
    }
    return {
      id: "gemini-text",
      name: "Google Gemini (Text & Multimodal)",
      capabilities: ["Chat", "Charts", "PDF Analysis", "Documents"],
      configured: true,
      status: "connected",
      model,
      message: `Verified (${latencyMs}ms)`,
      latencyMs,
      testedAt,
    };
  } catch (err) {
    return {
      id: "gemini-text",
      name: "Google Gemini (Text & Multimodal)",
      capabilities: ["Chat", "Charts", "PDF Analysis", "Documents"],
      configured: true,
      status: "disconnected",
      model,
      message: err instanceof Error ? err.message : "Network error",
      testedAt,
    };
  }
}

async function testGeminiImage(): Promise<ProviderTestResult> {
  const testedAt = new Date().toISOString();
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-2.5-flash-image";
  if (!apiKey) {
    return {
      id: "gemini-image",
      name: "Google Gemini (Image Gen & Edit)",
      capabilities: ["Image Generation", "Image Editing"],
      configured: false,
      status: "configuration_required",
      model,
      message: "GEMINI_API_KEY is not set.",
      setupInstructions:
        "Add GEMINI_API_KEY to .env.local or Vercel Environment Variables to enable Gemini image generation and editing.",
      testedAt,
    };
  }

  const start = Date.now();
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(7000),
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: "Generate an image of a small blue dot" }] }],
          generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
        }),
      }
    );
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      const detail = errJson?.error?.message || res.statusText;
      return {
        id: "gemini-image",
        name: "Google Gemini (Image Gen & Edit)",
        capabilities: ["Image Generation", "Image Editing"],
        configured: true,
        status: "request_failed",
        model,
        message: `HTTP ${res.status}: ${detail.slice(0, 140)}`,
        latencyMs,
        testedAt,
      };
    }
    return {
      id: "gemini-image",
      name: "Google Gemini (Image Gen & Edit)",
      capabilities: ["Image Generation", "Image Editing"],
      configured: true,
      status: "connected",
      model,
      message: `Verified (${latencyMs}ms)`,
      latencyMs,
      testedAt,
    };
  } catch (err) {
    return {
      id: "gemini-image",
      name: "Google Gemini (Image Gen & Edit)",
      capabilities: ["Image Generation", "Image Editing"],
      configured: true,
      status: "disconnected",
      model,
      message: err instanceof Error ? err.message : "Network error",
      testedAt,
    };
  }
}

async function testOpenAiCompatibleProvider(opts: {
  id: string;
  name: string;
  envVar: string;
  apiKey?: string;
  url: string;
  model: string;
  capabilities: string[];
  setupUrl: string;
}): Promise<ProviderTestResult> {
  const testedAt = new Date().toISOString();
  const trimmedKey = opts.apiKey?.trim();
  if (!trimmedKey || /^sk-your_/i.test(trimmedKey)) {
    return {
      id: opts.id,
      name: opts.name,
      capabilities: opts.capabilities,
      configured: false,
      status: "configuration_required",
      model: opts.model,
      message: `${opts.envVar} is not set.`,
      setupInstructions: `Add ${opts.envVar} to .env.local or Vercel Environment Variables. Get a key at ${opts.setupUrl}`,
      testedAt,
    };
  }

  const start = Date.now();
  try {
    const res = await fetch(opts.url, {
      method: "POST",
      signal: AbortSignal.timeout(7000),
      headers: {
        Authorization: `Bearer ${trimmedKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: opts.model,
        messages: [{ role: "user", content: "Reply OK" }],
        max_tokens: 5,
      }),
    });
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      const detail = errJson?.error?.message || res.statusText;
      return {
        id: opts.id,
        name: opts.name,
        capabilities: opts.capabilities,
        configured: true,
        status: "request_failed",
        model: opts.model,
        message: `HTTP ${res.status}: ${detail.slice(0, 140)}`,
        latencyMs,
        testedAt,
      };
    }
    return {
      id: opts.id,
      name: opts.name,
      capabilities: opts.capabilities,
      configured: true,
      status: "connected",
      model: opts.model,
      message: `Verified (${latencyMs}ms)`,
      latencyMs,
      testedAt,
    };
  } catch (err) {
    return {
      id: opts.id,
      name: opts.name,
      capabilities: opts.capabilities,
      configured: true,
      status: "disconnected",
      model: opts.model,
      message: err instanceof Error ? err.message : "Network error",
      testedAt,
    };
  }
}

async function testHuggingFace(): Promise<ProviderTestResult> {
  const testedAt = new Date().toISOString();
  const token = process.env.HF_API_TOKEN?.trim();
  const model = process.env.HF_IMAGE_MODEL?.trim() || "black-forest-labs/FLUX.1-schnell";
  if (!token) {
    return {
      id: "huggingface",
      name: "Hugging Face Inference (Image)",
      capabilities: ["Image Generation"],
      configured: false,
      status: "configuration_required",
      model,
      message: "HF_API_TOKEN is not set.",
      setupInstructions:
        "Optional: Add HF_API_TOKEN to .env.local or Vercel Environment Variables. Get a token at https://huggingface.co/settings/tokens",
      testedAt,
    };
  }
  const start = Date.now();
  try {
    const res = await fetch("https://huggingface.co/api/whoami-v2", {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    });
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      return {
        id: "huggingface",
        name: "Hugging Face Inference (Image)",
        capabilities: ["Image Generation"],
        configured: true,
        status: "request_failed",
        model,
        message: `HTTP ${res.status}: Invalid or expired token`,
        latencyMs,
        testedAt,
      };
    }
    return {
      id: "huggingface",
      name: "Hugging Face Inference (Image)",
      capabilities: ["Image Generation"],
      configured: true,
      status: "connected",
      model,
      message: `Authenticated (${latencyMs}ms)`,
      latencyMs,
      testedAt,
    };
  } catch (err) {
    return {
      id: "huggingface",
      name: "Hugging Face Inference (Image)",
      capabilities: ["Image Generation"],
      configured: true,
      status: "disconnected",
      model,
      message: err instanceof Error ? err.message : "Network error",
      testedAt,
    };
  }
}

async function testVideoProvider(): Promise<ProviderTestResult> {
  const testedAt = new Date().toISOString();
  const falKey = process.env.FAL_KEY?.trim();
  const repKey = process.env.REPLICATE_API_TOKEN?.trim();

  if (falKey) {
    const model = process.env.FAL_VIDEO_MODEL?.trim() || "fal-ai/luma-dream-machine";
    return {
      id: "video-provider",
      name: "Fal.ai Video Generation",
      capabilities: ["Video Generation"],
      configured: true,
      status: "connected",
      model,
      message: "FAL_KEY configured (ready for video generation)",
      testedAt,
    };
  }

  if (repKey) {
    const model = process.env.REPLICATE_VIDEO_MODEL?.trim() || "luma/ray";
    const start = Date.now();
    try {
      const res = await fetch("https://api.replicate.com/v1/account", {
        headers: { Authorization: `Bearer ${repKey}` },
        signal: AbortSignal.timeout(5000),
      });
      const latencyMs = Date.now() - start;
      if (!res.ok) {
        return {
          id: "video-provider",
          name: "Replicate Video Generation",
          capabilities: ["Video Generation"],
          configured: true,
          status: "request_failed",
          model,
          message: `HTTP ${res.status}: Invalid REPLICATE_API_TOKEN`,
          latencyMs,
          testedAt,
        };
      }
      return {
        id: "video-provider",
        name: "Replicate Video Generation",
        capabilities: ["Video Generation"],
        configured: true,
        status: "connected",
        model,
        message: `Authenticated (${latencyMs}ms)`,
        latencyMs,
        testedAt,
      };
    } catch (err) {
      return {
        id: "video-provider",
        name: "Replicate Video Generation",
        capabilities: ["Video Generation"],
        configured: true,
        status: "disconnected",
        model,
        message: err instanceof Error ? err.message : "Network error",
        testedAt,
      };
    }
  }

  return {
    id: "video-provider",
    name: "Cloud Video Provider (Fal.ai / Replicate)",
    capabilities: ["Video Generation"],
    configured: false,
    status: "configuration_required",
    model: "Orbyntra Motion Studio (Built-in WebM)",
    message: "No cloud video API key set; using built-in Motion + WebM Studio.",
    setupInstructions:
      "Optional: Add FAL_KEY (https://fal.ai/dashboard/keys) or REPLICATE_API_TOKEN (https://replicate.com/account/api-tokens) for cloud text-to-video.",
    testedAt,
  };
}

function pickCapabilityStatus(
  providers: ProviderTestResult[],
  ids: string[],
  fallbackState: ProviderConnectionState
): ProviderConnectionState {
  const matches = providers.filter((p) => ids.includes(p.id));
  if (matches.some((p) => p.status === "connected")) return "connected";
  if (matches.some((p) => p.status === "request_failed")) return "request_failed";
  if (matches.some((p) => p.status === "disconnected")) return "disconnected";
  return fallbackState;
}

async function testAnthropic(): Promise<ProviderTestResult> {
  const testedAt = new Date().toISOString();
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  const model = process.env.ANTHROPIC_MODEL?.trim() || "claude-3-5-sonnet-latest";
  if (!apiKey) {
    return {
      id: "anthropic",
      name: "Anthropic Claude",
      capabilities: ["Chat", "Research", "Documents"],
      configured: false,
      status: "configuration_required",
      model,
      message: "ANTHROPIC_API_KEY is not set.",
      setupInstructions:
        "Add ANTHROPIC_API_KEY to .env.local or Vercel Environment Variables. Get a key at https://console.anthropic.com/",
      testedAt,
    };
  }
  const start = Date.now();
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: AbortSignal.timeout(7000),
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: 8,
        messages: [{ role: "user", content: "Reply with OK" }],
      }),
    });
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      const detail = errJson?.error?.message || res.statusText;
      return {
        id: "anthropic",
        name: "Anthropic Claude",
        capabilities: ["Chat", "Research", "Documents"],
        configured: true,
        status: "request_failed",
        model,
        message: `HTTP ${res.status}: ${String(detail).slice(0, 140)}`,
        latencyMs,
        testedAt,
      };
    }
    return {
      id: "anthropic",
      name: "Anthropic Claude",
      capabilities: ["Chat", "Research", "Documents"],
      configured: true,
      status: "connected",
      model,
      message: `Verified (${latencyMs}ms)`,
      latencyMs,
      testedAt,
    };
  } catch (err) {
    return {
      id: "anthropic",
      name: "Anthropic Claude",
      capabilities: ["Chat", "Research", "Documents"],
      configured: true,
      status: "disconnected",
      model,
      message: err instanceof Error ? err.message : "Network error",
      testedAt,
    };
  }
}

export async function runProviderConnectivityTests(): Promise<ProviderStatus> {
  const base = getConfiguredProviderSummary();
  const results = await Promise.all([
    testGeminiText(),
    testGeminiImage(),
    testAnthropic(),
    testOpenAiCompatibleProvider({
      id: "groq",
      name: "Groq",
      envVar: "GROQ_API_KEY",
      apiKey: process.env.GROQ_API_KEY,
      url: "https://api.groq.com/openai/v1/chat/completions",
      model: base.groqModel,
      capabilities: ["Chat", "Charts"],
      setupUrl: "https://console.groq.com/keys",
    }).catch(async () =>
      // Fallback: GET /models for Groq
      ({
        id: "groq",
        name: "Groq",
        capabilities: ["Chat", "Charts"],
        configured: Boolean(process.env.GROQ_API_KEY?.trim()),
        status: (process.env.GROQ_API_KEY?.trim()
          ? "disconnected"
          : "configuration_required") as ProviderConnectionState,
        model: base.groqModel,
        message: process.env.GROQ_API_KEY?.trim() ? "Unreachable" : "GROQ_API_KEY is not set.",
        testedAt: new Date().toISOString(),
      })
    ),
    testOpenAiCompatibleProvider({
      id: "openai",
      name: "OpenAI",
      envVar: "OPENAI_API_KEY",
      apiKey: process.env.OPENAI_API_KEY,
      url: "https://api.openai.com/v1/chat/completions",
      model: base.openaiModel,
      capabilities: ["Chat", "Image Generation"],
      setupUrl: "https://platform.openai.com/api-keys",
    }),
    testHuggingFace(),
    testVideoProvider(),
  ]);

  const chatStatus = pickCapabilityStatus(
    results,
    ["gemini-text", "anthropic", "groq", "openai"],
    "configuration_required"
  );
  const imageStatus = pickCapabilityStatus(
    results,
    ["openai", "gemini-image", "huggingface"],
    "configuration_required"
  );
  const videoStatus = pickCapabilityStatus(results, ["video-provider"], "configuration_required");

  return {
    ...base,
    tested: true,
    providers: results,
    capabilities: {
      chat: { ...base.capabilities.chat, status: chatStatus },
      chart: { ...base.capabilities.chart, status: chatStatus },
      image: { ...base.capabilities.image, status: imageStatus },
      edit: {
        ...base.capabilities.edit,
        status: pickCapabilityStatus(results, ["gemini-image"], "connected"),
      },
      video: { ...base.capabilities.video, status: videoStatus },
      document: {
        ...(base.capabilities.document ?? { mode: "live", provider: "Document Studio" }),
        status: chatStatus === "connected" ? "connected" : "configuration_required",
      },
    },
  };
}
