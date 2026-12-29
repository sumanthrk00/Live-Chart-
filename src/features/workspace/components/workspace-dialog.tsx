"use client";

import React, { useState } from "react";
import {
  X,
  FolderKanban,
  Palette,
  Bookmark,
  BarChart2,
  Plus,
  Copy,
  Trash2,
  Star,
  Search,
  Send,
} from "lucide-react";
import type {
  BrandKit,
  CreativeProject,
  SavedPrompt,
  UsageStats,
} from "@/shared/types/chartbot";
import { Button } from "@/shared/components/ui/button";
import { cn, uid } from "@/lib/utils";

interface WorkspaceDialogProps {
  open: boolean;
  onClose: () => void;
  projects: CreativeProject[];
  onSaveProjects: (next: CreativeProject[]) => void;
  brandKit: BrandKit;
  onSaveBrandKit: (next: BrandKit) => void;
  savedPrompts: SavedPrompt[];
  onSavePrompts: (next: SavedPrompt[]) => void;
  usageStats: UsageStats;
  onUsePrompt: (prompt: string, kind: SavedPrompt["kind"]) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

type Tab = "projects" | "brand" | "prompts" | "usage";

export function WorkspaceDialog({
  open,
  onClose,
  projects,
  onSaveProjects,
  brandKit,
  onSaveBrandKit,
  savedPrompts,
  onSavePrompts,
  usageStats,
  onUsePrompt,
  onNotify,
}: WorkspaceDialogProps) {
  const [tab, setTab] = useState<Tab>("projects");
  const [query, setQuery] = useState("");
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectFolder, setNewProjectFolder] = useState("General");
  const [newPromptTitle, setNewPromptTitle] = useState("");
  const [newPromptText, setNewPromptText] = useState("");
  const [draftKit, setDraftKit] = useState<BrandKit>(brandKit);

  if (!open) return null;

  const filteredProjects = projects.filter(
    (p) =>
      p.name.toLowerCase().includes(query.toLowerCase()) ||
      p.folder.toLowerCase().includes(query.toLowerCase())
  );

  const filteredPrompts = savedPrompts.filter(
    (p) =>
      p.title.toLowerCase().includes(query.toLowerCase()) ||
      p.prompt.toLowerCase().includes(query.toLowerCase())
  );

  const addProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;
    const now = new Date().toISOString();
    const item: CreativeProject = {
      id: uid("proj"),
      name: newProjectName.trim(),
      folder: newProjectFolder.trim() || "General",
      favorite: false,
      assetIds: [],
      createdAt: now,
      updatedAt: now,
    };
    onSaveProjects([item, ...projects]);
    setNewProjectName("");
    onNotify(`Created project "${item.name}".`, "success");
  };

  const duplicateProject = (proj: CreativeProject) => {
    const now = new Date().toISOString();
    const copy: CreativeProject = {
      ...proj,
      id: uid("proj"),
      name: `${proj.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    onSaveProjects([copy, ...projects]);
    onNotify(`Duplicated "${proj.name}".`, "success");
  };

  const addPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPromptText.trim()) return;
    const item: SavedPrompt = {
      id: uid("prm"),
      title: newPromptTitle.trim() || newPromptText.trim().slice(0, 36),
      prompt: newPromptText.trim(),
      kind: "auto",
      favorite: false,
      createdAt: new Date().toISOString(),
    };
    onSavePrompts([item, ...savedPrompts]);
    setNewPromptTitle("");
    setNewPromptText("");
    onNotify("Prompt saved.", "success");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[720px] max-h-[86vh] flex flex-col rounded-3xl border border-border elevated-card overflow-hidden animate-rise"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border/80">
          <div>
            <h2 className="text-base font-bold tracking-tight">Creative Workspace</h2>
            <p className="text-[11px] text-muted-foreground">
              Manage projects, brand kit, saved prompts, and studio usage
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Workspace"
            className="w-8 h-8 rounded-full flex items-center justify-center bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-6 py-2.5 border-b border-border/60 bg-muted/30 overflow-x-auto">
          {(
            [
              { id: "projects", label: "Projects", icon: FolderKanban },
              { id: "brand", label: "Brand Kit", icon: Palette },
              { id: "prompts", label: "Saved Prompts", icon: Bookmark },
              { id: "usage", label: "Usage", icon: BarChart2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors shrink-0",
                  tab === t.id
                    ? "bg-primary/12 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {(tab === "projects" || tab === "prompts") && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${tab}...`}
                className="w-full rounded-xl border border-border bg-background pl-8 pr-3 py-2 text-xs"
              />
            </div>
          )}

          {tab === "projects" && (
            <div className="space-y-4">
              <form onSubmit={addProject} className="flex flex-wrap gap-2">
                <input
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="Project name (e.g. Q2 Launch Campaign)"
                  className="flex-1 min-w-[180px] rounded-xl border border-border bg-background px-3 py-2 text-xs"
                />
                <input
                  value={newProjectFolder}
                  onChange={(e) => setNewProjectFolder(e.target.value)}
                  placeholder="Folder"
                  className="w-32 rounded-xl border border-border bg-background px-3 py-2 text-xs"
                />
                <Button type="submit" size="xs">
                  <Plus className="w-3.5 h-3.5" />
                  Create
                </Button>
              </form>

              {filteredProjects.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">
                  No projects yet. Create a project above to organize your work.
                </p>
              ) : (
                <div className="space-y-2">
                  {filteredProjects.map((proj) => (
                    <div
                      key={proj.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-card/70 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{proj.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          Folder: {proj.folder} · Updated {new Date(proj.updatedAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onSaveProjects(
                              projects.map((p) =>
                                p.id === proj.id ? { ...p, favorite: !p.favorite } : p
                              )
                            )
                          }
                          className={cn(
                            "p-1.5 rounded-lg hover:bg-muted",
                            proj.favorite ? "text-amber-500" : "text-muted-foreground"
                          )}
                          title="Favorite"
                        >
                          <Star className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateProject(proj)}
                          className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
                          title="Duplicate project"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSaveProjects(projects.filter((p) => p.id !== proj.id))
                          }
                          className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-destructive"
                          title="Delete project"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "brand" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-medium">Brand Name</span>
                  <input
                    value={draftKit.name}
                    onChange={(e) => setDraftKit({ ...draftKit, name: e.target.value })}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Font Family</span>
                  <select
                    value={draftKit.fontFamily}
                    onChange={(e) => setDraftKit({ ...draftKit, fontFamily: e.target.value })}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2"
                  >
                    <option value="Inter, system-ui, sans-serif">Inter (Modern Sans)</option>
                    <option value="Georgia, serif">Georgia (Editorial Serif)</option>
                    <option value="'JetBrains Mono', monospace">JetBrains Mono (Tech)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Primary Color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={draftKit.primaryColor}
                      onChange={(e) => setDraftKit({ ...draftKit, primaryColor: e.target.value })}
                      className="w-9 h-9 rounded border border-border cursor-pointer"
                    />
                    <span className="font-mono text-muted-foreground">{draftKit.primaryColor}</span>
                  </div>
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Secondary Color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={draftKit.secondaryColor}
                      onChange={(e) => setDraftKit({ ...draftKit, secondaryColor: e.target.value })}
                      className="w-9 h-9 rounded border border-border cursor-pointer"
                    />
                    <span className="font-mono text-muted-foreground">{draftKit.secondaryColor}</span>
                  </div>
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Accent Color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={draftKit.accentColor}
                      onChange={(e) => setDraftKit({ ...draftKit, accentColor: e.target.value })}
                      className="w-9 h-9 rounded border border-border cursor-pointer"
                    />
                    <span className="font-mono text-muted-foreground">{draftKit.accentColor}</span>
                  </div>
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Background Color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={draftKit.backgroundColor}
                      onChange={(e) => setDraftKit({ ...draftKit, backgroundColor: e.target.value })}
                      className="w-9 h-9 rounded border border-border cursor-pointer"
                    />
                    <span className="font-mono text-muted-foreground">{draftKit.backgroundColor}</span>
                  </div>
                </label>
              </div>
              <Button
                size="xs"
                onClick={() => {
                  onSaveBrandKit({ ...draftKit, updatedAt: new Date().toISOString() });
                  onNotify("Brand Kit saved.", "success");
                }}
              >
                Save Brand Kit
              </Button>
            </div>
          )}

          {tab === "prompts" && (
            <div className="space-y-4">
              <form onSubmit={addPrompt} className="space-y-2">
                <input
                  value={newPromptTitle}
                  onChange={(e) => setNewPromptTitle(e.target.value)}
                  placeholder="Prompt title (optional)"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
                />
                <div className="flex gap-2">
                  <input
                    value={newPromptText}
                    onChange={(e) => setNewPromptText(e.target.value)}
                    placeholder="Prompt text..."
                    className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs"
                  />
                  <Button type="submit" size="xs">
                    <Plus className="w-3.5 h-3.5" />
                    Save
                  </Button>
                </div>
              </form>

              {filteredPrompts.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">
                  No saved prompts yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {filteredPrompts.map((prm) => (
                    <div
                      key={prm.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-card/70 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{prm.title}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{prm.prompt}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onUsePrompt(prm.prompt, prm.kind);
                            onClose();
                          }}
                          className="p-1.5 rounded-lg hover:bg-muted text-primary"
                          title="Run prompt"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSavePrompts(savedPrompts.filter((p) => p.id !== prm.id))
                          }
                          className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-destructive"
                          title="Delete prompt"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "usage" && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(Object.entries(usageStats) as Array<[keyof UsageStats, number]>).map(
                ([kind, count]) => (
                  <div
                    key={kind}
                    className="rounded-2xl border border-border bg-card/70 p-3.5 text-center"
                  >
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      {kind}
                    </p>
                    <p className="text-2xl font-bold font-mono mt-1">{count}</p>
                  </div>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
