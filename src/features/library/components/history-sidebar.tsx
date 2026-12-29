"use client";

import React, { useMemo, useState } from "react";
import {
  BarChart3,
  Image as ImageIcon,
  Wand2,
  Film,
  Search,
  Trash2,
  X,
  MessageSquare,
  History,
  Pin,
  FileText,
  Pencil,
  Star,
  Check,
} from "lucide-react";
import type { GenerationKind, HistoryItem, StudioKind } from "@/shared/types/chartbot";
import { cn, formatRelativeTime } from "@/lib/utils";

interface HistorySidebarProps {
  items: HistoryItem[];
  activeId?: string;
  open: boolean;
  onClose: () => void;
  onSelect: (item: HistoryItem) => void;
  onDelete: (id: string) => void;
  onTogglePin?: (id: string) => void;
  onToggleFavorite?: (id: string) => void;
  onRename?: (id: string, title: string) => void;
  onClearAll: () => void;
}

const FILTERS: { id: StudioKind | "all" | "pinned"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pinned", label: "Pinned" },
  { id: "chart", label: "Charts" },
  { id: "image", label: "Images" },
  { id: "edit", label: "Edits" },
  { id: "video", label: "Videos" },
  { id: "document", label: "Docs" },
];

export function KindIcon({ kind, className }: { kind: GenerationKind; className?: string }) {
  if (kind === "chat") return <MessageSquare className={cn("w-3.5 h-3.5 text-amber-500", className)} />;
  if (kind === "chart") return <BarChart3 className={cn("w-3.5 h-3.5 text-indigo-400", className)} />;
  if (kind === "image") return <ImageIcon className={cn("w-3.5 h-3.5 text-rose-400", className)} />;
  if (kind === "edit") return <Wand2 className={cn("w-3.5 h-3.5 text-violet-400", className)} />;
  if (kind === "document") return <FileText className={cn("w-3.5 h-3.5 text-emerald-500", className)} />;
  return <Film className={cn("w-3.5 h-3.5 text-amber-400", className)} />;
}

/**
 * Slide-over Library Drawer docked smoothly beside the slim Command Rail.
 */
export function HistorySidebar({
  items,
  activeId,
  open,
  onClose,
  onSelect,
  onDelete,
  onTogglePin,
  onToggleFavorite,
  onRename,
  onClearAll,
}: HistorySidebarProps) {
  const [filter, setFilter] = useState<StudioKind | "all" | "pinned">("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "title">("newest");
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((item) => {
        if (filter === "pinned" && !item.pinned && !item.favorite) return false;
        if (filter !== "all" && filter !== "pinned" && item.kind !== filter) return false;
        if (
          q &&
          !item.title.toLowerCase().includes(q) &&
          !item.prompt.toLowerCase().includes(q) &&
          !(item.tags ?? []).some((t) => t.toLowerCase().includes(q))
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
        if (pinDiff !== 0) return pinDiff;
        if (sortBy === "title") return a.title.localeCompare(b.title);
        if (sortBy === "oldest") return a.createdAt.localeCompare(b.createdAt);
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [items, filter, query, sortBy]);

  if (!open) return null;

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[2px]"
      />

      <aside className="fixed inset-y-3 left-3 right-3 sm:right-auto sm:w-[320px] z-40 flex flex-col rounded-3xl border border-border elevated-card overflow-hidden animate-rise">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-border/80">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold tracking-tight">Library</span>
          </div>
          <div className="flex items-center gap-1">
            {items.length > 0 && (
              <button
                onClick={onClearAll}
                title="Clear all history"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-muted transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={onClose}
              title="Close library"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="p-3 space-y-2.5 border-b border-border/60">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search charts, images, videos..."
              className="w-full h-9 pl-8.5 pr-3 rounded-xl bg-muted/60 border border-border/80 text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              style={{ paddingLeft: "2rem" }}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 overflow-x-auto">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-all",
                    filter === f.id
                      ? "brand-gradient text-white shadow-sm"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "newest" | "oldest" | "title")}
              aria-label="Sort library"
              className="h-6 rounded-lg border border-border bg-background px-1.5 text-[10px] text-muted-foreground outline-none"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="title">A-Z</option>
            </select>
          </div>
        </div>

        {/* Cards Grid */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-44 text-center px-4">
              <History className="w-7 h-7 text-muted-foreground/35 mb-2" />
              <p className="text-xs font-medium text-muted-foreground">
                {items.length === 0 ? "Your library is empty" : "No matching creations"}
              </p>
              <p className="text-[11px] text-muted-foreground/70 mt-0.5">
                Every chart, image, edit, and video saves here automatically.
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const isActive = activeId === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    onSelect(item);
                    onClose();
                  }}
                  className={cn(
                    "group flex items-center gap-3 p-2.5 rounded-2xl border cursor-pointer transition-all",
                    isActive
                      ? "bg-accent border-primary/40 shadow-sm"
                      : "bg-background/50 border-border/70 hover:border-primary/35 hover:bg-muted/60"
                  )}
                >
                  <div className="w-12 h-12 rounded-xl shrink-0 border border-border overflow-hidden bg-muted flex items-center justify-center">
                    {item.thumbnailUrl ? (
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <KindIcon kind={item.kind} className="w-5 h-5" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    {editingId === item.id ? (
                      <form
                        className="flex items-center gap-1"
                        onSubmit={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (editingTitle.trim() && onRename) {
                            onRename(item.id, editingTitle.trim());
                          }
                          setEditingId(null);
                        }}
                      >
                        <input
                          autoFocus
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          className="flex-1 min-w-0 rounded border border-primary/50 bg-background px-1.5 py-0.5 text-xs outline-none"
                        />
                        <button
                          type="submit"
                          onClick={(e) => e.stopPropagation()}
                          className="p-0.5 text-emerald-500"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <KindIcon kind={item.kind} className="w-3 h-3 shrink-0" />
                        <p className="text-xs font-semibold truncate">{item.title}</p>
                      </div>
                    )}
                    <p className="text-[10.5px] text-muted-foreground mt-0.5">
                      {formatRelativeTime(item.createdAt)} ·{" "}
                      <span className="capitalize">{item.kind}</span>
                      {item.versions?.length ? ` · v${item.versions.length}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {onRename && editingId !== item.id && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingId(item.id);
                          setEditingTitle(item.title);
                        }}
                        title="Rename"
                        className="opacity-0 group-hover:opacity-100 p-1 rounded-lg hover:bg-background text-muted-foreground hover:text-foreground transition-all"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}
                    {onToggleFavorite && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(item.id);
                        }}
                        title={item.favorite ? "Remove favorite" : "Favorite"}
                        className={cn(
                          "p-1 rounded-lg hover:bg-background transition-all",
                          item.favorite
                            ? "text-amber-400 opacity-100"
                            : "opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <Star className="w-3 h-3" />
                      </button>
                    )}
                    {onTogglePin && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePin(item.id);
                        }}
                        title={item.pinned ? "Unpin" : "Pin to top"}
                        className={cn(
                          "p-1.5 rounded-lg hover:bg-background transition-all",
                          item.pinned
                            ? "text-amber-500 opacity-100"
                            : "opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(item.id);
                      }}
                      title="Delete"
                      className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-background text-muted-foreground hover:text-destructive transition-all"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </>
  );
}
