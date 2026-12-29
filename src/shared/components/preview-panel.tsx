"use client";

import React from "react";
import { BarChart3, Image as ImageIcon, Wand2, Film, Sparkles, Loader2, X } from "lucide-react";
import type { ChartBotArtifact, GenerationKind, ImageArtifact } from "@/shared/types/chartbot";
import { ChartStudio } from "@/features/chart/components/chart-studio";
import { ImageStudio } from "@/features/image/components/image-studio";
import { ImageEditStudio } from "@/features/image-edit/components/image-edit-studio";
import { VideoStudio } from "@/features/video/components/video-studio";
import { DocumentStudio } from "@/features/document/components/document-studio";

interface PreviewPanelProps {
  artifact: ChartBotArtifact | null;
  loadingKind: GenerationKind | null;
  onUpdateArtifact: (updated: ChartBotArtifact) => void;
  onSendToEditor: (imageUrl: string, title: string) => void;
  onAnimateAsVideo: (imageUrl: string, title: string) => void;
  onRegenerateImage?: (artifact: ImageArtifact) => void;
  onVariationImage?: (artifact: ImageArtifact) => void;
  onExportChartAsDocument?: () => void;
  onExportImageAsDocument?: (title: string, prompt: string) => void;
  onQuickAction: (action: "chart" | "image" | "edit" | "video" | "document") => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
  onClose?: () => void;
}

const LOADING_LABELS: Record<Exclude<GenerationKind, "chat">, string> = {
  chart: "Analyzing data & building interactive chart…",
  image: "Generating high-resolution artwork…",
  edit: "Applying image edits & lighting…",
  video: "Composing animated video scene…",
  document: "Building & formatting document…",
  design: "Preparing AI Design Canvas…",
  files: "Analyzing uploaded files…",
};

export function PreviewPanel({
  artifact,
  loadingKind,
  onUpdateArtifact,
  onSendToEditor,
  onAnimateAsVideo,
  onRegenerateImage,
  onVariationImage,
  onExportChartAsDocument,
  onExportImageAsDocument,
  onQuickAction,
  onNotify,
  onClose,
}: PreviewPanelProps) {
  if (loadingKind && loadingKind !== "chat") {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center animate-fade-in">
        <div className="relative mb-5">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/25 flex items-center justify-center">
            <Loader2 className="w-7 h-7 text-primary animate-spin" />
          </div>
          <Sparkles className="w-4 h-4 text-cyan-400 absolute -top-1 -right-1 animate-pulse" />
        </div>
        <h3 className="text-base font-semibold tracking-tight">{LOADING_LABELS[loadingKind]}</h3>
        <p className="text-xs text-muted-foreground mt-1 max-w-xs">
          Preparing your live preview and export tools.
        </p>
        <div className="w-64 h-1.5 rounded-full bg-muted overflow-hidden mt-5">
          <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-purple-500 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!artifact) {
    const cards = [
      {
        id: "chart" as const,
        icon: BarChart3,
        title: "Interactive Charts",
        desc: "Bar, Line, Area, Pie, Scatter from prompt or CSV/Excel",
        color: "text-indigo-500 bg-indigo-500/10 border-indigo-500/20",
      },
      {
        id: "image" as const,
        icon: ImageIcon,
        title: "Image Generation",
        desc: "Create crisp visuals from natural language prompts",
        color: "text-cyan-500 bg-cyan-500/10 border-cyan-500/20",
      },
      {
        id: "edit" as const,
        icon: Wand2,
        title: "AI Image Editing",
        desc: "Transparent cutout, lighting & live before/after slider",
        color: "text-violet-500 bg-violet-500/10 border-violet-500/20",
      },
      {
        id: "video" as const,
        icon: Film,
        title: "Video Generation",
        desc: "5-second animated clips with real WebM export",
        color: "text-pink-500 bg-pink-500/10 border-pink-500/20",
      },
    ];

    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 text-center overflow-y-auto">
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-card/85 backdrop-blur px-3.5 py-1 text-[11px] font-medium text-foreground mb-5 shadow-sm">
          <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
          Interactive Live Preview Canvas
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight max-w-lg bg-gradient-to-br from-foreground via-foreground to-muted-foreground bg-clip-text">
          Create, inspect & export in real time
        </h2>
        <p className="text-sm text-muted-foreground mt-2.5 max-w-md leading-relaxed">
          Your charts, generated artwork, transparent cutouts, and animated videos render live on this studio canvas.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-8 w-full max-w-2xl text-left">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <button
                key={c.id}
                onClick={() => onQuickAction(c.id)}
                className="group relative rounded-2xl border border-border/80 bg-card/80 backdrop-blur-md p-5 hover:border-primary/45 hover:bg-card hover:shadow-[0_14px_34px_-14px_rgba(99,102,241,0.35)] hover:-translate-y-0.5 transition-all text-left overflow-hidden"
              >
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center mb-3.5 transition-transform group-hover:scale-105 ${c.color}`}>
                  <Icon className="w-[18px] h-[18px]" />
                </div>
                <h3 className="text-sm font-semibold group-hover:text-primary transition-colors">
                  {c.title}
                </h3>
                <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{c.desc}</p>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const closeButton = onClose ? (
    <button
      type="button"
      onClick={onClose}
      title="Close studio"
      aria-label="Close studio"
      className="absolute top-3 right-3 z-20 w-8 h-8 rounded-full border border-border bg-card/90 hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center shadow-sm transition-colors"
    >
      <X className="w-4 h-4" />
    </button>
  ) : null;

  if (artifact.kind === "chart") {
    return (
      <div className="relative flex-1 flex flex-col min-h-0">
        {closeButton}
        <ChartStudio
          artifact={artifact}
          onUpdate={(updated) => onUpdateArtifact(updated)}
          onExportAsDocument={onExportChartAsDocument}
          onNotify={onNotify}
        />
      </div>
    );
  }

  if (artifact.kind === "image") {
    return (
      <div className="relative flex-1 flex flex-col min-h-0">
        {closeButton}
        <ImageStudio
          artifact={artifact}
          onUpdate={(updated) => onUpdateArtifact(updated)}
          onSendToEditor={onSendToEditor}
          onAnimateAsVideo={onAnimateAsVideo}
          onRegenerate={onRegenerateImage}
          onVariation={onVariationImage}
          onExportAsDocument={onExportImageAsDocument}
          onNotify={onNotify}
        />
      </div>
    );
  }

  if (artifact.kind === "edit") {
    return (
      <div className="relative flex-1 flex flex-col min-h-0">
        {closeButton}
        <ImageEditStudio
          artifact={artifact}
          onUpdate={(updated) => onUpdateArtifact(updated)}
          onNotify={onNotify}
        />
      </div>
    );
  }

  if (artifact.kind === "document") {
    return (
      <div className="relative flex-1 flex flex-col min-h-0">
        {closeButton}
        <DocumentStudio
          artifact={artifact}
          onUpdate={(updated) => onUpdateArtifact(updated)}
          onNotify={onNotify}
        />
      </div>
    );
  }

  return (
    <div className="relative flex-1 flex flex-col min-h-0">
      {closeButton}
      <VideoStudio
        artifact={artifact}
        onUpdate={(updated) => onUpdateArtifact(updated)}
        onNotify={onNotify}
      />
    </div>
  );
}
