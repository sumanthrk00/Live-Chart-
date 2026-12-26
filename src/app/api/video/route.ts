import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { detectVideoScene, parseDurationSeconds } from "@/features/chat/utils/intent";
import { saveMediaFile } from "@/lib/server-storage";
import { uid } from "@/lib/utils";
import type { VideoArtifact } from "@/shared/types/chartbot";

export const maxDuration = 60;

const requestSchema = z.object({
  prompt: z.string().min(1),
  sourceImageUrl: z.string().optional(),
  durationSec: z.number().min(2).max(12).optional(),
});

async function tryFalVideo(
  prompt: string,
  sourceImageUrl?: string
): Promise<{ videoUrl: string; provider: string } | null> {
  const falKey = process.env.FAL_KEY?.trim();
  if (!falKey) return null;

  const model = process.env.FAL_VIDEO_MODEL?.trim() || "fal-ai/luma-dream-machine";
  const payload: Record<string, unknown> = { prompt };
  if (sourceImageUrl && sourceImageUrl.startsWith("http")) {
    payload.image_url = sourceImageUrl;
  }

  const res = await fetch(`https://fal.run/${model}`, {
    method: "POST",
    signal: AbortSignal.timeout(60000),
    headers: {
      Authorization: `Key ${falKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) return null;
  const json = await res.json();
  const videoUrl = json?.video?.url || json?.url;
  if (!videoUrl) return null;
  return { videoUrl, provider: `Fal.ai (${model})` };
}

async function tryReplicateVideo(
  prompt: string
): Promise<{ videoUrl: string; provider: string } | null> {
  const token = process.env.REPLICATE_API_TOKEN?.trim();
  if (!token) return null;

  const model = process.env.REPLICATE_VIDEO_MODEL?.trim() || "luma/ray";
  const res = await fetch(`https://api.replicate.com/v1/models/${model}/predictions`, {
    method: "POST",
    signal: AbortSignal.timeout(45000),
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Prefer: "wait=40",
    },
    body: JSON.stringify({ input: { prompt } }),
  });

  if (!res.ok) return null;
  const json = await res.json();
  const output = json?.output;
  const videoUrl = Array.isArray(output) ? output[0] : typeof output === "string" ? output : null;
  if (!videoUrl) return null;
  return { videoUrl, provider: `Replicate (${model})` };
}

async function tryGenerateKeyframe(prompt: string): Promise<string | null> {
  try {
    const seed = Math.floor(Math.random() * 1_000_000);
    const enhanced = `${prompt}, cinematic wide shot, atmospheric lighting, high detail, film still`;
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(enhanced)}?width=960&height=540&nologo=true&seed=${seed}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(14000),
      headers: { "User-Agent": "Orbyntra/3.0" },
    });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.startsWith("image/")) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 2500) return null;
    return await saveMediaFile(`${uid("vidframe")}.jpg`, Buffer.from(buf));
  } catch {
    return null;
  }
}

function makeVideoPrompt(prompt: string): string {
  if (/\b(blur|blurry|motion blur|soft focus)\b/i.test(prompt)) return prompt;
  return `${prompt}, crisp focus, clear defined details, smooth readable motion, high-definition look, no blur or haze`;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid video prompt." },
        { status: 400 }
      );
    }

    const { prompt, sourceImageUrl } = parsed.data;
    const generationPrompt = makeVideoPrompt(prompt);
    const durationSec = parsed.data.durationSec ?? parseDurationSeconds(prompt);

    const cleanTitle = prompt
      .replace(/^(generate|create|make|render)\s+(a\s+)?(\d+[-\s]?(?:s|sec|second|seconds)\s+)?(video|clip|animation)\s*(of)?\s*/i, "")
      .replace(/^(a|an|the)\s+/i, "")
      .trim()
      .slice(0, 56);
    const title = cleanTitle
      ? cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1)
      : "Generated Video";

    try {
      // These hosted video APIs need a publicly reachable image URL for image-to-video.
      // Keep local/data URL images in the in-app motion renderer so the source is preserved.
      const canSendReferenceImage = !sourceImageUrl || /^https?:\/\//i.test(sourceImageUrl);
      const live = canSendReferenceImage
        ? (await tryFalVideo(generationPrompt, sourceImageUrl)) || (!sourceImageUrl ? await tryReplicateVideo(generationPrompt) : null)
        : null;
      if (live) {
        const artifact: VideoArtifact = {
          kind: "video",
          id: uid("vid"),
          title,
          prompt,
          durationSec,
          fps: 24,
          width: 960,
          height: 540,
          videoUrl: live.videoUrl,
          sourceImageUrl,
          scenePreset: "custom-image",
          mode: "live",
          provider: live.provider,
          createdAt: new Date().toISOString(),
        };
        return NextResponse.json({
          artifact,
          message: `Generated video **"${title}"** using **${live.provider}**.`,
        });
      }
    } catch {
      // Fall through cleanly to instant AI-keyframe or animated canvas scene
    }

    // Use uploaded image OR generate a real AI keyframe (fast 14s timeout, clean fallback on 402/429)
    const aiKeyframe = sourceImageUrl || (await tryGenerateKeyframe(generationPrompt));
    const hasCustomFrame = Boolean(aiKeyframe);
    const scenePreset = detectVideoScene(prompt, hasCustomFrame);

    const artifact: VideoArtifact = {
      kind: "video",
      id: uid("vid"),
      title,
      prompt,
      durationSec,
      fps: 30,
      width: 960,
      height: 540,
      sourceImageUrl: aiKeyframe || undefined,
      scenePreset,
      mode: hasCustomFrame ? "live" : "demo",
      provider: hasCustomFrame
        ? "Orbyntra Motion Studio"
        : "Orbyntra Animated Video Studio",
      note: sourceImageUrl
        ? "Animating your image with smooth cinematic motion. Use Trim, Speed, Filters, or Captions below and click Export WebM to save."
        : hasCustomFrame
          ? "Generated a cinematic AI scene with animated camera motion. Click Export WebM to download a playable video file!"
          : "Instant animated video scene ready. Play, edit with Trim/Speed/Filters/Captions, and click Export WebM to download.",
      createdAt: new Date().toISOString(),
    };

    return NextResponse.json({
      artifact,
      message: hasCustomFrame
        ? `Created a **${durationSec}-second cinematic video** for **"${title}"**! Play, edit with Trim/Speed/Filters/Captions, or click **Export WebM** to save.`
        : `Created a **${durationSec}-second animated video** for **"${title}"**! Play, scrub the timeline, edit filters/captions, or click **Export WebM**.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate video." },
      { status: 500 }
    );
  }
}
