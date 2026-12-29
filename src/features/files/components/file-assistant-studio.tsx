"use client";

import React, { useMemo, useRef, useState } from "react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import {
  Upload,
  FileText,
  Sparkles,
  Search,
  GitCompare,
  Trash2,
  X,
  Loader2,
  FileSpreadsheet,
  Image as ImageIcon,
  Film,
  BookmarkPlus,
} from "lucide-react";
import type { Attachment, ChartDatum } from "@/shared/types/chartbot";
import { Button } from "@/shared/components/ui/button";
import { cn, formatBytes, uid } from "@/lib/utils";

interface FileAssistantStudioProps {
  open: boolean;
  onClose: () => void;
  onSaveReport?: (title: string, content: string) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB
const SUPPORTED_EXT = /\.(pdf|docx|pptx|txt|md|csv|xlsx|xls|png|jpe?g|webp|gif|mp4|webm)$/i;

export function FileAssistantStudio({
  open,
  onClose,
  onSaveReport,
  onNotify,
}: FileAssistantStudioProps) {
  const [files, setFiles] = useState<Attachment[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [compareId, setCompareId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [question, setQuestion] = useState("");
  const [analysisOutput, setAnalysisOutput] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedFile = useMemo(
    () => files.find((f) => f.id === selectedId) ?? files[0] ?? null,
    [files, selectedId]
  );

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return files;
    return files.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.textContent ?? "").toLowerCase().includes(q) ||
        (f.columns ?? []).some((c) => c.toLowerCase().includes(q))
    );
  }, [files, searchQuery]);

  if (!open) return null;

  const handleFiles = async (fileList: FileList) => {
    const next: Attachment[] = [];
    for (const file of Array.from(fileList)) {
      if (!SUPPORTED_EXT.test(file.name)) {
        onNotify(`Unsupported format: ${file.name}`, "error");
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        onNotify(`${file.name} exceeds 20 MB limit.`, "error");
        continue;
      }
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".csv")) {
        const text = await file.text();
        const parsed = Papa.parse<ChartDatum>(text, { header: true, dynamicTyping: true, skipEmptyLines: true });
        next.push({
          id: uid("file"),
          name: file.name,
          type: "csv",
          mimeType: file.type || "text/csv",
          size: file.size,
          textContent: text.slice(0, 30_000),
          rows: parsed.data,
          columns: parsed.meta.fields ?? [],
        });
      } else if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: "array" });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<ChartDatum>(sheet);
        const columns = rows[0] ? Object.keys(rows[0]) : [];
        next.push({
          id: uid("file"),
          name: file.name,
          type: "excel",
          mimeType: file.type || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          size: file.size,
          rows,
          columns,
          textContent: JSON.stringify(rows.slice(0, 40), null, 2),
        });
      } else if (lower.endsWith(".txt") || lower.endsWith(".md")) {
        const text = await file.text();
        next.push({
          id: uid("file"),
          name: file.name,
          type: "txt",
          mimeType: file.type || "text/plain",
          size: file.size,
          textContent: text.slice(0, 40_000),
        });
      } else if (lower.endsWith(".mp4") || lower.endsWith(".webm")) {
        next.push({
          id: uid("file"),
          name: file.name,
          type: "video",
          mimeType: file.type || "video/mp4",
          size: file.size,
          objectUrl: URL.createObjectURL(file),
        });
      } else {
        const dataUrl = await new Promise<string>((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result || ""));
          r.readAsDataURL(file);
        });
        const type: Attachment["type"] = lower.endsWith(".pdf")
          ? "pdf"
          : lower.endsWith(".docx")
            ? "docx"
            : lower.endsWith(".pptx")
              ? "pptx"
              : "image";
        next.push({
          id: uid("file"),
          name: file.name,
          type,
          mimeType: file.type || "application/octet-stream",
          size: file.size,
          dataUrl,
        });
      }
    }
    if (next.length > 0) {
      setFiles((prev) => [...next, ...prev]);
      setSelectedId(next[0].id);
      onNotify(`Loaded ${next.length} file${next.length > 1 ? "s" : ""}.`, "success");
    }
  };

  const runAnalysis = async (promptText: string) => {
    if (!selectedFile || busy) return;
    setBusy(true);
    try {
      const compareFile = compareId ? files.find((f) => f.id === compareId) : null;
      const attachmentsToSend = [selectedFile, ...(compareFile && compareFile.id !== selectedFile.id ? [compareFile] : [])]
        .filter((f) => (f.type === "pdf" || f.type === "image") && f.dataUrl)
        .map((f) => ({
          name: f.name,
          type: f.type as "pdf" | "image",
          mimeType: f.mimeType,
          dataUrl: f.dataUrl!,
        }));

      const contextParts = [selectedFile, ...(compareFile ? [compareFile] : [])]
        .map((f) => {
          if (f.textContent) return `File "${f.name}" (${f.type}):\n${f.textContent.slice(0, 12_000)}`;
          if (f.rows) return `Spreadsheet "${f.name}" (${f.rows.length} rows, cols: ${(f.columns ?? []).join(", ")}):\n${JSON.stringify(f.rows.slice(0, 25))}`;
          return `File "${f.name}" (${f.type}, ${formatBytes(f.size)})`;
        })
        .join("\n\n");

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: promptText,
          tabularContext: contextParts,
          attachments: attachmentsToSend,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "File analysis failed.");
      setAnalysisOutput(data.reply);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Analysis failed.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-5" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[980px] h-[88vh] flex flex-col rounded-3xl border border-border elevated-card overflow-hidden animate-rise"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border/80">
          <div>
            <h2 className="text-base font-bold tracking-tight">AI File Assistant</h2>
            <p className="text-[11px] text-muted-foreground">
              Analyze, summarize, compare & extract insights from PDF, DOCX, PPTX, TXT, CSV, XLSX, Images & Video
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.pptx,.txt,.md,.csv,.xlsx,.xls,.png,.jpg,.jpeg,.webp,.gif,.mp4,.webm"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void handleFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <Button type="button" size="xs" onClick={() => inputRef.current?.click()}>
              <Upload className="w-3.5 h-3.5" />
              Upload Files
            </Button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 grid grid-cols-1 md:grid-cols-[260px_1fr] min-h-0">
          {/* File List */}
          <div className="border-r border-border/70 p-3 flex flex-col gap-2.5 overflow-y-auto">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search uploaded content..."
                className="w-full h-8 rounded-lg border border-border bg-background pl-8 pr-2.5 text-xs outline-none"
              />
            </div>
            {filteredFiles.length === 0 ? (
              <div className="text-center py-10 text-xs text-muted-foreground">
                Upload files to preview, search, compare, and analyze.
              </div>
            ) : (
              filteredFiles.map((f) => (
                <div
                  key={f.id}
                  onClick={() => setSelectedId(f.id)}
                  className={cn(
                    "group flex items-center justify-between gap-2 rounded-xl border p-2.5 cursor-pointer text-xs transition-colors",
                    selectedFile?.id === f.id
                      ? "border-primary bg-primary/10"
                      : "border-border/70 bg-card hover:bg-muted/60"
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {f.type === "image" ? (
                      <ImageIcon className="w-4 h-4 text-rose-400 shrink-0" />
                    ) : f.type === "video" ? (
                      <Film className="w-4 h-4 text-amber-400 shrink-0" />
                    ) : f.type === "csv" || f.type === "excel" ? (
                      <FileSpreadsheet className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                      <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium truncate">{f.name}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {f.type.toUpperCase()} · {formatBytes(f.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFiles((prev) => prev.filter((item) => item.id !== f.id));
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Preview + AI Actions */}
          <div className="p-4 flex flex-col gap-3 overflow-y-auto">
            {!selectedFile ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-muted-foreground text-xs">
                <Upload className="w-8 h-8 mb-2 opacity-40" />
                Select or upload a file to inspect metadata and run AI analysis.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/30 p-3 text-xs">
                  <div>
                    <p className="font-semibold">{selectedFile.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      Type: {selectedFile.mimeType} · Size: {formatBytes(selectedFile.size)}
                      {selectedFile.rows ? ` · ${selectedFile.rows.length} rows` : ""}
                    </p>
                  </div>
                  {files.length > 1 && (
                    <div className="flex items-center gap-1.5">
                      <GitCompare className="w-3.5 h-3.5 text-muted-foreground" />
                      <select
                        value={compareId ?? ""}
                        onChange={(e) => setCompareId(e.target.value || null)}
                        className="h-7 rounded-lg border border-border bg-background px-2 text-[11px]"
                      >
                        <option value="">Compare with...</option>
                        {files
                          .filter((f) => f.id !== selectedFile.id)
                          .map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Preview Area */}
                <div className="rounded-xl border border-border bg-card/70 p-3 max-h-48 overflow-auto text-xs">
                  {selectedFile.type === "image" && selectedFile.dataUrl ? (
                    <img src={selectedFile.dataUrl} alt={selectedFile.name} className="max-h-40 mx-auto rounded-lg" />
                  ) : selectedFile.type === "video" && selectedFile.objectUrl ? (
                    <video src={selectedFile.objectUrl} controls className="max-h-40 mx-auto rounded-lg" />
                  ) : selectedFile.textContent ? (
                    <pre className="whitespace-pre-wrap font-mono text-[11px] text-foreground/85">
                      {selectedFile.textContent.slice(0, 4000)}
                    </pre>
                  ) : (
                    <p className="text-muted-foreground">
                      Binary {selectedFile.type.toUpperCase()} file ready for AI analysis.
                    </p>
                  )}
                </div>

                {/* Quick AI Actions */}
                <div className="flex flex-wrap gap-1.5">
                  <Button type="button" variant="outline" size="xs" disabled={busy} onClick={() => void runAnalysis("Summarize this file clearly with key takeaways.")}>
                    Summarize
                  </Button>
                  <Button type="button" variant="outline" size="xs" disabled={busy} onClick={() => void runAnalysis("Extract the most important facts, metrics, entities, and action items.")}>
                    Extract Key Info
                  </Button>
                  <Button type="button" variant="outline" size="xs" disabled={busy} onClick={() => void runAnalysis("Generate a structured executive report based on this file.")}>
                    Generate Report
                  </Button>
                  {compareId && (
                    <Button type="button" variant="outline" size="xs" disabled={busy} onClick={() => void runAnalysis("Compare these two files: highlight similarities, differences, and key discrepancies.")}>
                      Compare Documents
                    </Button>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (question.trim()) void runAnalysis(question.trim());
                  }}
                  className="flex gap-2"
                >
                  <input
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Ask a question about the selected file(s)..."
                    className="flex-1 h-9 rounded-xl border border-border bg-background px-3 text-xs outline-none"
                  />
                  <Button type="submit" size="sm" disabled={busy}>
                    {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    Analyze
                  </Button>
                </form>

                {analysisOutput && (
                  <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-primary">AI Analysis Result</span>
                      {onSaveReport && (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => onSaveReport(`Analysis: ${selectedFile.name}`, analysisOutput)}
                        >
                          <BookmarkPlus className="w-3 h-3" />
                          Save Report
                        </Button>
                      )}
                    </div>
                    <div className="text-xs leading-relaxed whitespace-pre-wrap">{analysisOutput}</div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
