"use client";

import React, { useState } from "react";
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Play,
  X,
  FileDown,
  Loader2,
  Palette,
  StickyNote,
} from "lucide-react";
import type { DocumentArtifact, DocumentSection, PptSlide } from "@/shared/types/chartbot";
import { Button } from "@/shared/components/ui/button";
import { cn, downloadFileUrl, uid } from "@/lib/utils";

interface PptBuilderProps {
  artifact: DocumentArtifact;
  onUpdate: (updated: DocumentArtifact) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

const THEMES: Record<
  NonNullable<DocumentArtifact["theme"]>,
  { label: string; bg: string; fg: string; accent: string }
> = {
  classic: { label: "Classic Light", bg: "bg-white", fg: "text-slate-900", accent: "bg-[#ef5b3c]" },
  obsidian: { label: "Obsidian Dark", bg: "bg-slate-950", fg: "text-slate-100", accent: "bg-indigo-500" },
  ocean: { label: "Ocean Blue", bg: "bg-sky-950", fg: "text-sky-50", accent: "bg-cyan-400" },
  emerald: { label: "Emerald", bg: "bg-emerald-950", fg: "text-emerald-50", accent: "bg-emerald-400" },
  sunset: { label: "Sunset", bg: "bg-rose-950", fg: "text-rose-50", accent: "bg-amber-400" },
};

function sectionsToSlides(artifact: DocumentArtifact): PptSlide[] {
  if (artifact.slides && artifact.slides.length > 0) return artifact.slides;
  const slides: PptSlide[] = [
    {
      id: uid("sld"),
      layout: "title",
      title: artifact.title || "Presentation Deck",
      subtitle: artifact.subtitle || "Generated with Orbyntra",
      bullets: [],
      speakerNotes: "Introduce the presentation overview.",
    },
  ];
  for (const sec of artifact.sections) {
    slides.push({
      id: uid("sld"),
      layout: sec.table ? "table" : "bullets",
      title: sec.heading || "Slide",
      subtitle: sec.body,
      bullets: sec.bullets.length > 0 ? sec.bullets : sec.body ? [sec.body] : ["Key takeaway"],
      speakerNotes: sec.speakerNotes || "",
      table: sec.table,
    });
  }
  return slides;
}

function slidesToSections(slides: PptSlide[]): DocumentSection[] {
  return slides.map((s) => ({
    heading: s.title,
    body: s.subtitle,
    bullets: s.bullets,
    speakerNotes: s.speakerNotes,
    table: s.table,
  }));
}

export function PptBuilder({ artifact, onUpdate, onNotify }: PptBuilderProps) {
  const [slides, setSlides] = useState<PptSlide[]>(() => sectionsToSlides(artifact));
  const [activeIdx, setActiveIdx] = useState(0);
  const [theme, setTheme] = useState<NonNullable<DocumentArtifact["theme"]>>(artifact.theme ?? "classic");
  const [presenting, setPresenting] = useState(false);
  const [exporting, setExporting] = useState<"pptx" | "pdf" | null>(null);

  const commit = (nextSlides: PptSlide[], nextTheme = theme) => {
    setSlides(nextSlides);
    onUpdate({
      ...artifact,
      theme: nextTheme,
      slides: nextSlides,
      sections: slidesToSections(nextSlides),
    });
  };

  const current = slides[activeIdx] ?? slides[0];
  const themeStyle = THEMES[theme];

  const updateSlide = (patch: Partial<PptSlide>) => {
    commit(slides.map((s, i) => (i === activeIdx ? { ...s, ...patch } : s)));
  };

  const addSlide = () => {
    const next: PptSlide = {
      id: uid("sld"),
      layout: "bullets",
      title: `Slide ${slides.length + 1}`,
      bullets: ["Key point 1", "Key point 2"],
      speakerNotes: "",
    };
    const updated = [...slides.slice(0, activeIdx + 1), next, ...slides.slice(activeIdx + 1)];
    commit(updated);
    setActiveIdx(activeIdx + 1);
  };

  const deleteSlide = (idx: number) => {
    if (slides.length <= 1) return;
    const updated = slides.filter((_, i) => i !== idx);
    commit(updated);
    setActiveIdx(Math.max(0, Math.min(activeIdx, updated.length - 1)));
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= slides.length) return;
    const copy = [...slides];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    commit(copy);
    setActiveIdx(target);
  };

  const exportDeck = async (format: "pptx" | "pdf") => {
    setExporting(format);
    try {
      const res = await fetch("/api/document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: artifact.prompt || artifact.title,
          format,
          title: slides[0]?.title || artifact.title,
          subtitle: slides[0]?.subtitle || artifact.subtitle,
          sections: slidesToSections(slides),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Export failed.");
      await downloadFileUrl(data.artifact.fileUrl, data.artifact.fileName);
      onNotify(`Exported ${data.artifact.fileName}`, "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Export failed.", "error");
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="flex flex-col gap-3 h-full">
      {/* Toolbar */}
      <div className="rounded-2xl border border-border bg-card/85 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Button type="button" variant="outline" size="xs" onClick={addSlide}>
            <Plus className="w-3.5 h-3.5" />
            Add Slide
          </Button>
          <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2 py-1">
            <Palette className="w-3.5 h-3.5 text-muted-foreground" />
            <select
              value={theme}
              onChange={(e) => {
                const t = e.target.value as NonNullable<DocumentArtifact["theme"]>;
                setTheme(t);
                commit(slides, t);
              }}
              className="bg-transparent text-[11px] outline-none"
            >
              {Object.entries(THEMES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
          <select
            value={current.layout}
            onChange={(e) => updateSlide({ layout: e.target.value as PptSlide["layout"] })}
            className="h-7 rounded-lg border border-border bg-background px-2 text-[11px]"
          >
            <option value="title">Layout: Title</option>
            <option value="bullets">Layout: Bullets</option>
            <option value="two-column">Layout: Two Column</option>
            <option value="table">Layout: Table</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <Button type="button" variant="outline" size="xs" onClick={() => setPresenting(true)}>
            <Play className="w-3.5 h-3.5 text-emerald-500" />
            Present
          </Button>
          <Button type="button" variant="outline" size="xs" onClick={() => void exportDeck("pdf")} disabled={Boolean(exporting)}>
            {exporting === "pdf" ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileDown className="w-3 h-3" />}
            PDF
          </Button>
          <Button type="button" size="xs" onClick={() => void exportDeck("pptx")} disabled={Boolean(exporting)}>
            {exporting === "pptx" ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileDown className="w-3 h-3" />}
            PPTX
          </Button>
        </div>
      </div>

      {/* Main Slide Workspace */}
      <div className="flex-1 grid grid-cols-1 md:grid-cols-[170px_1fr] gap-3 min-h-0">
        {/* Slide Thumbnails */}
        <div className="flex md:flex-col gap-2 overflow-auto pr-1">
          {slides.map((s, idx) => (
            <div
              key={s.id}
              onClick={() => setActiveIdx(idx)}
              className={cn(
                "group relative shrink-0 rounded-xl border p-2 cursor-pointer transition-all",
                idx === activeIdx
                  ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                  : "border-border bg-card hover:bg-muted/60"
              )}
            >
              <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
                <span className="font-mono">#{idx + 1}</span>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      moveSlide(idx, -1);
                    }}
                    className="p-0.5 hover:text-foreground"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      moveSlide(idx, 1);
                    }}
                    className="p-0.5 hover:text-foreground"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  {slides.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteSlide(idx);
                      }}
                      className="p-0.5 hover:text-destructive"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-[11px] font-medium truncate">{s.title}</p>
            </div>
          ))}
        </div>

        {/* Active Slide Canvas + Speaker Notes */}
        <div className="flex flex-col gap-3 min-h-0 overflow-y-auto">
          <div
            className={cn(
              "aspect-video w-full rounded-2xl border border-border shadow-md p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden",
              themeStyle.bg,
              themeStyle.fg
            )}
          >
            <div className={cn("absolute top-0 left-0 right-0 h-1.5", themeStyle.accent)} />
            <div className="space-y-3">
              <input
                value={current.title}
                onChange={(e) => updateSlide({ title: e.target.value })}
                className="w-full bg-transparent text-xl sm:text-2xl font-bold outline-none"
                placeholder="Slide title..."
              />
              {current.layout === "title" ? (
                <input
                  value={current.subtitle ?? ""}
                  onChange={(e) => updateSlide({ subtitle: e.target.value })}
                  className="w-full bg-transparent text-sm opacity-80 outline-none"
                  placeholder="Subtitle..."
                />
              ) : (
                <div className={cn("grid gap-2", current.layout === "two-column" ? "grid-cols-2" : "grid-cols-1")}>
                  {current.bullets.map((b, bIdx) => (
                    <div key={bIdx} className="flex items-start gap-2 text-xs sm:text-sm">
                      <span className="mt-1 opacity-70">•</span>
                      <input
                        value={b}
                        onChange={(e) =>
                          updateSlide({
                            bullets: current.bullets.map((item, i) => (i === bIdx ? e.target.value : item)),
                          })
                        }
                        className="flex-1 bg-transparent outline-none"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => updateSlide({ bullets: [...current.bullets, "New bullet point"] })}
                    className="text-[11px] opacity-60 hover:opacity-100 text-left w-fit"
                  >
                    + Add bullet
                  </button>
                </div>
              )}
            </div>
            <div className="text-[10px] opacity-50 flex justify-between">
              <span>Orbyntra Presentation</span>
              <span>
                Slide {activeIdx + 1} / {slides.length}
              </span>
            </div>
          </div>

          {/* Speaker Notes */}
          <div className="rounded-xl border border-border bg-card/70 p-2.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              <StickyNote className="w-3.5 h-3.5" />
              Speaker Notes
            </div>
            <textarea
              rows={2}
              value={current.speakerNotes ?? ""}
              onChange={(e) => updateSlide({ speakerNotes: e.target.value })}
              placeholder="Add speaker notes for this slide..."
              className="w-full resize-none bg-transparent text-xs outline-none"
            />
          </div>
        </div>
      </div>

      {/* Fullscreen Presentation Preview */}
      {presenting && (
        <div className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-6">
          <button
            type="button"
            onClick={() => setPresenting(false)}
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/10 text-white hover:bg-white/20 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <div
            className={cn(
              "w-full max-w-4xl aspect-video rounded-2xl p-10 flex flex-col justify-between shadow-2xl",
              themeStyle.bg,
              themeStyle.fg
            )}
          >
            <div>
              <h1 className="text-3xl font-bold">{current.title}</h1>
              {current.subtitle && <p className="text-lg opacity-80 mt-2">{current.subtitle}</p>}
              <ul className="mt-6 space-y-3 text-lg">
                {current.bullets.map((b, i) => (
                  <li key={i}>• {b}</li>
                ))}
              </ul>
            </div>
            <div className="flex items-center justify-between text-xs opacity-60">
              <span>{current.speakerNotes}</span>
              <span>
                {activeIdx + 1} / {slides.length}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3 mt-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
              disabled={activeIdx === 0}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActiveIdx((i) => Math.min(slides.length - 1, i + 1))}
              disabled={activeIdx === slides.length - 1}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
