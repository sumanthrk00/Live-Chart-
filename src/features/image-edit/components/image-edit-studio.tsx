"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Download,
  RotateCcw,
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  Undo2,
  Redo2,
  Sparkles,
  SlidersHorizontal,
  Crop,
  Layers,
  Type,
  Info,
} from "lucide-react";
import type { BackdropStyle, CropAspect, ImageEditArtifact, ImageEditParams } from "@/shared/types/chartbot";
import { applyCanvasImageEdits, DEFAULT_EDIT_PARAMS } from "@/features/image-edit/utils/image-edit-engine";
import { Button } from "@/shared/components/ui/button";
import { Badge } from "@/shared/components/ui/badge";
import { cn, downloadDataUrl, slugifyFilename } from "@/lib/utils";

interface ImageEditStudioProps {
  artifact: ImageEditArtifact;
  onUpdate: (updated: ImageEditArtifact) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

type ToolTab = "adjust" | "transform" | "backdrop" | "text";

const ASPECT_OPTIONS: { id: CropAspect; label: string }[] = [
  { id: "original", label: "Original" },
  { id: "1:1", label: "1:1" },
  { id: "16:9", label: "16:9" },
  { id: "4:3", label: "4:3" },
  { id: "9:16", label: "9:16" },
];

const BACKDROPS: { id: BackdropStyle; label: string; swatch: string }[] = [
  { id: "transparent", label: "Transparent", swatch: "checkerboard" },
  { id: "white", label: "White", swatch: "bg-white" },
  { id: "dark", label: "Obsidian", swatch: "bg-gradient-to-br from-zinc-800 to-black" },
  { id: "sunset", label: "Sunset", swatch: "bg-gradient-to-br from-[#ff6b4a] via-amber-500 to-rose-700" },
  { id: "ocean", label: "Ocean", swatch: "bg-gradient-to-br from-sky-400 via-blue-600 to-slate-900" },
];

const TEXT_COLORS = ["#ffffff", "#111117", "#ff6b4a", "#f59e0b", "#38bdf8"];

export function ImageEditStudio({ artifact, onUpdate, onNotify }: ImageEditStudioProps) {
  const [viewMode, setViewMode] = useState<"split" | "edited" | "original">("split");
  const [splitPos, setSplitPos] = useState(50);
  const [activeTab, setActiveTab] = useState<ToolTab>("adjust");
  const [processing, setProcessing] = useState(false);
  const [undoStack, setUndoStack] = useState<ImageEditParams[]>([]);
  const [redoStack, setRedoStack] = useState<ImageEditParams[]>([]);

  const debounceRef = useRef<number | null>(null);
  const artifactRef = useRef(artifact);
  artifactRef.current = artifact;

  // Reset undo/redo when switching to a different image
  useEffect(() => {
    setUndoStack([]);
    setRedoStack([]);
  }, [artifact.id]);

  const params: ImageEditParams = { ...DEFAULT_EDIT_PARAMS, ...artifact.params };

  const renderAndCommit = (nextParams: ImageEditParams, immediate = false, pushUndo = true) => {
    const latest = artifactRef.current;
    if (pushUndo) {
      setUndoStack((prev) => [...prev.slice(-14), { ...DEFAULT_EDIT_PARAMS, ...latest.params }]);
      setRedoStack([]);
    }
    onUpdate({ ...latest, params: nextParams });

    const run = async () => {
      setProcessing(true);
      try {
        const editedUrl = await applyCanvasImageEdits(latest.originalUrl, nextParams, "image/png");
        onUpdate({ ...artifactRef.current, params: nextParams, editedUrl });
      } catch {
        onNotify("Could not apply image edit.", "error");
      } finally {
        setProcessing(false);
      }
    };

    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    if (immediate) run();
    else debounceRef.current = window.setTimeout(run, 90);
  };

  const updateParam = <K extends keyof ImageEditParams>(
    key: K,
    value: ImageEditParams[K],
    immediate = false
  ) => {
    const nextParams: ImageEditParams = { ...DEFAULT_EDIT_PARAMS, ...artifactRef.current.params, [key]: value };
    renderAndCommit(nextParams, immediate, immediate);
  };

  const applyPreset = (label: string, patch: Partial<ImageEditParams>) => {
    const nextParams: ImageEditParams = { ...DEFAULT_EDIT_PARAMS, ...artifactRef.current.params, ...patch };
    renderAndCommit(nextParams, true, true);
    onNotify(`Applied "${label}" preset.`, "success");
  };

  const handleUndo = () => {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, { ...DEFAULT_EDIT_PARAMS, ...artifactRef.current.params }]);
    renderAndCommit(prev, true, false);
  };

  const handleRedo = () => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, { ...DEFAULT_EDIT_PARAMS, ...artifactRef.current.params }]);
    renderAndCommit(next, true, false);
  };

  const rotate90 = () => {
    const nextRot = (((params.rotation || 0) + 90) % 360) as 0 | 90 | 180 | 270;
    updateParam("rotation", nextRot, true);
  };

  const resetAll = () => {
    renderAndCommit({ ...DEFAULT_EDIT_PARAMS }, true, true);
    onNotify("Image edits reset to original.", "success");
  };

  const handleExport = async (fmt: "png" | "jpg" | "webp") => {
    setProcessing(true);
    try {
      const mime = fmt === "jpg" ? "image/jpeg" : fmt === "webp" ? "image/webp" : "image/png";
      const dataUrl = await applyCanvasImageEdits(artifact.originalUrl, params, mime);
      downloadDataUrl(dataUrl, `${slugifyFilename(artifact.title)}-edited.${fmt}`);
      onNotify(`Exported edited image as ${fmt.toUpperCase()}.`, "success");
    } catch {
      onNotify(`Could not export ${fmt.toUpperCase()}.`, "error");
    } finally {
      setProcessing(false);
    }
  };

  useEffect(() => {
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, []);

  return (
    <div className="flex flex-col h-full gap-3.5 p-4 sm:p-5 overflow-y-auto animate-rise">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-semibold tracking-tight truncate">
              {artifact.title}
            </h2>
            <Badge variant="secondary">Photo Editor</Badge>
            {processing && <Badge variant="info">Processing…</Badge>}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
            {artifact.instruction}
          </p>
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          <Button variant="ghost" size="icon-sm" onClick={handleUndo} disabled={!undoStack.length} title="Undo">
            <Undo2 className="w-3.5 h-3.5" />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={handleRedo} disabled={!redoStack.length} title="Redo">
            <Redo2 className="w-3.5 h-3.5" />
          </Button>
          <Button variant="outline" size="xs" onClick={resetAll}>
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </Button>
          <Button variant="outline" size="xs" onClick={() => handleExport("jpg")}>
            JPG
          </Button>
          <Button variant="outline" size="xs" onClick={() => handleExport("webp")}>
            WebP
          </Button>
          <Button size="xs" onClick={() => handleExport("png")} className="brand-gradient hover:opacity-90 text-white">
            <Download className="w-3.5 h-3.5" />
            PNG
          </Button>
        </div>
      </div>

      {/* View Mode Bar */}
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
            {artifact.appliedSummary.slice(0, 2).map((item, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1 rounded-full bg-accent text-accent-foreground px-2.5 py-0.5 text-[11px] font-medium"
              >
                <Sparkles className="w-3 h-3" />
                {item}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Canvas Stage */}
      <div className="relative flex-1 min-h-[260px] max-h-[420px] rounded-2xl border border-border checkerboard overflow-hidden flex items-center justify-center p-3">
        <div className="relative w-full h-full max-w-3xl flex items-center justify-center select-none">
          {viewMode === "original" && (
            <img src={artifact.originalUrl} alt="Original" className="max-h-full max-w-full object-contain rounded-lg" />
          )}
          {viewMode === "edited" && (
            <img src={artifact.editedUrl} alt="Edited" className="max-h-full max-w-full object-contain rounded-lg" />
          )}
          {viewMode === "split" && (
            <div className="relative w-full h-full flex items-center justify-center overflow-hidden rounded-lg">
              <img src={artifact.editedUrl} alt="Edited" className="max-h-full max-w-full object-contain pointer-events-none" />
              <div
                className="absolute inset-0 flex items-center justify-center pointer-events-none"
                style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
              >
                <img src={artifact.originalUrl} alt="Original" className="max-h-full max-w-full object-contain" />
              </div>
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_10px_rgba(0,0,0,0.6)] pointer-events-none"
                style={{ left: `${splitPos}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-white text-zinc-900 shadow-lg flex items-center justify-center text-[10px] font-bold">
                  ⇄
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={splitPos}
                onChange={(e) => setSplitPos(Number(e.target.value))}
                aria-label="Before and after comparison slider"
                className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
              />
              <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-medium pointer-events-none">
                Before
              </span>
              <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded brand-gradient text-white text-[10px] font-medium pointer-events-none">
                After
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Pro Tool Tabs */}
      <div className="rounded-2xl border border-border bg-card/85 overflow-hidden">
        <div className="flex items-center gap-1 p-1.5 border-b border-border/70 overflow-x-auto">
          {(
            [
              { id: "adjust", label: "Adjust & Presets", icon: SlidersHorizontal },
              { id: "transform", label: "Crop & Rotate", icon: Crop },
              { id: "backdrop", label: "Background", icon: Layers },
              { id: "text", label: "Text Overlay", icon: Type },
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

        <div className="p-3.5 text-xs">
          {activeTab === "adjust" && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "Transparent BG", patch: { removeBackground: true, bgThreshold: 38, backdrop: "transparent" as BackdropStyle } },
                  { label: "Soft Blue Light", patch: { blueLighting: 62, warmth: -20 } },
                  { label: "Neon Glow", patch: { neonGlow: true, contrast: 118, saturation: 138 } },
                  { label: "B&W Noir", patch: { grayscale: 100, contrast: 124, sepia: 0 } },
                  { label: "Vintage", patch: { sepia: 65, vignette: 38, grayscale: 0 } },
                  { label: "Bright Pop", patch: { brightness: 118, saturation: 140, contrast: 112 } },
                  { label: "Soft Blur", patch: { blur: params.blur > 0 ? 0 : 2.5 } },
                  { label: "Invert", patch: { invert: !params.invert } },
                ].map((p) => (
                  <button
                    key={p.label}
                    onClick={() => applyPreset(p.label, p.patch)}
                    className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-border bg-background/70 hover:border-primary/60 hover:bg-accent transition-all"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-3">
                <SliderControl label="Brightness" value={params.brightness} min={50} max={150} suffix="%" onChange={(v) => updateParam("brightness", v)} />
                <SliderControl label="Exposure" value={params.exposure ?? 0} min={-50} max={50} onChange={(v) => updateParam("exposure", v)} />
                <SliderControl label="Contrast" value={params.contrast} min={50} max={160} suffix="%" onChange={(v) => updateParam("contrast", v)} />
                <SliderControl label="Highlights" value={params.highlights ?? 0} min={-50} max={50} onChange={(v) => updateParam("highlights", v)} />
                <SliderControl label="Shadows" value={params.shadows ?? 0} min={-50} max={50} onChange={(v) => updateParam("shadows", v)} />
                <SliderControl label="Saturation" value={params.saturation} min={0} max={200} suffix="%" onChange={(v) => updateParam("saturation", v)} />
                <SliderControl label="Temperature" value={params.temperature ?? 0} min={-50} max={50} onChange={(v) => updateParam("temperature", v)} />
                <SliderControl label="Tint" value={params.tint ?? 0} min={-50} max={50} onChange={(v) => updateParam("tint", v)} />
                <SliderControl label="Warmth" value={params.warmth} min={-60} max={60} onChange={(v) => updateParam("warmth", v)} />
                <SliderControl label="Soft Blue Light" value={params.blueLighting} min={0} max={100} onChange={(v) => updateParam("blueLighting", v)} />
                <SliderControl label="Sharpen" value={params.sharpen ?? 0} min={0} max={100} onChange={(v) => updateParam("sharpen", v)} />
                <SliderControl label="Blur" value={params.blur} min={0} max={10} step={0.5} suffix="px" onChange={(v) => updateParam("blur", v)} />
                <SliderControl label="Vignette" value={params.vignette} min={0} max={100} onChange={(v) => updateParam("vignette", v)} />
              </div>
            </div>
          )}

          {activeTab === "transform" && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="xs" onClick={rotate90}>
                  <RotateCw className="w-3.5 h-3.5" />
                  Rotate 90° ({params.rotation}°)
                </Button>
                <Button
                  variant={params.flipHorizontal ? "secondary" : "outline"}
                  size="xs"
                  onClick={() => updateParam("flipHorizontal", !params.flipHorizontal, true)}
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                  Flip H
                </Button>
                <Button
                  variant={params.flipVertical ? "secondary" : "outline"}
                  size="xs"
                  onClick={() => updateParam("flipVertical", !params.flipVertical, true)}
                >
                  <FlipVertical2 className="w-3.5 h-3.5" />
                  Flip V
                </Button>
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-muted-foreground">Crop / Aspect Ratio</span>
                <div className="flex flex-wrap gap-1.5">
                  {ASPECT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => updateParam("aspectRatio", opt.id, true)}
                      className={cn(
                        "px-3 py-1 rounded-lg text-xs font-medium border transition-all",
                        params.aspectRatio === opt.id
                          ? "brand-gradient text-white border-transparent"
                          : "border-border text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "backdrop" && (
            <div className="space-y-3.5">
              <label className="flex items-center justify-between gap-2">
                <span className="font-medium">Remove Background (Alpha Cutout)</span>
                <input
                  type="checkbox"
                  checked={params.removeBackground}
                  onChange={(e) => updateParam("removeBackground", e.target.checked, true)}
                  className="h-4 w-4 accent-[#f76b45] rounded"
                />
              </label>

              {params.removeBackground && (
                <>
                  <SliderControl
                    label="Cutout Sensitivity"
                    value={params.bgThreshold}
                    min={10}
                    max={90}
                    onChange={(v) => updateParam("bgThreshold", v)}
                  />
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground">Replace Backdrop With</span>
                    <div className="flex flex-wrap gap-2">
                      {BACKDROPS.map((b) => (
                        <button
                          key={b.id}
                          onClick={() => updateParam("backdrop", b.id, true)}
                          className={cn(
                            "flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition-all",
                            params.backdrop === b.id
                              ? "border-primary bg-accent text-foreground"
                              : "border-border text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <span className={cn("w-4 h-4 rounded border border-border", b.swatch)} />
                          {b.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === "text" && (
            <div className="space-y-3">
              <input
                type="text"
                value={params.textOverlay}
                onChange={(e) => updateParam("textOverlay", e.target.value)}
                placeholder="Type watermark or caption text..."
                className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1">
                  {(["top", "center", "bottom"] as const).map((pos) => (
                    <button
                      key={pos}
                      onClick={() => updateParam("textPosition", pos, true)}
                      className={cn(
                        "px-2.5 py-1 rounded-lg text-[11px] capitalize border transition-colors",
                        params.textPosition === pos
                          ? "brand-gradient text-white border-transparent"
                          : "border-border text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {TEXT_COLORS.map((col) => (
                    <button
                      key={col}
                      onClick={() => updateParam("textColor", col, true)}
                      className={cn(
                        "w-6 h-6 rounded-full border-2 transition-transform",
                        params.textColor === col ? "border-primary scale-110" : "border-border"
                      )}
                      style={{ backgroundColor: col }}
                      title={col}
                    />
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] font-medium text-muted-foreground">Shape Overlay:</span>
                {(["none", "rect", "circle", "badge"] as const).map((shape) => (
                  <button
                    key={shape}
                    type="button"
                    onClick={() => updateParam("shapeOverlay", shape, true)}
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-[11px] capitalize border transition-colors",
                      (params.shapeOverlay ?? "none") === shape
                        ? "brand-gradient text-white border-transparent"
                        : "border-border text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {shape === "none" ? "None" : shape === "rect" ? "Frame" : shape === "circle" ? "Circle" : "Pill Badge"}
                  </button>
                ))}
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

function SliderControl({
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
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#f76b45] h-1.5 rounded-lg cursor-pointer"
      />
    </div>
  );
}
