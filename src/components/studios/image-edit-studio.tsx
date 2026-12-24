"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download, SlidersHorizontal, RotateCcw, Info, Sparkles } from "lucide-react";
import type { ImageEditArtifact, ImageEditParams } from "@/types/chartbot";
import { applyCanvasImageEdits } from "@/lib/image-edit-engine";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn, downloadDataUrl, slugifyFilename } from "@/lib/utils";

interface ImageEditStudioProps {
  artifact: ImageEditArtifact;
  onUpdate: (updated: ImageEditArtifact) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

export function ImageEditStudio({ artifact, onUpdate, onNotify }: ImageEditStudioProps) {
  const [viewMode, setViewMode] = useState<"split" | "edited" | "original">("split");
  const [splitPos, setSplitPos] = useState(50);
  const [showControls, setShowControls] = useState(true);
  const [processing, setProcessing] = useState(false);
  const debounceRef = useRef<number | null>(null);
  const artifactRef = useRef(artifact);
  artifactRef.current = artifact;

  const commitParams = (nextParams: ImageEditParams, immediate = false) => {
    const latest = artifactRef.current;
    onUpdate({ ...latest, params: nextParams });

    const run = async () => {
      setProcessing(true);
      try {
        const editedUrl = await applyCanvasImageEdits(latest.originalUrl, nextParams);
        onUpdate({ ...artifactRef.current, params: nextParams, editedUrl });
      } catch {
        onNotify("Could not apply image edit.", "error");
      } finally {
        setProcessing(false);
      }
    };

    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    if (immediate) run();
    else debounceRef.current = window.setTimeout(run, 80);
  };

  const updateParam = <K extends keyof ImageEditParams>(
    key: K,
    value: ImageEditParams[K]
  ) => {
    const nextParams = { ...artifactRef.current.params, [key]: value };
    commitParams(nextParams, false);
  };

  const applyPreset = (label: string, patch: Partial<ImageEditParams>) => {
    const nextParams: ImageEditParams = { ...artifactRef.current.params, ...patch };
    commitParams(nextParams, true);
    onNotify(`Applied "${label}" preset.`, "success");
  };

  useEffect(() => {
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const handleDownload = () => {
    downloadDataUrl(artifact.editedUrl, `${slugifyFilename(artifact.title)}-edited.png`);
    onNotify("Edited transparent PNG downloaded.", "success");
  };

  const resetToOriginal = async () => {
    setProcessing(true);
    try {
      const neutral: ImageEditParams = {
        removeBackground: false,
        bgThreshold: 36,
        blueLighting: 0,
        warmth: 0,
        brightness: 100,
        contrast: 100,
        saturation: 100,
        grayscale: 0,
        sepia: 0,
        blur: 0,
        vignette: 0,
        invert: false,
        neonGlow: false,
        flipHorizontal: false,
      };
      const editedUrl = await applyCanvasImageEdits(artifact.originalUrl, neutral);
      onUpdate({ ...artifact, params: neutral, editedUrl });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="flex flex-col h-full gap-4 p-4 sm:p-5 overflow-y-auto animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-semibold tracking-tight truncate">{artifact.title}</h2>
            <Badge variant={artifact.mode === "live" ? "live" : "demo"}>
              {artifact.mode === "live" ? "Gemini Live Edit" : "Canvas AI Studio"}
            </Badge>
            {processing && <Badge variant="info">Updating…</Badge>}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
            {artifact.instruction}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {artifact.mode === "demo" && (
            <Button
              variant="outline"
              size="xs"
              onClick={() => setShowControls((s) => !s)}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Adjust
            </Button>
          )}
          <Button variant="outline" size="xs" onClick={resetToOriginal}>
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </Button>
          <Button size="xs" onClick={handleDownload}>
            <Download className="w-3.5 h-3.5" />
            PNG
          </Button>
        </div>
      </div>

      {/* View mode tabs */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-muted/70 border border-border w-fit">
          {(["split", "edited", "original"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setViewMode(m)}
              className={cn(
                "px-3 py-1 rounded-lg text-xs font-medium capitalize transition-all",
                viewMode === m
                  ? "bg-background text-foreground shadow-sm border border-border"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {m === "split" ? "Before / After" : m}
            </button>
          ))}
        </div>

        {artifact.appliedSummary.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {artifact.appliedSummary.slice(0, 3).map((item, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2.5 py-0.5 text-[11px] font-medium"
              >
                <Sparkles className="w-3 h-3" />
                {item}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Comparison Stage with transparency checkerboard */}
      <div className="relative flex-1 min-h-[300px] rounded-2xl border border-border checkerboard overflow-hidden flex items-center justify-center p-4">
        <div className="relative w-full h-full max-w-3xl flex items-center justify-center select-none">
          {viewMode === "original" && (
            <img
              src={artifact.originalUrl}
              alt="Original"
              className="max-h-full max-w-full object-contain rounded-lg"
            />
          )}

          {viewMode === "edited" && (
            <img
              src={artifact.editedUrl}
              alt="Edited"
              className="max-h-full max-w-full object-contain rounded-lg"
            />
          )}

          {viewMode === "split" && (
            <div className="relative w-full h-full flex items-center justify-center overflow-hidden rounded-lg">
              {/* Base Edited layer */}
              <img
                src={artifact.editedUrl}
                alt="Edited result"
                className="max-h-full max-w-full object-contain pointer-events-none"
              />
              {/* Clipped Original layer */}
              <div
                className="absolute inset-0 flex items-center justify-center pointer-events-none"
                style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
              >
                <img
                  src={artifact.originalUrl}
                  alt="Original"
                  className="max-h-full max-w-full object-contain"
                />
              </div>

              {/* Divider Line */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_10px_rgba(0,0,0,0.6)] pointer-events-none"
                style={{ left: `${splitPos}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center text-[10px] font-bold">
                  ⇄
                </div>
              </div>

              {/* Invisible interactive range overlay */}
              <input
                type="range"
                min={0}
                max={100}
                value={splitPos}
                onChange={(e) => setSplitPos(Number(e.target.value))}
                aria-label="Before and after comparison slider"
                className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
              />

              <span className="absolute top-3 left-3 px-2 py-0.5 rounded bg-black/60 text-white text-[10px] font-medium pointer-events-none">
                Before
              </span>
              <span className="absolute top-3 right-3 px-2 py-0.5 rounded bg-primary/85 text-white text-[10px] font-medium pointer-events-none">
                After
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 1-Click Preset Chips */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { label: "Transparent BG", patch: { removeBackground: true, bgThreshold: 38 } },
          { label: "Soft Blue Light", patch: { blueLighting: 62, warmth: -20 } },
          { label: "Neon Glow", patch: { neonGlow: true, contrast: 118, saturation: 138 } },
          { label: "B&W Noir", patch: { grayscale: 100, contrast: 124, sepia: 0 } },
          { label: "Vintage", patch: { sepia: 65, vignette: 38, grayscale: 0 } },
          { label: "Bright Pop", patch: { brightness: 118, saturation: 140, contrast: 112 } },
          { label: "Soft Blur", patch: { blur: artifact.params.blur > 0 ? 0 : 2.5 } },
          { label: "Flip", patch: { flipHorizontal: !artifact.params.flipHorizontal } },
        ].map((p) => (
          <button
            key={p.label}
            onClick={() => applyPreset(p.label, p.patch)}
            className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-border bg-card/70 hover:border-primary/60 hover:bg-accent transition-all"
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Live Fine-Tune Controls */}
      {showControls && (
        <div className="rounded-xl border border-border bg-card p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-3 text-xs">
          <label className="flex items-center justify-between gap-2 col-span-1 sm:col-span-2 lg:col-span-3 pb-2 border-b border-border">
            <span className="font-medium">Transparent Background (Alpha Cutout)</span>
            <input
              type="checkbox"
              checked={artifact.params.removeBackground}
              onChange={(e) => updateParam("removeBackground", e.target.checked)}
              className="h-4 w-4 accent-[#f76b45] rounded"
            />
          </label>

          {artifact.params.removeBackground && (
            <SliderControl
              label="Cutout Threshold"
              value={artifact.params.bgThreshold}
              min={10}
              max={90}
              onChange={(v) => updateParam("bgThreshold", v)}
            />
          )}

          <SliderControl
            label="Soft Blue Lighting"
            value={artifact.params.blueLighting}
            min={0}
            max={100}
            onChange={(v) => updateParam("blueLighting", v)}
          />
          <SliderControl
            label="Brightness"
            value={artifact.params.brightness}
            min={50}
            max={150}
            suffix="%"
            onChange={(v) => updateParam("brightness", v)}
          />
          <SliderControl
            label="Contrast"
            value={artifact.params.contrast}
            min={50}
            max={160}
            suffix="%"
            onChange={(v) => updateParam("contrast", v)}
          />
          <SliderControl
            label="Saturation"
            value={artifact.params.saturation}
            min={0}
            max={200}
            suffix="%"
            onChange={(v) => updateParam("saturation", v)}
          />
          <SliderControl
            label="Warmth"
            value={artifact.params.warmth}
            min={-60}
            max={60}
            onChange={(v) => updateParam("warmth", v)}
          />
        </div>
      )}

      {artifact.note && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/8 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{artifact.note}</p>
        </div>
      )}
    </div>
  );
}

function SliderControl({
  label,
  value,
  min,
  max,
  suffix = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  onChange: (val: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-mono text-foreground">
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#f76b45] h-1.5 rounded-lg cursor-pointer"
      />
    </div>
  );
}
