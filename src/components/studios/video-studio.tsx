"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  Download,
  Repeat,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Info,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { VideoArtifact, VideoEditParams } from "@/types/chartbot";
import {
  buildVideoFilterString,
  DEFAULT_VIDEO_EDIT_PARAMS,
  recordCanvasVideoBlob,
  renderVideoFrame,
  VIDEO_FILTER_PRESETS,
} from "@/lib/video-renderer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn, downloadBlob, slugifyFilename } from "@/lib/utils";

interface VideoStudioProps {
  artifact: VideoArtifact;
  onUpdate: (updated: VideoArtifact) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

const SPEEDS = [0.5, 1, 1.5, 2];

export function VideoStudio({ artifact, onUpdate, onNotify }: VideoStudioProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgReady, setImgReady] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [loop, setLoop] = useState(true);
  const [showEditor, setShowEditor] = useState(true);
  const [progress, setProgress] = useState(0);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const progressRef = useRef(0);

  const edit: VideoEditParams = {
    ...DEFAULT_VIDEO_EDIT_PARAMS,
    ...(artifact.editParams || {}),
  };

  const updateEdit = <K extends keyof VideoEditParams>(
    key: K,
    value: VideoEditParams[K]
  ) => {
    const next: VideoEditParams = { ...edit, [key]: value };
    if (key === "trimStart" && typeof value === "number" && value >= next.trimEnd - 0.08) {
      next.trimEnd = Math.min(1, value + 0.08);
    }
    if (key === "trimEnd" && typeof value === "number" && value <= next.trimStart + 0.08) {
      next.trimStart = Math.max(0, value - 0.08);
    }
    onUpdate({ ...artifact, editParams: next });
  };

  // Load source image (AI keyframe or uploaded image) for Ken Burns motion
  useEffect(() => {
    if (!artifact.sourceImageUrl || artifact.videoUrl) {
      imgRef.current = null;
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imgRef.current = img;
      setImgReady((n) => n + 1);
    };
    img.src = artifact.sourceImageUrl;
  }, [artifact.sourceImageUrl, artifact.videoUrl]);

  // Reset timeline on new artifact
  useEffect(() => {
    progressRef.current = edit.trimStart;
    setProgress(edit.trimStart);
    setPlaying(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact.id]);

  // Sync native <video> element speed / mute
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = edit.speed;
    v.muted = edit.muted;
  }, [edit.speed, edit.muted]);

  // Smooth Canvas animation loop (for AI keyframe or animated scenes)
  useEffect(() => {
    if (artifact.videoUrl) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    const durationMs = Math.max(1000, artifact.durationSec * 1000);

    const frame = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;

      if (playing) {
        let next = progressRef.current + (dt * edit.speed) / durationMs;
        if (next >= edit.trimEnd || next < edit.trimStart) {
          if (loop) {
            next = edit.trimStart;
          } else {
            next = edit.trimEnd;
            setPlaying(false);
          }
        }
        progressRef.current = next;
        setProgress(next);
      }

      renderVideoFrame(
        ctx,
        artifact.width,
        artifact.height,
        progressRef.current,
        artifact.scenePreset,
        artifact.prompt,
        imgRef.current,
        edit
      );

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact, playing, loop, imgReady, edit.filter, edit.brightness, edit.contrast, edit.saturation, edit.captionText, edit.captionPosition, edit.speed, edit.trimStart, edit.trimEnd]);

  const handleScrub = (val: number) => {
    const clamped = Math.max(edit.trimStart, Math.min(edit.trimEnd, val));
    progressRef.current = clamped;
    setProgress(clamped);
    if (videoRef.current && videoRef.current.duration) {
      videoRef.current.currentTime = clamped * videoRef.current.duration;
    }
  };

  const togglePlay = () => {
    if (videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
        setPlaying(true);
      } else {
        videoRef.current.pause();
        setPlaying(false);
      }
      return;
    }
    setPlaying((p) => !p);
  };

  const handleRestart = () => {
    handleScrub(edit.trimStart);
    if (videoRef.current) videoRef.current.play().catch(() => {});
    setPlaying(true);
  };

  const handleResetEdits = () => {
    onUpdate({ ...artifact, editParams: { ...DEFAULT_VIDEO_EDIT_PARAMS } });
    onNotify("Video edits reset to original.", "success");
  };

  const handleDownload = async () => {
    setExportProgress(0);
    try {
      const blob = await recordCanvasVideoBlob({
        preset: artifact.scenePreset,
        prompt: artifact.prompt,
        durationSec: artifact.durationSec,
        fps: 30,
        width: artifact.width,
        height: artifact.height,
        sourceImageUrl: artifact.sourceImageUrl,
        videoUrl: artifact.videoUrl,
        editParams: edit,
        onProgress: (pct) => setExportProgress(pct),
      });
      downloadBlob(blob, `${slugifyFilename(artifact.title)}-edited.webm`);
      onNotify("Edited WebM video exported!", "success");
    } catch (e) {
      onNotify(
        e instanceof Error ? e.message : "Could not export video in this browser.",
        "error"
      );
    } finally {
      setExportProgress(null);
    }
  };

  const trimmedDuration = Math.max(
    0.5,
    (artifact.durationSec * (edit.trimEnd - edit.trimStart)) / edit.speed
  );
  const currentTime = (progress * artifact.durationSec).toFixed(1);

  return (
    <div className="flex flex-col h-full gap-3.5 p-4 sm:p-5 overflow-y-auto animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-semibold tracking-tight truncate">{artifact.title}</h2>
            <Badge variant={artifact.mode === "live" ? "live" : "demo"}>
              {artifact.mode === "live" ? "AI Motion" : "Video Studio"}
            </Badge>
            <Badge variant="secondary">
              {trimmedDuration.toFixed(1)}s · {edit.speed}x
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{artifact.prompt}</p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Button
            variant={showEditor ? "secondary" : "outline"}
            size="xs"
            onClick={() => setShowEditor((s) => !s)}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Edit Video
          </Button>
          <Button variant="outline" size="xs" onClick={handleResetEdits}>
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </Button>
          <Button
            size="xs"
            onClick={handleDownload}
            disabled={exportProgress !== null}
            className="brand-gradient hover:opacity-90 text-white"
          >
            <Download className="w-3.5 h-3.5" />
            {exportProgress !== null ? `Exporting ${exportProgress}%` : "Export WebM"}
          </Button>
        </div>
      </div>

      {/* Video Stage */}
      <div className="relative rounded-2xl border border-border bg-[#071117] overflow-hidden shadow-xl aspect-video max-h-[420px] mx-auto w-full">
        {artifact.videoUrl ? (
          <>
            <video
              ref={videoRef}
              src={artifact.videoUrl}
              autoPlay
              loop={loop}
              muted={edit.muted}
              playsInline
              onClick={togglePlay}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (!v.duration) return;
                const frac = v.currentTime / v.duration;
                if (frac >= edit.trimEnd) {
                  if (loop) v.currentTime = edit.trimStart * v.duration;
                  else {
                    v.pause();
                    setPlaying(false);
                  }
                }
                setProgress(frac);
              }}
              style={{ filter: buildVideoFilterString(edit) }}
              className="w-full h-full object-contain cursor-pointer"
            />
            {edit.captionText.trim() && (
              <div
                className={cn(
                  "absolute inset-x-0 flex justify-center px-6 pointer-events-none",
                  edit.captionPosition === "top"
                    ? "top-5"
                    : edit.captionPosition === "center"
                      ? "top-1/2 -translate-y-1/2"
                      : "bottom-5"
                )}
              >
                <span className="rounded-xl bg-[#06121a]/70 backdrop-blur px-4 py-1.5 text-lg font-bold text-white shadow-lg">
                  {edit.captionText}
                </span>
              </div>
            )}
          </>
        ) : (
          <canvas
            ref={canvasRef}
            width={artifact.width}
            height={artifact.height}
            onClick={togglePlay}
            className="w-full h-full object-cover cursor-pointer"
          />
        )}
      </div>

      {/* Playback Controls + Timeline */}
      <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card/85 px-3 py-2">
        <Button variant="ghost" size="icon-sm" onClick={togglePlay} title={playing ? "Pause" : "Play"}>
          {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={handleRestart} title="Restart from trim start">
          <RotateCcw className="w-3.5 h-3.5" />
        </Button>
        <span className="text-[11px] font-mono text-muted-foreground w-10 text-right">
          {currentTime}s
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.005}
          value={progress}
          onChange={(e) => handleScrub(Number(e.target.value))}
          aria-label="Video timeline scrubber"
          className="flex-1 accent-[#f76b45] h-1.5 cursor-pointer"
        />
        <span className="text-[11px] font-mono text-muted-foreground w-9">
          {artifact.durationSec}.0s
        </span>
        {artifact.videoUrl && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => updateEdit("muted", !edit.muted)}
            title={edit.muted ? "Unmute" : "Mute"}
          >
            {edit.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </Button>
        )}
        <Button
          variant={loop ? "secondary" : "ghost"}
          size="icon-sm"
          onClick={() => setLoop((l) => !l)}
          title="Toggle loop"
        >
          <Repeat className="w-3.5 h-3.5" />
        </Button>
      </div>

      {/* Live Video Editor Deck */}
      {showEditor && (
        <div className="rounded-2xl border border-border bg-card/80 p-4 space-y-4 text-xs">
          {/* Filters */}
          <div className="space-y-1.5">
            <span className="font-semibold text-foreground">Look / Color Filter</span>
            <div className="flex flex-wrap gap-1.5">
              {VIDEO_FILTER_PRESETS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => updateEdit("filter", p.id)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11px] font-medium border transition-all",
                    edit.filter === p.id
                      ? "brand-gradient text-white border-transparent"
                      : "border-border bg-background/50 text-muted-foreground hover:text-foreground hover:border-primary/50"
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Trim + Speed */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1 border-t border-border/60">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-muted-foreground flex items-center gap-1">
                  <Scissors className="w-3 h-3" /> Trim Start
                </span>
                <span className="font-mono">{(edit.trimStart * artifact.durationSec).toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.9}
                step={0.02}
                value={edit.trimStart}
                onChange={(e) => updateEdit("trimStart", Number(e.target.value))}
                className="w-full accent-[#f76b45] h-1.5 cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-muted-foreground flex items-center gap-1">
                  <Scissors className="w-3 h-3" /> Trim End
                </span>
                <span className="font-mono">{(edit.trimEnd * artifact.durationSec).toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.02}
                value={edit.trimEnd}
                onChange={(e) => updateEdit("trimEnd", Number(e.target.value))}
                className="w-full accent-[#f76b45] h-1.5 cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <span className="text-[11px] text-muted-foreground">Speed</span>
              <div className="flex gap-1">
                {SPEEDS.map((sp) => (
                  <button
                    key={sp}
                    onClick={() => updateEdit("speed", sp)}
                    className={cn(
                      "flex-1 py-1 rounded-lg text-[11px] font-mono border transition-colors",
                      edit.speed === sp
                        ? "brand-gradient text-white border-transparent"
                        : "border-border text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Color Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1 border-t border-border/60">
            <VideoSlider
              label="Brightness"
              value={edit.brightness}
              min={50}
              max={150}
              suffix="%"
              onChange={(v) => updateEdit("brightness", v)}
            />
            <VideoSlider
              label="Contrast"
              value={edit.contrast}
              min={50}
              max={160}
              suffix="%"
              onChange={(v) => updateEdit("contrast", v)}
            />
            <VideoSlider
              label="Saturation"
              value={edit.saturation}
              min={0}
              max={200}
              suffix="%"
              onChange={(v) => updateEdit("saturation", v)}
            />
          </div>

          {/* Caption / Text Overlay */}
          <div className="flex flex-col sm:flex-row gap-2 pt-1 border-t border-border/60">
            <input
              type="text"
              value={edit.captionText}
              onChange={(e) => updateEdit("captionText", e.target.value)}
              placeholder="Add text overlay / caption to video..."
              className="flex-1 h-8 rounded-lg border border-border bg-background/60 px-3 text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <div className="flex gap-1">
              {(["top", "center", "bottom"] as const).map((pos) => (
                <button
                  key={pos}
                  onClick={() => updateEdit("captionPosition", pos)}
                  className={cn(
                    "px-2.5 h-8 rounded-lg text-[11px] capitalize border transition-colors",
                    edit.captionPosition === pos
                      ? "brand-gradient text-white border-transparent"
                      : "border-border text-muted-foreground hover:text-foreground"
                  )}
                >
                  {pos}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {artifact.note && (
        <div className="flex items-start gap-2.5 rounded-xl border border-primary/30 bg-accent/50 px-3.5 py-2.5 text-xs text-foreground">
          <Info className="w-4 h-4 shrink-0 mt-0.5 chatgo-mint" />
          <p>{artifact.note}</p>
        </div>
      )}
    </div>
  );
}

function VideoSlider({
  label,
  value,
  min,
  max,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix: string;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[11px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono">{value}{suffix}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#f76b45] h-1.5 cursor-pointer"
      />
    </div>
  );
}
