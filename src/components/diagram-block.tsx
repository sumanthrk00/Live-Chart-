"use client";

import React, { useEffect, useId, useState } from "react";
import { useTheme } from "next-themes";
import { Check, Code2, Copy, Download, FileCode2, GitBranch } from "lucide-react";
import { downloadBlob } from "@/lib/utils";

interface DiagramBlockProps {
  chart: string;
}

/**
 * Safely sanitizes common minor LLM Mermaid quirks (e.g. stray HTML tags or smart quotes)
 * before passing to mermaid.render().
 */
function sanitizeMermaid(raw: string): string {
  return raw
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/<br\s*\/?>/gi, " ")
    .trim();
}

export function DiagramBlock({ chart }: DiagramBlockProps) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== "light";

  const [svg, setSvg] = useState<string>("");
  const [failed, setFailed] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);

  const cleaned = sanitizeMermaid(chart);

  useEffect(() => {
    let cancelled = false;

    const render = async () => {
      try {
        const mermaidMod = await import("mermaid");
        const mermaid = mermaidMod.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: isDark ? "dark" : "default",
          themeVariables: isDark
            ? {
                primaryColor: "#241e22",
                primaryTextColor: "#f6f5f2",
                primaryBorderColor: "#ff6b4a",
                lineColor: "#f59e0b",
                secondaryColor: "#1b1b26",
                tertiaryColor: "#14141c",
                fontFamily: "Inter, system-ui, sans-serif",
              }
            : {
                primaryColor: "#fff1ed",
                primaryTextColor: "#17171d",
                primaryBorderColor: "#eb5939",
                lineColor: "#e55335",
                secondaryColor: "#f5f3ee",
                tertiaryColor: "#ffffff",
                fontFamily: "Inter, system-ui, sans-serif",
              },
        });

        const uniqueId = `diag_${reactId}_${Math.random().toString(36).slice(2, 7)}`;
        const result = await mermaid.render(uniqueId, cleaned);
        if (!cancelled) {
          setSvg(result.svg);
          setFailed(false);
        }
      } catch {
        if (!cancelled) {
          setSvg("");
          setFailed(true);
        }
      }
    };

    render();
    return () => {
      cancelled = true;
    };
  }, [cleaned, isDark, reactId]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(cleaned);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadSvg = () => {
    if (!svg) return;
    downloadBlob(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), "orbyntra-diagram.svg");
  };

  const handleDownloadPng = () => {
    if (!svg) return;
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const w = Math.max(640, img.naturalWidth || 800);
      const h = Math.max(320, img.naturalHeight || 420);
      const canvas = document.createElement("canvas");
      canvas.width = (w + 48) * scale;
      canvas.height = (h + 48) * scale;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        return;
      }
      ctx.scale(scale, scale);
      ctx.fillStyle = isDark ? "#111117" : "#faf9f6";
      ctx.fillRect(0, 0, w + 48, h + 48);
      ctx.drawImage(img, 24, 24, w, h);
      canvas.toBlob((out) => {
        if (out) downloadBlob(out, "orbyntra-diagram.png");
        URL.revokeObjectURL(url);
      }, "image/png");
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  return (
    <div className="my-2.5 rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
      {/* Header Toolbar */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border/70 bg-muted/40 text-[11px]">
        <div className="flex items-center gap-1.5 font-semibold text-foreground">
          <GitBranch className="w-3.5 h-3.5 text-primary" />
          Diagram
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowCode((v) => !v)}
            className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            title="Toggle Mermaid code"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{showCode ? "Diagram" : "Code"}</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            title="Copy diagram code"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          {svg && (
            <>
              <button
                type="button"
                onClick={handleDownloadSvg}
                className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                title="Download SVG"
              >
                <FileCode2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleDownloadPng}
                className="flex items-center gap-1 px-2 py-1 rounded-lg brand-gradient text-white font-medium hover:opacity-90 transition-opacity"
                title="Download PNG"
              >
                <Download className="w-3 h-3" />
                <span className="hidden sm:inline">PNG</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Rendered SVG or Clean Code View */}
      {showCode || failed ? (
        <pre className="p-3.5 text-xs font-mono overflow-x-auto text-muted-foreground bg-background/50">
          <code>{cleaned}</code>
        </pre>
      ) : svg ? (
        <div
          className="p-4 overflow-x-auto flex justify-center [&>svg]:max-w-full [&>svg]:h-auto"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <div className="p-6 text-center text-xs text-muted-foreground">
          Rendering diagram…
        </div>
      )}
    </div>
  );
}
