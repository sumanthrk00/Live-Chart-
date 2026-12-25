"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Sparkles,
  BarChart3,
  Image as ImageIcon,
  Wand2,
  Film,
  History,
  PanelRightOpen,
  Sun,
  Moon,
  Download,
  Plus,
  Info,
  CornerDownLeft,
  Pin,
} from "lucide-react";
import type { GenerationKind, HistoryItem } from "@/shared/types/chartbot";
import { KindIcon } from "@/features/library/components/history-sidebar";
import { cn } from "@/lib/utils";

interface CommandAction {
  id: string;
  label: string;
  hint?: string;
  group: "Actions" | "Modes" | "Library";
  icon: React.ReactNode;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  isDark: boolean;
  hasMessages: boolean;
  history: HistoryItem[];
  onSelectMode: (mode: GenerationKind | "auto") => void;
  onToggleLibrary: () => void;
  onToggleStudio: () => void;
  onToggleTheme: () => void;
  onNewChat: () => void;
  onExportChat: () => void;
  onOpenAbout: () => void;
  onSelectHistory: (item: HistoryItem) => void;
}

/**
 * Global Ctrl+K / Cmd+K command palette for fast navigation across modes, actions, and Library items.
 */
export function CommandPalette({
  open,
  onClose,
  isDark,
  hasMessages,
  history,
  onSelectMode,
  onToggleLibrary,
  onToggleStudio,
  onToggleTheme,
  onNewChat,
  onExportChat,
  onOpenAbout,
  onSelectHistory,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const actions = useMemo<CommandAction[]>(() => {
    const base: CommandAction[] = [
      {
        id: "mode-auto",
        label: "Switch to Ask AI (Auto) mode",
        hint: "Chat & auto-detect",
        group: "Modes",
        icon: <Sparkles className="w-4 h-4 text-primary" />,
        onSelect: () => onSelectMode("auto"),
      },
      {
        id: "mode-chart",
        label: "Switch to Charts mode",
        hint: "Bar, Line, Area, Pie, Scatter",
        group: "Modes",
        icon: <BarChart3 className="w-4 h-4 text-indigo-400" />,
        onSelect: () => onSelectMode("chart"),
      },
      {
        id: "mode-image",
        label: "Switch to Images mode",
        hint: "Text-to-image studio",
        group: "Modes",
        icon: <ImageIcon className="w-4 h-4 text-rose-400" />,
        onSelect: () => onSelectMode("image"),
      },
      {
        id: "mode-edit",
        label: "Switch to Image Edit mode",
        hint: "Cutout, lighting, crop",
        group: "Modes",
        icon: <Wand2 className="w-4 h-4 text-violet-400" />,
        onSelect: () => onSelectMode("edit"),
      },
      {
        id: "mode-video",
        label: "Switch to Video mode",
        hint: "Animated clips & WebM export",
        group: "Modes",
        icon: <Film className="w-4 h-4 text-amber-400" />,
        onSelect: () => onSelectMode("video"),
      },
      {
        id: "act-new",
        label: "New Chat",
        hint: "Clear current thread",
        group: "Actions",
        icon: <Plus className="w-4 h-4" />,
        onSelect: onNewChat,
      },
      {
        id: "act-library",
        label: "Toggle Library Drawer",
        hint: "Open saved creations",
        group: "Actions",
        icon: <History className="w-4 h-4" />,
        onSelect: onToggleLibrary,
      },
      {
        id: "act-studio",
        label: "Toggle Studio Preview Panel",
        group: "Actions",
        icon: <PanelRightOpen className="w-4 h-4" />,
        onSelect: onToggleStudio,
      },
      {
        id: "act-theme",
        label: isDark ? "Switch to Light Theme" : "Switch to Dark Theme",
        group: "Actions",
        icon: isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />,
        onSelect: onToggleTheme,
      },
      ...(hasMessages
        ? [
            {
              id: "act-export",
              label: "Export Conversation as Markdown",
              hint: ".md download",
              group: "Actions" as const,
              icon: <Download className="w-4 h-4" />,
              onSelect: onExportChat,
            },
          ]
        : []),
      {
        id: "act-about",
        label: "Providers & Studio Status",
        hint: "Live AI vs Demo Mode",
        group: "Actions",
        icon: <Info className="w-4 h-4" />,
        onSelect: onOpenAbout,
      },
    ];

    const libraryItems: CommandAction[] = history.slice(0, 12).map((item) => ({
      id: `lib-${item.id}`,
      label: item.title,
      hint: item.kind.toUpperCase(),
      group: "Library",
      icon: (
        <span className="flex items-center gap-1">
          {item.pinned && <Pin className="w-3 h-3 text-amber-500" />}
          <KindIcon kind={item.kind} className="w-4 h-4" />
        </span>
      ),
      onSelect: () => onSelectHistory(item),
    }));

    return [...base, ...libraryItems];
  }, [
    history,
    isDark,
    hasMessages,
    onSelectMode,
    onToggleLibrary,
    onToggleStudio,
    onToggleTheme,
    onNewChat,
    onExportChat,
    onOpenAbout,
    onSelectHistory,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        (a.hint && a.hint.toLowerCase().includes(q)) ||
        a.group.toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
      return;
    }
    if (e.key === "Enter" && filtered[activeIndex]) {
      e.preventDefault();
      filtered[activeIndex].onSelect();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/50 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-rise"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border">
          <Search className="w-4 h-4 text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command, mode, or search Library..."
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="rounded-md border border-border bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
            ESC
          </kbd>
        </div>

        <div className="max-h-[340px] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              No matching commands or items.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.onSelect();
                    onClose();
                  }}
                  className={cn(
                    "w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition-colors",
                    active ? "bg-primary/12 text-foreground" : "text-muted-foreground hover:bg-muted/60"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="shrink-0">{item.icon}</span>
                    <span className="font-medium text-foreground truncate">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.hint && (
                      <span className="text-[10px] text-muted-foreground hidden sm:inline">
                        {item.hint}
                      </span>
                    )}
                    {active && <CornerDownLeft className="w-3.5 h-3.5 text-primary" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
