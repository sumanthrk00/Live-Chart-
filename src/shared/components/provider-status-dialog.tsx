"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  X,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  KeyRound,
  Activity,
  Loader2,
} from "lucide-react";
import type {
  ProviderConnectionState,
  ProviderDefaults,
  ProviderStatus,
  ProviderTestResult,
} from "@/shared/types/chartbot";
import { cn } from "@/lib/utils";

interface ProviderStatusDialogProps {
  open: boolean;
  onClose: () => void;
}

const STATE_META: Record<
  ProviderConnectionState,
  {
    label: string;
    badgeClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  connected: {
    label: "Connected",
    badgeClass:
      "bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 border-emerald-500/30",
    icon: CheckCircle2,
  },
  disconnected: {
    label: "Disconnected",
    badgeClass:
      "bg-amber-500/12 text-amber-600 dark:text-amber-300 border-amber-500/30",
    icon: AlertTriangle,
  },
  configuration_required: {
    label: "Configuration required",
    badgeClass: "bg-muted text-muted-foreground border-border",
    icon: KeyRound,
  },
  request_failed: {
    label: "Request failed",
    badgeClass:
      "bg-rose-500/12 text-rose-600 dark:text-rose-300 border-rose-500/30",
    icon: XCircle,
  },
};

export function ProviderStatusDialog({ open, onClose }: ProviderStatusDialogProps) {
  const [status, setStatus] = useState<ProviderStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateDefault = async (patch: Partial<ProviderDefaults>) => {
    setSavingDefaults(true);
    try {
      const res = await fetch("/api/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (res.ok && data.defaults) {
        setStatus((prev) => (prev ? { ...prev, defaults: data.defaults } : prev));
      }
    } finally {
      setSavingDefaults(false);
    }
  };

  const runTest = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/status?test=1", { cache: "no-store" });
      if (!res.ok) throw new Error(`Status check failed (HTTP ${res.status})`);
      const data = (await res.json()) as ProviderStatus;
      setStatus(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not run connectivity test.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void runTest();
    }
  }, [open, runTest]);

  if (!open) return null;

  const providers: ProviderTestResult[] = status?.providers ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[620px] max-h-[86vh] flex flex-col rounded-3xl border border-border elevated-card overflow-hidden animate-rise"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl brand-gradient flex items-center justify-center text-white shadow-sm">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">AI Provider Status</h2>
              <p className="text-[11px] text-muted-foreground">
                Live server-side connectivity checks (API keys are never exposed to the browser)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void runTest()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card hover:bg-muted px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>{loading ? "Testing…" : "Re-test"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Provider Status"
              className="w-8 h-8 rounded-full flex items-center justify-center bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}

          {status?.usageSummary && (
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl border border-border bg-card/70 p-2.5">
                <p className="text-[10px] text-muted-foreground">Total Requests</p>
                <p className="text-sm font-bold font-mono">{status.usageSummary.totalRequests}</p>
              </div>
              <div className="rounded-xl border border-border bg-card/70 p-2.5">
                <p className="text-[10px] text-muted-foreground">Failed</p>
                <p className="text-sm font-bold font-mono text-rose-500">{status.usageSummary.failedRequests}</p>
              </div>
              <div className="rounded-xl border border-border bg-card/70 p-2.5">
                <p className="text-[10px] text-muted-foreground">Active Providers</p>
                <p className="text-sm font-bold font-mono">{Object.keys(status.usageSummary.byProvider).length}</p>
              </div>
            </div>
          )}

          {status?.defaults && (
            <div className="rounded-2xl border border-border bg-card/70 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Model & Provider Defaults</span>
                {savingDefaults && <span className="text-[10px] text-primary">Saving...</span>}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Text</span>
                  <select
                    value={status.defaults.textProvider}
                    onChange={(e) => void updateDefault({ textProvider: e.target.value as ProviderDefaults["textProvider"] })}
                    className="w-full h-8 rounded-lg border border-border bg-background px-2 text-[11px]"
                  >
                    <option value="auto">Auto</option>
                    <option value="gemini">Gemini</option>
                    <option value="openai">OpenAI</option>
                    <option value="anthropic">Anthropic</option>
                    <option value="groq">Groq</option>
                    <option value="openrouter">OpenRouter</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Image</span>
                  <select
                    value={status.defaults.imageProvider}
                    onChange={(e) => void updateDefault({ imageProvider: e.target.value as ProviderDefaults["imageProvider"] })}
                    className="w-full h-8 rounded-lg border border-border bg-background px-2 text-[11px]"
                  >
                    <option value="auto">Auto</option>
                    <option value="openai">OpenAI</option>
                    <option value="gemini">Gemini</option>
                    <option value="hf">Hugging Face</option>
                    <option value="pollinations">Pollinations</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Video</span>
                  <select
                    value={status.defaults.videoProvider}
                    onChange={(e) => void updateDefault({ videoProvider: e.target.value as ProviderDefaults["videoProvider"] })}
                    className="w-full h-8 rounded-lg border border-border bg-background px-2 text-[11px]"
                  >
                    <option value="auto">Auto</option>
                    <option value="fal">Fal.ai</option>
                    <option value="replicate">Replicate</option>
                    <option value="motion-studio">Motion Studio</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Embedding</span>
                  <select
                    value={status.defaults.embeddingProvider}
                    onChange={(e) => void updateDefault({ embeddingProvider: e.target.value as ProviderDefaults["embeddingProvider"] })}
                    className="w-full h-8 rounded-lg border border-border bg-background px-2 text-[11px]"
                  >
                    <option value="auto">Auto</option>
                    <option value="openai">OpenAI</option>
                    <option value="gemini">Gemini</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {loading && providers.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-center gap-2">
              <Loader2 className="w-6 h-6 text-primary animate-spin" />
              <p className="text-xs text-muted-foreground">
                Running live connectivity tests against configured AI providers…
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {providers.map((p) => {
                const meta = STATE_META[p.status];
                const Icon = meta.icon;
                return (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-border bg-card/70 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">{p.name}</p>
                        <p className="text-[11px] font-mono text-muted-foreground truncate">
                          Model: {p.model} · {p.capabilities.join(", ")}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold shrink-0",
                          meta.badgeClass
                        )}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {meta.label}
                      </span>
                    </div>

                    <p className="text-xs text-muted-foreground">{p.message}</p>

                    {p.setupInstructions && (
                      <div className="rounded-xl border border-border/70 bg-muted/40 px-3 py-2 text-[11px] text-foreground/85">
                        <span className="font-semibold">Setup: </span>
                        {p.setupInstructions}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
