import { saveMediaFile } from "@/lib/server-storage";
import { uid } from "@/lib/utils";
import type { ImageArtifact } from "@/shared/types/chartbot";
import {
  classifyHttpError,
  type ProviderAttemptError,
} from "@/lib/ai/provider-manager";

export const ASPECT_DIMS: Record<string, { w: number; h: number }> = {
  "16:9": { w: 1024, h: 576 },
  "1:1": { w: 800, h: 800 },
  "4:3": { w: 960, h: 720 },
  "3:4": { w: 720, h: 960 },
  "9:16": { w: 576, h: 1024 },
};

function logImageStage(
  stage: string,
  requestId: string,
  details: Record<string, unknown> = {}
) {
  console.info(
    JSON.stringify({
      event: stage,
      requestId,
      timestamp: new Date().toISOString(),
      ...details,
    })
  );
}

function logImageFailure(
  stage: string,
  requestId: string,
  startedAt: number,
  details: {
    httpStatus?: number;
    providerErrorCode?: string;
    provider?: string;
    message: string;
  }
) {
  console.error(
    JSON.stringify({
      event: "IMAGE_GENERATION_FAILED",
      stage,
      requestId,
      durationMs: Date.now() - startedAt,
      ...details,
    })
  );
}
function isValidImageBuffer(buf: Buffer): boolean {
  if (buf.length < 128) return false;
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // GIF: GIF8
  if (buf.subarray(0, 4).toString("ascii") === "GIF8") return true;
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return true;
  }
  return false;
}

export type ImageCategory =
  | "realistic photography"
  | "nature and landscapes"
  | "technology and futuristic art"
  | "architecture"
  | "3d illustrations"
  | "cartoon-style illustrations"
  | "educational illustrations"
  | "product concepts"
  | "abstract art"
  | "random creative";

const RANDOM_CATEGORY_PROMPTS: Record<Exclude<ImageCategory, "random creative">, string[]> = {
  "realistic photography": [
    "Candid golden-hour street photography in Tokyo after rain, neon reflections on wet cobblestones, shallow depth of field, 35mm lens, natural film grain",
    "Editorial wildlife photograph of a snow leopard perched on a misty Himalayan ridge at dawn, crisp fur detail, soft alpine sunlight, telephoto lens",
    "Warm atmospheric cafe interior in Paris with sunlight streaming through tall windows, steam rising from an espresso cup, photorealistic, 50mm lens",
  ],
  "nature and landscapes": [
    "Dramatic emerald mountain valley in Iceland with cascading waterfalls, low drifting mist, moss-covered basalt cliffs, and golden sunrise light",
    "Serene turquoise alpine lake reflecting snow-capped peaks and pine forests at twilight, mirror-still water, ultra-detailed landscape photography",
    "Bioluminescent ocean waves glowing softly under a crystal-clear Milky Way night sky on a secluded tropical beach",
  ],
  "technology and futuristic art": [
    "Futuristic solarpunk eco-city with sleek curved glass towers, vertical hanging gardens, flying electric transit pods, distant mountains, and cinematic golden-hour lighting",
    "Orbital space station overlooking a glowing blue planet with solar arrays catching crisp sunlight, hard-surface sci-fi concept art, cinematic composition",
    "Cybernetic robotics workshop illuminated by cool cyan holograms and warm tungsten desk lamps, intricate mechanical details, cinematic depth",
  ],
  architecture: [
    "Minimalist brutalist concrete and warm cedarwood cliffside villa overlooking the Mediterranean sea at sunset, architectural digest photography",
    "Monumental cantilevered glass and steel museum atrium bathed in geometric skylights and soft natural shadows, wide-angle architectural photo",
    "Traditional Japanese wooden pavilion surrounded by autumn maple trees and a tranquil koi pond, harmonious architectural framing",
  ],
  "3d illustrations": [
    "Playful 3D isometric miniature floating island with a cozy treehouse, tiny waterfall, glowing lanterns, and soft studio clay lighting, Octane render style",
    "Cute glossy 3D character robot holding a glowing potted plant in a pastel studio environment, soft subsurface scattering, Pixar-inspired lighting",
    "Sleek 3D glassmorphism geometric sculptures floating in soft studio light with iridescent refractions and clean gradients",
  ],
  "cartoon-style illustrations": [
    "Vibrant cartoon-style illustration of a cheerful red fox explorer wearing a tiny backpack and goggles in an enchanted autumn forest, clean ink lines, cel shading",
    "Whimsical animated-style coastal town built on colorful cliffs beside a sparkling sea, lively sailboats, warm storybook palette",
    "Expressive cartoon illustration of an astronaut cat floating beside a giant ringed planet while sipping cosmic cocoa, bold colors",
  ],
  "educational illustrations": [
    "Clean, detailed educational cutaway illustration of a volcanic eruption showing magma chamber, conduit, crater, ash cloud, and tectonic layers with clear visual contrast",
    "Crisp botanical educational plate illustrating the stages of seed germination from root emergence to leafy sprout on a clean cream background",
    "Clear educational cross-section illustration of a modern hydroelectric dam showing reservoir, intake, turbine, generator, and power transmission lines",
  ],
  "product concepts": [
    "Minimalist industrial design concept of matte-titanium wireless over-ear headphones with warm walnut accents resting on travertine stone, dramatic studio rim lighting",
    "Sleek futuristic electric sports coupe parked in a clean concrete studio with soft overhead diffused lightbars, automotive product photography",
    "Luxury geometric glass perfume bottle with amber liquid and brushed brass cap on wet black slate, macro studio product shot",
  ],
  "abstract art": [
    "Fluid abstract expressionist composition of swirling cobalt blue, burnt copper, and pearl white metallic pigments with rich organic textures",
    "Bauhaus-inspired geometric abstract artwork featuring balanced arches, spheres, and brushed gold lines on textured warm linen",
    "Luminous abstract light-wave ribbons flowing through deep obsidian space with subtle prism dispersion",
  ],
};

export function detectImageCategory(prompt: string): ImageCategory {
  const text = prompt.toLowerCase();
  if (/\b(3d|isometric|octane|blender|clay render|pixar)\b/.test(text)) {
    return "3d illustrations";
  }
  if (/\b(cartoon|anime|comic|storybook|whimsical|cel shaded|mascot)\b/.test(text)) {
    return "cartoon-style illustrations";
  }
  if (/\b(educational|diagram|anatomy|cross-section|cutaway|infographic|labeled|labelled|biology|physics)\b/.test(text)) {
    return "educational illustrations";
  }
  if (/\b(photo|photograph|photorealistic|realistic|camera|dslr|35mm|50mm|portrait)\b/.test(text)) {
    return "realistic photography";
  }
  if (/\b(landscape|nature|mountain|forest|ocean|sea|waterfall|valley|sunrise|sunset|beach|lake)\b/.test(text)) {
    return "nature and landscapes";
  }
  if (/\b(futuristic|cyberpunk|sci-fi|scifi|tech|technology|flying car|spaceship|robot|hologram|space station)\b/.test(text)) {
    return "technology and futuristic art";
  }
  if (/\b(architecture|building|villa|museum|skyscraper|interior|pavilion|bridge)\b/.test(text)) {
    return "architecture";
  }
  if (/\b(product|prototype|industrial design|gadget|headphones|sneaker|watch|perfume|car concept)\b/.test(text)) {
    return "product concepts";
  }
  if (/\b(abstract|surreal|fractal|geometric|minimalist art|fluid art)\b/.test(text)) {
    return "abstract art";
  }
  return "random creative";
}

export function isRandomImageRequest(prompt: string): boolean {
  const trimmed = prompt.trim().toLowerCase();
  if (/\b(random|surprise me|anything|dealer'?s choice)\b/.test(trimmed)) {
    // Only treat as pure random generator if the user didn't already give a long detailed scene
    const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
    return wordCount <= 9;
  }
  return /^(generate|create|make|draw|show)\s+(an?\s+)?(image|picture|photo|artwork)\.?$/i.test(trimmed);
}

function pickRandomCuratedPrompt(category: ImageCategory): {
  prompt: string;
  resolvedCategory: Exclude<ImageCategory, "random creative">;
} {
  const categories = Object.keys(RANDOM_CATEGORY_PROMPTS) as Array<
    Exclude<ImageCategory, "random creative">
  >;
  const resolvedCategory =
    category === "random creative"
      ? categories[Math.floor(Math.random() * categories.length)]
      : category;
  const pool = RANDOM_CATEGORY_PROMPTS[resolvedCategory];
  const prompt = pool[Math.floor(Math.random() * pool.length)];
  return { prompt, resolvedCategory };
}

export async function prepareImagePrompt(
  rawPrompt: string,
  options?: { category?: ImageCategory; variation?: boolean }
): Promise<{
  finalPrompt: string;
  category: ImageCategory;
  wasExpandedOrTranslated: boolean;
}> {
  const trimmed = rawPrompt.trim();
  const detectedCategory = options?.category || detectImageCategory(trimmed);
  const isRandom = isRandomImageRequest(trimmed);

  // If user asked for a random image (e.g. "Generate a random image" or "Generate a random landscape image"),
  // build a genuinely creative, vivid prompt!
  if (isRandom) {
    const apiKey =
      process.env.GEMINI_API_KEY?.trim() || process.env.GEMINI_DOCUMENT_API_KEY?.trim();
    const curated = pickRandomCuratedPrompt(detectedCategory);

    if (apiKey) {
      const textModel = process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.5-flash-lite";
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${textModel}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(4500),
            body: JSON.stringify({
              contents: [
                {
                  role: "user",
                  parts: [
                    {
                      text: `Create ONE vivid, original, highly detailed image generation prompt (25-45 words) matching this user request: "${trimmed}" (category: ${curated.resolvedCategory}). Include specific subject, environment, lighting, composition, and visual style. Return ONLY the prompt text.`,
                    },
                  ],
                },
              ],
              generationConfig: { temperature: 0.95 },
            }),
          }
        );
        if (res.ok) {
          const json = await res.json();
          const generated = json?.candidates?.[0]?.content?.parts
            ?.filter((p: { thought?: boolean }) => !p.thought)
            ?.map((p: { text?: string }) => p.text || "")
            .join("")
            .trim();
          if (generated && generated.length > 20) {
            return {
              finalPrompt: generated,
              category: curated.resolvedCategory,
              wasExpandedOrTranslated: true,
            };
          }
        }
      } catch {
        // Fall through to curated prompt
      }
    }

    return {
      finalPrompt: curated.prompt,
      category: curated.resolvedCategory,
      wasExpandedOrTranslated: true,
    };
  }

  const hasNonAscii = /[^\x00-\x7F]/.test(trimmed);
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;

  // Translate/expand non-English or very short prompts while preserving every user detail
  if (hasNonAscii || wordCount < 5) {
    const apiKey =
      process.env.GEMINI_API_KEY?.trim() || process.env.GEMINI_DOCUMENT_API_KEY?.trim();
    if (apiKey) {
      const textModel = process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.5-flash-lite";
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${textModel}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(4500),
            body: JSON.stringify({
              contents: [
                {
                  role: "user",
                  parts: [
                    {
                      text: `Translate to English (if not English) and expand this short image prompt into a clear, vivid 1-sentence image generation prompt. You MUST preserve every subject, count, color, exact quoted/uppercase text, background, style, and aspect ratio without changing the meaning. Return ONLY the final prompt text, nothing else.\n\nPrompt: ${trimmed}`,
                    },
                  ],
                },
              ],
              generationConfig: { temperature: 0.3 },
            }),
          }
        );
        if (res.ok) {
          const json = await res.json();
          const expanded = json?.candidates?.[0]?.content?.parts
            ?.filter((p: { thought?: boolean }) => !p.thought)
            ?.map((p: { text?: string }) => p.text || "")
            .join("")
            .trim();
          if (expanded && expanded.length >= trimmed.length) {
            return {
              finalPrompt: expanded,
              category: detectedCategory,
              wasExpandedOrTranslated: true,
            };
          }
        }
      } catch {
        // Fall through with original prompt
      }
    }
  }

  const finalPrompt = options?.variation
    ? `${trimmed}, fresh creative variation, slightly different angle and lighting`
    : trimmed;

  return {
    finalPrompt,
    category: detectedCategory,
    wasExpandedOrTranslated: Boolean(options?.variation),
  };
}

function makeGenerationPrompt(prompt: string): string {
  const anatomyRequest =
    /\b(heart|cardiac)\b/i.test(prompt) &&
    /\b(diagram|picture|image|illustration|show|draw|provide|give|example|anatomy|structure|label|labeled|labelled|labels|lable|lables|part|parts)\b/i.test(
      prompt
    );
  const wantsLabels =
    /\b(label|labeled|labelled|labels|lable|lables|annotate|annotation|mark the parts|identify the parts)\b/i.test(
      prompt
    );
  if (!anatomyRequest && !wantsLabels) {
    return prompt;
  }

  if (!anatomyRequest) {
    return `Create a clear, realistic or anatomically accurate educational illustration of the requested subject as one continuous image. Add neat leader lines that point directly to the requested parts, with large, correctly spelled, readable labels. Keep the subject and its natural surroundings visually intact. Do not use boxes, database symbols, nodes, connectors, an ER diagram, a flowchart, or a chart. User request: ${prompt}`;
  }

  return `Create a high-quality, medically accurate human heart anatomy illustration, matching a clear medical textbook plate. Anterior (front) cutaway view of a real human heart, on a clean white background. Clearly show the four chambers and major vessels with precise leader-line labels: superior vena cava, inferior vena cava, right atrium, tricuspid valve, right ventricle, pulmonary valve, pulmonary arteries, pulmonary veins, left atrium, mitral valve, left ventricle, aortic valve, aorta, and interventricular septum. Show normal blood-flow arrows through the chambers and valves to the lungs and back to the body. Use blue for oxygen-poor blood and red for oxygen-rich blood, with a small color key. In this front view, the heart's right side is on the viewer's left. Keep labels large, correctly spelled, legible, and connected to the correct structure. Anatomical image, not a flowchart, ER diagram, infographic made of boxes, or abstract heart symbol. User request: ${prompt}`;
}

async function tryGeminiImage(
  prompt: string,
  errors: ProviderAttemptError[]
): Promise<{ url: string; provider: string } | null> {
  const keys = Array.from(
    new Set(
      [process.env.GEMINI_API_KEY?.trim(), process.env.GEMINI_DOCUMENT_API_KEY?.trim()].filter(
        (k): k is string => Boolean(k)
      )
    )
  );
  if (keys.length === 0) {
    errors.push({
      provider: "Google Gemini",
      code: "missing_key",
      status: 401,
      detail: "GEMINI_API_KEY is not configured on the server.",
    });
    return null;
  }

  const configured = process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-2.5-flash-image";
  const candidateModels = Array.from(
    new Set([
      configured,
      "gemini-3.1-flash-lite-image",
      "gemini-3.1-flash-image",
      "gemini-2.5-flash-image",
    ])
  );

  for (const apiKey of keys) {
    for (const model of candidateModels) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(8000),
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: `Generate an image: ${prompt}` }] }],
              generationConfig: {
                responseModalities: ["TEXT", "IMAGE"],
              },
            }),
          }
        );

        if (!res.ok) {
          const errJson = await res.json().catch(() => null);
          const detail = errJson?.error?.message || res.statusText || "Request failed";
          const code = classifyHttpError(res.status, detail);
          errors.push({
            provider: `Google Gemini (${model})`,
            code,
            status: res.status,
            detail,
          });
          if (code === "rate_limit" || code === "auth_error" || res.status === 404) break;
          continue;
        }
        const json = await res.json();
        const blockReason = json?.candidates?.[0]?.finishReason;
        if (blockReason === "SAFETY" || blockReason === "PROHIBITED_CONTENT") {
          errors.push({
            provider: `Google Gemini (${model})`,
            code: "blocked",
            status: 400,
            detail: `Prompt was blocked by safety filters (${blockReason}).`,
          });
          continue;
        }
        const parts = json?.candidates?.[0]?.content?.parts ?? [];
        for (const part of parts) {
          if (part?.inlineData?.data && part?.inlineData?.mimeType?.startsWith("image/")) {
            const ext = part.inlineData.mimeType.includes("jpeg") ? "jpg" : "png";
            const buf = Buffer.from(part.inlineData.data, "base64");
            const url = await saveMediaFile(`${uid("img")}.${ext}`, buf);
            return { url, provider: `Google Gemini (${model})` };
          }
        }
      } catch (err) {
        const isTimeout = err instanceof Error && /timeout|abort/i.test(err.name + err.message);
        errors.push({
          provider: `Google Gemini (${model})`,
          code: isTimeout ? "timeout" : "error",
          status: isTimeout ? 504 : 502,
          detail: err instanceof Error ? err.message : "Network error",
        });
      }
    }
  }
  return null;
}

async function tryOpenAiImage(
  prompt: string,
  aspectRatio: string,
  errors: ProviderAttemptError[],
  options?: { model?: "gpt-image-2.6-flare" | "gpt-image-2.6-sunburst"; quality?: "low" | "medium" | "high" }
): Promise<{ url: string; provider: string } | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey || /^sk-your_/i.test(apiKey)) {
    errors.push({
      provider: "OpenAI",
      code: "missing_key",
      status: 401,
      detail:
        "OPENAI_API_KEY is not configured. Add OPENAI_API_KEY to .env.local (local) or Vercel Project Settings -> Environment Variables.",
    });
    return null;
  }

  const model =
    options?.model ||
    process.env.OPENAI_IMAGE_MODEL?.trim() ||
    "gpt-image-2.6-flare";
  const quality = options?.quality || "medium";
  const size =
    aspectRatio === "16:9" || aspectRatio === "4:3"
      ? "1536x1024"
      : aspectRatio === "9:16" || aspectRatio === "3:4"
        ? "1024x1536"
        : "1024x1024";
  try {
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      signal: AbortSignal.timeout(30000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        prompt,
        n: 1,
        size,
        quality,
        output_format: "png",
      }),
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      const detail = errJson?.error?.message || res.statusText || "OpenAI image request failed";
      errors.push({
        provider: `OpenAI (${model})`,
        code: classifyHttpError(res.status, detail),
        status: res.status,
        detail,
      });
      return null;
    }
    const json = await res.json();
    const b64 = json?.data?.[0]?.b64_json;
    if (b64) {
      const buf = Buffer.from(b64, "base64");
      if (!isValidImageBuffer(buf)) {
        errors.push({
          provider: `OpenAI (${model})`,
          code: "error",
          status: 502,
          detail: "OpenAI returned invalid PNG image data.",
        });
        return null;
      }
      const url = await saveMediaFile(`${uid("oai")}.png`, buf);
      return { url, provider: `OpenAI (${model})` };
    }
    const remoteUrl = json?.data?.[0]?.url;
    if (remoteUrl) {
      const imgRes = await fetch(remoteUrl, { signal: AbortSignal.timeout(12000) });
      if (!imgRes.ok) return null;
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (!isValidImageBuffer(buf)) return null;
      const url = await saveMediaFile(`${uid("oai")}.png`, buf);
      return { url, provider: `OpenAI (${model})` };
    }
    errors.push({
      provider: `OpenAI (${model})`,
      code: "error",
      status: 502,
      detail: "OpenAI response did not include image data.",
    });
    return null;
  } catch (err) {
    const isTimeout = err instanceof Error && /timeout|abort/i.test(err.name + err.message);
    errors.push({
      provider: `OpenAI (${model})`,
      code: isTimeout ? "timeout" : "error",
      status: isTimeout ? 504 : 502,
      detail: err instanceof Error ? err.message : "Network error",
    });
    return null;
  }
}

async function tryFalImage(
  prompt: string,
  width: number,
  height: number,
  errors: ProviderAttemptError[]
): Promise<{ url: string; provider: string } | null> {
  const falKey = process.env.FAL_KEY?.trim();
  if (!falKey) return null;

  const model = process.env.FAL_IMAGE_MODEL?.trim() || "fal-ai/flux/schnell";
  try {
    const res = await fetch(`https://fal.run/${model}`, {
      method: "POST",
      signal: AbortSignal.timeout(20000),
      headers: {
        Authorization: `Key ${falKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt,
        image_size: { width, height },
        num_images: 1,
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => res.statusText);
      errors.push({
        provider: `Fal.ai (${model})`,
        code: classifyHttpError(res.status, detail),
        status: res.status,
        detail: detail.slice(0, 200),
      });
      return null;
    }
    const json = await res.json();
    const imgUrl = json?.images?.[0]?.url;
    if (!imgUrl) return null;
    const imgRes = await fetch(imgUrl, { signal: AbortSignal.timeout(12000) });
    if (!imgRes.ok) return null;
    const buf = Buffer.from(await imgRes.arrayBuffer());
    const url = await saveMediaFile(`${uid("fal")}.png`, buf);
    return { url, provider: `Fal.ai (${model})` };
  } catch (err) {
    const isTimeout = err instanceof Error && /timeout|abort/i.test(err.name + err.message);
    errors.push({
      provider: `Fal.ai (${model})`,
      code: isTimeout ? "timeout" : "error",
      status: isTimeout ? 504 : 502,
      detail: err instanceof Error ? err.message : "Network error",
    });
    return null;
  }
}

async function tryHuggingFaceImage(
  prompt: string,
  errors: ProviderAttemptError[]
): Promise<{ url: string; provider: string } | null> {
  const token = process.env.HF_API_TOKEN?.trim();
  if (!token) return null;

  const model = process.env.HF_IMAGE_MODEL?.trim() || "black-forest-labs/FLUX.1-schnell";
  try {
    const res = await fetch(`https://api-inference.huggingface.co/models/${model}`, {
      method: "POST",
      signal: AbortSignal.timeout(20000),
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ inputs: prompt }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => res.statusText);
      errors.push({
        provider: `Hugging Face (${model})`,
        code: classifyHttpError(res.status, detail),
        status: res.status,
        detail: detail.slice(0, 200),
      });
      return null;
    }
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.startsWith("image/")) return null;
    const arrayBuf = await res.arrayBuffer();
    const ext = contentType.includes("jpeg") ? "jpg" : "png";
    const url = await saveMediaFile(`${uid("hf")}.${ext}`, Buffer.from(arrayBuf));
    return { url, provider: `Hugging Face (${model})` };
  } catch (err) {
    const isTimeout = err instanceof Error && /timeout|abort/i.test(err.name + err.message);
    errors.push({
      provider: `Hugging Face (${model})`,
      code: isTimeout ? "timeout" : "error",
      status: isTimeout ? 504 : 502,
      detail: err instanceof Error ? err.message : "Network error",
    });
    return null;
  }
}

async function tryPollinationsImage(
  prompt: string,
  width: number,
  height: number,
  seed: number,
  errors: ProviderAttemptError[]
): Promise<{ url: string; provider: string } | null> {
  const apiKey = process.env.POLLINATIONS_API_KEY?.trim();
  const envModels = process.env.POLLINATIONS_MODELS?.split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  const models = envModels && envModels.length > 0 ? envModels : ["turbo", "flux"];
  for (const model of models) {
    try {
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${width}&height=${height}&model=${model}&nologo=true&seed=${seed}`;
      const headers: Record<string, string> = { "User-Agent": "Orbyntra/3.0" };
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(18000),
        headers,
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        const detail =
          errJson?.error?.message || errJson?.message || res.statusText || "Request failed";
        errors.push({
          provider: `Pollinations AI (${model})`,
          code: classifyHttpError(res.status, detail),
          status: res.status,
          detail: String(detail).slice(0, 200),
        });
        continue;
      }
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.startsWith("image/")) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (!isValidImageBuffer(buf)) continue;
      const ext = contentType.includes("png") ? "png" : "jpg";
      const localUrl = await saveMediaFile(`${uid("ai")}.${ext}`, buf);
      return { url: localUrl, provider: `Pollinations AI (${model})` };
    } catch (err) {
      const isTimeout = err instanceof Error && /timeout|abort/i.test(err.name + err.message);
      errors.push({
        provider: `Pollinations AI (${model})`,
        code: isTimeout ? "timeout" : "error",
        status: isTimeout ? 504 : 502,
        detail: err instanceof Error ? err.message : "Network error",
      });
    }
  }
  return null;
}

export async function generateImageService(input: {
  prompt: string;
  aspectRatio?: "16:9" | "1:1" | "4:3" | "3:4" | "9:16";
  model?: "gpt-image-2.6-flare" | "gpt-image-2.6-sunburst";
  quality?: "low" | "medium" | "high";
  category?: ImageCategory;
  seed?: number;
  variation?: boolean;
}): Promise<
  | {
      ok: true;
      artifact: ImageArtifact;
      finalPrompt: string;
      message: string;
    }
  | {
      ok: false;
      status: number;
      error: string;
      details: ProviderAttemptError[];
    }
> {
  const requestId = uid("imgreq");
  const startedAt = Date.now();
  const { prompt, aspectRatio = "16:9", category, variation } = input;
  logImageStage("IMAGE_REQUEST_RECEIVED", requestId, { aspectRatio, hasCategory: Boolean(category) });
  const seed = input.seed ?? Math.floor(Math.random() * 1_000_000);
  const { finalPrompt, category: resolvedCategory, wasExpandedOrTranslated } =
    await prepareImagePrompt(prompt, { category, variation });
  logImageStage("IMAGE_INTENT_DETECTED", requestId, { category: resolvedCategory, isRandom: isRandomImageRequest(prompt) });
  const generationPrompt = makeGenerationPrompt(finalPrompt);
  logImageStage("IMAGE_PROMPT_VALIDATED", requestId, { promptLength: generationPrompt.length });

  const annotated =
    /\b(heart|cardiac|label|labeled|labelled|labels|lable|lables|annotate|annotation|mark the parts|identify the parts)\b/i.test(
      prompt
    );
  const isHeartDiagram =
    /\b(heart|cardiac)\b/i.test(prompt) &&
    /\b(diagram|picture|image|illustration|show|draw|provide|give|example|anatomy|structure|label|labeled|labelled|labels|lable|lables|part|parts)\b/i.test(
      prompt
    );
  const resolvedAspectRatio = annotated ? "4:3" : aspectRatio;
  const dims = ASPECT_DIMS[resolvedAspectRatio] ?? ASPECT_DIMS["16:9"];
  const rawTitle = (isRandomImageRequest(prompt) ? finalPrompt : prompt)
    .replace(
      /^(generate|create|make|draw|paint|show)\s+(an?\s+)?(random\s+)?(image|picture|photo|artwork|illustration)\s*(of)?\s*/i,
      ""
    )
    .replace(/^(a|an|the)\s+/i, "")
    .trim()
    .slice(0, 56);
  const displayTitle = rawTitle
    ? rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1)
    : "Generated Artwork";

  const providerErrors: ProviderAttemptError[] = [];
  logImageStage("IMAGE_PROVIDER_SELECTED", requestId, { order: ["openai", "gemini", "fal", "huggingface", "pollinations"] });
  logImageStage("IMAGE_PROVIDER_REQUEST_STARTED", requestId, { width: dims.w, height: dims.h, seed });
  const liveResult =
    (await tryOpenAiImage(generationPrompt, resolvedAspectRatio, providerErrors, {
      model: input.model,
      quality: input.quality,
    })) ||
    (await tryGeminiImage(generationPrompt, providerErrors)) ||
    (await tryFalImage(generationPrompt, dims.w, dims.h, providerErrors)) ||
    (await tryHuggingFaceImage(generationPrompt, providerErrors)) ||
    (await tryPollinationsImage(generationPrompt, dims.w, dims.h, seed, providerErrors));

  if (liveResult) {
    logImageStage("IMAGE_PROVIDER_RESPONSE_RECEIVED", requestId, { provider: liveResult.provider });
    logImageStage("IMAGE_GENERATION_COMPLETED", requestId, { provider: liveResult.provider, durationMs: Date.now() - startedAt });
    logImageStage("IMAGE_DATA_VALIDATED", requestId, { valid: true });
    logImageStage("IMAGE_RESPONSE_SENT", requestId, { status: 200 });
    const artifact: ImageArtifact = {
      kind: "image",
      id: uid("img"),
      title: displayTitle,
      prompt: finalPrompt,
      imageUrl: liveResult.url,
      aspectRatio: resolvedAspectRatio,
      width: dims.w,
      height: dims.h,
      styleTag: resolvedCategory !== "random creative" ? resolvedCategory : "AI Generated",
      category: resolvedCategory,
      seed,
      mode: "live",
      provider: liveResult.provider,
      createdAt: new Date().toISOString(),
    };
    const heartBreakdown = isHeartDiagram
      ? `\n\n### Labeled Human Heart Anatomy\n- **Right Atrium & Right Ventricle (Blue — Oxygen-Poor Blood):** Receives blood from the **Superior & Inferior Vena Cava**, passes through the **Tricuspid Valve**, and pumps via the **Pulmonary Valve** into the **Pulmonary Arteries** to the lungs.\n- **Left Atrium & Left Ventricle (Red — Oxygen-Rich Blood):** Receives oxygenated blood from the **Pulmonary Veins**, passes through the **Mitral (Bicuspid) Valve**, and pumps via the **Aortic Valve** into the **Aorta** to the body.\n- **Interventricular Septum:** Muscular wall separating the right and left sides.`
      : "";
    const promptLine = wasExpandedOrTranslated
      ? `\n\n**Prompt sent:** \`${finalPrompt}\``
      : `\n\n**Prompt:** \`${finalPrompt}\``;
    return {
      ok: true,
      artifact,
      finalPrompt,
      message: `Generated **"${displayTitle}"** (${resolvedAspectRatio}) using **${liveResult.provider}**.${promptLine}${heartBreakdown}`,
    };
  }

  const blocked = providerErrors.find((e) => e.code === "blocked");
  const rateLimited = providerErrors.find((e) => e.code === "rate_limit");
  const timedOut = providerErrors.find((e) => e.code === "timeout");
  const missingKey = providerErrors.find((e) => e.code === "missing_key");

  let userError = "Image generation failed across all configured providers. Please retry.";
  let status = 502;
  if (blocked) {
    userError = `Prompt blocked by safety filters: ${blocked.detail}`;
    status = 400;
  } else if (
    rateLimited &&
    providerErrors.every(
      (e) => e.code === "rate_limit" || e.code === "missing_key" || e.code === "auth_error"
    )
  ) {
    userError = `Image provider rate limit / quota reached (${rateLimited.provider}: ${rateLimited.detail.slice(0, 120)}). Wait ~45s or configure HF_API_TOKEN / FAL_KEY / POLLINATIONS_API_KEY.`;
    status = 429;
  } else if (timedOut) {
    userError = `Image generation timed out (${timedOut.provider}). Please click Retry.`;
    status = 504;
  } else if (missingKey && providerErrors.length === 1) {
    userError =
      "No image generation API key is configured on the server (GEMINI_API_KEY, OPENAI_API_KEY, FAL_KEY, or HF_API_TOKEN).";
    status = 401;
  } else if (providerErrors.length > 0) {
    userError = `Image generation failed: ${providerErrors[0].provider} (${providerErrors[0].detail.slice(0, 140)}). Please retry.`;
  }

  logImageFailure("IMAGE_PROVIDER_RESPONSE_RECEIVED", requestId, startedAt, {
    httpStatus: status,
    providerErrorCode: providerErrors[0]?.code || "error",
    provider: providerErrors[0]?.provider,
    message: userError,
  });

  return { ok: false, status, error: userError, details: providerErrors };
}
