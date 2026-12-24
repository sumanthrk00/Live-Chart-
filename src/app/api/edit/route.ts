import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseEditInstruction } from "@/lib/image-edit-engine";
import { saveMediaFile } from "@/lib/server-storage";
import { uid } from "@/lib/utils";

const requestSchema = z.object({
  instruction: z.string().min(1),
  imageDataUrl: z.string().optional(),
});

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

    const { instruction, imageDataUrl } = parsed.data;
    const { params, summary } = parseEditInstruction(instruction);

    try {
      const live = await tryGeminiEdit(instruction, imageDataUrl);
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
      provider: "ChartBot Canvas Image Studio",
      params,
      appliedSummary: summary,
      note: "Real client-side pixel processing applied in Demo Mode. Add GEMINI_API_KEY in .env.local for generative object add/remove edits.",
      message: `Applied edits: ${summary.join(", ")}. You can fine-tune every slider in the preview panel and download the transparent PNG.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to edit image." },
      { status: 500 }
    );
  }
}
