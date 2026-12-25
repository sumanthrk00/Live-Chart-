import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateDemoImageDataUrl } from "@/features/image/utils/image-demo";
import { saveMediaFile } from "@/lib/server-storage";
import { uid } from "@/lib/utils";
import type { ImageArtifact } from "@/shared/types/chartbot";

const requestSchema = z.object({
  prompt: z.string().min(1),
  aspectRatio: z.enum(["16:9", "1:1", "4:3", "9:16"]).optional(),
});

const ASPECT_DIMS: Record<string, { w: number; h: number }> = {
  "16:9": { w: 1024, h: 576 },
  "1:1": { w: 800, h: 800 },
  "4:3": { w: 960, h: 720 },
  "9:16": { w: 576, h: 1024 },
};

function makeGenerationPrompt(prompt: string): string {
  const anatomyRequest = /\b(heart|cardiac)\b/i.test(prompt) &&
    /\b(diagram|picture|image|illustration|show|draw|provide|give|example|anatomy|structure|label|labeled|labelled|labels|lable|lables|part|parts)\b/i.test(prompt);
  const wantsLabels = /\b(label|labeled|labelled|labels|lable|lables|annotate|annotation|mark the parts|identify the parts)\b/i.test(prompt);
  const avoidBlur = !/\b(blur|blurry|soft focus|motion blur)\b/i.test(prompt);
  const quality = avoidBlur ? "Sharp focus, crisp fine detail, clean edges, high resolution, no blur or haze. " : "";
  if (!anatomyRequest && !wantsLabels) return `${quality}${prompt}`;

  if (!anatomyRequest) {
    return `${quality}Create a clear, realistic or anatomically accurate educational illustration of the requested subject as one continuous image. Add neat leader lines that point directly to the requested parts, with large, correctly spelled, readable labels. Keep the subject and its natural surroundings visually intact. Do not use boxes, database symbols, nodes, connectors, an ER diagram, a flowchart, or a chart. User request: ${prompt}`;
  }

  return `${quality}Create a high-quality, medically accurate human heart anatomy illustration, matching a clear medical textbook plate. Anterior (front) cutaway view of a real human heart, on a clean white background. Clearly show the four chambers and major vessels with precise leader-line labels: superior vena cava, inferior vena cava, right atrium, tricuspid valve, right ventricle, pulmonary valve, pulmonary arteries, pulmonary veins, left atrium, mitral valve, left ventricle, aortic valve, aorta, and interventricular septum. Show normal blood-flow arrows through the chambers and valves to the lungs and back to the body. Use blue for oxygen-poor blood and red for oxygen-rich blood, with a small color key. In this front view, the heart's right side is on the viewer's left. Keep labels large, correctly spelled, legible, and connected to the correct structure. Anatomical image, not a flowchart, ER diagram, infographic made of boxes, or abstract heart symbol. User request: ${prompt}`;
}

async function tryGeminiImage(prompt: string): Promise<{ url: string; provider: string } | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const configured = process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-2.5-flash-image";
  const candidateModels = Array.from(
    new Set([configured, "gemini-2.5-flash-image", "gemini-2.0-flash-exp-image-generation"])
  );

  for (const model of candidateModels) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: `Generate an image: ${prompt}` }] }],
            generationConfig: {
              responseModalities: ["TEXT", "IMAGE"],
            },
          }),
        }
      );

      if (!res.ok) continue;
      const json = await res.json();
      const parts = json?.candidates?.[0]?.content?.parts ?? [];
      for (const part of parts) {
        if (part?.inlineData?.data && part?.inlineData?.mimeType?.startsWith("image/")) {
          const ext = part.inlineData.mimeType.includes("jpeg") ? "jpg" : "png";
          const buf = Buffer.from(part.inlineData.data, "base64");
          const url = await saveMediaFile(`${uid("img")}.${ext}`, buf);
          return { url, provider: `Google Gemini (${model})` };
        }
      }
    } catch {
      // try next candidate model
    }
  }
  return null;
}

async function tryHuggingFaceImage(prompt: string): Promise<{ url: string; provider: string } | null> {
  const token = process.env.HF_API_TOKEN?.trim();
  if (!token) return null;

  const model = process.env.HF_IMAGE_MODEL?.trim() || "black-forest-labs/FLUX.1-schnell";
  const res = await fetch(`https://api-inference.huggingface.co/models/${model}`, {
    method: "POST",
    signal: AbortSignal.timeout(20000),
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ inputs: prompt }),
  });

  if (!res.ok) return null;
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.startsWith("image/")) return null;
  const arrayBuf = await res.arrayBuffer();
  const ext = contentType.includes("jpeg") ? "jpg" : "png";
  const url = await saveMediaFile(`${uid("hf")}.${ext}`, Buffer.from(arrayBuf));
  return { url, provider: `Hugging Face (${model})` };
}

async function tryPollinationsImage(
  prompt: string,
  width: number,
  height: number
): Promise<{ url: string; provider: string } | null> {
  const seed = Math.floor(Math.random() * 1_000_000);
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${width}&height=${height}&nologo=true&seed=${seed}`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(22000),
    headers: { "User-Agent": "Orbyntra/2.0" },
  });
  if (!res.ok) return null;
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.startsWith("image/")) return null;
  const arrayBuf = await res.arrayBuffer();
  if (arrayBuf.byteLength < 2000) return null;
  const ext = contentType.includes("png") ? "png" : "jpg";
  const localUrl = await saveMediaFile(`${uid("ai")}.${ext}`, Buffer.from(arrayBuf));
  return { url: localUrl, provider: "Pollinations AI (Free Live)" };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid image prompt." },
        { status: 400 }
      );
    }

    const { prompt, aspectRatio = "4:3" } = parsed.data;
    const generationPrompt = makeGenerationPrompt(prompt);
    const annotated = /\b(heart|cardiac|label|labeled|labelled|labels|lable|lables|annotate|annotation|mark the parts|identify the parts)\b/i.test(prompt);
    const isHeartDiagram =
      /\b(heart|cardiac)\b/i.test(prompt) &&
      /\b(diagram|picture|image|illustration|show|draw|provide|give|example|anatomy|structure|label|labeled|labelled|labels|lable|lables|part|parts)\b/i.test(prompt);
    const resolvedAspectRatio = annotated ? "4:3" : aspectRatio;
    const dims = ASPECT_DIMS[resolvedAspectRatio] ?? ASPECT_DIMS["16:9"];
    const title = prompt
      .replace(/^(generate|create|make|draw|paint|show)\s+(an?\s+)?(image|picture|photo|artwork|illustration)\s*(of)?\s*/i, "")
      .replace(/^(a|an|the)\s+/i, "")
      .trim()
      .slice(0, 56);
    const displayTitle = title ? title.charAt(0).toUpperCase() + title.slice(1) : "Generated Artwork";

    let liveResult: { url: string; provider: string } | null = null;
    try {
      liveResult =
        (await tryGeminiImage(generationPrompt)) ||
        (await tryHuggingFaceImage(generationPrompt)) ||
        (isHeartDiagram ? null : await tryPollinationsImage(generationPrompt, dims.w, dims.h));
    } catch {
      liveResult = null;
    }

    if (liveResult) {
      const artifact: ImageArtifact = {
        kind: "image",
        id: uid("img"),
        title: displayTitle,
        prompt,
        imageUrl: liveResult.url,
        aspectRatio: resolvedAspectRatio,
        width: dims.w,
        height: dims.h,
        styleTag: "AI Generated",
        mode: "live",
        provider: liveResult.provider,
        createdAt: new Date().toISOString(),
      };
      const heartBreakdown = isHeartDiagram
        ? `\n\n### Labeled Human Heart Anatomy\n- **Right Atrium & Right Ventricle (Blue — Oxygen-Poor Blood):** Receives blood from the **Superior & Inferior Vena Cava**, passes through the **Tricuspid Valve**, and pumps via the **Pulmonary Valve** into the **Pulmonary Arteries** to the lungs.\n- **Left Atrium & Left Ventricle (Red — Oxygen-Rich Blood):** Receives oxygenated blood from the **Pulmonary Veins**, passes through the **Mitral (Bicuspid) Valve**, and pumps via the **Aortic Valve** into the **Aorta** to the body.\n- **Interventricular Septum:** Muscular wall separating the right and left sides.`
        : "";
      return NextResponse.json({
        artifact,
        message: `Generated **"${displayTitle}"** using **${liveResult.provider}**. You can download it as PNG, edit it, or animate it into a video!${heartBreakdown}`,
      });
    }

    // Offline fallback: high-res prompt-aware procedural artwork
    const demo = generateDemoImageDataUrl(prompt, dims.w, dims.h);
    const artifact: ImageArtifact = {
      kind: "image",
      id: uid("img"),
      title: displayTitle,
      prompt,
      imageUrl: demo.dataUrl,
      aspectRatio: resolvedAspectRatio,
      width: dims.w,
      height: dims.h,
      styleTag: demo.styleTag,
      mode: "demo",
      provider: "Orbyntra Local Art Studio",
      note: "Offline fallback artwork shown. Please check your internet connection and try again.",
      createdAt: new Date().toISOString(),
    };

    const heartFallbackBreakdown = isHeartDiagram
      ? `\n\n### Labeled Human Heart Anatomy\n- **Right Atrium & Right Ventricle (Blue — Oxygen-Poor Blood):** Receives blood from the **Superior & Inferior Vena Cava**, passes through the **Tricuspid Valve**, and pumps via the **Pulmonary Valve** into the **Pulmonary Arteries** to the lungs.\n- **Left Atrium & Left Ventricle (Red — Oxygen-Rich Blood):** Receives oxygenated blood from the **Pulmonary Veins**, passes through the **Mitral Valve**, and pumps via the **Aortic Valve** into the **Aorta** to the body.\n- **Interventricular Septum:** Separates the left and right sides of the heart.`
      : "";

    return NextResponse.json({
      artifact,
      message: `Generated a ${demo.styleTag} artwork preview for **"${displayTitle}"**.${heartFallbackBreakdown}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate image." },
      { status: 500 }
    );
  }
}
