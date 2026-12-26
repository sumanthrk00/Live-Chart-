"use client";

import React, { useRef, useState } from "react";
import {
  ArrowRightLeft,
  Download,
  FileText,
  Loader2,
  Presentation,
  Upload,
} from "lucide-react";
import type { DocumentArtifact, DocumentFormat } from "@/shared/types/chartbot";
import { cn, downloadFileUrl } from "@/lib/utils";

interface DocumentStudioProps {
  artifact: DocumentArtifact;
  onUpdate: (updated: DocumentArtifact) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

const FORMAT_META: Record<
  DocumentFormat,
  { label: string; ext: string; badgeClass: string }
> = {
  pdf: {
    label: "PDF Document",
    ext: ".pdf",
    badgeClass: "bg-rose-500/15 text-rose-500 border-rose-500/30",
  },
  pptx: {
    label: "PowerPoint Deck",
    ext: ".pptx",
    badgeClass: "bg-amber-500/15 text-amber-500 border-amber-500/30",
  },
  docx: {
    label: "Word Document",
    ext: ".docx",
    badgeClass: "bg-blue-500/15 text-blue-500 border-blue-500/30",
  },
};

export function DocumentStudio({
  artifact,
  onUpdate,
  onNotify,
}: DocumentStudioProps) {
  const [convertingTo, setConvertingTo] = useState<DocumentFormat | null>(null);
  const [uploadTarget, setUploadTarget] = useState<DocumentFormat>("pdf");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const meta = FORMAT_META[artifact.format];

  const handleConvertCurrent = async (targetFormat: DocumentFormat) => {
    if (convertingTo) return;
    setConvertingTo(targetFormat);
    try {
      const res = await fetch("/api/document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: `Convert ${artifact.title} to ${targetFormat.toUpperCase()}`,
          format: targetFormat,
          sourceFormat: artifact.format,
          title: artifact.title,
          subtitle: artifact.subtitle,
          sections: artifact.sections,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Conversion failed.");
      onUpdate(data.artifact);
      onNotify(`Converted to ${targetFormat.toUpperCase()} (${data.artifact.fileName})`, "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Conversion failed.", "error");
    } finally {
      setConvertingTo(null);
    }
  };

  const handleUploadAndConvert = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setConvertingTo(uploadTarget);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.readAsDataURL(file);
      });

      const res = await fetch("/api/document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: `Convert ${file.name} to ${uploadTarget.toUpperCase()}`,
          format: uploadTarget,
          sourceFileName: file.name,
          sourceFileDataUrl: dataUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "File conversion failed.");
      onUpdate(data.artifact);
      onNotify(`Converted ${file.name} to ${uploadTarget.toUpperCase()}`, "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "File conversion failed.", "error");
    } finally {
      setConvertingTo(null);
    }
  };

  return (
    <div className="h-full flex flex-col gap-4 overflow-y-auto pr-1">
      {/* Document Header & Download */}
      <div className="rounded-2xl border border-border bg-card/80 p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase",
                  meta.badgeClass
                )}
              >
                {artifact.format === "pptx" ? (
                  <Presentation className="w-3 h-3" />
                ) : (
                  <FileText className="w-3 h-3" />
                )}
                {artifact.format}
              </span>
              <span className="text-[11px] text-muted-foreground font-mono truncate">
                {artifact.fileName}
              </span>
            </div>
            <h3 className="text-base font-bold text-foreground leading-snug">
              {artifact.title}
            </h3>
            {artifact.subtitle && (
              <p className="text-xs text-muted-foreground">{artifact.subtitle}</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              void downloadFileUrl(artifact.fileUrl, artifact.fileName).catch(() =>
                onNotify("Could not download file.", "error")
              );
            }}
            className="inline-flex items-center gap-1.5 rounded-xl brand-gradient text-white px-3.5 py-2 text-xs font-semibold shadow-sm hover:opacity-95 transition-opacity shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download {artifact.format.toUpperCase()}
          </button>
        </div>

        {/* One-Click Format Conversion */}
        <div className="border-t border-border/70 pt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <ArrowRightLeft className="w-3.5 h-3.5 text-primary" />
            Convert between formats:
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(["pdf", "pptx", "docx"] as DocumentFormat[]).map((fmt) => {
              const isCurrent = artifact.format === fmt;
              const isBusy = convertingTo === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  disabled={Boolean(convertingTo)}
                  onClick={() => handleConvertCurrent(fmt)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors",
                    isCurrent
                      ? "border-primary/50 bg-primary/10 text-primary"
                      : "border-border bg-background hover:bg-muted text-foreground",
                    convertingTo && "opacity-60 cursor-wait"
                  )}
                >
                  {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                  {isCurrent ? `Rebuild ${fmt.toUpperCase()}` : `To ${fmt.toUpperCase()}`}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Upload & Convert Any File */}
      <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Convert an existing file:</span>{" "}
          Upload `.pdf`, `.pptx`, `.docx`, `.txt`, or `.md`
        </div>
        <div className="flex items-center gap-2">
          <select
            value={uploadTarget}
            onChange={(e) => setUploadTarget(e.target.value as DocumentFormat)}
            aria-label="Target conversion format"
            className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="pdf">To PDF</option>
            <option value="pptx">To PPTX</option>
            <option value="docx">To DOCX (Word)</option>
          </select>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.pptx,.docx,.txt,.md"
            className="hidden"
            onChange={handleUploadAndConvert}
          />
          <button
            type="button"
            disabled={Boolean(convertingTo)}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-border bg-card hover:bg-muted px-3 text-xs font-medium text-foreground transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-primary" />
            Upload & Convert
          </button>
        </div>
      </div>

      {/* Live Document / Slide Preview */}
      <div className="space-y-3 pb-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-1">
          {artifact.format === "pptx"
            ? `Slide Preview (${artifact.sections.length + 1} slides)`
            : `Document Outline (${artifact.sections.length} sections)`}
        </p>

        {artifact.format === "pptx" && (
          <div className="rounded-2xl border border-border bg-[#14151D] text-white p-5 shadow-md space-y-2 relative overflow-hidden">
            <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#EB5939]" />
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Slide 1 • Cover
            </span>
            <h4 className="text-lg font-bold">{artifact.title}</h4>
            {artifact.subtitle && (
              <p className="text-xs text-slate-300">{artifact.subtitle}</p>
            )}
          </div>
        )}

        {artifact.sections.map((section, idx) => (
          <div
            key={`${section.heading}-${idx}`}
            className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-2 relative overflow-hidden"
          >
            {artifact.format === "pptx" && (
              <div className="absolute left-0 right-0 top-0 h-1 bg-[#EB5939]" />
            )}
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-primary">{section.heading}</h4>
              {artifact.format === "pptx" && (
                <span className="text-[10px] font-mono text-muted-foreground">
                  Slide {idx + 2}
                </span>
              )}
            </div>
            {section.body && (
              <p className="text-xs leading-relaxed text-foreground/85">{section.body}</p>
            )}
            {section.bullets.length > 0 && (
              <ul className="space-y-1 pl-4 list-disc text-xs text-foreground/80">
                {section.bullets.map((b, bIdx) => (
                  <li key={bIdx}>{b}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
