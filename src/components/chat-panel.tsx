"use client";

import React, { useEffect, useRef, useState } from "react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import {
  ArrowUp,
  ArrowUpRight,
  Paperclip,
  X,
  Copy,
  Check,
  Pencil,
  Mic,
  MicOff,
  BarChart3,
  Image as ImageIcon,
  Wand2,
  Film,
  Sparkles,
  AlertCircle,
  Loader2,
  FileSpreadsheet,
  FileText,
  Upload,
  Scissors,
  MessageSquare,
} from "lucide-react";
import type { Attachment, ChartBotArtifact, ChartDatum, ChatMessage, GenerationKind } from "@/types/chartbot";
import { cn, formatBytes, uid } from "@/lib/utils";
import { StarMark } from "@/components/about-dialog";
import { KindIcon } from "@/components/history-sidebar";
import { DiagramBlock } from "@/components/diagram-block";

interface ChatPanelProps {
  messages: ChatMessage[];
  mode: GenerationKind | "auto";
  onModeChange: (m: GenerationKind | "auto") => void;
  attachments: Attachment[];
  onAddAttachments: (files: Attachment[]) => void;
  onRemoveAttachment: (id: string) => void;
  isLoading: boolean;
  onSend: (prompt: string) => void;
  onSelectArtifact: (artifact: ChartBotArtifact) => void;
  onQuickExample: (kind: "chart" | "image" | "edit" | "video") => void;
  onQuickOpenAttachment: (att: Attachment) => void;
  onAskAttachment: (att: Attachment) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<SpeechRecognitionResultLike> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\[[^\]]+\]\(https?:\/\/[^)]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("[")) {
      const lm = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
      if (lm) {
        parts.push(
          <a
            key={k++}
            href={lm[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-primary hover:underline font-medium text-sm"
          >
            {lm[1]}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        );
      }
    } else if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={k++} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={k++}
          className="px-1.5 py-0.5 rounded-md bg-muted border border-border/60 font-mono text-[12.5px] text-foreground"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={k++} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts;
}

function FormattedMessage({ content }: { content: string }) {
  const segments = content.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-2.5 break-words">
      {segments.map((seg, sIdx) => {
        if (seg.startsWith("```") && seg.endsWith("```")) {
          const langMatch = seg.match(/^```([a-zA-Z0-9_-]*)\r?\n/);
          const lang = (langMatch?.[1] || "").toLowerCase();
          const inner = seg.slice(3, -3).replace(/^[a-zA-Z0-9_-]*\r?\n/, "").trim();
          if (lang === "mermaid" && inner) {
            return <DiagramBlock key={sIdx} chart={inner} />;
          }
          return (
            <pre
              key={sIdx}
              className="rounded-2xl bg-card border border-border p-4 text-[13px] font-mono overflow-x-auto text-foreground"
            >
              <code>{inner}</code>
            </pre>
          );
        }
        const lines = seg.split("\n");
        return (
          <div key={sIdx} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              if (!line.trim()) return <div key={lIdx} className="h-1" />;
              if (/^[-•]\s+/.test(line.trim())) {
                return (
                  <div key={lIdx} className="flex gap-2.5 pl-1">
                    <span className="text-primary font-bold">•</span>
                    <span>{renderInlineMarkdown(line.trim().replace(/^[-•]\s+/, ""))}</span>
                  </div>
                );
              }
              return <p key={lIdx}>{renderInlineMarkdown(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

export function ChatPanel({
  messages,
  mode,
  onModeChange,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  isLoading,
  onSend,
  onSelectArtifact,
  onQuickExample,
  onQuickOpenAttachment,
  onAskAttachment,
  onNotify,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const [dragging, setDragging] = useState(false);
  const [editingPromptId, setEditingPromptId] = useState<string | null>(null);
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceStarting, setVoiceStarting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const speechRecognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const isEmpty = messages.length === 0;

  const replaceComposerAttachments = (next: Attachment[]) => {
    attachments.forEach((attachment) => onRemoveAttachment(attachment.id));
    if (next.length > 0) onAddAttachments(next);
  };

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isLoading]);

  useEffect(() => () => speechRecognitionRef.current?.stop(), []);

  const copyPrompt = async (id: string, prompt: string) => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedPromptId(id);
      window.setTimeout(() => setCopiedPromptId((current) => current === id ? null : current), 1600);
    } catch {
      onNotify("Could not copy this prompt. Check clipboard permissions.", "error");
    }
  };

  const toggleVoiceNote = async () => {
    if (speechRecognitionRef.current) {
      speechRecognitionRef.current.stop();
      speechRecognitionRef.current = null;
      setVoiceListening(false);
      return;
    }

    if (!window.isSecureContext) {
      onNotify("Voice notes need a secure page. Open the app on HTTPS or localhost, then try again.", "error");
      return;
    }

    const speechWindow = window as unknown as Window & {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const SpeechRecognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      onNotify("Voice notes are not supported in this browser. You can still type your prompt.", "error");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      onNotify("This browser cannot access a microphone. Try a current version of Chrome or Edge.", "error");
      return;
    }

    setVoiceStarting(true);
    try {
      const permissionStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      permissionStream.getTracks().forEach((track) => track.stop());
    } catch (error) {
      setVoiceStarting(false);
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        onNotify("Microphone access is blocked. Allow it in the site permissions beside the address bar, then try Voice note again.", "error");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        onNotify("No microphone was found. Connect or enable a microphone, then try again.", "error");
      } else {
        onNotify("Could not access the microphone. Check the device connection and browser permissions.", "error");
      }
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = navigator.language || "en-US";
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const phrases: string[] = [];
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (event.results[i].isFinal) phrases.push(event.results[i][0].transcript.trim());
      }
      const transcript = phrases.filter(Boolean).join(" ");
      if (transcript) {
        setInput((current) => `${current}${current && !/\s$/.test(current) ? " " : ""}${transcript}`);
      }
    };
    recognition.onerror = (event) => {
      speechRecognitionRef.current = null;
      setVoiceListening(false);
      setVoiceStarting(false);
      const messages: Record<string, string> = {
        "not-allowed": "Microphone access is blocked. Allow it in the site permissions beside the address bar, then try again.",
        "service-not-allowed": "The browser's speech service is blocked. Try Chrome or Edge and allow microphone access for this site.",
        "audio-capture": "No microphone is available. Connect or enable a microphone, then try again.",
        network: "Speech recognition could not reach its service. Check your internet connection and try again.",
        "no-speech": "No speech was detected. Press Voice note and speak clearly, then stop when you are done.",
      };
      if (event.error !== "aborted") {
        onNotify(messages[event.error] || `Voice input stopped (${event.error}). Check microphone permissions and try again.`, "error");
      }
    };
    recognition.onend = () => {
      speechRecognitionRef.current = null;
      setVoiceListening(false);
      setVoiceStarting(false);
    };
    speechRecognitionRef.current = recognition;
    try {
      recognition.start();
      setVoiceListening(true);
      setVoiceStarting(false);
    } catch {
      speechRecognitionRef.current = null;
      setVoiceListening(false);
      setVoiceStarting(false);
      onNotify("Could not start the microphone. Check browser permission and try again.", "error");
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!input.trim() && attachments.length === 0) || isLoading) return;
    const text =
      input.trim() ||
      (attachments.some((a) => a.type === "csv" || a.type === "excel")
        ? `Create a bar chart visualizing ${attachments[0].name}`
        : attachments.some((a) => a.type === "video")
          ? `Edit uploaded video ${attachments[0].name}`
          : `Please describe the attached ${attachments.some((a) => a.type === "pdf") ? "PDF" : "image"} and answer my questions about it.`);
    onSend(text);
    setInput("");
    setEditingPromptId(null);
  };

  const processFiles = async (fileList: FileList | File[]) => {
    const selectedFiles = Array.from(fileList);
    const availableSlots = Math.max(0, 4 - attachments.length);
    if (selectedFiles.length > availableSlots) {
      onNotify("You can attach up to 4 files at a time.", "error");
    }
    const files = selectedFiles.slice(0, availableSlots);
    const parsed: Attachment[] = [];

    for (const file of files) {
      const lower = file.name.toLowerCase();
      const imageFile = ["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type) || /\.(png|jpe?g|webp|gif)$/i.test(lower);
      const videoFile = ["video/mp4", "video/webm", "video/quicktime"].includes(file.type) || /\.(mp4|webm|mov)$/i.test(lower);
      try {
        if (file.size > 8 * 1024 * 1024) {
          onNotify(`"${file.name}" is over the 8 MB per-file upload limit.`, "error");
          continue;
        }
        if (lower.endsWith(".csv")) {
          const text = await file.text();
          const result = Papa.parse<ChartDatum>(text, {
            header: true,
            dynamicTyping: true,
            skipEmptyLines: true,
          });
          const rows = result.data.filter((r) => Object.keys(r).length > 0);
          const columns = result.meta.fields ?? Object.keys(rows[0] ?? {});
          if (rows.length === 0) {
            onNotify(`"${file.name}" contained no readable rows.`, "error");
            continue;
          }
          parsed.push({
            id: uid("att"),
            name: file.name,
            type: "csv",
            mimeType: "text/csv",
            size: file.size,
            rows,
            columns,
          });
          onNotify(`Loaded CSV "${file.name}" (${rows.length} rows).`, "success");
        } else if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
          const buf = await file.arrayBuffer();
          const wb = XLSX.read(buf, { type: "array" });
          const sheet = wb.Sheets[wb.SheetNames[0]];
          const rows = XLSX.utils.sheet_to_json<ChartDatum>(sheet, { defval: "" });
          const columns = rows.length ? Object.keys(rows[0]) : [];
          if (rows.length === 0) {
            onNotify(`"${file.name}" had an empty first sheet.`, "error");
            continue;
          }
          parsed.push({
            id: uid("att"),
            name: file.name,
            type: "excel",
            mimeType: file.type || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            size: file.size,
            rows,
            columns,
          });
          onNotify(`Loaded Excel "${file.name}" (${rows.length} rows).`, "success");
        } else if (imageFile) {
          const mimeType = file.type || (/\.png$/i.test(lower) ? "image/png" : /\.webp$/i.test(lower) ? "image/webp" : /\.gif$/i.test(lower) ? "image/gif" : "image/jpeg");
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error("Failed to read image."));
            reader.readAsDataURL(file);
          });
          parsed.push({
            id: uid("att"),
            name: file.name,
            type: "image",
            mimeType,
            size: file.size,
            dataUrl,
          });
          onNotify(`Attached image "${file.name}".`, "success");
        } else if (file.type === "application/pdf" || lower.endsWith(".pdf")) {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error("Failed to read PDF."));
            reader.readAsDataURL(file);
          });
          parsed.push({
            id: uid("att"),
            name: file.name,
            type: "pdf",
            mimeType: "application/pdf",
            size: file.size,
            dataUrl,
          });
          onNotify(`Attached PDF "${file.name}". Ask a question to analyze it.`, "success");
        } else if (videoFile) {
          const objectUrl = URL.createObjectURL(file);
          parsed.push({
            id: uid("att"),
            name: file.name,
            type: "video",
            mimeType: file.type || "video/mp4",
            size: file.size,
            objectUrl,
          });
          onNotify(`Loaded video "${file.name}" for editing.`, "success");
        } else {
          onNotify(`Unsupported file: ${file.name}. Supported: PDF, PNG, JPG, WebP, GIF, CSV, XLS/XLSX, MP4, WebM, MOV.`, "error");
        }
      } catch (err) {
        onNotify(
          err instanceof Error ? err.message : `Could not parse "${file.name}".`,
          "error"
        );
      }
    }

    if (parsed.length > 0) onAddAttachments(parsed);
  };

  const composer = (
    <div className="w-full space-y-2.5">
      {editingPromptId && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 text-foreground">
            <Pencil className="h-3.5 w-3.5 text-primary" />
            Editing prompt · submit to resend it
          </span>
          <button
            type="button"
            onClick={() => {
              setEditingPromptId(null);
              setInput("");
              replaceComposerAttachments([]);
            }}
            className="rounded-md px-2 py-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            Cancel
          </button>
        </div>
      )}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-1">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="flex items-center gap-1.5 rounded-full border border-border bg-card pl-2 pr-1.5 py-1 text-xs shadow-sm"
            >
              {att.type === "image" && att.dataUrl ? (
                <img src={att.dataUrl} alt={att.name} className="w-4 h-4 rounded-full object-cover" />
              ) : att.type === "video" ? (
                <Film className="w-3.5 h-3.5 text-amber-500" />
              ) : att.type === "pdf" ? (
                <FileText className="w-3.5 h-3.5 text-rose-500" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-400" />
              )}
              <span className="max-w-[140px] truncate font-medium">{att.name}</span>
              <span className="text-muted-foreground text-[10px]">
                {att.rows ? `${att.rows.length} rows` : formatBytes(att.size)}
              </span>
              {(att.type === "image" || att.type === "pdf") && (
                <button type="button" onClick={() => onAskAttachment(att)} className="rounded-full bg-accent text-accent-foreground px-2 py-0.5 text-[10px] font-semibold hover:opacity-90 transition-opacity">
                  Ask AI
                </button>
              )}
              <button
                type="button"
                onClick={() => onQuickOpenAttachment(att)}
                className="rounded-full brand-gradient text-white px-2 py-0.5 text-[10px] font-semibold hover:opacity-90 transition-opacity"
              >
                {att.type === "csv" || att.type === "excel" ? "Chart" : att.type === "pdf" ? "Read" : "Edit"}
              </button>
              <button
                type="button"
                onClick={() => onRemoveAttachment(att.id)}
                className="p-0.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="relative elevated-card border border-border focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/15 rounded-[24px] p-3.5 sm:p-4 transition-all"
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,application/pdf,.csv,.xlsx,.xls,image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime,.mov"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) processFiles(e.target.files);
            e.target.value = "";
          }}
        />

        <textarea
          ref={textareaRef}
          rows={isEmpty ? 2 : 1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          placeholder={
            mode === "auto"
              ? "Ask anything, visualize data, generate images, or edit videos..."
              : `Prompt in ${mode.toUpperCase()} mode...`
          }
          aria-label="Message Orbyntra"
          className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none max-h-[24vh]"
        />

        <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-border/50 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Attach PDF, image, spreadsheet, or video"
              className="flex items-center gap-1.5 rounded-full px-2.5 py-1 hover:bg-muted hover:text-foreground transition-colors"
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span className="text-[12px] font-medium">Attach</span>
            </button>
            <button
              type="button"
              onClick={toggleVoiceNote}
              disabled={isLoading || voiceStarting}
              aria-pressed={voiceListening}
              title={voiceStarting ? "Waiting for microphone permission" : voiceListening ? "Stop voice note" : "Start voice note dictation"}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-colors disabled:opacity-40",
                voiceListening ? "bg-rose-500/10 text-rose-600 dark:text-rose-300" : voiceStarting ? "bg-primary/10 text-primary" : "hover:bg-muted hover:text-foreground"
              )}
            >
              {voiceListening ? <MicOff className="h-3.5 w-3.5 animate-pulse" /> : <Mic className="h-3.5 w-3.5" />}
              <span className="text-[12px] font-medium">{voiceStarting ? "Allow mic…" : voiceListening ? "Stop voice" : "Voice note"}</span>
            </button>
            {mode !== "auto" && (
              <button
                type="button"
                onClick={() => onModeChange("auto")}
                className="flex items-center gap-1 rounded-full bg-accent text-accent-foreground px-2.5 py-1 text-[11px] font-semibold capitalize hover:opacity-85"
                title="Switch back to Auto mode"
              >
                {mode}
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading || (!input.trim() && attachments.length === 0)}
            aria-label="Send message"
            className="w-9 h-9 rounded-full brand-gradient hover:opacity-92 disabled:opacity-35 text-white flex items-center justify-center transition-all shadow-md active:scale-95"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ArrowUp className="w-4 h-4" />
            )}
          </button>
        </div>
        <p className="mt-2 px-1 text-[10px] leading-relaxed text-muted-foreground">
          Accepts PDF · PNG/JPG/WebP/GIF · CSV/XLS/XLSX · MP4/WebM/MOV · up to 8 MB each.
          Ask AI to read photos and PDFs; PDF reading requires a connected Gemini provider.
        </p>
      </form>
    </div>
  );

  return (
    <div
      className="relative flex-1 flex flex-col min-h-0 overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files?.length) processFiles(e.dataTransfer.files);
      }}
    >
      {/* Drag overlay */}
      {dragging && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-background/90 backdrop-blur-sm border-2 border-dashed border-primary m-4 rounded-3xl pointer-events-none">
          <Upload className="w-8 h-8 text-primary mb-2" />
          <p className="text-sm font-semibold">Drop your file to start</p>
          <p className="text-xs text-muted-foreground mt-1">PDF, PNG/JPG/WebP/GIF, CSV/XLS/XLSX, MP4/WebM/MOV</p>
        </div>
      )}

      {isEmpty ? (
        /* Editorial Omni Home Screen */
        <div className="flex-1 flex flex-col items-center justify-center px-4 sm:px-8 py-6 overflow-y-auto">
          <div className="w-full max-w-[780px] flex flex-col items-center">
            <div className="text-center animate-rise mb-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3.5 py-1 text-[11px] font-medium text-muted-foreground mb-5 shadow-sm">
                <span className="w-1.5 h-1.5 rounded-full brand-gradient" />
                Charts · Images · Photo & Video Studio
              </div>
              <h1 className="text-[clamp(32px,5vw,58px)] font-bold tracking-[-0.045em] leading-[1.06] text-foreground">
                Think, visualize,{" "}
                <span className="brand-gradient-text">create.</span>
              </h1>
              <p className="text-sm sm:text-[15px] text-muted-foreground mt-3 max-w-lg mx-auto leading-relaxed">
                One studio for live AI answers, interactive charts, image generation, transparent cutouts, and video editing.
              </p>
            </div>

            {composer}

            {/* 2x3 Bento Showcase Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 w-full mt-6">
              <BentoTile
                icon={MessageSquare}
                tint="bg-amber-500/12 text-amber-500 border-amber-500/20"
                title="Ask Anything"
                desc="Get a sample answer"
                onClick={() => onSend("Explain how neural networks work in simple terms")}
              />
              <BentoTile
                icon={BarChart3}
                tint="bg-indigo-500/12 text-indigo-400 border-indigo-500/20"
                title="Build Chart"
                desc="Prompt or CSV/Excel"
                onClick={() => onQuickExample("chart")}
              />
              <BentoTile
                icon={ImageIcon}
                tint="bg-rose-500/12 text-rose-400 border-rose-500/20"
                title="Create Image"
                desc="Free AI art & photos"
                onClick={() => onQuickExample("image")}
              />
              <BentoTile
                icon={Wand2}
                tint="bg-violet-500/12 text-violet-400 border-violet-500/20"
                title="Edit Photo"
                desc="Cutout & lighting"
                onClick={() => onQuickExample("edit")}
              />
              <BentoTile
                icon={Film}
                tint="bg-orange-500/12 text-orange-400 border-orange-500/20"
                title="Generate Video"
                desc="AI motion + WebM"
                onClick={() => onQuickExample("video")}
              />
              <BentoTile
                icon={Scissors}
                tint="bg-emerald-500/12 text-emerald-400 border-emerald-500/20"
                title="Edit Video"
                desc="Trim, filter & caption"
                onClick={() => fileInputRef.current?.click()}
              />
            </div>
          </div>
        </div>
      ) : (
        /* Editorial Active Thread */
        <>
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
            <article className="w-full max-w-[740px] mx-auto space-y-6 text-[15px] leading-[1.68]">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "animate-rise",
                    msg.role === "user" ? "flex justify-end" : "flex items-start gap-3"
                  )}
                >
                  {msg.role === "assistant" && (
                    <div className="w-7 h-7 rounded-xl brand-gradient flex items-center justify-center text-white shrink-0 mt-0.5 shadow-sm">
                      <StarMark className="w-3.5 h-3.5" />
                    </div>
                  )}

                  {msg.role === "user" ? (
                    <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-muted border border-border/80 px-4 py-2.5 text-foreground whitespace-pre-wrap shadow-sm">
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {msg.attachments.map((att) => (
                            <div
                              key={att.id}
                              className="flex items-center gap-1.5 rounded-full bg-background/70 px-2.5 py-0.5 text-xs border border-border/60"
                            >
                              {att.type === "image" && att.dataUrl ? (
                                <img
                                  src={att.dataUrl}
                                  alt={att.name}
                                  className="w-4 h-4 rounded-full object-cover"
                                />
                              ) : att.type === "video" ? (
                                <Film className="w-3.5 h-3.5 text-amber-500" />
                              ) : att.type === "pdf" ? (
                                <FileText className="w-3.5 h-3.5 text-rose-500" />
                              ) : (
                                <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-400" />
                              )}
                              <span className="max-w-[140px] truncate">{att.name}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {msg.content}
                      <div className="mt-1.5 flex justify-end gap-1 border-t border-border/50 pt-1">
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => {
                            setInput(msg.content);
                            replaceComposerAttachments(msg.attachments || []);
                            if (msg.requestedKind) onModeChange(msg.requestedKind);
                            setEditingPromptId(msg.id);
                            window.requestAnimationFrame(() => textareaRef.current?.focus());
                          }}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] text-muted-foreground hover:bg-background/70 hover:text-foreground disabled:opacity-40"
                          aria-label="Edit this prompt"
                          title="Edit prompt and resend"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void copyPrompt(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] text-muted-foreground hover:bg-background/70 hover:text-foreground"
                          aria-label="Copy this prompt"
                          title="Copy prompt"
                        >
                          {copiedPromptId === msg.id ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                          {copiedPromptId === msg.id ? "Copied" : "Copy"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 min-w-0 pt-0.5">
                      {msg.status === "loading" ? (
                        <div role="status" aria-live="polite" className="thinking-status max-w-full">
                          <div className="flex items-center gap-2.5 text-muted-foreground text-sm">
                            <span className="relative flex h-8 w-8 shrink-0 items-center justify-center">
                              <span className="absolute inset-0 rounded-xl brand-gradient opacity-25 animate-thinking-glow" />
                              <span className="absolute inset-0 rounded-xl border border-primary/40 animate-thinking-ring" />
                              <span className="relative flex h-7 w-7 items-center justify-center rounded-xl brand-gradient text-white shadow-md animate-thinking-mark">
                                <StarMark className="h-3.5 w-3.5" />
                              </span>
                            </span>
                            <span className="font-medium text-foreground/80">{msg.content.replace(/[.…]+$/, "")}</span>
                            <span className="inline-flex items-center gap-1 pt-1" aria-hidden="true">
                              <i className="thinking-dot" />
                              <i className="thinking-dot [animation-delay:160ms]" />
                              <i className="thinking-dot [animation-delay:320ms]" />
                            </span>
                          </div>
                          <div className="thinking-progress mt-2.5" aria-hidden="true"><span /></div>
                        </div>
                      ) : msg.status === "error" ? (
                        <div className="flex items-start gap-2 text-sm text-destructive">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-1" />
                          <span>{msg.error || msg.content}</span>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <FormattedMessage content={msg.content} />

                          {msg.artifact && (
                            <div className="space-y-2 pt-1">
                              {msg.artifact.kind === "image" && (
                                <button
                                  onClick={() => msg.artifact && onSelectArtifact(msg.artifact)}
                                  className="block w-full max-w-[440px] rounded-2xl overflow-hidden border border-border hover:border-primary/60 transition-all shadow-md"
                                >
                                  <img
                                    src={msg.artifact.imageUrl}
                                    alt={msg.artifact.title}
                                    className="w-full h-auto max-h-[340px] object-contain bg-muted/20"
                                  />
                                </button>
                              )}
                              {msg.artifact.kind === "edit" && (
                                <button
                                  onClick={() => msg.artifact && onSelectArtifact(msg.artifact)}
                                  className="block w-full max-w-[420px] rounded-2xl overflow-hidden border border-border hover:border-primary/60 transition-all checkerboard"
                                >
                                  <img
                                    src={msg.artifact.editedUrl}
                                    alt={msg.artifact.title}
                                    className="w-full h-auto object-contain max-h-[260px] mx-auto"
                                  />
                                </button>
                              )}
                              {msg.artifact.kind === "video" && (
                                <button
                                  onClick={() => msg.artifact && onSelectArtifact(msg.artifact)}
                                  className="relative block w-full max-w-[440px] rounded-2xl overflow-hidden border border-border hover:border-primary/60 transition-all shadow-md group"
                                >
                                  {msg.artifact.sourceImageUrl ? (
                                    <img
                                      src={msg.artifact.sourceImageUrl}
                                      alt={msg.artifact.title}
                                      className="w-full h-auto max-h-[280px] object-contain bg-black"
                                    />
                                  ) : (
                                    <div className="w-full aspect-video bg-gradient-to-br from-[#1b1b26] via-[#2b1f2e] to-[#0f172a] flex items-center justify-center">
                                      <Film className="w-10 h-10 text-amber-400/60" />
                                    </div>
                                  )}
                                  <div className="absolute inset-0 bg-black/30 flex items-center justify-center group-hover:bg-black/20 transition-colors">
                                    <span className="rounded-full brand-gradient text-white px-4 py-1.5 text-xs font-semibold shadow-lg flex items-center gap-1.5">
                                      <Film className="w-3.5 h-3.5" />
                                      Play & Edit {msg.artifact.durationSec}s Video
                                    </span>
                                  </div>
                                </button>
                              )}
                              <button
                                onClick={() => msg.artifact && onSelectArtifact(msg.artifact)}
                                className="w-full sm:w-auto min-w-[260px] flex items-center justify-between gap-3 rounded-2xl border border-border bg-card hover:border-primary/50 px-3.5 py-2.5 text-left transition-all shadow-sm group"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-8 h-8 rounded-lg bg-muted border border-border/80 flex items-center justify-center overflow-hidden shrink-0">
                                    <KindIcon kind={msg.artifact.kind} className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-foreground truncate">
                                      {msg.artifact.title}
                                    </p>
                                    <p className="text-[11px] text-muted-foreground capitalize">
                                      Open {msg.artifact.kind === "chart" ? `${msg.artifact.chartType} chart` : msg.artifact.kind} studio
                                    </p>
                                  </div>
                                </div>
                                <ArrowUpRight className="w-4 h-4 text-muted-foreground group-hover:text-primary shrink-0" />
                              </button>
                            </div>
                          )}

                          {msg.replyProvider && !msg.artifact && (
                            <p className="text-[11px] text-muted-foreground/75 flex items-center gap-1.5">
                              <Sparkles className="w-3 h-3 text-primary/70" />
                              {msg.replyProvider}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
              <div ref={scrollEndRef} />
            </article>
          </div>

          <div className="w-full max-w-[740px] mx-auto px-4 pb-3 pt-1">
            {composer}
          </div>
        </>
      )}
    </div>
  );
}

function BentoTile({
  icon: Icon,
  tint,
  title,
  desc,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tint: string;
  title: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="group flex flex-col items-start rounded-2xl border border-border bg-card/75 hover:bg-card hover:border-primary/45 p-3.5 sm:p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className={cn("w-8 h-8 rounded-xl border flex items-center justify-center mb-2.5", tint)}>
        <Icon className="w-4 h-4" />
      </div>
      <span className="text-[13px] font-semibold text-foreground group-hover:text-primary transition-colors">
        {title}
      </span>
      <span className="text-[11px] text-muted-foreground mt-0.5">{desc}</span>
    </button>
  );
}
