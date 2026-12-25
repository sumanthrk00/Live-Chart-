import type { ProviderStatus } from "@/shared/types/chartbot";

export function getProviderStatus(): ProviderStatus {
  const geminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const geminiDocKey = Boolean(
    process.env.GEMINI_DOCUMENT_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim()
  );
  const groqKey = Boolean(process.env.GROQ_API_KEY?.trim());
  const openrouterKey = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  const openaiKey = Boolean(process.env.OPENAI_API_KEY?.trim());
  const hfKey = Boolean(process.env.HF_API_TOKEN?.trim());
  const falKey = Boolean(process.env.FAL_KEY?.trim());
  const replicateKey = Boolean(process.env.REPLICATE_API_TOKEN?.trim());

  const geminiTextModel = process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.5-flash-lite";
  const geminiImageModel =
    process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-2.5-flash-image";
  const groqModel = process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile";
  const openrouterModel =
    process.env.OPENROUTER_MODEL?.trim() || "meta-llama/llama-3.3-70b-instruct:free";
  const openaiModel = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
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
          : { mode: "demo" as const, provider: "Local Assistant (add any LLM key for full AI)" };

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
    hfConfigured: hfKey,
    hfImageModel,
    falConfigured: falKey,
    replicateConfigured: replicateKey,
    capabilities: {
      chat: chatCapability,
      chart: geminiKey
        ? { mode: "live", provider: `Google Gemini (${geminiTextModel})` }
        : groqKey
          ? { mode: "live", provider: `Groq (${groqModel})` }
          : { mode: "demo", provider: "Local NL & CSV/Excel Parser" },
      image: geminiKey
        ? { mode: "live", provider: `Google Gemini (${geminiImageModel}) + Pollinations AI` }
        : hfKey
          ? { mode: "live", provider: `Hugging Face (${hfImageModel})` }
          : { mode: "live", provider: "Pollinations AI (Free Live)" },
      edit: geminiKey
        ? { mode: "live", provider: `Google Gemini (${geminiImageModel}) + Canvas Studio` }
        : { mode: "demo", provider: "Client-side Canvas AI Filter Studio" },
      video: falKey
        ? { mode: "live", provider: `Fal.ai (${process.env.FAL_VIDEO_MODEL || "luma-dream-machine"})` }
        : replicateKey
          ? { mode: "live", provider: `Replicate (${process.env.REPLICATE_VIDEO_MODEL || "luma/ray"})` }
          : { mode: "live", provider: "Cinematic AI Keyframe + WebM Studio" },
      document: geminiDocKey
        ? { mode: "live", provider: `Google Gemini (${geminiTextModel}) + PDF/PPTX/DOCX Studio` }
        : { mode: "live", provider: "Orbyntra PDF · PPTX · DOCX Studio" },
    },
  };
}
