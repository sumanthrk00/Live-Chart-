import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { degrees, PDFDocument } from "pdf-lib";
import { saveMediaFile } from "@/lib/server-storage";
import { uid } from "@/lib/utils";

export const maxDuration = 60;

const pdfToolSchema = z.object({
  action: z.enum(["info", "rotate", "extract", "reorder", "merge", "compress"]),
  pdfDataUrl: z.string().min(10),
  extraPdfDataUrls: z.array(z.string()).optional(),
  pages: z.array(z.number().int().min(1)).optional(),
  angle: z.number().optional(),
  fileName: z.string().optional(),
});

function decodeDataUrl(dataUrl: string): Uint8Array {
  const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
  return Buffer.from(base64, "base64");
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = pdfToolSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid PDF tool request." }, { status: 400 });
    }

    const { action, pdfDataUrl, extraPdfDataUrls = [], pages = [], angle = 90, fileName = "document.pdf" } =
      parsed.data;

    const srcBytes = decodeDataUrl(pdfDataUrl);
    const srcDoc = await PDFDocument.load(srcBytes, { ignoreEncryption: true });
    const pageCount = srcDoc.getPageCount();

    if (action === "info") {
      return NextResponse.json({
        pageCount,
        pages: srcDoc.getPages().map((p, idx) => ({
          page: idx + 1,
          width: Math.round(p.getWidth()),
          height: Math.round(p.getHeight()),
          rotation: p.getRotation().angle,
        })),
      });
    }

    let outDoc = srcDoc;

    if (action === "rotate") {
      const targets = pages.length > 0 ? pages : Array.from({ length: pageCount }, (_, i) => i + 1);
      for (const pNum of targets) {
        if (pNum >= 1 && pNum <= pageCount) {
          const page = outDoc.getPage(pNum - 1);
          const current = page.getRotation().angle;
          page.setRotation(degrees((current + angle) % 360));
        }
      }
    } else if (action === "extract" || action === "reorder") {
      const targetDoc = await PDFDocument.create();
      const validIndices = (pages.length > 0 ? pages : [1])
        .map((p) => p - 1)
        .filter((idx) => idx >= 0 && idx < pageCount);
      if (validIndices.length === 0) {
        return NextResponse.json({ error: "No valid page numbers specified." }, { status: 400 });
      }
      const copied = await targetDoc.copyPages(srcDoc, validIndices);
      copied.forEach((p) => targetDoc.addPage(p));
      outDoc = targetDoc;
    } else if (action === "merge") {
      const merged = await PDFDocument.create();
      const firstPages = await merged.copyPages(srcDoc, srcDoc.getPageIndices());
      firstPages.forEach((p) => merged.addPage(p));
      for (const extraUrl of extraPdfDataUrls) {
        const extraDoc = await PDFDocument.load(decodeDataUrl(extraUrl), { ignoreEncryption: true });
        const extraPages = await merged.copyPages(extraDoc, extraDoc.getPageIndices());
        extraPages.forEach((p) => merged.addPage(p));
      }
      outDoc = merged;
    }

    const outBytes = await outDoc.save({ useObjectStreams: action === "compress" ? true : true });
    const outName = `${fileName.replace(/\.pdf$/i, "")}_${action}_${uid("pdf").slice(-5)}.pdf`;
    const fileUrl = await saveMediaFile(outName, Buffer.from(outBytes));

    return NextResponse.json({
      fileName: outName,
      fileUrl,
      pageCount: outDoc.getPageCount(),
      sizeBytes: outBytes.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "PDF operation failed." },
      { status: 500 }
    );
  }
}
