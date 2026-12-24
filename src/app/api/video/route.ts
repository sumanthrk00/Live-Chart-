import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { detectVideoScene, parseDurationSeconds } from "@/lib/intent";
import { saveMediaFile } from "@/lib/server-storage";
import { uid } from "@/lib/utils";
import type { VideoArtifact } from "@/types/chartbot";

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

/**
 * Generates a real photorealistic AI keyframe via Pollinations AI so that even
 * without paid video API keys, ChartBot renders a prompt-matched cinematic animated
 * video (smooth Ken Burns zoom/pan) with playable WebM export.
 */
async function tryGenerateKeyframe(prompt: string): Promise<string | null> {
  try {
    const seed = Math.floor(Math.random() * 1_000_000);
    const enhanced = `${prompt}, cinematic wide shot, atmospheric lighting, high detail, film frame`;
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(enhanced)}?width=960&height=540&nologo=true&seed=${seed}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(20000),
      headers: { "User-Agent": "ChartBot/2.0" },
    });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.startsWith("image/")) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 2000) return null;
    return await saveMediaFile(`${uid("vidframe")}.jpg`, Buffer.from(buf));
  } catch {
    return null;
  }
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
      const live = await tryFalVideo(prompt, sourceImageUrl);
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
      // Fall back smoothly to AI-keyframe cinematic video studio
    }

    // Use uploaded image OR generate a real AI keyframe for prompt-matched motion!
    const aiKeyframe = sourceImageUrl || (await tryGenerateKeyframe(prompt));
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
        ? "ChartBot Cinematic Motion (AI Keyframe + WebM)"
        : "ChartBot Animated Video Studio",
      note: sourceImageUrl
        ? "Animating your uploaded image with smooth cinematic camera motion. Click Download WebM to save a playable video file."
        : hasCustomFrame
          ? "Generated a real AI scene frame and animated it with smooth cinematic camera motion. Click Download WebM to save! (Add FAL_KEY in .env.local for full frame-by-frame cloud video.)"
          : "Demo Mode active. Click Download WebM to export a playable video file. Add FAL_KEY in .env.local for cloud AI video.",
      createdAt: new Date().toISOString(),
    };

    return NextResponse.json({
      artifact,
      message: hasCustomFrame
        ? `Rendered a **${durationSec}-second cinematic animated video** for **"${title}"** using a real AI-generated frame! Press play, scrub the timeline, or click **Download WebM**.`
        : `Rendered a **${durationSec}-second animated preview** for **"${title}"**. Play, scrub the timeline, or click **Download WebM** to save it.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate video." },
      { status: 500 }
    );
  }
}
