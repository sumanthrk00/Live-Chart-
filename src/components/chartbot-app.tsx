"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useTheme } from "next-themes";
import {
  BarChart3,
  Image as ImageIcon,
  Wand2,
  Film,
  Sparkles,
  History,
  Plus,
  Sun,
  Moon,
  KeyRound,
  Info,
  PanelRightClose,
  PanelRightOpen,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import type {
  Attachment,
  ChartBotArtifact,
  ChatMessage,
  GenerationKind,
  HistoryItem,
  ImageEditArtifact,
  ProviderStatus,
} from "@/types/chartbot";
import { detectIntent } from "@/lib/intent";
import { createSampleEditableImageSvg } from "@/lib/image-demo";
import { applyCanvasImageEdits, DEFAULT_EDIT_PARAMS, parseEditInstruction } from "@/lib/image-edit-engine";
import { DEFAULT_VIDEO_EDIT_PARAMS, parseVideoEditInstruction } from "@/lib/video-renderer";
import {
  clearAllStoredData,
  loadHistory,
  loadMessages,
  saveHistory,
  saveMessages,
} from "@/lib/storage";
import { cn, uid } from "@/lib/utils";
import { HistorySidebar } from "@/components/history-sidebar";
import { ChatPanel } from "@/components/chat-panel";
import { PreviewPanel } from "@/components/preview-panel";
import { StatusDialog } from "@/components/status-dialog";
import { AboutDialog, StarMark } from "@/components/about-dialog";

interface Toast {
  id: string;
  message: string;
  tone: "success" | "error";
}

const RAIL_MODES: {
  id: GenerationKind | "auto";
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "auto", label: "Ask AI", icon: Sparkles },
  { id: "chart", label: "Charts", icon: BarChart3 },
  { id: "image", label: "Images", icon: ImageIcon },
  { id: "edit", label: "Edit", icon: Wand2 },
  { id: "video", label: "Video", icon: Film },
];

export function ChartBotApp() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  const [libraryOpen, setLibraryOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [aboutDialogOpen, setAboutDialogOpen] = useState(false);
  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [activeArtifact, setActiveArtifact] = useState<ChartBotArtifact | null>(null);
  const [mode, setMode] = useState<GenerationKind | "auto">("auto");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loadingKind, setLoadingKind] = useState<GenerationKind | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);

  const notify = useCallback((message: string, tone: "success" | "error" = "success") => {
    const id = uid("toast");
    setToast({ id, message, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3400);
  }, []);

  useEffect(() => {
    setMounted(true);

    fetch("/api/status")
      .then((r) => r.json())
      .then((data: ProviderStatus) => setProviderStatus(data))
      .catch(() => {});

    Promise.all([loadHistory(), loadMessages()]).then(([savedHistory, savedMessages]) => {
      setHistory(savedHistory);
      setMessages(savedMessages);
      if (savedHistory.length > 0) {
        setActiveArtifact(savedHistory[0].artifact);
      }
    });
  }, []);

  useEffect(() => {
    if (!mounted) return;
    saveHistory(history);
  }, [history, mounted]);

  useEffect(() => {
    if (!mounted) return;
    const finalized = messages.filter((m) => m.status !== "loading");
    saveMessages(finalized);
  }, [messages, mounted]);

  const recordArtifact = useCallback((artifact: ChartBotArtifact, prompt: string) => {
    const thumb =
      artifact.kind === "image"
        ? artifact.imageUrl
        : artifact.kind === "edit"
          ? artifact.editedUrl
          : artifact.kind === "video"
            ? artifact.sourceImageUrl
            : undefined;

    const item: HistoryItem = {
      id: artifact.id,
      kind: artifact.kind,
      title: artifact.title,
      prompt,
      thumbnailUrl: thumb,
      mode: artifact.mode,
      createdAt: artifact.createdAt,
      artifact,
    };

    setHistory((prev) => [item, ...prev.filter((p) => p.id !== artifact.id)].slice(0, 60));
    setActiveArtifact(artifact);
    setStudioOpen(true);
  }, []);

  const handleUpdateArtifact = useCallback((updated: ChartBotArtifact) => {
    setActiveArtifact(updated);
    setHistory((prev) =>
      prev.map((h) =>
        h.id === updated.id
          ? {
              ...h,
              artifact: updated,
              thumbnailUrl:
                updated.kind === "image"
                  ? updated.imageUrl
                  : updated.kind === "edit"
                    ? updated.editedUrl
                    : updated.kind === "video"
                      ? updated.sourceImageUrl ?? h.thumbnailUrl
                      : h.thumbnailUrl,
            }
          : h
      )
    );
    setMessages((prev) =>
      prev.map((m) => (m.artifact?.id === updated.id ? { ...m, artifact: updated } : m))
    );
  }, []);

  const runGeneration = useCallback(
    async (
      prompt: string,
      usedAttachments: Attachment[],
      explicitMode: GenerationKind | "auto" = mode
    ) => {
      const intent = detectIntent(prompt, usedAttachments, explicitMode);
      const userMsgId = uid("msg");
      const assistantMsgId = uid("msg");

      const userMessage: ChatMessage = {
        id: userMsgId,
        role: "user",
        content: prompt,
        attachments: usedAttachments.length ? usedAttachments : undefined,
        requestedKind: explicitMode,
        createdAt: new Date().toISOString(),
      };

      const loadingMessage: ChatMessage = {
        id: assistantMsgId,
        role: "assistant",
        content:
          intent === "chat"
            ? "Thinking…"
            : intent === "chart"
              ? "Building interactive chart…"
              : intent === "image"
                ? "Generating AI image…"
                : intent === "edit"
                  ? "Applying image edits…"
                  : "Preparing video studio…",
        status: "loading",
        createdAt: new Date().toISOString(),
      };

      const historySnapshot = messages
        .filter((m) => m.status !== "loading" && m.status !== "error")
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content }));

      setMessages((prev) => [...prev, userMessage, loadingMessage]);
      setAttachments([]);
      setLoadingKind(intent);
      if (intent !== "chat") setStudioOpen(true);

      try {
        if (intent === "chat") {
          const res = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              message: prompt,
              history: historySnapshot,
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Could not answer your question.");
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    content: data.reply,
                    replyMode: data.mode,
                    replyProvider: data.provider,
                    status: "done",
                  }
                : m
            )
          );
          return;
        }

        let artifact: ChartBotArtifact;
        let replyText = "";

        if (intent === "chart") {
          const tableAtt = usedAttachments.find((a) => a.type === "csv" || a.type === "excel");
          const res = await fetch("/api/chart", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              prompt,
              rows: tableAtt?.rows,
              columns: tableAtt?.columns,
              sourceName: tableAtt?.name,
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Chart generation failed.");
          artifact = data.artifact;
          replyText = data.message;
        } else if (intent === "image") {
          const res = await fetch("/api/image", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt, aspectRatio: "16:9" }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Image generation failed.");
          artifact = data.artifact;
          replyText = data.message;
        } else if (intent === "edit") {
          const imgAtt = usedAttachments.find((a) => a.type === "image" && a.dataUrl);
          const activeImgUrl =
            activeArtifact?.kind === "image"
              ? activeArtifact.imageUrl
              : activeArtifact?.kind === "edit"
                ? activeArtifact.originalUrl
                : undefined;
          const originalUrl = imgAtt?.dataUrl || activeImgUrl || createSampleEditableImageSvg();
          const usedActiveImage = !imgAtt && Boolean(activeImgUrl);
          const res = await fetch("/api/edit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ instruction: prompt, imageDataUrl: originalUrl }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Image edit failed.");

          let editedUrl: string = data.editedUrl || "";
          const params = data.params || DEFAULT_EDIT_PARAMS;
          const summary: string[] = data.appliedSummary || parseEditInstruction(prompt).summary;

          if (!editedUrl) {
            editedUrl = await applyCanvasImageEdits(originalUrl, params);
          }

          const editArtifact: ImageEditArtifact = {
            kind: "edit",
            id: uid("edit"),
            title: imgAtt
              ? `Edited: ${imgAtt.name}`
              : usedActiveImage
                ? `Edited: ${activeArtifact?.title || "Image"}`
                : "Edited Studio Headphones (Sample)",
            instruction: prompt,
            originalUrl,
            editedUrl,
            params,
            mode: data.mode === "live" ? "live" : "demo",
            provider: data.provider || "ChartBot Canvas Studio",
            appliedSummary: summary,
            note: imgAtt || usedActiveImage
              ? data.note
              : "Used a studio sample image since no file was attached. Attach any image or click the 1-click presets!",
            createdAt: new Date().toISOString(),
          };
          artifact = editArtifact;
          replyText = data.message;
        } else {
          const vidAtt = usedAttachments.find((a) => a.type === "video" && a.objectUrl);
          const imgAtt = usedAttachments.find((a) => a.type === "image" && a.dataUrl);
          const isEditingActiveVideo =
            !vidAtt &&
            !imgAtt &&
            activeArtifact?.kind === "video" &&
            /\b(edit|trim|cut|filter|speed|slow|fast|black and white|noir|vintage|warm|teal|neon|cinematic|caption|text|mute|bright|dark)\b/i.test(
              prompt
            );

          if (vidAtt && vidAtt.objectUrl) {
            const editPatch = parseVideoEditInstruction(prompt);
            const dur = await new Promise<number>((resolve) => {
              const probe = document.createElement("video");
              probe.preload = "metadata";
              probe.onloadedmetadata = () => resolve(Math.max(1, Math.round(probe.duration)));
              probe.onerror = () => resolve(10);
              probe.src = vidAtt.objectUrl!;
            });
            artifact = {
              kind: "video",
              id: uid("vid"),
              title: `Edited: ${vidAtt.name}`,
              prompt,
              durationSec: dur,
              fps: 30,
              width: 960,
              height: 540,
              videoUrl: vidAtt.objectUrl,
              scenePreset: "custom-image",
              editParams: { ...DEFAULT_VIDEO_EDIT_PARAMS, ...editPatch },
              mode: "live",
              provider: "ChartBot Video Editor Studio",
              note: "Adjust Trim, Speed, Filters, Color Sliders, or Captions, then click Export WebM to save!",
              createdAt: new Date().toISOString(),
            };
            replyText = `Opened **"${vidAtt.name}"** (${dur}s) in the **Video Editor**. Trim, apply filters, add captions, and click **Export WebM**.`;
          } else if (isEditingActiveVideo && activeArtifact?.kind === "video") {
            const editPatch = parseVideoEditInstruction(prompt);
            const updated: ChartBotArtifact = {
              ...activeArtifact,
              editParams: {
                ...DEFAULT_VIDEO_EDIT_PARAMS,
                ...(activeArtifact.editParams || {}),
                ...editPatch,
              },
            };
            handleUpdateArtifact(updated);
            setStudioOpen(true);
            const appliedKeys = Object.keys(editPatch);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content:
                        appliedKeys.length > 0
                          ? `Applied video edits (**${appliedKeys.join(", ")}**). Inspect in the Video Editor and click **Export WebM**!`
                          : "Use the **Trim, Speed, Filter, Color, and Caption** controls inside the Video Editor.",
                      artifact: updated,
                      artifactId: updated.id,
                      status: "done",
                    }
                  : m
              )
            );
            return;
          } else {
            const res = await fetch("/api/video", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                prompt,
                sourceImageUrl: imgAtt?.dataUrl,
              }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Video generation failed.");
            const editPatch = parseVideoEditInstruction(prompt);
            artifact = {
              ...data.artifact,
              editParams: { ...DEFAULT_VIDEO_EDIT_PARAMS, ...editPatch },
            };
            replyText = data.message;
          }
        }

        recordArtifact(artifact, prompt);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: replyText,
                  artifact,
                  artifactId: artifact.id,
                  status: "done",
                }
              : m
          )
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : "Something went wrong.";
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, content: message, error: message, status: "error" }
              : m
          )
        );
        notify(message, "error");
      } finally {
        setLoadingKind(null);
      }
    },
    [mode, messages, activeArtifact, handleUpdateArtifact, recordArtifact, notify]
  );

  const handleQuickExample = useCallback(
    (kind: "chart" | "image" | "edit" | "video") => {
      if (kind === "chart") {
        runGeneration(
          "Create a bar chart of sales by month: Jan 120, Feb 150, Mar 185, Apr 210, May 240, Jun 275",
          [],
          "chart"
        );
      } else if (kind === "image") {
        runGeneration("Generate an image of a futuristic city at night", [], "image");
      } else if (kind === "edit") {
        const sampleAtt: Attachment = {
          id: uid("sample"),
          name: "studio-headphones.svg",
          type: "image",
          mimeType: "image/svg+xml",
          size: 1840,
          dataUrl: createSampleEditableImageSvg(),
        };
        runGeneration(
          "Edit this uploaded image: make the background transparent and add soft blue lighting",
          [sampleAtt],
          "edit"
        );
      } else {
        runGeneration(
          "Generate a 5-second video of a cat walking on the moon",
          [],
          "video"
        );
      }
    },
    [runGeneration]
  );

  const handleSendToEditor = useCallback(
    (imageUrl: string, title: string) => {
      const att: Attachment = {
        id: uid("att"),
        name: `${title.slice(0, 24)}.png`,
        type: "image",
        mimeType: "image/png",
        size: imageUrl.length,
        dataUrl: imageUrl,
      };
      setAttachments([att]);
      setMode("edit");
      setStudioOpen(false);
      notify("Image loaded into editor. Type your edit instructions!", "success");
    },
    [notify]
  );

  const handleAnimateAsVideo = useCallback(
    (imageUrl: string, title: string) => {
      const att: Attachment = {
        id: uid("att"),
        name: `${title.slice(0, 24)}.png`,
        type: "image",
        mimeType: "image/png",
        size: imageUrl.length,
        dataUrl: imageUrl,
      };
      runGeneration(`Generate a 5-second cinematic video from "${title}"`, [att], "video");
    },
    [runGeneration]
  );

  const handleNewChat = () => {
    setMessages([]);
    setActiveArtifact(null);
    setAttachments([]);
    setMode("auto");
    setStudioOpen(false);
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (activeArtifact?.id === id) {
      setActiveArtifact(null);
      setStudioOpen(false);
    }
  };

  const handleClearAll = async () => {
    await clearAllStoredData();
    setHistory([]);
    setMessages([]);
    setActiveArtifact(null);
    setStudioOpen(false);
    notify("Cleared all history.", "success");
  };

  const hasAnyLiveKey = Boolean(
    providerStatus?.geminiConfigured ||
      providerStatus?.groqConfigured ||
      providerStatus?.openrouterConfigured ||
      providerStatus?.openaiConfigured ||
      providerStatus?.hfConfigured ||
      providerStatus?.falConfigured ||
      providerStatus?.replicateConfigured
  );

  const modeTitle =
    RAIL_MODES.find((m) => m.id === mode)?.label ?? "Ask AI";

  return (
    <div className="fixed inset-0 flex overflow-hidden bg-background text-foreground">
      {/* Slim Left Command Rail */}
      <aside className="w-[64px] shrink-0 flex flex-col items-center justify-between py-3.5 border-r border-border/80 rail-surface z-30">
        {/* Top brand + mode icons */}
        <div className="flex flex-col items-center gap-3 w-full">
          <button
            onClick={handleNewChat}
            title="ChartBot Home"
            className="w-10 h-10 rounded-2xl brand-gradient flex items-center justify-center text-white shadow-md hover:scale-105 transition-transform"
          >
            <StarMark className="w-5 h-5" />
          </button>

          <div className="w-7 h-px bg-border" />

          <nav className="flex flex-col items-center gap-1.5 w-full px-2">
            {RAIL_MODES.map((item) => {
              const Icon = item.icon;
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setMode(item.id)}
                  title={item.label}
                  className={cn(
                    "relative w-10 h-10 rounded-xl flex items-center justify-center transition-all",
                    active
                      ? "bg-accent text-primary shadow-sm"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {active && (
                    <span className="absolute -left-2 top-2 bottom-2 w-0.5 rounded-full brand-gradient" />
                  )}
                  <Icon className="w-[18px] h-[18px]" />
                </button>
              );
            })}

            <button
              onClick={() => setLibraryOpen((o) => !o)}
              title="Library / History"
              className={cn(
                "relative w-10 h-10 rounded-xl flex items-center justify-center transition-all mt-1",
                libraryOpen
                  ? "bg-accent text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <History className="w-[18px] h-[18px]" />
              {history.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary" />
              )}
            </button>
          </nav>
        </div>

        {/* Bottom utility icons */}
        <div className="flex flex-col items-center gap-1.5 w-full px-2">
          <button
            onClick={() => setStatusDialogOpen(true)}
            title="API Provider Status"
            className="relative w-10 h-10 rounded-xl flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <KeyRound className="w-[18px] h-[18px]" />
            <span
              className={cn(
                "absolute bottom-2 right-2 w-2 h-2 rounded-full ring-2 ring-[var(--rail-bg)]",
                hasAnyLiveKey ? "bg-emerald-500" : "bg-amber-400"
              )}
            />
          </button>

          <button
            onClick={() => setAboutDialogOpen(true)}
            title="About ChartBot"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <Info className="w-[18px] h-[18px]" />
          </button>

          {mounted && (
            <button
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              title="Toggle light/dark theme"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="w-[18px] h-[18px]" />
              ) : (
                <Moon className="w-[18px] h-[18px]" />
              )}
            </button>
          )}
        </div>
      </aside>

      {/* Slide-over Library Drawer */}
      <HistorySidebar
        items={history}
        activeId={activeArtifact?.id}
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        onSelect={(item) => {
          setActiveArtifact(item.artifact);
          setStudioOpen(true);
        }}
        onDelete={handleDeleteHistory}
        onClearAll={handleClearAll}
      />

      {/* Main Aurora Workspace */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 aurora-canvas overflow-hidden">
        {/* Minimal Floating Header Bar */}
        <header className="h-14 shrink-0 flex items-center justify-between gap-2 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-bold tracking-tight text-[15px]">
              Chart<span className="brand-gradient-text">Bot</span>
            </span>
            <span className="text-border">/</span>
            <span className="text-xs font-medium text-muted-foreground truncate">
              {modeTitle}
            </span>
            <button
              onClick={() => setStatusDialogOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-border bg-card/70 px-2.5 py-0.5 text-[10.5px] font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <span
                className={cn(
                  "w-1.5 h-1.5 rounded-full",
                  hasAnyLiveKey ? "bg-emerald-500" : "bg-amber-400"
                )}
              />
              {hasAnyLiveKey ? "Gemini Live" : "Free Mode"}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {(activeArtifact || studioOpen) && (
              <button
                onClick={() => setStudioOpen((s) => !s)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all border",
                  studioOpen
                    ? "brand-gradient text-white border-transparent shadow-sm"
                    : "border-border bg-card/80 text-foreground hover:border-primary/50"
                )}
              >
                {studioOpen ? (
                  <>
                    <PanelRightClose className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Close Studio</span>
                  </>
                ) : (
                  <>
                    <PanelRightOpen className="w-3.5 h-3.5 text-primary" />
                    <span className="hidden sm:inline">Open Studio</span>
                  </>
                )}
              </button>
            )}

            <button
              onClick={handleNewChat}
              className="flex items-center gap-1.5 rounded-full border border-border bg-card/80 hover:border-primary/50 px-3 py-1.5 text-xs font-medium text-foreground transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New</span>
            </button>
          </div>
        </header>

        {/* Main Split Body with Floating Framed Studio */}
        <div className="flex-1 flex min-h-0 overflow-hidden px-0 pb-0 lg:px-3 lg:pb-3 gap-3">
          <div
            className={cn(
              "flex flex-col min-w-0 min-h-0 transition-all",
              studioOpen
                ? "hidden lg:flex lg:w-[43%] lg:min-w-[380px]"
                : "flex-1"
            )}
          >
            <ChatPanel
              messages={messages}
              mode={mode}
              onModeChange={setMode}
              attachments={attachments}
              onAddAttachments={(files) => setAttachments((prev) => [...prev, ...files])}
              onRemoveAttachment={(id) =>
                setAttachments((prev) => prev.filter((a) => a.id !== id))
              }
              isLoading={loadingKind !== null}
              onSend={(prompt) => runGeneration(prompt, attachments, mode)}
              onSelectArtifact={(art) => {
                setActiveArtifact(art);
                setStudioOpen(true);
              }}
              onQuickExample={handleQuickExample}
              onNotify={notify}
            />
          </div>

          {studioOpen && (
            <section className="flex-1 flex flex-col min-w-0 min-h-0 lg:rounded-3xl border-t lg:border border-border studio-frame elevated-card overflow-hidden animate-rise">
              <PreviewPanel
                artifact={activeArtifact}
                loadingKind={loadingKind}
                onUpdateArtifact={handleUpdateArtifact}
                onSendToEditor={handleSendToEditor}
                onAnimateAsVideo={handleAnimateAsVideo}
                onQuickAction={handleQuickExample}
                onNotify={notify}
              />
            </section>
          )}
        </div>
      </main>

      <StatusDialog
        open={statusDialogOpen}
        status={providerStatus}
        onClose={() => setStatusDialogOpen(false)}
      />
      <AboutDialog open={aboutDialogOpen} onClose={() => setAboutDialogOpen(false)} />

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 animate-rise">
          <div
            className={cn(
              "flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-medium shadow-xl backdrop-blur",
              toast.tone === "error"
                ? "bg-destructive text-destructive-foreground border-destructive"
                : "bg-card/95 text-foreground border-border"
            )}
          >
            {toast.tone === "error" ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}
