import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateImageService, type ImageCategory } from "@/lib/ai/image-service";

export const maxDuration = 60;

const requestSchema = z.object({
  prompt: z.string().min(1).max(2000),
  aspectRatio: z.enum(["16:9", "1:1", "4:3", "3:4", "9:16"]).optional(),
  model: z.enum(["gpt-image-2.6-flare", "gpt-image-2.6-sunburst"]).optional(),
  quality: z.enum(["low", "medium", "high", "auto"]).optional(),
  outputFormat: z.enum(["png", "jpeg", "webp"]).optional(),
  background: z.enum(["opaque", "transparent"]).optional(),
  category: z.string().optional(),
  seed: z.number().int().optional(),
  variation: z.boolean().optional(),
});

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

    if (
      parsed.data.background === "transparent" &&
      parsed.data.outputFormat === "jpeg"
    ) {
      return NextResponse.json(
        { error: "Transparent background is only supported for PNG or WebP output formats." },
        { status: 400 }
      );
    }

    const result = await generateImageService({
      prompt: parsed.data.prompt,
      aspectRatio: parsed.data.aspectRatio,
      model: parsed.data.model,
      quality: parsed.data.quality,
      outputFormat: parsed.data.outputFormat,
      background: parsed.data.background,
      category: parsed.data.category as ImageCategory | undefined,
      seed: parsed.data.seed,
      variation: parsed.data.variation,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, details: result.details },
        { status: result.status }
      );
    }

    return NextResponse.json({
      artifact: result.artifact,
      finalPrompt: result.finalPrompt,
      message: result.message,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate image." },
      { status: 500 }
    );
  }
}
