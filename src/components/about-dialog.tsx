"use client";

import React from "react";
import { X, Sparkles, BarChart3, Film } from "lucide-react";

interface AboutDialogProps {
  open: boolean;
  onClose: () => void;
}

export function StarMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="13.5" stroke="currentColor" strokeWidth="4.2" />
      <ellipse
        cx="24"
        cy="24"
        rx="20.5"
        ry="7.5"
        transform="rotate(-32 24 24)"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.92"
      />
      <circle cx="24" cy="24" r="4.5" fill="currentColor" />
    </svg>
  );
}

export function AboutDialog({ open, onClose }: AboutDialogProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[420px] rounded-3xl border border-border elevated-card p-7 text-center animate-rise"
      >
        <button
          onClick={onClose}
          aria-label="Close About Orbyntra"
          className="absolute right-4 top-4 w-8 h-8 rounded-full flex items-center justify-center bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="mx-auto mb-3.5 w-14 h-14 rounded-2xl brand-gradient flex items-center justify-center text-white shadow-lg">
          <StarMark className="w-7 h-7" />
        </div>

        <h2 className="text-2xl font-bold tracking-tight">
          Orbyn<span className="brand-gradient-text">tra</span>
        </h2>
        <p className="text-xs text-muted-foreground mt-1">All-in-One AI Creative Suite</p>

        <p className="text-xs leading-relaxed text-muted-foreground mt-4">
          Ask any question, build interactive charts from prompts or CSV/Excel, generate AI imagery, edit photos with alpha cutout & lighting controls, and generate or edit videos with WebM export.
        </p>

        <div className="mt-5 space-y-2 text-left">
          <AboutItem
            icon={Sparkles}
            title="Smart Q&A Assistant"
            desc="Answers questions, explains concepts, and solves math cleanly"
          />
          <AboutItem
            icon={BarChart3}
            title="Charts & Image Studio"
            desc="Interactive charts, image generation, and Canvas photo editing"
          />
          <AboutItem
            icon={Film}
            title="Video Generation & Editing"
            desc="Trim, speed, filters, captions & real WebM export"
          />
        </div>

        <div className="mt-6 pt-3.5 border-t border-border flex items-center justify-between text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground">Orbyntra Studio</span>
          <span className="font-mono text-primary">v3.0</span>
        </div>
      </div>
    </div>
  );
}

function AboutItem({
  icon: Icon,
  title,
  desc,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  desc: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-border/80 bg-muted/40 px-3.5 py-2.5">
      <Icon className="w-4 h-4 text-primary shrink-0 mt-0.5" />
      <div className="min-w-0">
        <p className="text-xs font-semibold text-foreground">{title}</p>
        <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">{desc}</p>
      </div>
    </div>
  );
}
