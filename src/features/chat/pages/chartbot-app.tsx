"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import {
  BarChart3,
  Image as ImageIcon,
  Wand2,
  Film,
  Sparkles,
  Plus,
  PanelLeftOpen,
  CheckCircle2,
  AlertCircle,
  Activity,
} from "lucide-react";
import type {
  Attachment,
  BrandKit,
  ChartBotArtifact,
  ChatMessage,
  ChatSession,
  CreativeProject,
  GenerationKind,
  HistoryItem,
  ImageArtifact,
  ImageEditArtifact,
  SavedPrompt,
  UsageStats,
  UserProfile,
} from "@/shared/types/chartbot";
import { detectDocumentFormat, detectIntent, parseAspectRatio } from "@/features/chat/utils/intent";
import { createSampleEditableImageSvg } from "@/features/image/utils/image-demo";
import { applyCanvasImageEdits, DEFAULT_EDIT_PARAMS, parseEditInstruction } from "@/features/image-edit/utils/image-edit-engine";
import { DEFAULT_VIDEO_EDIT_PARAMS, parseVideoEditInstruction } from "@/features/video/utils/video-renderer";
import {
  clearAllStoredData,
  DEFAULT_BRAND_KIT,
  loadBrandKit,
  loadHistory,
  loadProjects,
  loadSavedPrompts,
  loadSessions,
  loadUsageStats,
  saveBrandKit,
  saveHistory,
  saveMessages,
  saveProjects,
  saveSavedPrompts,
  saveSessions,
  saveUsageStats,
} from "@/lib/storage";
import { cn, uid } from "@/lib/utils";
import { ChatSidebar } from "@/features/chat/components/chat-sidebar";
import { HistorySidebar } from "@/features/library/components/history-sidebar";
import { ChatPanel } from "@/features/chat/components/chat-panel";
import { AboutDialog } from "@/shared/components/about-dialog";

const PreviewPanel = dynamic(
  () => import("@/shared/components/preview-panel").then((m) => m.PreviewPanel),
  { ssr: false }
);
const ProviderStatusDialog = dynamic(
  () =>
    import("@/shared/components/provider-status-dialog").then(
      (m) => m.ProviderStatusDialog
    ),
  { ssr: false }
);
const CommandPalette = dynamic(
  () => import("@/shared/components/command-palette").then((m) => m.CommandPalette),
  { ssr: false }
);
const ImageLightbox = dynamic(
  () => import("@/features/image/components/image-lightbox").then((m) => m.ImageLightbox),
  { ssr: false }
);
const DesignCanvasStudio = dynamic(
  () =>
    import("@/features/canvas/components/design-canvas-studio").then(
      (m) => m.DesignCanvasStudio
    ),
  { ssr: false }
);
const WorkspaceDialog = dynamic(
  () =>
    import("@/features/workspace/components/workspace-dialog").then(
      (m) => m.WorkspaceDialog
    ),
  { ssr: false }
);
const AuthDialog = dynamic(
  () => import("@/shared/components/auth-dialog").then((m) => m.AuthDialog),
  { ssr: false }
);
const FileAssistantStudio = dynamic(
  () =>
    import("@/features/files/components/file-assistant-studio").then(
      (m) => m.FileAssistantStudio
    ),
  { ssr: false }
);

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

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [aboutDialogOpen, setAboutDialogOpen] = useState(false);
  const [providerStatusOpen, setProviderStatusOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [filesOpen, setFilesOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [researchMode, setResearchMode] = useState(false);
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [preferredProvider, setPreferredProvider] = useState<
    "auto" | "gemini" | "openai" | "anthropic" | "groq" | "openrouter"
  >("auto");
  const [designCanvasOpen, setDesignCanvasOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [activeArtifact, setActiveArtifact] = useState<ChartBotArtifact | null>(null);
  const [mode, setMode] = useState<GenerationKind | "auto">("auto");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loadingKind, setLoadingKind] = useState<GenerationKind | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [brandKit, setBrandKit] = useState<BrandKit>(DEFAULT_BRAND_KIT);
  const [projects, setProjects] = useState<CreativeProject[]>([]);
  const [savedPrompts, setSavedPrompts] = useState<SavedPrompt[]>([]);
  const [usageStats, setUsageStats] = useState<UsageStats>({
    chat: 0,
    chart: 0,
    image: 0,
    edit: 0,
    video: 0,
    document: 0,
    design: 0,
    files: 0,
  });

  const notify = useCallback((message: string, tone: "success" | "error" = "success") => {
    const id = uid("toast");
    setToast({ id, message, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3400);
  }, []);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
      setSidebarOpen(false);
    }

    Promise.all([
      loadHistory(),
      loadSessions(),
      loadBrandKit(),
      loadProjects(),
      loadSavedPrompts(),
      loadUsageStats(),
      fetch("/api/workspace").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([savedHistory, savedSessions, loadedKit, loadedProjects, loadedPrompts, loadedUsage, remote]) => {
      setHistory(remote?.user && remote.history?.length ? remote.history : savedHistory);
      setSessions(remote?.user && remote.sessions?.length ? remote.sessions : savedSessions);
      setBrandKit(loadedKit);
      setProjects(remote?.user && remote.projects?.length ? remote.projects : loadedProjects);
      setSavedPrompts(loadedPrompts);
      setUsageStats(loadedUsage);
      if (remote?.user) setCurrentUser(remote.user);
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    saveHistory(history);
  }, [history, mounted]);

  useEffect(() => {
    if (!mounted || !currentUser) return;
    const timer = window.setTimeout(() => {
      void fetch("/api/workspace", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessions, history, projects }),
      }).catch(() => null);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [sessions, history, projects, currentUser, mounted]);

  useEffect(() => {
    if (!mounted) return;
    const finalized = messages.filter((m) => m.status !== "loading");
    saveMessages(finalized);
    if (finalized.length === 0) return;

    const firstUser = finalized.find((m) => m.role === "user");
    const rawTitle = (firstUser?.content || "New Chat").replace(/\s+/g, " ").trim();
    const title = rawTitle.length > 44 ? `${rawTitle.slice(0, 44)}…` : rawTitle;
    const now = new Date().toISOString();

    if (activeSessionId) {
      setSessions((prev) => {
        const exists = prev.some((s) => s.id === activeSessionId);
        if (!exists) {
          return [{ id: activeSessionId, title, messages: finalized, createdAt: now, updatedAt: now }, ...prev];
        }
        return prev.map((s) =>
          s.id === activeSessionId ? { ...s, title: s.title || title, messages: finalized, updatedAt: now } : s
        );
      });
    } else {
      const newId = uid("chat");
      setActiveSessionId(newId);
      setSessions((prev) => [{ id: newId, title, messages: finalized, createdAt: now, updatedAt: now }, ...prev]);
    }
  }, [messages, mounted, activeSessionId]);

  useEffect(() => {
    if (!mounted) return;
    saveSessions(sessions);
  }, [sessions, mounted]);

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
    if (artifact.kind === "chart" || artifact.kind === "video") {
      setStudioOpen(true);
    }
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
                ? "Creating your image…"
                : intent === "edit"
                  ? "Applying image edits…"
                  : intent === "document"
                    ? "Building document…"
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
      setUsageStats((prev) => {
        const next = { ...prev, [intent]: (prev[intent] || 0) + 1 };
        void saveUsageStats(next);
        return next;
      });
      if (intent === "chart" || intent === "video" || intent === "document") setStudioOpen(true);
      else setStudioOpen(false);

      try {
        abortControllerRef.current?.abort();
        const controller = new AbortController();
        abortControllerRef.current = controller;

        if (intent === "chat") {
          const tabularContext = usedAttachments
            .filter((att) => att.rows?.length || att.textContent)
            .map((att) =>
              att.rows?.length
                ? `Spreadsheet "${att.name}" (${att.rows.length} rows, columns: ${(att.columns ?? []).join(", ")}):\n${JSON.stringify(att.rows.slice(0, 30))}`
                : `File "${att.name}":\n${(att.textContent ?? "").slice(0, 8000)}`
            )
            .join("\n\n");

          const res = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              message: prompt,
              history: historySnapshot,
              stream: true,
              researchMode,
              memoryEnabled,
              preferredProvider,
              tabularContext: tabularContext || undefined,
              attachments: usedAttachments
                .filter((att) => (att.type === "image" || att.type === "pdf") && att.dataUrl)
                .map((att) => ({
                  name: att.name,
                  type: att.type as "image" | "pdf",
                  mimeType: att.mimeType,
                  dataUrl: att.dataUrl,
                })),
            }),
          });

          const contentType = res.headers.get("content-type") || "";
          if (!res.ok) {
            const data = await res.json().catch(() => null);
            throw new Error(data?.error || "Could not answer your question.");
          }

          if (contentType.includes("text/event-stream") && res.body) {
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            let accumulated = "";
            let accumulatedThinking = "";
            let doneReceived = false;
            let replyMode: "live" | "demo" | undefined;
            let replyProvider: string | undefined;

            const processSseEvents = (chunks: string[]) => {
              for (const rawEvent of chunks) {
                const dataLine = rawEvent
                  .split("\n")
                  .find((l) => l.startsWith("data:"));
                if (!dataLine) continue;
                try {
                  const evt = JSON.parse(dataLine.slice(5).trim());
                  if (evt.type === "meta") {
                    replyMode = evt.mode;
                    replyProvider = evt.provider;
                  } else if (evt.type === "thinking" && typeof evt.text === "string") {
                    accumulatedThinking += evt.text;
                    setMessages((prev) =>
                      prev.map((m) =>
                        m.id === assistantMsgId
                          ? {
                              ...m,
                              thinking: accumulatedThinking,
                              replyMode,
                              replyProvider,
                            }
                          : m
                      )
                    );
                  } else if (evt.type === "delta" && typeof evt.text === "string") {
                    accumulated += evt.text;
                    setMessages((prev) =>
                      prev.map((m) =>
                        m.id === assistantMsgId
                          ? {
                              ...m,
                              content: accumulated,
                              thinking: accumulatedThinking || m.thinking,
                              replyMode,
                              replyProvider,
                              status: "done",
                            }
                          : m
                      )
                    );
                  } else if (evt.type === "done") {
                    doneReceived = true;
                    const finalReply = typeof evt.reply === "string" ? evt.reply : accumulated;
                    const finalThinking =
                      typeof evt.thinking === "string" ? evt.thinking : accumulatedThinking || undefined;
                    setMessages((prev) =>
                      prev.map((m) =>
                        m.id === assistantMsgId
                          ? {
                              ...m,
                              content: finalReply,
                              thinking: finalThinking,
                              replyMode: evt.mode ?? replyMode,
                              replyProvider: evt.provider ?? replyProvider,
                              citations: Array.isArray(evt.citations) ? evt.citations : m.citations,
                              researchMode,
                              status: "done",
                            }
                          : m
                      )
                    );
                  }
                } catch {
                  // ignore malformed SSE chunk
                }
              }
            };

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const events = buffer.split("\n\n");
              buffer = events.pop() ?? "";
              processSseEvents(events);
            }

            if (buffer.trim()) {
              processSseEvents([buffer]);
            }

            if (!doneReceived) {
              if (accumulated.trim()) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          content: accumulated,
                          thinking: accumulatedThinking || m.thinking,
                          replyMode,
                          replyProvider,
                          status: "done",
                        }
                      : m
                  )
                );
              } else {
                throw new Error("The assistant did not return a response. Please try again.");
              }
            }
            return;
          }

          const data = await res.json();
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
            signal: controller.signal,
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
            signal: controller.signal,
            body: JSON.stringify({ prompt, aspectRatio: parseAspectRatio(prompt) }),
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

          // Avoid 413 payload errors on large uploaded photos: parse instructions safely
          let data: {
            mode?: string;
            provider?: string;
            editedUrl?: string;
            params?: typeof DEFAULT_EDIT_PARAMS;
            appliedSummary?: string[];
            note?: string;
            message?: string;
          } = {};
          try {
            const safePayload =
              originalUrl.length > 1_800_000
                ? { instruction: prompt }
                : { instruction: prompt, imageDataUrl: originalUrl };
            const res = await fetch("/api/edit", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controller.signal,
              body: JSON.stringify(safePayload),
            });
            if (res.ok) data = await res.json();
          } catch {
            // Fall through smoothly to instant local canvas processing
          }

          let editedUrl: string = data.editedUrl || "";
          const parsedLocal = parseEditInstruction(prompt);
          const params = { ...DEFAULT_EDIT_PARAMS, ...(data.params || parsedLocal.params) };
          const summary: string[] = data.appliedSummary || parsedLocal.summary;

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
            provider: data.provider || "Orbyntra Canvas Studio",
            appliedSummary: summary,
            note: imgAtt || usedActiveImage
              ? data.note
              : "Used a studio sample image since no file was attached. Attach any image and click Edit Now!",
            createdAt: new Date().toISOString(),
          };
          artifact = editArtifact;
          replyText =
            data.message ||
            `Opened your image in the **Photo Editor** (${summary.join(", ")}). Use the **Adjust, Crop & Rotate, Background, and Text** tabs!`;
        } else if (intent === "document") {
          const docAtt = usedAttachments.find(
            (a) => a.type === "pdf" || a.type === "docx" || a.type === "pptx" || a.type === "txt"
          );
          const targetFormat = detectDocumentFormat(prompt, usedAttachments);
          const convertingActiveDoc =
            !docAtt &&
            activeArtifact?.kind === "document" &&
            /\b(convert|export|turn|save|make)\b/i.test(prompt);

          const res = await fetch("/api/document", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify(
              convertingActiveDoc && activeArtifact?.kind === "document"
                ? {
                    prompt,
                    format: targetFormat,
                    sourceFormat: activeArtifact.format,
                    title: activeArtifact.title,
                    subtitle: activeArtifact.subtitle,
                    sections: activeArtifact.sections,
                  }
                : {
                    prompt,
                    format: targetFormat,
                    history: historySnapshot,
                    sourceFileName: docAtt?.name,
                    sourceFileDataUrl: docAtt?.dataUrl,
                    sourceText: docAtt?.textContent,
                  }
            ),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Document generation failed.");
          artifact = data.artifact;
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
              provider: "Orbyntra Video Editor Studio",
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
              signal: controller.signal,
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
        if (err instanceof DOMException && err.name === "AbortError") {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    content: m.content && m.status === "done" ? m.content : "Generation stopped.",
                    status: "done",
                  }
                : m
            )
          );
          return;
        }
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
        abortControllerRef.current = null;
        setLoadingKind(null);
      }
    },
    [mode, messages, activeArtifact, handleUpdateArtifact, recordArtifact, notify, researchMode, memoryEnabled, preferredProvider]
  );

  const handleQuickExample = useCallback(
    (kind: "chart" | "image" | "edit" | "video" | "document") => {
      if (kind === "chart") {
        runGeneration(
          "Create a bar chart of sales by month: Jan 120, Feb 150, Mar 185, Apr 210, May 240, Jun 275",
          [],
          "chart"
        );
      } else if (kind === "image") {
        runGeneration("Generate an image of a futuristic city at night", [], "image");
      } else if (kind === "document") {
        runGeneration("Create a PDF report on Artificial Intelligence in Healthcare", [], "document");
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

  const handleQuickOpenAttachment = useCallback(
    async (att: Attachment) => {
      if (att.type === "csv" || att.type === "excel") {
        runGeneration(`Create a bar chart visualizing ${att.name}`, [att], "chart");
        return;
      }
      if (att.type === "video" && att.objectUrl) {
        runGeneration(`Edit uploaded video ${att.name}`, [att], "video");
        return;
      }
      if (att.type === "pdf" && att.dataUrl) {
        runGeneration(`Summarize this PDF and identify its main points: ${att.name}`, [att], "chat");
        return;
      }
      if (att.type === "image" && att.dataUrl) {
        // Open exact uploaded image immediately in the full Photo Editor with zero edits applied yet
        const editArtifact: ImageEditArtifact = {
          kind: "edit",
          id: uid("edit"),
          title: `Edited: ${att.name}`,
          instruction: "Interactive photo editing",
          originalUrl: att.dataUrl,
          editedUrl: att.dataUrl,
          params: { ...DEFAULT_EDIT_PARAMS },
          mode: "demo",
          provider: "Orbyntra Photo Editor",
          appliedSummary: ["Ready to edit"],
          createdAt: new Date().toISOString(),
        };
        setAttachments((prev) => prev.filter((a) => a.id !== att.id));
        recordArtifact(editArtifact, `Edit ${att.name}`);
        notify(`Opened "${att.name}" in the Photo Editor.`, "success");
      }
    },
    [runGeneration, recordArtifact, notify]
  );

  const handleAskAttachment = useCallback((att: Attachment) => {
    runGeneration(
      `Describe the attached ${att.type === "pdf" ? "PDF document" : "image"} and answer questions about it: ${att.name}`,
      [att],
      "chat"
    );
  }, [runGeneration]);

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

  const handleRegenerateImage = useCallback(
    (img: ImageArtifact) => {
      if (loadingKind) return;
      runGeneration(img.prompt, [], "image");
    },
    [loadingKind, runGeneration]
  );

  const handleVariationImage = useCallback(
    (img: ImageArtifact) => {
      if (loadingKind) return;
      runGeneration(`${img.prompt} (creative variation)`, [], "image");
    },
    [loadingKind, runGeneration]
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

  const handleStop = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const handleRegenerate = useCallback(
    (assistantMsgId: string) => {
      if (loadingKind) return;
      const idx = messages.findIndex((m) => m.id === assistantMsgId);
      if (idx <= 0) return;
      const prevUser = [...messages.slice(0, idx)].reverse().find((m) => m.role === "user");
      if (!prevUser) return;
      runGeneration(
        prevUser.content,
        prevUser.attachments ?? [],
        prevUser.requestedKind ?? mode
      );
    },
    [loadingKind, messages, mode, runGeneration]
  );

  const handleExportChat = useCallback(() => {
    if (messages.length === 0) return;
    const lines = [
      `# Orbyntra Conversation`,
      `Exported: ${new Date().toLocaleString()}`,
      "",
      ...messages.map((m) => {
        const who = m.role === "user" ? "User" : "Orbyntra";
        return `## ${who}\n\n${m.content}\n`;
      }),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `orbyntra-chat-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Conversation exported as Markdown.", "success");
  }, [messages, notify]);

  const handleTogglePin = useCallback((id: string) => {
    setHistory((prev) =>
      prev.map((item) => (item.id === id ? { ...item, pinned: !item.pinned } : item))
    );
  }, []);

  const handleSelectSession = useCallback((session: ChatSession) => {
    setActiveSessionId(session.id);
    setMessages(session.messages);
    const lastArt = [...session.messages].reverse().find((m) => m.artifact)?.artifact ?? null;
    setActiveArtifact(lastArt);
    setStudioOpen(false);
  }, []);

  const handleTogglePinSession = useCallback((id: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s))
    );
  }, []);

  const handleDeleteSession = useCallback(
    (id: string) => {
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (activeSessionId === id) {
        setActiveSessionId(null);
        setMessages([]);
        setActiveArtifact(null);
        setStudioOpen(false);
      }
    },
    [activeSessionId]
  );

  const handleClearAll = async () => {
    await clearAllStoredData();
    setHistory([]);
    setSessions([]);
    setActiveSessionId(null);
    setMessages([]);
    setActiveArtifact(null);
    setStudioOpen(false);
    notify("Cleared all history.", "success");
  };

  const modeTitle =
    RAIL_MODES.find((m) => m.id === mode)?.label ?? "Ask AI";

  return (
    <div className="fixed inset-0 flex overflow-hidden bg-background text-foreground">
      {/* ChatGPT-style Left Sidebar */}
      <ChatSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        sessions={sessions}
        activeSessionId={activeSessionId}
        mode={mode}
        mounted={mounted}
        isDark={resolvedTheme === "dark"}
        onNewChat={() => {
          setActiveSessionId(null);
          handleNewChat();
        }}
        onSelectMode={(m) => {
          if (m === "files") {
            setFilesOpen(true);
            return;
          }
          if (m === "design") {
            setDesignCanvasOpen(true);
            setUsageStats((prev) => {
              const next = { ...prev, design: (prev.design || 0) + 1 };
              void saveUsageStats(next);
              return next;
            });
            return;
          }
          setDesignCanvasOpen(false);
          setMode(m);
          if (window.matchMedia("(max-width: 1023px)").matches) setStudioOpen(false);
        }}
        onOpenLibrary={() => setLibraryOpen(true)}
        onOpenWorkspace={() => setWorkspaceOpen(true)}
        onSelectSession={handleSelectSession}
        onTogglePinSession={handleTogglePinSession}
        onRenameSession={(id, title) =>
          setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, title } : s)))
        }
        onDeleteSession={handleDeleteSession}
        onOpenAbout={() => setAboutDialogOpen(true)}
        onToggleTheme={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        currentUser={currentUser}
        onOpenAuth={() => setAuthOpen(true)}
      />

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
        onTogglePin={handleTogglePin}
        onToggleFavorite={(id) =>
          setHistory((prev) =>
            prev.map((h) => (h.id === id ? { ...h, favorite: !h.favorite } : h))
          )
        }
        onRename={(id, title) =>
          setHistory((prev) => prev.map((h) => (h.id === id ? { ...h, title } : h)))
        }
        onClearAll={handleClearAll}
      />

      {/* Main Aurora Workspace */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 aurora-canvas overflow-hidden">
        {/* Minimal Floating Header Bar */}
        <header className="h-14 shrink-0 flex items-center justify-between gap-2 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="Open sidebar"
                aria-label="Open sidebar"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}
            <span className="font-bold tracking-tight text-[15px]">
              Orbyn<span className="brand-gradient-text">tra</span>
            </span>
            <span className="text-border">/</span>
            <span className="text-xs font-medium text-muted-foreground truncate">
              {modeTitle}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setProviderStatusOpen(true)}
              title="Check AI provider connectivity & setup"
              className="flex items-center gap-1.5 rounded-full border border-border bg-card/80 hover:border-primary/50 px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <Activity className="w-3.5 h-3.5 text-emerald-500" />
              <span className="hidden sm:inline">AI Status</span>
            </button>

            <button
              onClick={() => setCommandOpen(true)}
              title="Open Command Palette (Ctrl+K)"
              className="hidden sm:flex items-center gap-1.5 rounded-full border border-border bg-card/80 hover:border-primary/50 px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <span>Command</span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono">Ctrl+K</kbd>
            </button>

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
          {designCanvasOpen ? (
            <section className="flex-1 flex flex-col min-w-0 min-h-0 lg:rounded-3xl border-t lg:border border-border studio-frame elevated-card overflow-hidden animate-rise">
              <DesignCanvasStudio
                brandKit={brandKit}
                onClose={() => setDesignCanvasOpen(false)}
                onNotify={notify}
              />
            </section>
          ) : (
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
                onStop={handleStop}
                onRegenerate={handleRegenerate}
                onExportChat={handleExportChat}
                onSelectArtifact={(art) => {
                  setActiveArtifact(art);
                  if (art.kind === "image" || art.kind === "edit") {
                    setLightboxOpen(true);
                  } else {
                    setStudioOpen(true);
                  }
                }}
                onRegenerateImage={handleRegenerateImage}
                onVariationImage={handleVariationImage}
                onQuickExample={handleQuickExample}
                onQuickOpenAttachment={handleQuickOpenAttachment}
                onAskAttachment={handleAskAttachment}
                onNotify={notify}
                researchMode={researchMode}
                onToggleResearchMode={() => setResearchMode((r) => !r)}
                memoryEnabled={memoryEnabled}
                onToggleMemory={() => setMemoryEnabled((m) => !m)}
                preferredProvider={preferredProvider}
                onProviderChange={setPreferredProvider}
              />
            </div>
          )}

          {!designCanvasOpen && studioOpen && (
            <section className="flex-1 flex flex-col min-w-0 min-h-0 lg:rounded-3xl border-t lg:border border-border studio-frame elevated-card overflow-hidden animate-rise">
              <PreviewPanel
                artifact={activeArtifact}
                loadingKind={loadingKind}
                onUpdateArtifact={handleUpdateArtifact}
                onSendToEditor={handleSendToEditor}
                onAnimateAsVideo={handleAnimateAsVideo}
                onRegenerateImage={handleRegenerateImage}
                onVariationImage={handleVariationImage}
                onExportChartAsDocument={() => {
                  if (activeArtifact?.kind !== "chart") return;
                  const rowsSummary = activeArtifact.data
                    .slice(0, 8)
                    .map((row) =>
                      `${row[activeArtifact.xKey]}: ${activeArtifact.series
                        .map((s) => `${s.label} = ${row[s.key]}`)
                        .join(", ")}`
                    )
                    .join("; ");
                  runGeneration(
                    `Create a PowerPoint presentation for the chart "${activeArtifact.title}". Key insights: ${activeArtifact.insights || "Data breakdown"}. Data points: ${rowsSummary}`,
                    [],
                    "document"
                  );
                }}
                onExportImageAsDocument={(title, prompt) => {
                  runGeneration(
                    `Create a PowerPoint slide deck presenting "${title}" based on: ${prompt}`,
                    [],
                    "document"
                  );
                }}
                onQuickAction={handleQuickExample}
                onNotify={notify}
                onClose={() => setStudioOpen(false)}
              />
            </section>
          )}
        </div>
      </main>

      <AboutDialog open={aboutDialogOpen} onClose={() => setAboutDialogOpen(false)} />

      <ProviderStatusDialog
        open={providerStatusOpen}
        onClose={() => setProviderStatusOpen(false)}
      />

      <WorkspaceDialog
        open={workspaceOpen}
        onClose={() => setWorkspaceOpen(false)}
        projects={projects}
        onSaveProjects={(next) => {
          setProjects(next);
          void saveProjects(next);
        }}
        brandKit={brandKit}
        onSaveBrandKit={(next) => {
          setBrandKit(next);
          void saveBrandKit(next);
        }}
        savedPrompts={savedPrompts}
        onSavePrompts={(next) => {
          setSavedPrompts(next);
          void saveSavedPrompts(next);
        }}
        usageStats={usageStats}
        onUsePrompt={(prompt, kind) => {
          setDesignCanvasOpen(false);
          runGeneration(prompt, [], kind);
        }}
        onNotify={notify}
      />

      <ImageLightbox
        artifact={
          lightboxOpen && activeArtifact && (activeArtifact.kind === "image" || activeArtifact.kind === "edit")
            ? activeArtifact
            : null
        }
        onClose={() => setLightboxOpen(false)}
        onUpdateArtifact={(updated) => handleUpdateArtifact(updated)}
        onOpenFullEditor={(imageUrl, title) => {
          const editArtifact: ImageEditArtifact = {
            kind: "edit",
            id: uid("edit"),
            title: `Edited: ${title}`,
            instruction: "Interactive photo editing",
            originalUrl: imageUrl,
            editedUrl: imageUrl,
            params: { ...DEFAULT_EDIT_PARAMS },
            mode: "demo",
            provider: "Orbyntra Photo Editor",
            appliedSummary: ["Ready to edit"],
            createdAt: new Date().toISOString(),
          };
          recordArtifact(editArtifact, `Edit ${title}`);
          setStudioOpen(true);
        }}
        onAnimateAsVideo={handleAnimateAsVideo}
        onNotify={notify}
      />

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        isDark={resolvedTheme === "dark"}
        hasMessages={messages.length > 0}
        history={history}
        onSelectMode={(m) => {
          setMode(m);
          if (window.matchMedia("(max-width: 1023px)").matches) setStudioOpen(false);
        }}
        onToggleLibrary={() => setLibraryOpen((o) => !o)}
        onToggleStudio={() => setStudioOpen((s) => !s)}
        onToggleTheme={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        onNewChat={handleNewChat}
        onExportChat={handleExportChat}
        onOpenAbout={() => setAboutDialogOpen(true)}
        onSelectHistory={(item) => {
          setActiveArtifact(item.artifact);
          setStudioOpen(true);
        }}
      />

      <AuthDialog
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        user={currentUser}
        onAuthChange={async (nextUser) => {
          setCurrentUser(nextUser);
          if (nextUser) {
            const res = await fetch("/api/workspace").catch(() => null);
            const data = res && res.ok ? await res.json() : null;
            if (data?.history?.length) setHistory(data.history);
            if (data?.sessions?.length) setSessions(data.sessions);
            if (data?.projects?.length) setProjects(data.projects);
            await fetch("/api/workspace", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sessions, history, projects }),
            }).catch(() => null);
          }
        }}
        onNotify={notify}
      />

      <FileAssistantStudio
        open={filesOpen}
        onClose={() => setFilesOpen(false)}
        onSaveReport={(title, content) => {
          runGeneration(`Create a PDF report titled "${title}":\n${content}`, [], "document");
          setFilesOpen(false);
        }}
        onNotify={notify}
      />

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
