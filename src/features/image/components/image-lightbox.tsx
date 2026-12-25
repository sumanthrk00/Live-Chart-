"use client";

import React, { useState } from "react";
import {
  X,
  Download,
  Share2,
  Sparkles,
  Maximize2,
  Minimize2,
  PenTool,
  MessageSquarePlus,
  Scissors,
  Eraser,
  Crop,
  Image as ImageIcon,
  Loader2,
} from "lucide-react";
import type { CropAspect, ImageArtifact, ImageEditArtifact, ImageEditParams } from "@/shared/types/chartbot";
import { applyCanvasImageEdits, DEFAULT_EDIT_PARAMS } from "@/features/image-edit/utils/image-edit-engine";
import { cn, downloadDataUrl, slugifyFilename } from "@/lib/utils";

interface ImageLightboxProps {
  artifact: ImageArtifact | ImageEditArtifact | null;
  onClose: () => void;
  onUpdateArtifact: (updated: ImageArtifact | ImageEditArtifact) => void;
  onOpenFullEditor: (imageUrl: string, title: string) => void;
  onAnimateAsVideo: (imageUrl: string, title: string) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

const RESIZE_ASPECTS: CropAspect[] = ["original", "1:1", "16:9", "4:3", "9:16"];

export function ImageLightbox({
  artifact,
  onClose,
  onUpdateArtifact,
  onOpenFullEditor,
  onAnimateAsVideo,
  onNotify,
}: ImageLightboxProps) {
  const [fitMode, setFitMode] = useState<"fit" | "fill">("fit");
  const [busy, setBusy] = useState(false);
  const [activePopover, setActivePopover] = useState<"markup" | "comment" | "resize" | null>(null);
  const [markupText, setMarkupText] = useState("");
  const [markupColor, setMarkupColor] = useState("#ffffff");

  React.useEffect(() => {
    if (!artifact) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [artifact, onClose]);

  if (!artifact) return null;

  const currentUrl = artifact.kind === "image" ? artifact.imageUrl : artifact.editedUrl;
  const originalUrl = artifact.kind === "image" ? artifact.imageUrl : artifact.originalUrl;
  const baseParams: ImageEditParams =
    artifact.kind === "edit" ? { ...DEFAULT_EDIT_PARAMS, ...artifact.params } : { ...DEFAULT_EDIT_PARAMS };

  const applyQuickEdit = async (patch: Partial<ImageEditParams>, successMsg: string) => {
    setBusy(true);
    try {
      const nextParams: ImageEditParams = { ...baseParams, ...patch };
      const editedUrl = await applyCanvasImageEdits(originalUrl, nextParams, "image/png");
      if (artifact.kind === "edit") {
        onUpdateArtifact({ ...artifact, params: nextParams, editedUrl });
      } else {
        onUpdateArtifact({ ...artifact, imageUrl: editedUrl });
      }
      onNotify(successMsg, "success");
    } catch {
      onNotify("Could not apply image edit.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async () => {
    try {
      if (currentUrl.startsWith("data:image/svg+xml")) {
        const img = new Image();
        img.crossOrigin = "anonymous";
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Could not rasterize image"));
          img.src = currentUrl;
        });
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || 1024;
        canvas.height = img.naturalHeight || 768;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          downloadDataUrl(canvas.toDataURL("image/png"), `${slugifyFilename(artifact.title)}.png`);
          onNotify("Image downloaded as PNG.", "success");
          return;
        }
      }
      downloadDataUrl(currentUrl, `${slugifyFilename(artifact.title)}.png`);
      onNotify("Image downloaded as PNG.", "success");
    } catch {
      onNotify("Download failed.", "error");
    }
  };

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: artifact.title, text: artifact.title, url: window.location.href });
        return;
      }
      await navigator.clipboard.writeText(currentUrl);
      onNotify("Image link copied to clipboard.", "success");
    } catch {
      try {
        await navigator.clipboard.writeText(currentUrl);
        onNotify("Image link copied to clipboard.", "success");
      } catch {
        onNotify("Could not share image.", "error");
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-zinc-950/95 backdrop-blur-md text-white animate-fade-in"
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="h-14 shrink-0 flex items-center justify-between px-4 sm:px-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="inline-flex items-center gap-2 rounded-full bg-zinc-900/90 border border-white/15 px-3 py-1.5 text-xs font-medium text-white shadow-sm">
          <ImageIcon className="w-3.5 h-3.5 text-white/85" />
          <span>Image</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFitMode((m) => (m === "fit" ? "fill" : "fit"))}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900/90 hover:bg-zinc-800 border border-white/15 px-3 py-1.5 text-xs font-medium text-white transition-colors"
            title="Toggle fit / zoom"
          >
            {fitMode === "fit" ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
            <span>{fitMode === "fit" ? "Fit" : "Zoom"}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="w-8 h-8 rounded-full bg-zinc-900/90 hover:bg-zinc-800 border border-white/15 flex items-center justify-center text-white transition-colors"
            title="Download PNG"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="w-8 h-8 rounded-full bg-zinc-900/90 hover:bg-zinc-800 border border-white/15 flex items-center justify-center text-white transition-colors"
            title="Share"
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onAnimateAsVideo(currentUrl, artifact.title);
            }}
            className="w-8 h-8 rounded-full bg-zinc-900/90 hover:bg-zinc-800 border border-white/15 flex items-center justify-center text-white transition-colors"
            title="Animate into video"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-zinc-900/90 hover:bg-zinc-800 border border-white/15 flex items-center justify-center text-white transition-colors"
            title="Close (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Centered Image Canvas */}
      <div
        className="relative flex-1 flex items-center justify-center p-4 sm:p-8 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={cn(
            "relative rounded-2xl overflow-hidden shadow-2xl border border-white/10",
            baseParams.removeBackground ? "checkerboard" : "bg-white"
          )}
        >
          <img
            src={currentUrl}
            alt={artifact.title}
            className={cn(
              "transition-transform duration-200 select-none",
              fitMode === "fit"
                ? "max-h-[70vh] max-w-[88vw] object-contain"
                : "max-h-[82vh] max-w-[94vw] scale-110 object-contain"
            )}
          />
          {busy && (
            <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
              <Loader2 className="w-7 h-7 text-sky-400 animate-spin" />
            </div>
          )}
        </div>

        {/* Optional popovers above bottom bar */}
        {(activePopover === "markup" || activePopover === "comment") && (
          <div className="absolute bottom-20 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-2xl bg-[#141720] border border-white/15 px-3 py-2 shadow-2xl">
            <input
              value={markupText}
              onChange={(e) => setMarkupText(e.target.value)}
              placeholder={activePopover === "comment" ? "Add comment note..." : "Add markup label..."}
              className="bg-transparent text-xs text-white placeholder:text-white/45 focus:outline-none w-48 sm:w-56"
              onKeyDown={(e) => {
                if (e.key === "Enter" && markupText.trim()) {
                  applyQuickEdit(
                    {
                      textOverlay: markupText.trim(),
                      textColor: markupColor,
                      textPosition: activePopover === "comment" ? "bottom" : "center",
                    },
                    activePopover === "comment" ? "Added comment to image." : "Added markup to image."
                  );
                  setActivePopover(null);
                  setMarkupText("");
                }
              }}
            />
            {["#ffffff", "#ff6b4a", "#38bdf8", "#f59e0b", "#111117"].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setMarkupColor(c)}
                className={cn(
                  "w-4 h-4 rounded-full border",
                  markupColor === c ? "border-sky-400 scale-110" : "border-white/25"
                )}
                style={{ backgroundColor: c }}
                title="Pick color"
              />
            ))}
            <button
              type="button"
              onClick={() => {
                if (!markupText.trim()) return;
                applyQuickEdit(
                  {
                    textOverlay: markupText.trim(),
                    textColor: markupColor,
                    textPosition: activePopover === "comment" ? "bottom" : "center",
                  },
                  activePopover === "comment" ? "Added comment to image." : "Added markup to image."
                );
                setActivePopover(null);
                setMarkupText("");
              }}
              className="rounded-lg bg-sky-500 hover:bg-sky-400 px-2.5 py-1 text-[11px] font-semibold text-white"
            >
              Apply
            </button>
          </div>
        )}

        {activePopover === "resize" && (
          <div className="absolute bottom-20 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-2xl bg-[#141720] border border-white/15 p-1.5 shadow-2xl">
            {RESIZE_ASPECTS.map((aspect) => (
              <button
                key={aspect}
                type="button"
                onClick={() => {
                  applyQuickEdit({ aspectRatio: aspect }, `Resized to ${aspect}.`);
                  setActivePopover(null);
                }}
                className="rounded-xl px-2.5 py-1 text-xs font-medium text-white/85 hover:bg-white/15 transition-colors capitalize"
              >
                {aspect}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Floating Action Pill */}
      <div
        className="pb-5 flex items-center justify-center px-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="inline-flex items-center gap-1 rounded-2xl bg-[#15171e]/95 border border-white/12 px-2 py-1.5 shadow-2xl flex-wrap justify-center">
          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === "markup" ? null : "markup"))}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors",
              activePopover === "markup" ? "bg-white/18 text-white" : "text-white/90 hover:bg-white/12"
            )}
          >
            <PenTool className="w-3.5 h-3.5" />
            <span>Markup</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === "comment" ? null : "comment"))}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors",
              activePopover === "comment" ? "bg-white/18 text-white" : "text-white/90 hover:bg-white/12"
            )}
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Comment</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() =>
              applyQuickEdit(
                { removeBackground: !baseParams.removeBackground, backdrop: "transparent" },
                baseParams.removeBackground ? "Restored background." : "Background removed!"
              )
            }
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors",
              baseParams.removeBackground
                ? "bg-sky-500/25 text-sky-300"
                : "text-white/90 hover:bg-white/12"
            )}
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Remove BG</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFullEditor(currentUrl, artifact.title);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-white/90 hover:bg-white/12 transition-colors"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Erase</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePopover((p) => (p === "resize" ? null : "resize"))}
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-white/90 hover:bg-white/12 transition-colors"
          >
            <Crop className="w-3.5 h-3.5" />
            <span>Resize</span>
          </button>
        </div>
      </div>
    </div>
  );
}
