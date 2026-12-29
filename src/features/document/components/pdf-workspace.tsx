"use client";

import React, { useRef, useState } from "react";
import {
  RotateCw,
  Scissors,
  Layers,
  Minimize2,
  ZoomIn,
  ZoomOut,
  Upload,
  Sparkles,
  Download,
  Loader2,
  ArrowUpDown,
} from "lucide-react";
import type { DocumentArtifact } from "@/shared/types/chartbot";
import { Button } from "@/shared/components/ui/button";
import { downloadFileUrl } from "@/lib/utils";

interface PdfWorkspaceProps {
  artifact: DocumentArtifact;
  onUpdate: (updated: DocumentArtifact) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

function parsePageList(input: string): number[] {
  const out: number[] = [];
  for (const part of input.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (trimmed.includes("-")) {
      const [a, b] = trimmed.split("-").map((n) => parseInt(n.trim(), 10));
      if (Number.isFinite(a) && Number.isFinite(b) && a <= b) {
        for (let p = a; p <= Math.min(b, a + 50); p++) out.push(p);
      }
    } else {
      const p = parseInt(trimmed, 10);
      if (Number.isFinite(p) && p >= 1) out.push(p);
    }
  }
  return out;
}

export function PdfWorkspace({ artifact, onUpdate, onNotify }: PdfWorkspaceProps) {
  const [zoom, setZoom] = useState(100);
  const [pagesInput, setPagesInput] = useState("1");
  const [busy, setBusy] = useState<string | null>(null);
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const mergeInputRef = useRef<HTMLInputElement | null>(null);
  const uploadPdfRef = useRef<HTMLInputElement | null>(null);

  const readFileAsDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ""));
      r.onerror = () => reject(new Error("Could not read PDF."));
      r.readAsDataURL(file);
    });

  const getCurrentPdfDataUrl = async (): Promise<string> => {
    if (artifact.fileUrl.startsWith("data:")) return artifact.fileUrl;
    const res = await fetch(artifact.fileUrl);
    const blob = await res.blob();
    return new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ""));
      r.onerror = () => reject(new Error("Could not load PDF bytes."));
      r.readAsDataURL(blob);
    });
  };

  const runPdfTool = async (
    action: "rotate" | "extract" | "reorder" | "merge" | "compress",
    extraDataUrls: string[] = []
  ) => {
    setBusy(action);
    try {
      const pdfDataUrl = await getCurrentPdfDataUrl();
      const pages = parsePageList(pagesInput);
      const res = await fetch("/api/pdf-tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          pdfDataUrl,
          extraPdfDataUrls: extraDataUrls,
          pages: pages.length > 0 ? pages : [1],
          angle: 90,
          fileName: artifact.fileName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "PDF operation failed.");
      onUpdate({
        ...artifact,
        fileName: data.fileName,
        fileUrl: data.fileUrl,
        note: `${action.toUpperCase()} complete (${data.pageCount} pages, ${Math.round(
          data.sizeBytes / 1024
        )} KB).`,
      });
      onNotify(`PDF ${action} complete (${data.pageCount} pages).`, "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "PDF operation failed.", "error");
    } finally {
      setBusy(null);
    }
  };

  const handleUploadPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    onUpdate({
      ...artifact,
      title: file.name.replace(/\.pdf$/i, ""),
      fileName: file.name,
      fileUrl: dataUrl,
      note: `Loaded ${file.name} (${Math.round(file.size / 1024)} KB)`,
    });
    onNotify(`Loaded ${file.name}`, "success");
  };

  const handleMergePdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    const urls = await Promise.all(files.map(readFileAsDataUrl));
    await runPdfTool("merge", urls);
  };

  const handleAskPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiQuestion.trim() || busy) return;
    setBusy("ai");
    try {
      const pdfDataUrl = await getCurrentPdfDataUrl();
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: aiQuestion.trim(),
          attachments: [
            {
              name: artifact.fileName,
              type: "pdf",
              mimeType: "application/pdf",
              dataUrl: pdfDataUrl,
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not analyze PDF.");
      setAiAnswer(data.reply);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "PDF AI failed.", "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-3 h-full">
      {/* PDF Operations Toolbar */}
      <div className="rounded-2xl border border-border bg-card/85 p-2.5 flex flex-wrap items-center gap-1.5 text-xs">
        <input ref={uploadPdfRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={handleUploadPdf} />
        <input ref={mergeInputRef} type="file" accept="application/pdf,.pdf" multiple className="hidden" onChange={handleMergePdf} />

        <Button type="button" variant="outline" size="xs" onClick={() => uploadPdfRef.current?.click()}>
          <Upload className="w-3.5 h-3.5" />
          Open PDF
        </Button>

        <div className="flex items-center gap-1 rounded-lg border border-border bg-background px-2 py-1">
          <span className="text-[10px] text-muted-foreground">Pages:</span>
          <input
            value={pagesInput}
            onChange={(e) => setPagesInput(e.target.value)}
            placeholder="1,2-3"
            className="w-16 bg-transparent text-[11px] font-mono outline-none"
            title="Page numbers or order, e.g. 1,3-5 or 3,1,2"
          />
        </div>

        <Button type="button" variant="outline" size="xs" onClick={() => void runPdfTool("rotate")} disabled={Boolean(busy)}>
          {busy === "rotate" ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCw className="w-3.5 h-3.5" />}
          Rotate 90°
        </Button>
        <Button type="button" variant="outline" size="xs" onClick={() => void runPdfTool("extract")} disabled={Boolean(busy)}>
          {busy === "extract" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Scissors className="w-3.5 h-3.5" />}
          Extract
        </Button>
        <Button type="button" variant="outline" size="xs" onClick={() => void runPdfTool("reorder")} disabled={Boolean(busy)}>
          {busy === "reorder" ? <Loader2 className="w-3 h-3 animate-spin" /> : <ArrowUpDown className="w-3.5 h-3.5" />}
          Reorder
        </Button>
        <Button type="button" variant="outline" size="xs" onClick={() => mergeInputRef.current?.click()} disabled={Boolean(busy)}>
          {busy === "merge" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
          Merge PDF
        </Button>
        <Button type="button" variant="outline" size="xs" onClick={() => void runPdfTool("compress")} disabled={Boolean(busy)}>
          {busy === "compress" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Minimize2 className="w-3.5 h-3.5" />}
          Compress
        </Button>

        <div className="ml-auto flex items-center gap-1">
          <Button type="button" variant="outline" size="xs" onClick={() => setZoom((z) => Math.max(60, z - 15))}>
            <ZoomOut className="w-3.5 h-3.5" />
          </Button>
          <span className="text-[11px] font-mono w-10 text-center">{zoom}%</span>
          <Button type="button" variant="outline" size="xs" onClick={() => setZoom((z) => Math.min(180, z + 15))}>
            <ZoomIn className="w-3.5 h-3.5" />
          </Button>
          <Button type="button" size="xs" onClick={() => void downloadFileUrl(artifact.fileUrl, artifact.fileName)}>
            <Download className="w-3.5 h-3.5" />
            PDF
          </Button>
        </div>
      </div>

      {/* AI PDF Q&A / Summarize */}
      <form onSubmit={handleAskPdf} className="flex gap-2">
        <input
          value={aiQuestion}
          onChange={(e) => setAiQuestion(e.target.value)}
          placeholder="Ask AI a question or summarize this PDF..."
          className="flex-1 h-9 rounded-xl border border-border bg-card px-3 text-xs outline-none focus:border-primary/50"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setAiQuestion("Summarize the key points and action items in this PDF.")}
        >
          Summarize
        </Button>
        <Button type="submit" size="sm" disabled={Boolean(busy)}>
          {busy === "ai" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          Ask AI
        </Button>
      </form>

      {aiAnswer && (
        <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 text-xs leading-relaxed whitespace-pre-wrap max-h-40 overflow-y-auto">
          {aiAnswer}
        </div>
      )}

      {/* PDF Live Preview */}
      <div className="flex-1 min-h-[340px] rounded-2xl border border-border bg-muted/30 overflow-auto p-2">
        <iframe
          src={artifact.fileUrl}
          title={artifact.fileName}
          style={{ width: `${zoom}%`, height: "100%", minHeight: "380px" }}
          className="mx-auto rounded-lg bg-white border border-border"
        />
      </div>
    </div>
  );
}
