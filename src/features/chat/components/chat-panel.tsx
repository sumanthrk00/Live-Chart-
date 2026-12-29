"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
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
  Square,
  RefreshCw,
  Volume2,
  VolumeX,
  Download,
  ChevronDown,
  Globe,
  Brain,
  ShieldCheck,
} from "lucide-react";
import type { Attachment, ChartBotArtifact, ChartDatum, ChatMessage, GenerationKind, ImageArtifact } from "@/shared/types/chartbot";
import { cn, copyTextToClipboard, downloadFileUrl, downloadImageAsPng, formatBytes, slugifyFilename, uid } from "@/lib/utils";
import { StarMark } from "@/shared/components/about-dialog";
import { KindIcon } from "@/features/library/components/history-sidebar";
import { CreatingImageLoader } from "@/features/image/components/creating-image-loader";

const DiagramBlock = dynamic(
  () => import("@/features/chat/components/diagram-block").then((m) => m.DiagramBlock),
  { ssr: false }
);

interface ChatPanelProps {
  messages: ChatMessage[];
  mode: GenerationKind | "auto";
  onModeChange: (m: GenerationKind | "auto") => void;
  attachments: Attachment[];
  onAddAttachments: (files: Attachment[]) => void;
  onRemoveAttachment: (id: string) => void;
  isLoading: boolean;
  onSend: (prompt: string) => void;
  onStop?: () => void;
  onRegenerate?: (assistantMsgId: string) => void;
  onExportChat?: () => void;
  onSelectArtifact: (artifact: ChartBotArtifact) => void;
  onRegenerateImage?: (artifact: ImageArtifact) => void;
  onVariationImage?: (artifact: ImageArtifact) => void;
  onQuickExample: (kind: "chart" | "image" | "edit" | "video" | "document") => void;
  onQuickOpenAttachment: (att: Attachment) => void;
  onAskAttachment: (att: Attachment) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
  researchMode?: boolean;
  onToggleResearchMode?: () => void;
  memoryEnabled?: boolean;
  onToggleMemory?: () => void;
  preferredProvider?: "auto" | "gemini" | "openai" | "anthropic" | "groq" | "openrouter";
  onProviderChange?: (p: "auto" | "gemini" | "openai" | "anthropic" | "groq" | "openrouter") => void;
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

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(code);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
      <div className="flex items-center justify-between px-3.5 py-1.5 border-b border-border/80 bg-muted/40 text-[11px] text-muted-foreground">
        <span className="font-mono uppercase tracking-wider">{lang || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 hover:bg-muted hover:text-foreground transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-500" />
              <span className="text-emerald-500 font-medium">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3.5 text-[13px] font-mono overflow-x-auto text-foreground leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderMarkdownTable(tableLines: string[], keyBase: number): React.ReactNode {
  const parseRow = (line: string) =>
    line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());

  const headers = parseRow(tableLines[0] || "");
  const bodyRows = tableLines.slice(2).map(parseRow);

  return (
    <div key={`tbl-${keyBase}`} className="overflow-x-auto rounded-xl border border-border bg-card my-2">
      <table className="w-full text-xs border-collapse">
        <thead className="bg-muted/45 text-muted-foreground">
          <tr>
            {headers.map((h, i) => (
              <th key={i} className="text-left px-3 py-2 font-semibold border-b border-border">
                {renderInlineMarkdown(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70">
          {bodyRows.map((row, rIdx) => (
            <tr key={rIdx} className="hover:bg-muted/20">
              {headers.map((_, cIdx) => (
                <td key={cIdx} className="px-3 py-2 text-foreground/90">
                  {renderInlineMarkdown(row[cIdx] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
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
          return <CodeBlock key={sIdx} lang={lang} code={inner} />;
        }

        const lines = seg.split("\n");
        const blocks: React.ReactNode[] = [];
        let i = 0;

        while (i < lines.length) {
          const line = lines[i];
          const trimmed = line.trim();

          if (!trimmed) {
            blocks.push(<div key={`${sIdx}-${i}`} className="h-1" />);
            i += 1;
            continue;
          }

          // Markdown table detection
          if (
            trimmed.startsWith("|") &&
            i + 1 < lines.length &&
            /^\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1].trim())
          ) {
            const tableLines: string[] = [lines[i], lines[i + 1]];
            let j = i + 2;
            while (j < lines.length && lines[j].trim().startsWith("|")) {
              tableLines.push(lines[j]);
              j += 1;
            }
            blocks.push(renderMarkdownTable(tableLines, i));
            i = j;
            continue;
          }

          if (/^###\s+/.test(trimmed)) {
            blocks.push(
              <h4 key={`${sIdx}-${i}`} className="text-[14px] font-semibold text-foreground pt-1">
                {renderInlineMarkdown(trimmed.replace(/^###\s+/, ""))}
              </h4>
            );
          } else if (/^##\s+/.test(trimmed)) {
            blocks.push(
              <h3 key={`${sIdx}-${i}`} className="text-[15.5px] font-bold text-foreground pt-1.5">
                {renderInlineMarkdown(trimmed.replace(/^##\s+/, ""))}
              </h3>
            );
          } else if (/^#\s+/.test(trimmed)) {
            blocks.push(
              <h2 key={`${sIdx}-${i}`} className="text-[17px] font-bold text-foreground pt-1.5">
                {renderInlineMarkdown(trimmed.replace(/^#\s+/, ""))}
              </h2>
            );
          } else if (/^>\s+/.test(trimmed)) {
            blocks.push(
              <blockquote
                key={`${sIdx}-${i}`}
                className="border-l-2 border-primary/50 pl-3 py-0.5 text-muted-foreground italic"
              >
                {renderInlineMarkdown(trimmed.replace(/^>\s+/, ""))}
              </blockquote>
            );
          } else if (/^\d+\.\s+/.test(trimmed)) {
            const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
            blocks.push(
              <div key={`${sIdx}-${i}`} className="flex gap-2.5 pl-1">
                <span className="text-primary font-semibold font-mono text-[13px] min-w-[18px]">
                  {numMatch?.[1]}
                </span>
                <span>{renderInlineMarkdown(numMatch?.[2] ?? trimmed)}</span>
              </div>
            );
          } else if (/^[-•*]\s+/.test(trimmed)) {
            blocks.push(
              <div key={`${sIdx}-${i}`} className="flex gap-2.5 pl-1">
                <span className="text-primary font-bold">•</span>
                <span>{renderInlineMarkdown(trimmed.replace(/^[-•*]\s+/, ""))}</span>
              </div>
            );
          } else {
            blocks.push(<p key={`${sIdx}-${i}`}>{renderInlineMarkdown(line)}</p>);
          }
          i += 1;
        }

        return (
          <div key={sIdx} className="space-y-1.5">
            {blocks}
          </div>
        );
      })}
    </div>
  );
}

function ThinkingStatus({ label, thinking }: { label: string; thinking?: string }) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div role="status" aria-live="polite" className="thinking-status max-w-full min-w-[240px]">
      <div className="flex items-center justify-between gap-3 text-muted-foreground text-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="relative flex h-8 w-8 shrink-0 items-center justify-center">
            <span className="absolute inset-0 rounded-xl brand-gradient opacity-25 animate-thinking-glow" />
            <span className="absolute inset-0 rounded-xl border border-primary/40 animate-thinking-ring" />
            <span className="relative flex h-7 w-7 items-center justify-center rounded-xl brand-gradient text-white shadow-md animate-thinking-mark">
              <StarMark className="h-3.5 w-3.5" />
            </span>
          </span>
          <span className="font-medium text-foreground/85 truncate">{label}</span>
          <span className="inline-flex items-center gap-1 pt-1 shrink-0" aria-hidden="true">
            <i className="thinking-dot" />
            <i className="thinking-dot [animation-delay:160ms]" />
            <i className="thinking-dot [animation-delay:320ms]" />
          </span>
        </div>
      </div>
      <div className="thinking-progress mt-2.5" aria-hidden="true">
        <span />
      </div>
      {thinking && (
        <div className="mt-2.5 border-t border-border/50 pt-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronDown
              className={cn("h-3 w-3 transition-transform", !expanded && "-rotate-90")}
            />
            <span>Thought process</span>
          </button>
          {expanded && (
            <p className="mt-1.5 max-h-36 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground/90 pr-1">
              {thinking}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function ThoughtDisclosure({ thinking }: { thinking: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-border/70 bg-muted/40 px-3 py-2 text-xs">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 font-medium text-muted-foreground hover:text-foreground transition-colors"
      >
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-primary/80" />
          <span>Thought process</span>
        </span>
        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <p className="mt-2 max-h-60 overflow-y-auto whitespace-pre-wrap border-t border-border/50 pt-2 leading-relaxed text-muted-foreground">
          {thinking}
        </p>
      )}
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
  onStop,
  onRegenerate,
  onExportChat,
  onSelectArtifact,
  onRegenerateImage,
  onVariationImage,
  onQuickExample,
  onQuickOpenAttachment,
  onAskAttachment,
  onNotify,
  researchMode = false,
  onToggleResearchMode,
  memoryEnabled = true,
  onToggleMemory,
  preferredProvider = "auto",
  onProviderChange,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const [dragging, setDragging] = useState(false);
  const [editingPromptId, setEditingPromptId] = useState<string | null>(null);
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceStarting, setVoiceStarting] = useState(false);
  const [voiceAutoSpeak, setVoiceAutoSpeak] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const speechRecognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceBaseInputRef = useRef("");
  const voiceLatestTextRef = useRef("");
  const lastSpokenIdRef = useRef<string | null>(null);
  const [openedGreeting, setOpenedGreeting] = useState<string>("Welcome");

  useEffect(() => {
    const now = new Date();
    const hour = now.getHours();
    const wish =
      hour >= 5 && hour < 12
        ? "Good Morning"
        : hour >= 12 && hour < 17
          ? "Good Afternoon"
          : hour >= 17 && hour < 21
            ? "Good Evening"
            : "Good Night";
    const timeStr = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    setOpenedGreeting(`${wish} · ${timeStr}`);
  }, []);

  const isEmpty = messages.length === 0;

  const replaceComposerAttachments = (next: Attachment[]) => {
    attachments.forEach((attachment) => onRemoveAttachment(attachment.id));
    if (next.length > 0) onAddAttachments(next);
  };

  const lastMessage = messages[messages.length - 1];
  const lastContentLen = lastMessage?.content?.length ?? 0;
  const lastThinkingLen = lastMessage?.thinking?.length ?? 0;

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({
      behavior: isLoading ? "auto" : "smooth",
    });
  }, [messages.length, isLoading, lastContentLen, lastThinkingLen]);

  useEffect(
    () => () => {
      speechRecognitionRef.current?.stop();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    },
    []
  );

  const toggleSpeak = (msgId: string, text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      onNotify("Text-to-speech is not supported in this browser.", "error");
      return;
    }
    if (speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const clean = text.replace(/```[\s\S]*?```/g, "code block").replace(/[*_`>#]/g, "");
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.onend = () => setSpeakingMsgId((cur) => (cur === msgId ? null : cur));
    utterance.onerror = () => setSpeakingMsgId((cur) => (cur === msgId ? null : cur));
    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    if (!voiceAutoSpeak || isLoading || messages.length === 0) return;
    const last = messages[messages.length - 1];
    if (
      last.role === "assistant" &&
      last.status === "done" &&
      last.content &&
      last.id !== lastSpokenIdRef.current
    ) {
      lastSpokenIdRef.current = last.id;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const clean = last.content.replace(/```[\s\S]*?```/g, "code block").replace(/[*_`>#]/g, "");
        const utterance = new SpeechSynthesisUtterance(clean);
        utterance.onend = () => setSpeakingMsgId((cur) => (cur === last.id ? null : cur));
        utterance.onerror = () => setSpeakingMsgId((cur) => (cur === last.id ? null : cur));
        setSpeakingMsgId(last.id);
        window.speechSynthesis.speak(utterance);
      }
    }
  }, [voiceAutoSpeak, isLoading, messages]);

  const copyPrompt = async (id: string, text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedPromptId(id);
      window.setTimeout(() => setCopiedPromptId((current) => (current === id ? null : current)), 1600);
    } else {
      onNotify("Could not copy text. Check clipboard permissions.", "error");
    }
  };

  const toggleVoiceNote = () => {
    if (speechRecognitionRef.current) {
      speechRecognitionRef.current.stop();
      speechRecognitionRef.current = null;
      setVoiceListening(false);
      setVoiceStarting(false);
      return;
    }

    if (!window.isSecureContext) {
      onNotify(
        "Voice assistant requires a secure origin (HTTPS or http://localhost:3000). It is blocked on plain HTTP LAN IPs.",
        "error"
      );
      return;
    }

    const speechWindow = window as unknown as Window & {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const SpeechRecognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      onNotify("Voice input is not supported in this browser. Try Chrome or Edge.", "error");
      return;
    }

    setVoiceStarting(true);
    voiceBaseInputRef.current = input.trim();
    voiceLatestTextRef.current = input.trim();

    const recognition = new SpeechRecognition();
    recognition.lang = navigator.language || "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      const finals: string[] = [];
      const interims: string[] = [];
      for (let i = 0; i < event.results.length; i += 1) {
        const transcript = event.results[i][0].transcript.trim();
        if (!transcript) continue;
        if (event.results[i].isFinal) finals.push(transcript);
        else interims.push(transcript);
      }
      const spoken = [...finals, ...interims].join(" ").trim();
      const base = voiceBaseInputRef.current;
      const combined = base ? (spoken ? `${base} ${spoken}` : base) : spoken;
      voiceLatestTextRef.current = combined;
      setInput(combined);
    };

    recognition.onerror = (event) => {
      speechRecognitionRef.current = null;
      setVoiceListening(false);
      setVoiceStarting(false);
      const errMessages: Record<string, string> = {
        "not-allowed": "Microphone access is blocked. Allow it in the browser address bar permissions, then try again.",
        "service-not-allowed": "The browser speech service is blocked. Try Chrome or Edge on localhost or HTTPS.",
        "audio-capture": "No microphone was detected. Connect or enable a microphone, then try again.",
        network: "Speech recognition could not reach its service. Check your internet connection and try again.",
        "no-speech": "No speech was detected. Click Voice and speak clearly.",
      };
      if (event.error !== "aborted") {
        onNotify(
          errMessages[event.error] || `Voice input stopped (${event.error}). Check microphone permissions and try again.`,
          "error"
        );
      }
    };

    recognition.onend = () => {
      speechRecognitionRef.current = null;
      setVoiceListening(false);
      setVoiceStarting(false);
      if (voiceAutoSpeak && voiceLatestTextRef.current.trim() && !isLoading) {
        const textToSend = voiceLatestTextRef.current.trim();
        voiceLatestTextRef.current = "";
        voiceBaseInputRef.current = "";
        setInput("");
        onSend(textToSend);
      }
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
          onNotify(`Attached PDF "${file.name}". Ask a question or convert it to Word/PPT.`, "success");
        } else if (
          lower.endsWith(".docx") ||
          file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ) {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error("Failed to read Word file."));
            reader.readAsDataURL(file);
          });
          parsed.push({
            id: uid("att"),
            name: file.name,
            type: "docx",
            mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            size: file.size,
            dataUrl,
          });
          onNotify(`Attached Word document "${file.name}". Ready to convert to PDF or PPTX.`, "success");
        } else if (
          lower.endsWith(".pptx") ||
          file.type === "application/vnd.openxmlformats-officedocument.presentationml.presentation"
        ) {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error("Failed to read PowerPoint file."));
            reader.readAsDataURL(file);
          });
          parsed.push({
            id: uid("att"),
            name: file.name,
            type: "pptx",
            mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            size: file.size,
            dataUrl,
          });
          onNotify(`Attached PowerPoint "${file.name}". Ready to convert to PDF or Word.`, "success");
        } else if (lower.endsWith(".txt") || lower.endsWith(".md") || file.type === "text/plain") {
          const textContent = await file.text();
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error("Failed to read text file."));
            reader.readAsDataURL(file);
          });
          parsed.push({
            id: uid("att"),
            name: file.name,
            type: "txt",
            mimeType: file.type || "text/plain",
            size: file.size,
            dataUrl,
            textContent,
          });
          onNotify(`Attached "${file.name}". Ready to convert to PDF, PPTX, or Word.`, "success");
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
          accept=".pdf,application/pdf,.docx,.pptx,.txt,.md,.csv,.xlsx,.xls,image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime,.mov"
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
              <span className="text-[12px] font-medium">{voiceStarting ? "Starting…" : voiceListening ? "Stop voice" : "Voice"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !voiceAutoSpeak;
                setVoiceAutoSpeak(next);
                if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
                  window.speechSynthesis.cancel();
                }
              }}
              title="Toggle voice read-aloud"
              className={cn(
                "flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors",
                voiceAutoSpeak ? "bg-primary/10 text-primary" : "hover:bg-muted hover:text-foreground"
              )}
            >
              {voiceAutoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span className="text-[12px] font-medium">TTS</span>
            </button>
            {onToggleResearchMode && (
              <button
                type="button"
                onClick={onToggleResearchMode}
                aria-pressed={researchMode}
                title="AI Research Mode with verified web citations"
                className={cn(
                  "flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors",
                  researchMode
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30"
                    : "hover:bg-muted hover:text-foreground"
                )}
              >
                <Globe className="h-3.5 w-3.5" />
                <span className="text-[12px] font-medium">Research</span>
              </button>
            )}
            {onToggleMemory && (
              <button
                type="button"
                onClick={onToggleMemory}
                aria-pressed={memoryEnabled}
                title={memoryEnabled ? "Conversation memory enabled" : "Conversation memory paused"}
                className={cn(
                  "flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors",
                  memoryEnabled
                    ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
                    : "hover:bg-muted hover:text-foreground opacity-75"
                )}
              >
                <Brain className="h-3.5 w-3.5" />
                <span className="text-[12px] font-medium">{memoryEnabled ? "Memory On" : "Memory Off"}</span>
              </button>
            )}
            {onProviderChange && (
              <select
                value={preferredProvider}
                onChange={(e) =>
                  onProviderChange(
                    e.target.value as "auto" | "gemini" | "openai" | "anthropic" | "groq" | "openrouter"
                  )
                }
                aria-label="Select AI Provider"
                className="h-7 rounded-full border border-border/70 bg-background/80 px-2.5 text-[11px] font-medium text-foreground outline-none hover:border-primary/50"
              >
                <option value="auto">Provider: Auto</option>
                <option value="gemini">Gemini</option>
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic</option>
                <option value="groq">Groq</option>
                <option value="openrouter">OpenRouter</option>
              </select>
            )}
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
            {!isEmpty && onExportChat && (
              <button
                type="button"
                onClick={onExportChat}
                title="Export conversation as Markdown"
                className="flex items-center gap-1.5 rounded-full px-2.5 py-1 hover:bg-muted hover:text-foreground transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="text-[12px] font-medium hidden sm:inline">Export</span>
              </button>
            )}
          </div>

          {isLoading && onStop ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop generating"
              title="Stop generating"
              className="w-9 h-9 rounded-full bg-destructive/15 border border-destructive/40 hover:bg-destructive/25 text-destructive flex items-center justify-center transition-all shadow-sm active:scale-95"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          ) : (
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
          )}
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
                {openedGreeting}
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
              <BentoTile
                icon={FileText}
                tint="bg-sky-500/12 text-sky-400 border-sky-500/20"
                title="PDF · PPT · Word"
                desc="Generate & convert docs"
                onClick={() => onQuickExample("document")}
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
                        /generating ai image|creating your image/i.test(msg.content) ? (
                          <CreatingImageLoader label="Creating your image..." />
                        ) : (
                          <ThinkingStatus
                            label={msg.content.replace(/[.…]+$/, "")}
                            thinking={msg.thinking}
                          />
                        )
                      ) : msg.status === "error" ? (
                        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-sm text-destructive space-y-2">
                          <div className="flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{msg.error || msg.content}</span>
                          </div>
                          {onRegenerate && !isLoading && (
                            <button
                              type="button"
                              onClick={() => onRegenerate(msg.id)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/30 bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Retry
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {msg.thinking && <ThoughtDisclosure thinking={msg.thinking} />}
                          <FormattedMessage content={msg.content} />

                          {msg.artifact && (
                            <div className="space-y-2 pt-1">
                              {msg.artifact.kind === "image" && (
                                <div className="space-y-2">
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
                                  <div className="flex flex-wrap items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (!msg.artifact || msg.artifact.kind !== "image") return;
                                        const art = msg.artifact;
                                        void downloadImageAsPng(
                                          art.imageUrl,
                                          `${slugifyFilename(art.title)}.png`,
                                          art.width,
                                          art.height
                                        )
                                          .then(() => onNotify("Image downloaded as PNG.", "success"))
                                          .catch(() => onNotify("Download failed.", "error"));
                                      }}
                                      className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card hover:bg-muted px-3 py-1.5 text-xs font-medium text-foreground transition-colors"
                                    >
                                      <Download className="w-3.5 h-3.5 text-primary" />
                                      Download Image
                                    </button>
                                    {onRegenerateImage && !isLoading && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (msg.artifact?.kind === "image") onRegenerateImage(msg.artifact);
                                        }}
                                        className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card hover:bg-muted px-3 py-1.5 text-xs font-medium text-foreground transition-colors"
                                      >
                                        <RefreshCw className="w-3.5 h-3.5" />
                                        Generate Another
                                      </button>
                                    )}
                                    {onVariationImage && !isLoading && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (msg.artifact?.kind === "image") onVariationImage(msg.artifact);
                                        }}
                                        className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card hover:bg-muted px-3 py-1.5 text-xs font-medium text-foreground transition-colors"
                                      >
                                        <Sparkles className="w-3.5 h-3.5 text-primary" />
                                        Variation
                                      </button>
                                    )}
                                  </div>
                                </div>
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
                              {msg.artifact.kind === "document" && (
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!msg.artifact || msg.artifact.kind !== "document") return;
                                      void downloadFileUrl(msg.artifact.fileUrl, msg.artifact.fileName).catch(() =>
                                        onNotify("Could not download document.", "error")
                                      );
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-xl brand-gradient text-white px-3.5 py-2 text-xs font-semibold shadow-sm hover:opacity-95 transition-opacity"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    Download {msg.artifact.format.toUpperCase()} ({msg.artifact.fileName})
                                  </button>
                                </div>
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

                          {msg.citations && msg.citations.length > 0 && (
                            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  Verified Sources ({msg.citations.length})
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                  Synthesis above is AI-generated; links below are verified
                                </span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {msg.citations.map((cit, idx) => (
                                  <a
                                    key={`${cit.url}-${idx}`}
                                    href={cit.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="rounded-lg border border-border/70 bg-card/80 px-2.5 py-2 hover:border-primary/50 transition-colors text-left"
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="text-xs font-medium truncate text-foreground">
                                        {cit.title}
                                      </span>
                                      <ArrowUpRight className="w-3 h-3 shrink-0 text-primary" />
                                    </div>
                                    <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-2">
                                      {cit.snippet}
                                    </p>
                                    <span className="inline-block mt-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                      {cit.source}
                                    </span>
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => copyPrompt(msg.id, msg.content)}
                                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                                title="Copy response"
                              >
                                {copiedPromptId === msg.id ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-500" />
                                    <span className="text-emerald-500">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                              {onRegenerate && !isLoading && (
                                <button
                                  type="button"
                                  onClick={() => onRegenerate(msg.id)}
                                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                                  title="Regenerate response"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  <span>Regenerate</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => toggleSpeak(msg.id, msg.content)}
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                                  speakingMsgId === msg.id
                                    ? "bg-primary/10 text-primary"
                                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                )}
                                title={speakingMsgId === msg.id ? "Stop reading" : "Read aloud"}
                              >
                                {speakingMsgId === msg.id ? (
                                  <>
                                    <VolumeX className="w-3 h-3" />
                                    <span>Stop</span>
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="w-3 h-3" />
                                    <span>Listen</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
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
