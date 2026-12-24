"use client";

import React from "react";
import {
  SquarePen,
  Sparkles,
  BarChart3,
  Image as ImageIcon,
  Wand2,
  Film,
  Library,
  Pin,
  Trash2,
  PanelLeftClose,
  Info,
  Sun,
  Moon,
} from "lucide-react";
import type { ChatSession, GenerationKind } from "@/types/chartbot";
import { StarMark } from "@/components/about-dialog";
import { cn } from "@/lib/utils";

interface ChatSidebarProps {
  open: boolean;
  onClose: () => void;
  sessions: ChatSession[];
  activeSessionId: string | null;
  mode: GenerationKind | "auto";
  libraryCount: number;
  mounted: boolean;
  isDark: boolean;
  onNewChat: () => void;
  onSelectMode: (m: GenerationKind | "auto") => void;
  onOpenLibrary: () => void;
  onSelectSession: (session: ChatSession) => void;
  onTogglePinSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onOpenAbout: () => void;
  onToggleTheme: () => void;
}

const NAV_MODES: {
  id: GenerationKind | "auto";
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "auto", label: "Ask AI", icon: Sparkles },
  { id: "chart", label: "Charts", icon: BarChart3 },
  { id: "image", label: "Images", icon: ImageIcon },
  { id: "edit", label: "Photo Edit", icon: Wand2 },
  { id: "video", label: "Video", icon: Film },
];

export function ChatSidebar({
  open,
  onClose,
  sessions,
  activeSessionId,
  mode,
  libraryCount,
  mounted,
  isDark,
  onNewChat,
  onSelectMode,
  onOpenLibrary,
  onSelectSession,
  onTogglePinSession,
  onDeleteSession,
  onOpenAbout,
  onToggleTheme,
}: ChatSidebarProps) {
  const pinnedSessions = sessions.filter((s) => s.pinned);
  const recentSessions = sessions.filter((s) => !s.pinned);

  const renderSessionRow = (session: ChatSession) => {
    const active = session.id === activeSessionId;
    return (
      <div
        key={session.id}
        onClick={() => {
          onSelectSession(session);
          if (window.matchMedia("(max-width: 1023px)").matches) onClose();
        }}
        className={cn(
          "group flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-[13px] cursor-pointer transition-colors",
          active
            ? "bg-accent text-foreground font-medium"
            : "text-foreground/80 hover:bg-muted/70 hover:text-foreground"
        )}
      >
        <span className="truncate flex-1">{session.title}</span>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePinSession(session.id);
            }}
            title={session.pinned ? "Unpin chat" : "Pin chat"}
            className={cn(
              "p-1 rounded-md hover:bg-background/80 transition-opacity",
              session.pinned
                ? "text-amber-500 opacity-100"
                : "opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground"
            )}
          >
            <Pin className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteSession(session.id);
            }}
            title="Delete chat"
            className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-background/80 text-muted-foreground hover:text-destructive transition-opacity"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  };

  if (!open) return null;

  return (
    <>
      {/* Mobile backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[1px] lg:hidden"
      />

      <aside className="fixed inset-y-0 left-0 z-40 w-[264px] shrink-0 flex flex-col border-r border-border/80 rail-surface lg:static lg:z-20">
        {/* Top brand + collapse */}
        <div className="h-14 shrink-0 flex items-center justify-between px-3 border-b border-border/60">
          <button
            type="button"
            onClick={onNewChat}
            className="flex items-center gap-2.5 text-left hover:opacity-85 transition-opacity"
          >
            <span className="w-8 h-8 rounded-xl brand-gradient flex items-center justify-center text-white shadow-sm">
              <StarMark className="w-4 h-4" />
            </span>
            <span className="font-bold tracking-tight text-[15px]">
              Orbyn<span className="brand-gradient-text">tra</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        {/* Primary actions & studio modes */}
        <div className="p-2.5 space-y-1 border-b border-border/60">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              if (window.matchMedia("(max-width: 1023px)").matches) onClose();
            }}
            className={cn(
              "w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors",
              activeSessionId === null
                ? "bg-accent text-foreground shadow-sm"
                : "text-foreground hover:bg-muted/80"
            )}
          >
            <SquarePen className="w-4 h-4 text-primary" />
            <span>New chat</span>
          </button>

          {NAV_MODES.map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectMode(item.id);
                  if (window.matchMedia("(max-width: 1023px)").matches) onClose();
                }}
                className={cn(
                  "w-full flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-[13px] transition-colors",
                  active
                    ? "bg-primary/10 text-primary font-medium"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onOpenLibrary}
            className="w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-1.5 text-[13px] text-muted-foreground hover:bg-muted/70 hover:text-foreground transition-colors"
          >
            <span className="flex items-center gap-2.5">
              <Library className="w-4 h-4 shrink-0" />
              <span>Library</span>
            </span>
            {libraryCount > 0 && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                {libraryCount}
              </span>
            )}
          </button>
        </div>

        {/* Scrollable Pinned + Chats list */}
        <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
          {pinnedSessions.length > 0 && (
            <div className="space-y-1">
              <p className="px-2.5 pb-1 text-[11px] font-semibold text-muted-foreground">
                Pinned
              </p>
              {pinnedSessions.map(renderSessionRow)}
            </div>
          )}

          <div className="space-y-1">
            <p className="px-2.5 pb-1 text-[11px] font-semibold text-muted-foreground">
              Chats
            </p>
            {recentSessions.length === 0 && pinnedSessions.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-muted-foreground/70">
                Your chats will appear here.
              </p>
            ) : recentSessions.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-muted-foreground/70">
                No other chats yet.
              </p>
            ) : (
              recentSessions.map(renderSessionRow)
            )}
          </div>
        </div>

        {/* Bottom footer */}
        <div className="p-2.5 border-t border-border/60 flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={onOpenAbout}
            className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <Info className="w-3.5 h-3.5" />
            <span>Status & Providers</span>
          </button>

          {mounted && (
            <button
              type="button"
              onClick={onToggleTheme}
              title="Toggle light/dark theme"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
