"use client";

import React from "react";
import { X, CheckCircle2, Sparkles, KeyRound } from "lucide-react";
import type { ProviderStatus } from "@/types/chartbot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface StatusDialogProps {
  open: boolean;
  status: ProviderStatus | null;
  onClose: () => void;
}

export function StatusDialog({ open, status, onClose }: StatusDialogProps) {
  if (!open) return null;

  const rows = status
    ? [
        { label: "Chat / Q&A", ...status.capabilities.chat },
        { label: "Charts", ...status.capabilities.chart },
        { label: "Image Gen", ...status.capabilities.image },
        { label: "Image Edit", ...status.capabilities.edit },
        { label: "Video Gen", ...status.capabilities.video },
      ]
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl border border-border elevated-card overflow-hidden animate-rise"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-semibold">AI Providers & Demo Mode</h3>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <p className="text-muted-foreground leading-relaxed">
            ChartBot works out-of-the-box with zero API keys using fast local engines and interactive Demo Mode studios. Add optional keys in <code className="px-1.5 py-0.5 rounded bg-muted font-mono">.env.local</code> to switch any feature to live cloud AI.
          </p>

          <div className="space-y-2">
            {rows.map((r) => (
              <div
                key={r.label}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{r.label}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{r.provider}</p>
                </div>
                <Badge variant={r.mode === "live" ? "live" : "demo"}>
                  {r.mode === "live" ? (
                    <>
                      <CheckCircle2 className="w-3 h-3" /> Live
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3 h-3" /> Demo
                    </>
                  )}
                </Badge>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-border bg-slate-950 text-slate-200 p-3.5 font-mono text-[11px] leading-relaxed overflow-x-auto">
            <p className="text-slate-400"># Copy .env.example → .env.local and add ANY key:</p>
            <p>GEMINI_API_KEY=your_google_ai_studio_key  # Chat + Charts + Images</p>
            <p>GROQ_API_KEY=your_groq_key                # Fast free-tier Chat</p>
            <p>OPENROUTER_API_KEY=your_openrouter_key    # Free/multi-model Chat</p>
            <p>OPENAI_API_KEY=your_openai_key            # Optional Chat</p>
            <p>HF_API_TOKEN=your_hugging_face_token      # Image Gen fallback</p>
            <p>FAL_KEY=your_fal_ai_video_key             # Live Video Gen</p>
          </div>
        </div>
      </div>
    </div>
  );
}
