"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Type,
  Square,
  Circle,
  ImagePlus,
  Undo2,
  Redo2,
  Download,
  Trash2,
  ArrowUp,
  ArrowDown,
  AlignCenterHorizontal,
  AlignCenterVertical,
  Palette,
  ZoomIn,
  ZoomOut,
  X,
  Layers,
  LayoutTemplate,
} from "lucide-react";
import type { BrandKit } from "@/shared/types/chartbot";
import { Button } from "@/shared/components/ui/button";
import { cn, uid } from "@/lib/utils";

type ElementKind = "text" | "rect" | "circle" | "image";

interface CanvasElement {
  id: string;
  kind: ElementKind;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  fill: string;
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  imageUrl?: string;
}

interface DesignTemplate {
  id: string;
  label: string;
  width: number;
  height: number;
  bg: string;
  elements: Omit<CanvasElement, "id">[];
}

const TEMPLATES: DesignTemplate[] = [
  {
    id: "youtube",
    label: "YouTube Thumbnail (16:9)",
    width: 960,
    height: 540,
    bg: "#0f172a",
    elements: [
      { kind: "circle", name: "Glow Accent", x: 640, y: -60, width: 420, height: 420, rotation: 0, opacity: 0.35, fill: "#ef5b3c" },
      { kind: "rect", name: "Badge", x: 64, y: 72, width: 220, height: 44, rotation: 0, opacity: 1, fill: "#f59e0b" },
      { kind: "text", name: "Tag", x: 84, y: 82, width: 190, height: 32, rotation: 0, opacity: 1, fill: "#0f172a", text: "NEW STUDIO", fontSize: 20, fontFamily: "Inter, sans-serif" },
      { kind: "text", name: "Headline", x: 64, y: 150, width: 640, height: 140, rotation: 0, opacity: 1, fill: "#ffffff", text: "Design Anything Fast", fontSize: 64, fontFamily: "Inter, sans-serif" },
      { kind: "text", name: "Subhead", x: 64, y: 310, width: 520, height: 60, rotation: 0, opacity: 0.85, fill: "#cbd5e1", text: "Powered by Orbyntra AI Canvas", fontSize: 26, fontFamily: "Inter, sans-serif" },
    ],
  },
  {
    id: "social",
    label: "Social Post (1:1)",
    width: 720,
    height: 720,
    bg: "#18181b",
    elements: [
      { kind: "rect", name: "Card Frame", x: 48, y: 48, width: 624, height: 624, rotation: 0, opacity: 0.9, fill: "#27272a" },
      { kind: "circle", name: "Accent Orb", x: 460, y: 110, width: 160, height: 160, rotation: 0, opacity: 0.8, fill: "#ef5b3c" },
      { kind: "text", name: "Title", x: 88, y: 240, width: 540, height: 140, rotation: 0, opacity: 1, fill: "#ffffff", text: "Create Without Limits", fontSize: 54, fontFamily: "Inter, sans-serif" },
      { kind: "text", name: "Footer", x: 88, y: 580, width: 420, height: 40, rotation: 0, opacity: 0.8, fill: "#f59e0b", text: "@orbyntra.studio", fontSize: 24, fontFamily: "Inter, sans-serif" },
    ],
  },
  {
    id: "poster",
    label: "Poster (3:4)",
    width: 660,
    height: 880,
    bg: "#faf9f6",
    elements: [
      { kind: "rect", name: "Top Banner", x: 0, y: 0, width: 660, height: 260, rotation: 0, opacity: 1, fill: "#0f172a" },
      { kind: "text", name: "Event Title", x: 48, y: 72, width: 560, height: 120, rotation: 0, opacity: 1, fill: "#ffffff", text: "AI DESIGN SUMMIT", fontSize: 52, fontFamily: "Inter, sans-serif" },
      { kind: "circle", name: "Center Shape", x: 205, y: 340, width: 250, height: 250, rotation: 0, opacity: 0.9, fill: "#ef5b3c" },
      { kind: "text", name: "Details", x: 64, y: 690, width: 530, height: 80, rotation: 0, opacity: 1, fill: "#18181b", text: "Live Workshops · Interactive Canvas · 2026", fontSize: 24, fontFamily: "Inter, sans-serif" },
    ],
  },
  {
    id: "card",
    label: "Business Card",
    width: 840,
    height: 480,
    bg: "#09090b",
    elements: [
      { kind: "rect", name: "Accent Bar", x: 0, y: 0, width: 18, height: 480, rotation: 0, opacity: 1, fill: "#ef5b3c" },
      { kind: "text", name: "Brand", x: 64, y: 90, width: 480, height: 70, rotation: 0, opacity: 1, fill: "#ffffff", text: "ORBYNTRA STUDIO", fontSize: 44, fontFamily: "Inter, sans-serif" },
      { kind: "text", name: "Role", x: 64, y: 170, width: 480, height: 44, rotation: 0, opacity: 0.85, fill: "#f59e0b", text: "Creative AI Platform", fontSize: 22, fontFamily: "Inter, sans-serif" },
      { kind: "text", name: "Contact", x: 64, y: 350, width: 540, height: 44, rotation: 0, opacity: 0.75, fill: "#e4e4e7", text: "studio@orbyntra.ai  ·  live-chart-theta.vercel.app", fontSize: 20, fontFamily: "Inter, sans-serif" },
    ],
  },
];

interface DesignCanvasStudioProps {
  brandKit: BrandKit;
  onClose?: () => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

export function DesignCanvasStudio({
  brandKit,
  onClose,
  onNotify,
}: DesignCanvasStudioProps) {
  const [templateId, setTemplateId] = useState(TEMPLATES[0].id);
  const [canvasSize, setCanvasSize] = useState({ w: TEMPLATES[0].width, h: TEMPLATES[0].height });
  const [bgColor, setBgColor] = useState(TEMPLATES[0].bg);
  const [elements, setElements] = useState<CanvasElement[]>(() =>
    TEMPLATES[0].elements.map((el) => ({ ...el, id: uid("el") }))
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<CanvasElement[][]>([]);
  const [redoStack, setRedoStack] = useState<CanvasElement[][]>([]);
  const [zoom, setZoom] = useState(0.75);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const selected = elements.find((e) => e.id === selectedId) ?? null;

  const commit = useCallback(
    (next: CanvasElement[]) => {
      setUndoStack((prev) => [...prev.slice(-24), elements]);
      setRedoStack([]);
      setElements(next);
    },
    [elements]
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, elements]);
    setUndoStack((u) => u.slice(0, -1));
    setElements(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, elements]);
    setRedoStack((r) => r.slice(0, -1));
    setElements(next);
  };

  const applyTemplate = (tpl: DesignTemplate) => {
    setTemplateId(tpl.id);
    setCanvasSize({ w: tpl.width, h: tpl.height });
    setBgColor(tpl.bg);
    const created = tpl.elements.map((el) => ({ ...el, id: uid("el") }));
    commit(created);
    setSelectedId(created[0]?.id ?? null);
    onNotify(`Loaded "${tpl.label}" template.`, "success");
  };

  const applyBrandKit = () => {
    setBgColor(brandKit.backgroundColor);
    commit(
      elements.map((el, idx) => {
        if (el.kind === "text") {
          return {
            ...el,
            fontFamily: brandKit.fontFamily,
            fill: idx % 2 === 0 ? "#ffffff" : brandKit.secondaryColor,
          };
        }
        return {
          ...el,
          fill: idx % 2 === 0 ? brandKit.primaryColor : brandKit.accentColor,
        };
      })
    );
    onNotify(`Applied "${brandKit.name}" Brand Kit.`, "success");
  };

  const addElement = (kind: ElementKind, imageUrl?: string) => {
    const id = uid("el");
    const newEl: CanvasElement =
      kind === "text"
        ? {
            id,
            kind: "text",
            name: "Text Layer",
            x: 120,
            y: 120,
            width: 360,
            height: 70,
            rotation: 0,
            opacity: 1,
            fill: "#ffffff",
            text: "Double-edit in Inspector",
            fontSize: 36,
            fontFamily: brandKit.fontFamily,
          }
        : kind === "rect"
          ? {
              id,
              kind: "rect",
              name: "Rectangle",
              x: 160,
              y: 160,
              width: 220,
              height: 140,
              rotation: 0,
              opacity: 1,
              fill: brandKit.primaryColor,
            }
          : kind === "circle"
            ? {
                id,
                kind: "circle",
                name: "Circle",
                x: 200,
                y: 160,
                width: 180,
                height: 180,
                rotation: 0,
                opacity: 1,
                fill: brandKit.secondaryColor,
              }
            : {
                id,
                kind: "image",
                name: "Image Layer",
                x: 120,
                y: 100,
                width: 320,
                height: 240,
                rotation: 0,
                opacity: 1,
                fill: "transparent",
                imageUrl,
              };
    commit([...elements, newEl]);
    setSelectedId(id);
  };

  const updateSelected = (patch: Partial<CanvasElement>) => {
    if (!selectedId) return;
    setElements((prev) => prev.map((el) => (el.id === selectedId ? { ...el, ...patch } : el)));
  };

  const moveLayer = (id: string, dir: -1 | 1) => {
    const idx = elements.findIndex((e) => e.id === id);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= elements.length) return;
    const copy = [...elements];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    commit(copy);
  };

  const deleteLayer = (id: string) => {
    commit(elements.filter((e) => e.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current) return;
      const dx = (e.clientX - dragRef.current.startX) / zoom;
      const dy = (e.clientY - dragRef.current.startY) / zoom;
      const id = dragRef.current.id;
      const nx = Math.round(dragRef.current.origX + dx);
      const ny = Math.round(dragRef.current.origY + dy);
      setElements((prev) => prev.map((el) => (el.id === id ? { ...el, x: nx, y: ny } : el)));
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [zoom]);

  const handleExportPng = async () => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = canvasSize.w;
      canvas.height = canvasSize.h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");

      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, canvasSize.w, canvasSize.h);

      for (const el of elements) {
        ctx.save();
        ctx.globalAlpha = el.opacity;
        const cx = el.x + el.width / 2;
        const cy = el.y + el.height / 2;
        ctx.translate(cx, cy);
        ctx.rotate((el.rotation * Math.PI) / 180);
        ctx.translate(-cx, -cy);

        if (el.kind === "rect") {
          ctx.fillStyle = el.fill;
          ctx.fillRect(el.x, el.y, el.width, el.height);
        } else if (el.kind === "circle") {
          ctx.fillStyle = el.fill;
          ctx.beginPath();
          ctx.ellipse(cx, cy, el.width / 2, el.height / 2, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (el.kind === "text") {
          ctx.fillStyle = el.fill;
          ctx.font = `700 ${el.fontSize || 32}px ${el.fontFamily || "Inter, sans-serif"}`;
          ctx.textBaseline = "top";
          ctx.fillText(el.text || "", el.x, el.y, el.width);
        } else if (el.kind === "image" && el.imageUrl) {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const im = new Image();
            im.crossOrigin = "anonymous";
            im.onload = () => resolve(im);
            im.onerror = () => reject(new Error("Image load failed"));
            im.src = el.imageUrl!;
          });
          ctx.drawImage(img, el.x, el.y, el.width, el.height);
        }
        ctx.restore();
      }

      const dataUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `orbyntra-design-${templateId}.png`;
      a.click();
      onNotify("Design exported as PNG.", "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Export failed.", "error");
    }
  };

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">
      {/* Top Toolbar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-border bg-card/80">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold tracking-tight flex items-center gap-1.5">
            <LayoutTemplate className="w-4 h-4 text-primary" />
            AI Design Canvas
          </span>
          <select
            value={templateId}
            onChange={(e) => {
              const tpl = TEMPLATES.find((t) => t.id === e.target.value);
              if (tpl) applyTemplate(tpl);
            }}
            className="rounded-lg border border-border bg-background px-2 py-1 text-xs"
          >
            {TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>

          <Button variant="outline" size="xs" onClick={() => addElement("text")}>
            <Type className="w-3.5 h-3.5" />
            Text
          </Button>
          <Button variant="outline" size="xs" onClick={() => addElement("rect")}>
            <Square className="w-3.5 h-3.5" />
            Shape
          </Button>
          <Button variant="outline" size="xs" onClick={() => addElement("circle")}>
            <Circle className="w-3.5 h-3.5" />
            Circle
          </Button>
          <Button variant="outline" size="xs" onClick={() => fileRef.current?.click()}>
            <ImagePlus className="w-3.5 h-3.5" />
            Image
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => addElement("image", String(reader.result));
              reader.readAsDataURL(file);
              e.target.value = "";
            }}
          />
          <Button variant="outline" size="xs" onClick={applyBrandKit} title="Apply Brand Kit">
            <Palette className="w-3.5 h-3.5 text-primary" />
            Brand Kit
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="icon-sm" onClick={handleUndo} disabled={undoStack.length === 0} title="Undo">
            <Undo2 className="w-3.5 h-3.5" />
          </Button>
          <Button variant="outline" size="icon-sm" onClick={handleRedo} disabled={redoStack.length === 0} title="Redo">
            <Redo2 className="w-3.5 h-3.5" />
          </Button>
          <Button variant="outline" size="icon-sm" onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))))} title="Zoom out">
            <ZoomOut className="w-3.5 h-3.5" />
          </Button>
          <span className="text-[11px] font-mono w-10 text-center">{Math.round(zoom * 100)}%</span>
          <Button variant="outline" size="icon-sm" onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))} title="Zoom in">
            <ZoomIn className="w-3.5 h-3.5" />
          </Button>
          <Button size="xs" onClick={handleExportPng}>
            <Download className="w-3.5 h-3.5" />
            Export PNG
          </Button>
          {onClose && (
            <Button variant="ghost" size="icon-sm" onClick={onClose} title="Close Canvas">
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Main Split: Canvas + Inspector/Layers */}
      <div className="flex-1 flex min-h-0 overflow-hidden flex-col lg:flex-row">
        {/* Interactive Canvas */}
        <div
          className="flex-1 overflow-auto flex items-center justify-center p-6 bg-muted/30"
          onClick={() => setSelectedId(null)}
        >
          <div
            className="relative shadow-2xl border border-border overflow-hidden select-none shrink-0"
            style={{
              width: canvasSize.w * zoom,
              height: canvasSize.h * zoom,
              backgroundColor: bgColor,
            }}
          >
            <div
              className="origin-top-left relative"
              style={{
                width: canvasSize.w,
                height: canvasSize.h,
                transform: `scale(${zoom})`,
              }}
            >
              {elements.map((el) => {
                const isSel = el.id === selectedId;
                return (
                  <div
                    key={el.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedId(el.id);
                      dragRef.current = {
                        id: el.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: el.x,
                        origY: el.y,
                      };
                    }}
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      position: "absolute",
                      left: el.x,
                      top: el.y,
                      width: el.width,
                      height: el.height,
                      transform: `rotate(${el.rotation}deg)`,
                      opacity: el.opacity,
                      cursor: "move",
                    }}
                    className={cn(
                      isSel && "ring-2 ring-primary ring-offset-2 ring-offset-transparent"
                    )}
                  >
                    {el.kind === "rect" && (
                      <div className="w-full h-full rounded-lg" style={{ backgroundColor: el.fill }} />
                    )}
                    {el.kind === "circle" && (
                      <div className="w-full h-full rounded-full" style={{ backgroundColor: el.fill }} />
                    )}
                    {el.kind === "text" && (
                      <div
                        className="w-full h-full font-bold leading-tight whitespace-pre-wrap break-words"
                        style={{
                          color: el.fill,
                          fontSize: el.fontSize || 32,
                          fontFamily: el.fontFamily || "Inter, sans-serif",
                        }}
                      >
                        {el.text}
                      </div>
                    )}
                    {el.kind === "image" && el.imageUrl && (
                      <img src={el.imageUrl} alt={el.name} className="w-full h-full object-cover rounded-lg pointer-events-none" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Inspector & Layers */}
        <aside className="w-full lg:w-[290px] shrink-0 border-t lg:border-t-0 lg:border-l border-border bg-card/70 p-3.5 overflow-y-auto space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">Canvas Background</p>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="w-8 h-8 rounded border border-border cursor-pointer"
              />
              <span className="text-xs font-mono text-muted-foreground">{bgColor}</span>
            </div>
          </div>

          {selected && (
            <div className="space-y-2.5 pt-2 border-t border-border">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold">Selected: {selected.name}</p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => updateSelected({ x: Math.round((canvasSize.w - selected.width) / 2) })}
                    className="p-1 rounded hover:bg-muted"
                    title="Center horizontally"
                  >
                    <AlignCenterHorizontal className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSelected({ y: Math.round((canvasSize.h - selected.height) / 2) })}
                    className="p-1 rounded hover:bg-muted"
                    title="Center vertically"
                  >
                    <AlignCenterVertical className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {selected.kind === "text" && (
                <>
                  <textarea
                    rows={2}
                    value={selected.text || ""}
                    onChange={(e) => updateSelected({ text: e.target.value })}
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] text-muted-foreground">Size</label>
                    <input
                      type="number"
                      min={12}
                      max={140}
                      value={selected.fontSize || 32}
                      onChange={(e) => updateSelected({ fontSize: Number(e.target.value) || 32 })}
                      className="w-20 rounded border border-border bg-background px-2 py-1 text-xs"
                    />
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="text-[11px] text-muted-foreground">Width</span>
                  <input
                    type="number"
                    value={selected.width}
                    onChange={(e) => updateSelected({ width: Math.max(20, Number(e.target.value) || 20) })}
                    className="w-full rounded border border-border bg-background px-2 py-1"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-muted-foreground">Height</span>
                  <input
                    type="number"
                    value={selected.height}
                    onChange={(e) => updateSelected({ height: Math.max(20, Number(e.target.value) || 20) })}
                    className="w-full rounded border border-border bg-background px-2 py-1"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-muted-foreground">Rotate (°)</span>
                  <input
                    type="number"
                    value={selected.rotation}
                    onChange={(e) => updateSelected({ rotation: Number(e.target.value) || 0 })}
                    className="w-full rounded border border-border bg-background px-2 py-1"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-muted-foreground">Color</span>
                  <input
                    type="color"
                    value={selected.fill.startsWith("#") ? selected.fill : "#ffffff"}
                    onChange={(e) => updateSelected({ fill: e.target.value })}
                    className="w-full h-7 rounded border border-border cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}

          <div className="space-y-1.5 pt-2 border-t border-border">
            <p className="text-xs font-semibold flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-primary" />
              Layers ({elements.length})
            </p>
            <div className="space-y-1">
              {[...elements].reverse().map((el) => (
                <div
                  key={el.id}
                  onClick={() => setSelectedId(el.id)}
                  className={cn(
                    "flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-xs cursor-pointer border",
                    selectedId === el.id
                      ? "border-primary/50 bg-primary/10"
                      : "border-transparent hover:bg-muted/60"
                  )}
                >
                  <span className="truncate flex-1">{el.name}</span>
                  <button type="button" onClick={(e) => { e.stopPropagation(); moveLayer(el.id, 1); }} className="p-0.5 hover:text-primary" title="Move up">
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button type="button" onClick={(e) => { e.stopPropagation(); moveLayer(el.id, -1); }} className="p-0.5 hover:text-primary" title="Move down">
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button type="button" onClick={(e) => { e.stopPropagation(); deleteLayer(el.id); }} className="p-0.5 hover:text-destructive" title="Delete">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
