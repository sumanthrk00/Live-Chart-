import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { mutateDb, readDb, recordAuditEvent } from "@/lib/server-db";
import { uid } from "@/lib/utils";
import type { BackgroundJob, VideoArtifact } from "@/shared/types/chartbot";
import { detectVideoScene, parseDurationSeconds } from "@/features/chat/utils/intent";

export const maxDuration = 60;

const createJobSchema = z.object({
  type: z.enum(["video", "image", "document"]),
  prompt: z.string().min(1),
  aspectRatio: z.enum(["16:9", "9:16", "1:1", "4:3"]).optional(),
  resolution: z.enum(["720p", "1080p", "480p"]).optional(),
  durationSec: z.number().min(2).max(12).optional(),
  sourceImageUrl: z.string().optional(),
});

async function runVideoJob(jobId: string, input: z.infer<typeof createJobSchema>) {
  const updateJob = async (patch: Partial<BackgroundJob>) => {
    await mutateDb((db) => {
      const target = db.jobs.find((j) => j.id === jobId);
      if (target) {
        Object.assign(target, patch, { updatedAt: new Date().toISOString() });
      }
    });
  };

  try {
    await updateJob({ status: "processing", progress: 25, message: "Preparing scene & prompt..." });

    const falKey = process.env.FAL_KEY?.trim();
    const replicateKey = process.env.REPLICATE_API_TOKEN?.trim();
    const durationSec = input.durationSec ?? parseDurationSeconds(input.prompt);
    const aspect = input.aspectRatio ?? "16:9";
    const dims =
      aspect === "9:16"
        ? { width: 576, height: 1024 }
        : aspect === "1:1"
          ? { width: 768, height: 768 }
          : aspect === "4:3"
            ? { width: 800, height: 600 }
            : input.resolution === "1080p"
              ? { width: 1280, height: 720 }
              : { width: 960, height: 540 };

    let videoUrl: string | undefined;
    let provider = "Orbyntra Motion Studio (WebM Export)";
    let mode: "live" | "demo" = "demo";

    if (falKey) {
      await updateJob({ progress: 55, message: "Submitting to Fal.ai video pipeline..." });
      const model = process.env.FAL_VIDEO_MODEL?.trim() || "fal-ai/luma-dream-machine";
      const payload: Record<string, unknown> = { prompt: input.prompt };
      if (input.sourceImageUrl && /^https?:\/\//i.test(input.sourceImageUrl)) {
        payload.image_url = input.sourceImageUrl;
      }
      const res = await fetch(`https://fal.run/${model}`, {
        method: "POST",
        signal: AbortSignal.timeout(55000),
        headers: {
          Authorization: `Key ${falKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const json = await res.json();
        const url = json?.video?.url || json?.url;
        if (url) {
          videoUrl = url;
          provider = `Fal.ai (${model})`;
          mode = "live";
        }
      }
    } else if (replicateKey && !input.sourceImageUrl) {
      await updateJob({ progress: 55, message: "Submitting to Replicate video pipeline..." });
      const model = process.env.REPLICATE_VIDEO_MODEL?.trim() || "luma/ray";
      const res = await fetch(`https://api.replicate.com/v1/models/${model}/predictions`, {
        method: "POST",
        signal: AbortSignal.timeout(45000),
        headers: {
          Authorization: `Bearer ${replicateKey}`,
          "Content-Type": "application/json",
          Prefer: "wait=40",
        },
        body: JSON.stringify({ input: { prompt: input.prompt } }),
      });
      if (res.ok) {
        const json = await res.json();
        const output = json?.output;
        const url = Array.isArray(output) ? output[0] : typeof output === "string" ? output : null;
        if (url) {
          videoUrl = url;
          provider = `Replicate (${model})`;
          mode = "live";
        }
      }
    }

    await updateJob({ progress: 85, message: "Finalizing video artifact..." });

    const cleanTitle = input.prompt
      .replace(/^(generate|create|make|render)\s+(a\s+)?/i, "")
      .trim()
      .slice(0, 56);
    const title = cleanTitle
      ? cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1)
      : "Generated Video";

    const artifact: VideoArtifact = {
      kind: "video",
      id: uid("vid"),
      title,
      prompt: input.prompt,
      durationSec,
      fps: 24,
      width: dims.width,
      height: dims.height,
      videoUrl,
      sourceImageUrl: input.sourceImageUrl,
      scenePreset: input.sourceImageUrl ? "custom-image" : detectVideoScene(input.prompt, false),
      mode,
      provider,
      note: videoUrl
        ? `Generated via ${provider}.`
        : "Rendered with Orbyntra Motion Studio (WebM export ready). Configure FAL_KEY or REPLICATE_API_TOKEN for cloud video generation.",
      createdAt: new Date().toISOString(),
    };

    await updateJob({
      status: "completed",
      progress: 100,
      message: "Video ready",
      artifact,
    });
  } catch (err) {
    await updateJob({
      status: "failed",
      progress: 100,
      message: "Generation failed",
      error: err instanceof Error ? err.message : "Job failed.",
    });
  }
}

export async function GET(req: NextRequest) {
  const jobId = req.nextUrl.searchParams.get("id");
  const db = await readDb();
  if (jobId) {
    const job = db.jobs.find((j) => j.id === jobId);
    if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });
    return NextResponse.json({ job });
  }
  return NextResponse.json({ jobs: db.jobs.slice(0, 30) });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createJobSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid job request." }, { status: 400 });
    }
    const now = new Date().toISOString();
    const job: BackgroundJob = {
      id: uid("job"),
      type: parsed.data.type,
      status: "queued",
      progress: 10,
      message: "Queued for background processing",
      createdAt: now,
      updatedAt: now,
    };
    await mutateDb((db) => {
      db.jobs.unshift(job);
      if (db.jobs.length > 50) db.jobs = db.jobs.slice(0, 50);
    });
    await recordAuditEvent("job.created", undefined, `${job.type}:${job.id}`);

    // Non-blocking background execution
    if (parsed.data.type === "video") {
      void runVideoJob(job.id, parsed.data);
    }

    return NextResponse.json({ job }, { status: 202 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not create job." },
      { status: 500 }
    );
  }
}
