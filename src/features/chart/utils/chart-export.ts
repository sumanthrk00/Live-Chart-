import { PDFDocument } from "pdf-lib";
import type { ChartArtifact } from "@/shared/types/chartbot";
import { downloadBlob, slugifyFilename } from "@/lib/utils";

function serializeSvgElement(container: HTMLElement): { svgString: string; width: number; height: number } {
  const svg = container.querySelector("svg.recharts-surface") || container.querySelector("svg");
  if (!svg) throw new Error("Chart SVG element not found.");

  const rect = svg.getBoundingClientRect();
  const width = Math.max(600, Math.round(rect.width));
  const height = Math.max(360, Math.round(rect.height));

  const clone = svg.cloneNode(true) as SVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.setAttribute("viewBox", `0 0 ${width} ${height}`);

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  return { svgString, width, height };
}

export function exportChartAsSvg(container: HTMLElement, title: string) {
  const { svgString } = serializeSvgElement(container);
  const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  downloadBlob(blob, `${slugifyFilename(title)}.svg`);
}

export async function exportChartAsPng(
  container: HTMLElement,
  title: string,
  isDark: boolean
): Promise<void> {
  const { svgString, width, height } = serializeSvgElement(container);
  const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Failed to rasterize SVG chart."));
      i.src = url;
    });

    const scale = 2;
    const pad = 28;
    const headerH = 44;
    const canvas = document.createElement("canvas");
    canvas.width = (width + pad * 2) * scale;
    canvas.height = (height + pad * 2 + headerH) * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");

    ctx.scale(scale, scale);
    ctx.fillStyle = isDark ? "#111622" : "#ffffff";
    ctx.fillRect(0, 0, width + pad * 2, height + pad * 2 + headerH);

    // Chart title header
    ctx.fillStyle = isDark ? "#f1f5f9" : "#0f172a";
    ctx.font = "600 18px system-ui, -apple-system, sans-serif";
    ctx.fillText(title, pad, pad + 20);

    ctx.drawImage(img, pad, pad + headerH, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/png")
    );
    if (!blob) throw new Error("PNG encoding failed.");
    downloadBlob(blob, `${slugifyFilename(title)}.png`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportChartAsPdf(
  container: HTMLElement,
  title: string,
  isDark: boolean
): Promise<void> {
  const { svgString, width, height } = serializeSvgElement(container);
  const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Failed to rasterize SVG chart."));
      i.src = url;
    });

    const scale = 2;
    const pad = 28;
    const headerH = 44;
    const canvas = document.createElement("canvas");
    canvas.width = (width + pad * 2) * scale;
    canvas.height = (height + pad * 2 + headerH) * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");

    ctx.scale(scale, scale);
    ctx.fillStyle = isDark ? "#111622" : "#ffffff";
    ctx.fillRect(0, 0, width + pad * 2, height + pad * 2 + headerH);
    ctx.fillStyle = isDark ? "#f1f5f9" : "#0f172a";
    ctx.font = "600 18px system-ui, -apple-system, sans-serif";
    ctx.fillText(title, pad, pad + 20);
    ctx.drawImage(img, pad, pad + headerH, width, height);

    const pngDataUrl = canvas.toDataURL("image/png");
    const base64 = pngDataUrl.split(",")[1];
    const pngBytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

    const pdf = await PDFDocument.create();
    const embedded = await pdf.embedPng(pngBytes);
    const pageW = 841.89; // A4 landscape
    const pageH = 595.28;
    const page = pdf.addPage([pageW, pageH]);
    const margin = 36;
    const maxW = pageW - margin * 2;
    const maxH = pageH - margin * 2;
    const ratio = Math.min(maxW / embedded.width, maxH / embedded.height);
    const drawW = embedded.width * ratio;
    const drawH = embedded.height * ratio;
    page.drawImage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });

    const pdfBytes = await pdf.save();
    const blob = new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" });
    downloadBlob(blob, `${slugifyFilename(title)}.pdf`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function exportChartAsCsv(artifact: ChartArtifact) {
  if (!artifact.data.length) return;
  const cols = Object.keys(artifact.data[0]);
  const lines = [
    cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(","),
    ...artifact.data.map((row) =>
      cols
        .map((c) => {
          const val = String(row[c] ?? "");
          return `"${val.replace(/"/g, '""')}"`;
        })
        .join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  downloadBlob(blob, `${slugifyFilename(artifact.title)}.csv`);
}
