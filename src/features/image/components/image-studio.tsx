"use client";

import React, { useRef, useState } from "react";
import {
  Download,
  Film,
  Wand2,
  Maximize2,
  Minimize2,
  Info,
  Presentation,
  RefreshCw,
  Sparkles,
  Copy,
  Check,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import type { ImageArtifact } from "@/shared/types/chartbot";
import { Button } from "@/shared/components/ui/button";
import { Badge } from "@/shared/components/ui/badge";
import { copyTextToClipboard, downloadImageAsPng, slugifyFilename, cn } from "@/lib/utils";

interface ImageStudioProps {
  artifact: ImageArtifact;
  onUpdate?: (updated: ImageArtifact) => void;
  onSendToEditor: (imageUrl: string, title: string) => void;
  onAnimateAsVideo: (imageUrl: string, title: string) => void;
  onRegenerate?: (artifact: ImageArtifact) => void;
  onVariation?: (artifact: ImageArtifact) => void;
  onExportAsDocument?: (title: string, prompt: string) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

async function handleDownloadHelper(
  url: string,
  title: string,
  width: number,
  height: number
) {
  await downloadImageAsPng(url, `${slugifyFilename(title)}.png`, width, height);
}

export function ImageStudio({
  artifact,
  onUpdate,
  onSendToEditor,
  onAnimateAsVideo,
  onRegenerate,
  onVariation,
  onExportAsDocument,
  onNotify,
}: ImageStudioProps) {
  const [zoomed, setZoomed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [genPrompt, setGenPrompt] = useState(artifact.prompt);
  const [styleTag, setStyleTag] = useState(artifact.styleTag || "Photorealistic");
  const [aspectRatio, setAspectRatio] = useState<ImageArtifact["aspectRatio"]>(artifact.aspectRatio);
  const [quality, setQuality] = useState<"low" | "medium" | "high">(
    artifact.quality === "low" || artifact.quality === "high" ? artifact.quality : "medium"
  );
  const [count, setCount] = useState(1);
  const [refImage, setRefImage] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [batchResults, setBatchResults] = useState<ImageArtifact[]>([]);
  const refInputRef = useRef<HTMLInputElement | null>(null);

  const handleAdvancedGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!genPrompt.trim() || generating) return;
    setGenerating(true);
    try {
      const styledPrompt = `${genPrompt.trim()}, ${styleTag.toLowerCase()} style`;
      const created: ImageArtifact[] = [];
      for (let i = 0; i < count; i++) {
        const res = await fetch("/api/image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: styledPrompt,
            aspectRatio,
            quality,
            referenceImageUrl: refImage || undefined,
            variationSeed: i > 0 ? Math.floor(Math.random() * 99999) : undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Image generation failed.");
        if (data.artifact) created.push(data.artifact);
      }
      if (created.length > 0) {
        setBatchResults((prev) => [...created, ...prev].slice(0, 12));
        onUpdate?.(created[0]);
        onNotify(`Generated ${created.length} image${created.length > 1 ? "s" : ""}.`, "success");
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Image generation failed.", "error");
    } finally {
      setGenerating(false);
    }
  };
  const formatExt = (artifact.outputFormat || "png") === "jpeg" ? "jpg" : (artifact.outputFormat || "png");
  const isHeartAnatomy = /\b(heart|cardiac)\b/i.test(artifact.prompt) &&
    /\b(diagram|picture|image|illustration|show|draw|example|anatomy|structure)\b/i.test(artifact.prompt);

  const handleCopyPrompt = async () => {
    const ok = await copyTextToClipboard(artifact.prompt);
    if (ok) {
      setCopiedPrompt(true);
      onNotify("Prompt copied to clipboard.", "success");
      window.setTimeout(() => setCopiedPrompt(false), 1600);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await handleDownloadHelper(artifact.imageUrl, artifact.title, artifact.width, artifact.height);
      onNotify("Image downloaded as PNG.", "success");
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "Download failed.", "error");
    } finally {
      setDownloading(false);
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
              {artifact.mode === "live" ? "Live AI" : "Demo Mode"}
            </Badge>
            {artifact.styleTag && <Badge variant="secondary">{artifact.styleTag}</Badge>}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
            {artifact.prompt}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Button
            variant={showControls ? "secondary" : "outline"}
            size="xs"
            onClick={() => setShowControls((v) => !v)}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Studio Controls
          </Button>
          {onRegenerate && (
            <Button
              variant="outline"
              size="xs"
              onClick={() => onRegenerate(artifact)}
              title="Regenerate this image"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Regenerate
            </Button>
          )}
          {onVariation && (
            <Button
              variant="outline"
              size="xs"
              onClick={() => onVariation(artifact)}
              title="Generate a fresh variation"
            >
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              Variation
            </Button>
          )}
          <Button
            variant="outline"
            size="xs"
            onClick={() => onSendToEditor(artifact.imageUrl, artifact.title)}
          >
            <Wand2 className="w-3.5 h-3.5" />
            Edit Image
          </Button>
          <Button
            variant="outline"
            size="xs"
            onClick={() => onAnimateAsVideo(artifact.imageUrl, artifact.title)}
          >
            <Film className="w-3.5 h-3.5" />
            Animate
          </Button>
          {onExportAsDocument && (
            <Button
              variant="outline"
              size="xs"
              onClick={() => onExportAsDocument(artifact.title, artifact.prompt)}
              title="Convert this visual concept into a PowerPoint slide deck"
            >
              <Presentation className="w-3.5 h-3.5 text-amber-500" />
              To Slides
            </Button>
          )}
          <Button variant="outline" size="xs" onClick={handleCopyPrompt} title="Copy prompt">
            {copiedPrompt ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedPrompt ? "Copied" : "Copy Prompt"}
          </Button>
          <Button variant="outline" size="icon-sm" onClick={() => setZoomed((z) => !z)} title="Toggle fit/zoom">
            {zoomed ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </Button>
          <Button size="xs" onClick={handleDownload} disabled={downloading}>
            <Download className="w-3.5 h-3.5" />
            {downloading ? "Exporting..." : formatExt.toUpperCase()}
          </Button>
        </div>
      </div>

      {/* Advanced Generation Controls */}
      {showControls && (
        <form
          onSubmit={handleAdvancedGenerate}
          className="rounded-2xl border border-border bg-card/85 p-3.5 space-y-3 text-xs"
        >
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={genPrompt}
              onChange={(e) => setGenPrompt(e.target.value)}
              placeholder="Describe the image to generate..."
              className="flex-1 h-9 rounded-xl border border-border bg-background px-3 text-xs outline-none focus:border-primary/50"
            />
            <Button type="submit" size="sm" disabled={generating}>
              <Sparkles className="w-3.5 h-3.5" />
              {generating ? "Generating..." : `Generate (${count})`}
            </Button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-muted-foreground">Style</span>
              <select
                value={styleTag}
                onChange={(e) => setStyleTag(e.target.value)}
                className="w-full h-8 rounded-lg border border-border bg-background px-2 text-xs"
              >
                {["Photorealistic", "3D Render", "Illustration", "Cinematic", "Minimalist", "Anime", "Oil Painting"].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-muted-foreground">Aspect Ratio</span>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as ImageArtifact["aspectRatio"])}
                className="w-full h-8 rounded-lg border border-border bg-background px-2 text-xs"
              >
                {(["1:1", "16:9", "9:16", "4:3", "3:4"] as const).map((ar) => (
                  <option key={ar} value={ar}>{ar}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-muted-foreground">Quality</span>
              <select
                value={quality}
                onChange={(e) => setQuality(e.target.value as "low" | "medium" | "high")}
                className="w-full h-8 rounded-lg border border-border bg-background px-2 text-xs"
              >
                <option value="low">Fast (Low)</option>
                <option value="medium">Balanced (Medium)</option>
                <option value="high">High Detail</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-muted-foreground">Images</span>
              <select
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full h-8 rounded-lg border border-border bg-background px-2 text-xs"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>{n} image{n > 1 ? "s" : ""}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <input
              ref={refInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                const reader = new FileReader();
                reader.onload = () => setRefImage(String(reader.result || ""));
                reader.readAsDataURL(f);
              }}
            />
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="xs" onClick={() => refInputRef.current?.click()}>
                <Upload className="w-3 h-3" />
                {refImage ? "Change Reference" : "Reference Image"}
              </Button>
              {refImage && (
                <button
                  type="button"
                  onClick={() => setRefImage(null)}
                  className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  <X className="w-3 h-3" />
                  Clear reference
                </button>
              )}
            </div>
            {batchResults.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {batchResults.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onUpdate?.(b)}
                    className={cn(
                      "w-8 h-8 rounded-lg overflow-hidden border transition-all shrink-0",
                      b.id === artifact.id ? "border-primary ring-2 ring-primary/40" : "border-border opacity-75 hover:opacity-100"
                    )}
                  >
                    <img src={b.imageUrl} alt={b.title} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </form>
      )}

      {/* Image Canvas */}
      <div className="relative flex-1 min-h-[300px] flex items-center justify-center rounded-2xl border border-border bg-muted/30 overflow-hidden p-3">
        <img
          src={artifact.imageUrl}
          alt={artifact.prompt}
          onClick={() => setZoomed((z) => !z)}
          className={`rounded-xl shadow-lg transition-transform duration-300 cursor-zoom-in ${isHeartAnatomy && !zoomed ? "animate-heartbeat" : ""} ${
            zoomed ? "max-w-none scale-125 cursor-zoom-out" : "max-h-full max-w-full object-contain"
          }`}
        />
        <span className="absolute bottom-3 right-3 rounded-full bg-background/80 backdrop-blur px-2.5 py-1 text-[10px] font-mono border border-border text-muted-foreground">
          {artifact.width}×{artifact.height} · {artifact.aspectRatio} · {formatExt.toUpperCase()} · {artifact.modelUsed || artifact.provider}
        </span>
      </div>

      {/* Provider / Demo notice */}
      {artifact.note && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/8 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{artifact.note}</p>
        </div>
      )}
    </div>
  );
}
