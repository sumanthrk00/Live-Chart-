"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Table2,
  Plus,
  Trash2,
  Undo2,
  Redo2,
  FileDown,
  SeparatorHorizontal,
  Heading1,
  Heading2,
  List,
  Type,
  Loader2,
} from "lucide-react";
import type { DocumentArtifact, DocumentSection, WordBlock, WordTableData } from "@/shared/types/chartbot";
import { Button } from "@/shared/components/ui/button";
import { cn, downloadFileUrl, uid } from "@/lib/utils";

interface WordEditorProps {
  artifact: DocumentArtifact;
  onUpdate: (updated: DocumentArtifact) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

function sectionsToBlocks(artifact: DocumentArtifact): WordBlock[] {
  if (artifact.richBlocks && artifact.richBlocks.length > 0) return artifact.richBlocks;
  const blocks: WordBlock[] = [
    {
      id: uid("blk"),
      type: "heading1",
      text: artifact.title || "Untitled Document",
      align: "left",
      bold: true,
      fontSize: 22,
    },
  ];
  if (artifact.subtitle) {
    blocks.push({
      id: uid("blk"),
      type: "paragraph",
      text: artifact.subtitle,
      italic: true,
      fontSize: 12,
    });
  }
  for (const sec of artifact.sections) {
    if (sec.heading) {
      blocks.push({
        id: uid("blk"),
        type: "heading2",
        text: sec.heading,
        bold: true,
        fontSize: 15,
      });
    }
    if (sec.body) {
      blocks.push({ id: uid("blk"), type: "paragraph", text: sec.body, fontSize: 12 });
    }
    for (const b of sec.bullets) {
      blocks.push({ id: uid("blk"), type: "bullet", text: b, fontSize: 12 });
    }
    if (sec.table) {
      const colCount = Math.max(1, sec.table.headers.length);
      blocks.push({
        id: uid("blk"),
        type: "table",
        table: {
          id: uid("tbl"),
          headers: sec.table.headers,
          rows: sec.table.rows,
          colWidths: Array.from({ length: colCount }, () => Math.round(100 / colCount)),
          wrapText: true,
        },
      });
    }
  }
  return blocks;
}

function blocksToSections(blocks: WordBlock[]): DocumentSection[] {
  const sections: DocumentSection[] = [];
  let current: DocumentSection = { heading: "Overview", bullets: [] };
  for (const blk of blocks) {
    if (blk.type === "heading2" || blk.type === "heading1") {
      if (current.body || current.bullets.length > 0 || current.table) {
        sections.push(current);
      }
      current = { heading: blk.text || "Section", bullets: [] };
    } else if (blk.type === "paragraph" && blk.text) {
      current.body = current.body ? `${current.body}\n${blk.text}` : blk.text;
    } else if (blk.type === "bullet" && blk.text) {
      current.bullets.push(blk.text);
    } else if (blk.type === "table" && blk.table) {
      current.table = { headers: blk.table.headers, rows: blk.table.rows };
    }
  }
  if (current.body || current.bullets.length > 0 || current.table || sections.length === 0) {
    sections.push(current);
  }
  return sections;
}

export function WordEditor({ artifact, onUpdate, onNotify }: WordEditorProps) {
  const [blocks, setBlocks] = useState<WordBlock[]>(() => sectionsToBlocks(artifact));
  const [selectedId, setSelectedId] = useState<string | null>(blocks[0]?.id ?? null);
  const [undoStack, setUndoStack] = useState<WordBlock[][]>([]);
  const [redoStack, setRedoStack] = useState<WordBlock[][]>([]);
  const [exporting, setExporting] = useState<"docx" | "pdf" | null>(null);
  const [headerText, setHeaderText] = useState(artifact.headerText ?? artifact.title);
  const [footerText, setFooterText] = useState(artifact.footerText ?? "Orbyntra Document");
  const [showPageNumbers, setShowPageNumbers] = useState(artifact.showPageNumbers ?? true);
  const [marginPx, setMarginPx] = useState(artifact.margins?.left ?? 40);
  const [fontFamily, setFontFamily] = useState("Georgia, serif");
  const dragRef = useRef<{ blockId: string; colIdx: number; startX: number; startWidths: number[] } | null>(null);

  useEffect(() => {
    setBlocks(sectionsToBlocks(artifact));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact.id]);

  const commitBlocks = (next: WordBlock[], recordUndo = true) => {
    if (recordUndo) {
      setUndoStack((s) => [...s.slice(-20), blocks]);
      setRedoStack([]);
    }
    setBlocks(next);
    const titleBlock = next.find((b) => b.type === "heading1");
    onUpdate({
      ...artifact,
      title: titleBlock?.text?.trim() || artifact.title,
      richBlocks: next,
      sections: blocksToSections(next),
      headerText,
      footerText,
      showPageNumbers,
      margins: { top: marginPx, right: marginPx, bottom: marginPx, left: marginPx },
    });
  };

  const handleUndo = () => {
    const prev = undoStack[undoStack.length - 1];
    if (!prev) return;
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, blocks]);
    setBlocks(prev);
  };

  const handleRedo = () => {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, blocks]);
    setBlocks(next);
  };

  const updateBlock = (id: string, patch: Partial<WordBlock>) => {
    commitBlocks(blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const addBlock = (type: WordBlock["type"]) => {
    const newBlk: WordBlock =
      type === "table"
        ? {
            id: uid("blk"),
            type: "table",
            table: {
              id: uid("tbl"),
              headers: ["Column 1", "Column 2", "Column 3"],
              rows: [
                ["Value A1", "Value A2", "Value A3"],
                ["Value B1", "Value B2", "Value B3"],
              ],
              colWidths: [34, 33, 33],
              wrapText: true,
            },
          }
        : {
            id: uid("blk"),
            type,
            text: type === "heading2" ? "New Section Heading" : type === "bullet" ? "Bullet item" : type === "pageBreak" ? "" : "Type paragraph text...",
            fontSize: type === "heading1" ? 22 : type === "heading2" ? 15 : 12,
          };
    const idx = blocks.findIndex((b) => b.id === selectedId);
    const next =
      idx >= 0 ? [...blocks.slice(0, idx + 1), newBlk, ...blocks.slice(idx + 1)] : [...blocks, newBlk];
    commitBlocks(next);
    setSelectedId(newBlk.id);
  };

  const deleteBlock = (id: string) => {
    if (blocks.length <= 1) return;
    commitBlocks(blocks.filter((b) => b.id !== id));
  };

  const updateTable = (blockId: string, updater: (t: WordTableData) => WordTableData) => {
    commitBlocks(
      blocks.map((b) => (b.id === blockId && b.table ? { ...b, table: updater(b.table) } : b))
    );
  };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = ((e.clientX - drag.startX) / 520) * 100;
      const widths = [...drag.startWidths];
      const nextA = Math.max(12, Math.min(76, widths[drag.colIdx] + dx));
      const diff = nextA - widths[drag.colIdx];
      const nextB = Math.max(12, widths[drag.colIdx + 1] - diff);
      widths[drag.colIdx] = Math.round(nextA);
      widths[drag.colIdx + 1] = Math.round(nextB);
      setBlocks((prev) =>
        prev.map((b) =>
          b.id === drag.blockId && b.table ? { ...b, table: { ...b.table, colWidths: widths } } : b
        )
      );
    };
    const onUp = () => {
      if (dragRef.current) {
        dragRef.current = null;
        commitBlocks(blocks, true);
      }
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  });

  const exportDocument = async (format: "docx" | "pdf") => {
    setExporting(format);
    try {
      const res = await fetch("/api/document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: artifact.prompt || artifact.title,
          format,
          title: artifact.title,
          subtitle: artifact.subtitle,
          sections: blocksToSections(blocks),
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

  const selectedBlock = blocks.find((b) => b.id === selectedId);

  return (
    <div className="flex flex-col gap-3 h-full">
      {/* Word Formatting Toolbar */}
      <div className="rounded-2xl border border-border bg-card/85 p-2.5 flex flex-wrap items-center gap-1.5 text-xs">
        <Button type="button" variant="outline" size="xs" onClick={handleUndo} disabled={undoStack.length === 0} title="Undo">
          <Undo2 className="w-3.5 h-3.5" />
        </Button>
        <Button type="button" variant="outline" size="xs" onClick={handleRedo} disabled={redoStack.length === 0} title="Redo">
          <Redo2 className="w-3.5 h-3.5" />
        </Button>
        <div className="h-5 w-px bg-border mx-0.5" />
        <select
          value={fontFamily}
          onChange={(e) => setFontFamily(e.target.value)}
          className="h-7 rounded-lg border border-border bg-background px-2 text-[11px]"
        >
          <option value="Georgia, serif">Georgia</option>
          <option value="Inter, system-ui, sans-serif">Inter</option>
          <option value="'Times New Roman', serif">Times New Roman</option>
          <option value="monospace">Monospace</option>
        </select>
        {selectedBlock && selectedBlock.type !== "table" && selectedBlock.type !== "pageBreak" && (
          <>
            <Button
              type="button"
              variant={selectedBlock.bold ? "secondary" : "outline"}
              size="xs"
              onClick={() => updateBlock(selectedBlock.id, { bold: !selectedBlock.bold })}
            >
              <Bold className="w-3.5 h-3.5" />
            </Button>
            <Button
              type="button"
              variant={selectedBlock.italic ? "secondary" : "outline"}
              size="xs"
              onClick={() => updateBlock(selectedBlock.id, { italic: !selectedBlock.italic })}
            >
              <Italic className="w-3.5 h-3.5" />
            </Button>
            <Button
              type="button"
              variant={selectedBlock.align === "left" ? "secondary" : "outline"}
              size="xs"
              onClick={() => updateBlock(selectedBlock.id, { align: "left" })}
            >
              <AlignLeft className="w-3.5 h-3.5" />
            </Button>
            <Button
              type="button"
              variant={selectedBlock.align === "center" ? "secondary" : "outline"}
              size="xs"
              onClick={() => updateBlock(selectedBlock.id, { align: "center" })}
            >
              <AlignCenter className="w-3.5 h-3.5" />
            </Button>
            <Button
              type="button"
              variant={selectedBlock.align === "right" ? "secondary" : "outline"}
              size="xs"
              onClick={() => updateBlock(selectedBlock.id, { align: "right" })}
            >
              <AlignRight className="w-3.5 h-3.5" />
            </Button>
          </>
        )}
        <div className="h-5 w-px bg-border mx-0.5" />
        <Button type="button" variant="outline" size="xs" onClick={() => addBlock("heading1")} title="Add Title">
          <Heading1 className="w-3.5 h-3.5" />
        </Button>
        <Button type="button" variant="outline" size="xs" onClick={() => addBlock("heading2")} title="Add Heading">
          <Heading2 className="w-3.5 h-3.5" />
        </Button>
        <Button type="button" variant="outline" size="xs" onClick={() => addBlock("paragraph")} title="Add Paragraph">
          <Type className="w-3.5 h-3.5" />
        </Button>
        <Button type="button" variant="outline" size="xs" onClick={() => addBlock("bullet")} title="Add Bullet">
          <List className="w-3.5 h-3.5" />
        </Button>
        <Button type="button" variant="outline" size="xs" onClick={() => addBlock("table")} title="Insert Resizable Table">
          <Table2 className="w-3.5 h-3.5" />
          Table
        </Button>
        <Button type="button" variant="outline" size="xs" onClick={() => addBlock("pageBreak")} title="Insert Page Break">
          <SeparatorHorizontal className="w-3.5 h-3.5" />
          Page Break
        </Button>
        <div className="ml-auto flex items-center gap-1.5">
          <label className="hidden sm:inline-flex items-center gap-1 text-[10px] text-muted-foreground">
            Margins
            <input
              type="range"
              min={20}
              max={64}
              value={marginPx}
              onChange={(e) => setMarginPx(Number(e.target.value))}
              className="w-14 accent-primary"
            />
          </label>
          <Button type="button" variant="outline" size="xs" onClick={() => void exportDocument("pdf")} disabled={Boolean(exporting)}>
            {exporting === "pdf" ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileDown className="w-3 h-3" />}
            PDF
          </Button>
          <Button type="button" size="xs" onClick={() => void exportDocument("docx")} disabled={Boolean(exporting)}>
            {exporting === "docx" ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileDown className="w-3 h-3" />}
            DOCX
          </Button>
        </div>
      </div>

      {/* Document Page Canvas */}
      <div className="flex-1 overflow-y-auto rounded-2xl border border-border bg-muted/40 p-4 sm:p-6">
        <div
          className="mx-auto max-w-[720px] min-h-[760px] rounded-lg bg-white text-slate-900 shadow-lg border border-slate-200 flex flex-col justify-between"
          style={{ padding: `${marginPx}px`, fontFamily }}
        >
          <div className="space-y-3">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-2 text-[10px] text-slate-400">
              <input
                value={headerText}
                onChange={(e) => setHeaderText(e.target.value)}
                className="bg-transparent outline-none w-2/3"
                placeholder="Document header..."
              />
              <label className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showPageNumbers}
                  onChange={(e) => setShowPageNumbers(e.target.checked)}
                />
                Page #
              </label>
            </div>

            {blocks.map((blk) => (
              <div
                key={blk.id}
                onClick={() => setSelectedId(blk.id)}
                className={cn(
                  "group relative rounded-md transition-all",
                  selectedId === blk.id ? "ring-1 ring-indigo-400/60 bg-indigo-50/20" : "hover:bg-slate-50/60"
                )}
              >
                {blocks.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteBlock(blk.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 absolute -right-2 -top-2 w-5 h-5 rounded-full bg-rose-500 text-white flex items-center justify-center shadow"
                    title="Delete block"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}

                {blk.type === "pageBreak" ? (
                  <div className="my-4 flex items-center gap-2 text-[10px] text-slate-400">
                    <div className="flex-1 border-t border-dashed border-slate-300" />
                    <span>PAGE BREAK</span>
                    <div className="flex-1 border-t border-dashed border-slate-300" />
                  </div>
                ) : blk.type === "table" && blk.table ? (
                  <div className="my-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span>Resizable Table (auto-fit 100% page width · drag column dividers)</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateTable(blk.id, (t) => ({
                              ...t,
                              rows: [...t.rows, Array.from({ length: t.headers.length }, () => "")],
                            }))
                          }
                          className="px-1.5 py-0.5 rounded border border-slate-300 hover:bg-slate-100 inline-flex items-center gap-0.5"
                        >
                          <Plus className="w-2.5 h-2.5" /> Row
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateTable(blk.id, (t) => {
                              const nextCols = t.headers.length + 1;
                              return {
                                ...t,
                                headers: [...t.headers, `Col ${nextCols}`],
                                rows: t.rows.map((r) => [...r, ""]),
                                colWidths: Array.from({ length: nextCols }, () => Math.round(100 / nextCols)),
                              };
                            })
                          }
                          className="px-1.5 py-0.5 rounded border border-slate-300 hover:bg-slate-100 inline-flex items-center gap-0.5"
                        >
                          <Plus className="w-2.5 h-2.5" /> Col
                        </button>
                      </div>
                    </div>
                    <table className="w-full table-fixed border-collapse border border-slate-300 text-xs">
                      <thead>
                        <tr className="bg-slate-100">
                          {blk.table.headers.map((h, cIdx) => (
                            <th
                              key={cIdx}
                              style={{ width: `${blk.table?.colWidths?.[cIdx] ?? 100 / blk.table!.headers.length}%` }}
                              className="relative border border-slate-300 p-1.5 text-left font-semibold break-words"
                            >
                              <input
                                value={h}
                                onChange={(e) =>
                                  updateTable(blk.id, (t) => ({
                                    ...t,
                                    headers: t.headers.map((val, i) => (i === cIdx ? e.target.value : val)),
                                  }))
                                }
                                className="w-full bg-transparent outline-none font-semibold"
                              />
                              {cIdx < blk.table!.headers.length - 1 && (
                                <div
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    dragRef.current = {
                                      blockId: blk.id,
                                      colIdx: cIdx,
                                      startX: e.clientX,
                                      startWidths:
                                        blk.table?.colWidths ??
                                        Array.from({ length: blk.table!.headers.length }, () =>
                                          Math.round(100 / blk.table!.headers.length)
                                        ),
                                    };
                                  }}
                                  title="Drag to resize column"
                                  className="absolute top-0 right-0 w-1.5 h-full cursor-col-resize hover:bg-indigo-500/60"
                                />
                              )}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {blk.table.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className="border border-slate-300 p-1.5 align-top break-words whitespace-pre-wrap"
                              >
                                <textarea
                                  rows={1}
                                  value={cell}
                                  onChange={(e) =>
                                    updateTable(blk.id, (t) => ({
                                      ...t,
                                      rows: t.rows.map((rw, ri) =>
                                        ri === rIdx ? rw.map((cv, ci) => (ci === cIdx ? e.target.value : cv)) : rw
                                      ),
                                    }))
                                  }
                                  className="w-full resize-y bg-transparent outline-none text-xs leading-snug"
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className={cn("flex items-start gap-2 px-1.5 py-1", blk.type === "bullet" && "pl-5")}>
                    {blk.type === "bullet" && <span className="mt-1.5 text-slate-500">•</span>}
                    <textarea
                      rows={blk.type === "heading1" ? 1 : blk.type === "paragraph" ? 2 : 1}
                      value={blk.text ?? ""}
                      onChange={(e) => updateBlock(blk.id, { text: e.target.value })}
                      style={{
                        textAlign: blk.align ?? "left",
                        fontWeight: blk.bold || blk.type === "heading1" || blk.type === "heading2" ? 700 : 400,
                        fontStyle: blk.italic ? "italic" : "normal",
                        fontSize: `${blk.fontSize ?? (blk.type === "heading1" ? 22 : blk.type === "heading2" ? 15 : 12)}px`,
                      }}
                      className="w-full resize-none bg-transparent outline-none leading-relaxed text-slate-900"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Footer */}
          <div className="mt-8 flex items-center justify-between border-t border-slate-200 pt-2 text-[10px] text-slate-400">
            <input
              value={footerText}
              onChange={(e) => setFooterText(e.target.value)}
              className="bg-transparent outline-none w-2/3"
              placeholder="Document footer..."
            />
            {showPageNumbers && <span>Page 1</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
