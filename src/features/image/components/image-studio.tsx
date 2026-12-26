"use client";

import React, { useState } from "react";
import { Download, Film, Wand2, Maximize2, Minimize2, Info, Presentation, RefreshCw, Sparkles } from "lucide-react";
import type { ImageArtifact } from "@/shared/types/chartbot";
import { Button } from "@/shared/components/ui/button";
import { Badge } from "@/shared/components/ui/badge";
import { downloadImageAsPng, slugifyFilename } from "@/lib/utils";

interface ImageStudioProps {
  artifact: ImageArtifact;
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
  onSendToEditor,
  onAnimateAsVideo,
  onRegenerate,
  onVariation,
  onExportAsDocument,
  onNotify,
}: ImageStudioProps) {
  const [zoomed, setZoomed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const isHeartAnatomy = /\b(heart|cardiac)\b/i.test(artifact.prompt) &&
    /\b(diagram|picture|image|illustration|show|draw|example|anatomy|structure)\b/i.test(artifact.prompt);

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
          <Button variant="outline" size="icon-sm" onClick={() => setZoomed((z) => !z)} title="Toggle fit/zoom">
            {zoomed ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </Button>
          <Button size="xs" onClick={handleDownload} disabled={downloading}>
            <Download className="w-3.5 h-3.5" />
            {downloading ? "Exporting..." : "PNG"}
          </Button>
        </div>
      </div>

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
          {artifact.width}×{artifact.height} · {artifact.aspectRatio}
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
