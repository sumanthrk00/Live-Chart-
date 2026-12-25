"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  Download,
  Repeat,
  RotateCcw,
  RotateCw,
  FlipHorizontal2,
  Scissors,
  SlidersHorizontal,
  Type,
  Camera,
  Info,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { VideoArtifact, VideoEditParams } from "@/shared/types/chartbot";
import {
  buildVideoFilterString,
  DEFAULT_VIDEO_EDIT_PARAMS,
  drawAspectContain,
  recordCanvasVideoBlob,
  renderVideoFrame,
  VIDEO_FILTER_PRESETS,
} from "@/features/video/utils/video-renderer";
import { Button } from "@/shared/components/ui/button";
import { Badge } from "@/shared/components/ui/badge";
import { cn, downloadBlob, downloadDataUrl, slugifyFilename } from "@/lib/utils";

interface VideoStudioProps {
  artifact: VideoArtifact;
  onUpdate: (updated: VideoArtifact) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

type VideoTab = "look" | "trim" | "transform" | "captions";
const SPEEDS = [0.5, 1, 1.5, 2];

export function VideoStudio({ artifact, onUpdate, onNotify }: VideoStudioProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgReady, setImgReady] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [loop, setLoop] = useState(true);
  const [activeTab, setActiveTab] = useState<VideoTab>("look");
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

  useEffect(() => {
    if (!artifact.sourceImageUrl || artifact.videoUrl) {
      imgRef.current = null;
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (img.naturalWidth > 0) {
        imgRef.current = img;
        setImgReady((n) => n + 1);
      }
    };
    img.onerror = () => {
      imgRef.current = null;
      setImgReady((n) => n + 1);
    };
    img.src = artifact.sourceImageUrl;
  }, [artifact.sourceImageUrl, artifact.videoUrl]);

  useEffect(() => {
    progressRef.current = edit.trimStart;
    setProgress(edit.trimStart);
    setPlaying(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact.id]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = edit.speed;
    v.muted = edit.muted;
  }, [edit.speed, edit.muted]);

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
          if (loop) next = edit.trimStart;
          else {
            next = edit.trimEnd;
            setPlaying(false);
          }
        }
        progressRef.current = next;
        setProgress(next);
      }

      try {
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
      } catch {
        // Keep loop alive safely
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact, playing, loop, imgReady, edit.filter, edit.brightness, edit.contrast, edit.saturation, edit.blur, edit.vignette, edit.flipHorizontal, edit.rotation, edit.fadeInOut, edit.captionText, edit.captionPosition, edit.captionSize, edit.captionStyle, edit.speed, edit.trimStart, edit.trimEnd]);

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

  const handleSnapshot = () => {
    try {
      if (videoRef.current) {
        const v = videoRef.current;
        const c = document.createElement("canvas");
        c.width = artifact.width;
        c.height = artifact.height;
        const ctx = c.getContext("2d");
        if (!ctx) return;
        ctx.filter = buildVideoFilterString(edit);
        drawAspectContain(
          ctx,
          v,
          v.videoWidth || artifact.width,
          v.videoHeight || artifact.height,
          artifact.width,
          artifact.height,
          edit.rotation,
          edit.flipHorizontal
        );
        downloadDataUrl(c.toDataURL("image/png"), `${slugifyFilename(artifact.title)}-frame.png`);
      } else if (canvasRef.current) {
        downloadDataUrl(
          canvasRef.current.toDataURL("image/png"),
          `${slugifyFilename(artifact.title)}-frame.png`
        );
      }
      onNotify("Saved current video frame as PNG!", "success");
    } catch {
      onNotify("Could not capture snapshot frame.", "error");
    }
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

  const liveVideoTransform = `rotate(${edit.rotation}deg) scaleX(${edit.flipHorizontal ? -1 : 1})`;

  return (
    <div className="flex flex-col h-full gap-3.5 p-4 sm:p-5 overflow-y-auto animate-rise">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-semibold tracking-tight truncate">
              {artifact.title}
            </h2>
            <Badge variant="secondary">
              {trimmedDuration.toFixed(1)}s · {edit.speed}x
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{artifact.prompt}</p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Button variant="outline" size="xs" onClick={handleSnapshot} title="Save current frame as PNG">
            <Camera className="w-3.5 h-3.5" />
            Snapshot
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
      <div className="relative rounded-2xl border border-border bg-[#09090d] overflow-hidden shadow-xl aspect-video max-h-[390px] mx-auto w-full">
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
              style={{
                filter: buildVideoFilterString(edit),
                transform: liveVideoTransform,
              }}
              className="w-full h-full object-contain cursor-pointer transition-transform duration-200"
            />
            {edit.vignette > 0 && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `radial-gradient(circle, rgba(0,0,0,0) 40%, rgba(0,0,0,${(edit.vignette / 100) * 0.78}) 100%)`,
                }}
              />
            )}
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
                <span
                  className={cn(
                    "font-bold text-white px-4 py-1.5 rounded-xl",
                    edit.captionSize === "sm"
                      ? "text-sm"
                      : edit.captionSize === "lg"
                        ? "text-2xl"
                        : "text-lg",
                    edit.captionStyle === "coral"
                      ? "brand-gradient shadow-lg"
                      : edit.captionStyle === "outline"
                        ? "drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
                        : "bg-black/70 backdrop-blur shadow-lg"
                  )}
                >
                  {edit.captionText}
                </span>
              </div>
            )}
          </>
        ) : (
          <>
            <canvas
              ref={canvasRef}
              width={artifact.width}
              height={artifact.height}
              onClick={togglePlay}
              className="w-full h-full object-cover cursor-pointer"
            />
            <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-black/55 backdrop-blur px-2.5 py-1 text-[10px] font-semibold text-white">
              <span
                className={cn(
                  "w-1.5 h-1.5 rounded-full",
                  playing ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                )}
              />
              {playing ? "PLAYING" : "PAUSED"} · {edit.speed}x
            </div>
          </>
        )}
      </div>

      {/* Playback Controls + Timeline */}
      <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card/85 px-3 py-2">
        <Button variant="ghost" size="icon-sm" onClick={togglePlay} title={playing ? "Pause" : "Play"}>
          {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={handleRestart} title="Restart">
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

      {/* Tabbed Video Editor Deck */}
      <div className="rounded-2xl border border-border bg-card/85 overflow-hidden text-xs">
        <div className="flex items-center gap-1 p-1.5 border-b border-border/70 overflow-x-auto">
          {(
            [
              { id: "look", label: "Filters & Color", icon: SlidersHorizontal },
              { id: "trim", label: "Trim & Speed", icon: Scissors },
              { id: "transform", label: "Transform", icon: RotateCw },
              { id: "captions", label: "Captions", icon: Type },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all",
                  active
                    ? "brand-gradient text-white shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="p-3.5">
          {activeTab === "look" && (
            <div className="space-y-3.5">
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-3">
                <VideoSlider label="Brightness" value={edit.brightness} min={50} max={150} suffix="%" onChange={(v) => updateEdit("brightness", v)} />
                <VideoSlider label="Contrast" value={edit.contrast} min={50} max={160} suffix="%" onChange={(v) => updateEdit("contrast", v)} />
                <VideoSlider label="Saturation" value={edit.saturation} min={0} max={200} suffix="%" onChange={(v) => updateEdit("saturation", v)} />
                <VideoSlider label="Blur" value={edit.blur} min={0} max={8} step={0.5} suffix="px" onChange={(v) => updateEdit("blur", v)} />
                <VideoSlider label="Vignette" value={edit.vignette} min={0} max={100} onChange={(v) => updateEdit("vignette", v)} />
              </div>
            </div>
          )}

          {activeTab === "trim" && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-muted-foreground">Trim Start</span>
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
                    <span className="text-muted-foreground">Trim End</span>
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
                  <span className="text-[11px] text-muted-foreground">Playback Speed</span>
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

              <label className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
                <span className="font-medium">Smooth Fade In / Fade Out Transitions</span>
                <input
                  type="checkbox"
                  checked={edit.fadeInOut}
                  onChange={(e) => updateEdit("fadeInOut", e.target.checked)}
                  className="h-4 w-4 accent-[#f76b45] rounded"
                />
              </label>
            </div>
          )}

          {activeTab === "transform" && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="xs"
                onClick={() =>
                  updateEdit("rotation", (((edit.rotation || 0) + 90) % 360) as 0 | 90 | 180 | 270)
                }
              >
                <RotateCw className="w-3.5 h-3.5" />
                Rotate 90° ({edit.rotation}°)
              </Button>
              <Button
                variant={edit.flipHorizontal ? "secondary" : "outline"}
                size="xs"
                onClick={() => updateEdit("flipHorizontal", !edit.flipHorizontal)}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                Flip Horizontal
              </Button>
            </div>
          )}

          {activeTab === "captions" && (
            <div className="space-y-3">
              <input
                type="text"
                value={edit.captionText}
                onChange={(e) => updateEdit("captionText", e.target.value)}
                placeholder="Add text overlay / caption to video..."
                className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1">
                  {(["top", "center", "bottom"] as const).map((pos) => (
                    <button
                      key={pos}
                      onClick={() => updateEdit("captionPosition", pos)}
                      className={cn(
                        "px-2.5 py-1 rounded-lg text-[11px] capitalize border transition-colors",
                        edit.captionPosition === pos
                          ? "brand-gradient text-white border-transparent"
                          : "border-border text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1">
                  {(["sm", "md", "lg"] as const).map((sz) => (
                    <button
                      key={sz}
                      onClick={() => updateEdit("captionSize", sz)}
                      className={cn(
                        "px-2.5 py-1 rounded-lg text-[11px] uppercase border transition-colors",
                        edit.captionSize === sz
                          ? "brand-gradient text-white border-transparent"
                          : "border-border text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1">
                  {(["pill", "coral", "outline"] as const).map((st) => (
                    <button
                      key={st}
                      onClick={() => updateEdit("captionStyle", st)}
                      className={cn(
                        "px-2.5 py-1 rounded-lg text-[11px] capitalize border transition-colors",
                        edit.captionStyle === st
                          ? "brand-gradient text-white border-transparent"
                          : "border-border text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {artifact.note && (
        <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 px-3.5 py-2 text-[11px] text-muted-foreground">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary" />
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
  step = 1,
  suffix = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[11px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono">
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#f76b45] h-1.5 cursor-pointer"
      />
    </div>
  );
}
