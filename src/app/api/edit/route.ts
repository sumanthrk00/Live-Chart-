import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseEditInstruction } from "@/features/image-edit/utils/image-edit-engine";
import { readMediaFile, saveMediaFile } from "@/lib/server-storage";
import { uid } from "@/lib/utils";

export const maxDuration = 60;

const requestSchema = z.object({
  instruction: z.string().min(1),
  imageDataUrl: z.string().optional(),
});

async function tryOpenAiEdit(
  instruction: string,
  imageDataUrl?: string
): Promise<{ editedUrl: string; provider: string } | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey || /^sk-your_/i.test(apiKey) || !imageDataUrl || !imageDataUrl.startsWith("data:image/")) {
    return null;
  }

  const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return null;
  const [, mimeType, base64Data] = match;
  if (mimeType.includes("svg")) return null;

  const model = process.env.OPENAI_EDIT_MODEL?.trim() || "gpt-image-2.6-sunburst";
  const buf = Buffer.from(base64Data, "base64");
  const ext = mimeType.includes("jpeg") ? "jpg" : mimeType.includes("webp") ? "webp" : "png";
  const form = new FormData();
  form.append("model", model);
  form.append("prompt", instruction);
  form.append("image", new Blob([buf], { type: mimeType }), `source.${ext}`);

  const res = await fetch("https://api.openai.com/v1/images/edits", {
    method: "POST",
    signal: AbortSignal.timeout(30000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
  });

  if (!res.ok) return null;
  const json = await res.json();
  const b64 = json?.data?.[0]?.b64_json;
  if (!b64) return null;
  const url = await saveMediaFile(`${uid("edit")}.png`, Buffer.from(b64, "base64"));
  return { editedUrl: url, provider: `OpenAI (${model})` };
}

async function tryGeminiEdit(
  instruction: string,
  imageDataUrl?: string
): Promise<{ editedUrl: string; provider: string } | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || !imageDataUrl || !imageDataUrl.startsWith("data:image/")) return null;

  const model =
    process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-2.5-flash-image";
  const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return null;

  const [, mimeType, base64Data] = match;
  // SVG cannot be passed as raster to Gemini directly
  if (mimeType.includes("svg")) return null;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: `Edit this image according to the instruction: ${instruction}. Preserve the main subject.` },
              { inlineData: { mimeType, data: base64Data } },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
        },
      }),
    }
  );

  if (!res.ok) return null;
  const json = await res.json();
  const parts = json?.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    if (part?.inlineData?.data && part?.inlineData?.mimeType?.startsWith("image/")) {
      const ext = part.inlineData.mimeType.includes("jpeg") ? "jpg" : "png";
      const buf = Buffer.from(part.inlineData.data, "base64");
      const url = await saveMediaFile(`${uid("edit")}.${ext}`, buf);
      return { editedUrl: url, provider: `Google Gemini (${model})` };
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid image edit instruction." },
        { status: 400 }
      );
    }

    const { instruction } = parsed.data;
    let imageDataUrl = parsed.data.imageDataUrl;
    const localMediaMatch = imageDataUrl?.match(/^\/api\/media\/([^/?#]+)$/);
    if (localMediaMatch) {
      const storedMedia = await readMediaFile(decodeURIComponent(localMediaMatch[1]));
      if (storedMedia && storedMedia.contentType.startsWith("image/")) {
        imageDataUrl = `data:${storedMedia.contentType};base64,${storedMedia.data.toString("base64")}`;
      }
    }
    const { params, summary } = parseEditInstruction(instruction);

    try {
      const live =
        (await tryOpenAiEdit(instruction, imageDataUrl)) ||
        (await tryGeminiEdit(instruction, imageDataUrl));
      if (live) {
        return NextResponse.json({
          mode: "live",
          provider: live.provider,
          editedUrl: live.editedUrl,
          params,
          appliedSummary: [instruction],
          message: `Edited your image using ${live.provider}. Use the comparison slider to inspect the result.`,
        });
      }
    } catch {
      // Fall back smoothly to client Canvas AI filter engine
    }

    return NextResponse.json({
      mode: "demo",
      provider: "Orbyntra Canvas Image Studio",
      params,
      appliedSummary: summary,
      note: "Real client-side pixel processing applied. Use the presets or sliders to fine-tune your edit.",
      message: `Applied edits: ${summary.join(", ")}. You can fine-tune every slider in the preview panel and download the transparent PNG.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to edit image." },
      { status: 500 }
    );
  }
}
