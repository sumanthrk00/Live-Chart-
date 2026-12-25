import JSZip from "jszip";
import PptxGenJS from "pptxgenjs";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { DocumentSection } from "@/shared/types/chartbot";

export interface StructuredDocumentContent {
  title: string;
  subtitle?: string;
  sections: DocumentSection[];
}

/**
 * pdf-lib StandardFonts (Helvetica) use WinAnsi encoding; replace unsupported
 * Unicode characters (emojis, smart quotes, etc.) so PDF generation never throws.
 */
function toWinAnsiSafe(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wrapLines(
  text: string,
  maxWidth: number,
  font: { widthOfTextAtSize: (t: string, size: number) => number },
  fontSize: number
): string[] {
  const safe = toWinAnsiSafe(text);
  if (!safe) return [];
  const words = safe.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function generatePdfBuffer(doc: StructuredDocumentContent): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const marginX = 52;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = 58;

  let page = pdf.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 54;

  const ensureSpace = (needed: number) => {
    if (y - needed < bottomLimit) {
      page = pdf.addPage([pageWidth, pageHeight]);
      y = pageHeight - 54;
    }
  };

  // Top accent bar
  page.drawRectangle({
    x: 0,
    y: pageHeight - 10,
    width: pageWidth,
    height: 10,
    color: rgb(0.92, 0.35, 0.22),
  });

  // Title
  const titleLines = wrapLines(doc.title || "Document", contentWidth, fontBold, 22);
  for (const line of titleLines) {
    ensureSpace(28);
    page.drawText(line, {
      x: marginX,
      y,
      size: 22,
      font: fontBold,
      color: rgb(0.09, 0.09, 0.12),
    });
    y -= 28;
  }

  if (doc.subtitle) {
    const subLines = wrapLines(doc.subtitle, contentWidth, fontRegular, 11.5);
    for (const line of subLines) {
      ensureSpace(18);
      page.drawText(line, {
        x: marginX,
        y,
        size: 11.5,
        font: fontRegular,
        color: rgb(0.4, 0.42, 0.48),
      });
      y -= 17;
    }
  }

  y -= 8;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 1,
    color: rgb(0.88, 0.86, 0.83),
  });
  y -= 22;

  for (const section of doc.sections) {
    const headingLines = wrapLines(section.heading, contentWidth, fontBold, 14);
    ensureSpace(headingLines.length * 20 + 24);
    for (const line of headingLines) {
      page.drawText(line, {
        x: marginX,
        y,
        size: 14,
        font: fontBold,
        color: rgb(0.92, 0.35, 0.22),
      });
      y -= 20;
    }

    if (section.body) {
      const bodyLines = wrapLines(section.body, contentWidth, fontRegular, 11);
      for (const line of bodyLines) {
        ensureSpace(16);
        page.drawText(line, {
          x: marginX,
          y,
          size: 11,
          font: fontRegular,
          color: rgb(0.18, 0.19, 0.23),
        });
        y -= 16;
      }
      y -= 4;
    }

    for (const bullet of section.bullets) {
      const bLines = wrapLines(bullet, contentWidth - 16, fontRegular, 10.8);
      for (let i = 0; i < bLines.length; i++) {
        ensureSpace(16);
        if (i === 0) {
          page.drawCircle({
            x: marginX + 5,
            y: y + 3.5,
            size: 2.2,
            color: rgb(0.92, 0.35, 0.22),
          });
        }
        page.drawText(bLines[i], {
          x: marginX + 16,
          y,
          size: 10.8,
          font: fontRegular,
          color: rgb(0.2, 0.21, 0.25),
        });
        y -= 15.5;
      }
    }
    y -= 12;
  }

  // Page numbers
  const pages = pdf.getPages();
  pages.forEach((p, idx) => {
    p.drawText(`Page ${idx + 1} of ${pages.length}  |  Orbyntra`, {
      x: marginX,
      y: 26,
      size: 9,
      font: fontRegular,
      color: rgb(0.5, 0.52, 0.58),
    });
  });

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}

export async function generatePptxBuffer(doc: StructuredDocumentContent): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = doc.title;

  // Title slide
  const cover = pptx.addSlide();
  cover.background = { color: "14151D" };
  cover.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 0.22,
    h: 7.5,
    fill: { color: "EB5939" },
  });
  cover.addText(doc.title || "Presentation", {
    x: 0.9,
    y: 2.1,
    w: 11.4,
    h: 1.5,
    fontSize: 36,
    bold: true,
    color: "FFFFFF",
    fontFace: "Arial",
  });
  if (doc.subtitle) {
    cover.addText(doc.subtitle, {
      x: 0.9,
      y: 3.7,
      w: 11.0,
      h: 1.0,
      fontSize: 18,
      color: "CBD5E1",
      fontFace: "Arial",
    });
  }
  cover.addText("Generated with Orbyntra Studio", {
    x: 0.9,
    y: 6.65,
    w: 6,
    h: 0.4,
    fontSize: 11,
    color: "94A3B8",
    fontFace: "Arial",
  });

  // Content slides
  doc.sections.forEach((section, index) => {
    const slide = pptx.addSlide();
    slide.background = { color: "FAF9F6" };
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.33,
      h: 0.14,
      fill: { color: "EB5939" },
    });

    slide.addText(section.heading || `Slide ${index + 1}`, {
      x: 0.8,
      y: 0.55,
      w: 11.7,
      h: 0.75,
      fontSize: 26,
      bold: true,
      color: "17171D",
      fontFace: "Arial",
    });

    let currentY = 1.45;
    if (section.body) {
      slide.addText(section.body, {
        x: 0.8,
        y: currentY,
        w: 11.7,
        h: 1.3,
        fontSize: 16,
        color: "334155",
        fontFace: "Arial",
        valign: "top",
      });
      currentY += 1.35;
    }

    if (section.bullets.length > 0) {
      const bulletRuns = section.bullets.slice(0, 8).map((b) => ({
        text: b,
        options: { bullet: true, breakLine: true, fontSize: 16, color: "1E293B" },
      }));
      slide.addText(bulletRuns, {
        x: 0.85,
        y: currentY,
        w: 11.6,
        h: 6.5 - currentY,
        fontFace: "Arial",
        valign: "top",
        paraSpaceAfter: 10,
      });
    }

    slide.addText(`${doc.title}  •  ${index + 2}`, {
      x: 0.8,
      y: 6.9,
      w: 11.7,
      h: 0.35,
      fontSize: 10,
      color: "64748B",
      fontFace: "Arial",
    });
  });

  const out = await pptx.write({ outputType: "nodebuffer" });
  return Buffer.isBuffer(out) ? out : Buffer.from(out as ArrayBuffer);
}

export async function generateDocxBuffer(doc: StructuredDocumentContent): Promise<Buffer> {
  const children: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.TITLE,
      spacing: { after: 140 },
      children: [new TextRun({ text: doc.title || "Document", bold: true, size: 44 })],
    }),
  ];

  if (doc.subtitle) {
    children.push(
      new Paragraph({
        spacing: { after: 280 },
        children: [new TextRun({ text: doc.subtitle, color: "64748B", size: 24, italics: true })],
      })
    );
  }

  for (const section of doc.sections) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 120 },
        children: [new TextRun({ text: section.heading, bold: true, size: 28, color: "EB5939" })],
      })
    );

    if (section.body) {
      children.push(
        new Paragraph({
          spacing: { after: 120 },
          children: [new TextRun({ text: section.body, size: 22 })],
        })
      );
    }

    for (const bullet of section.bullets) {
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 80 },
          children: [new TextRun({ text: bullet, size: 22 })],
        })
      );
    }
  }

  const wordDoc = new Document({
    sections: [{ children }],
  });

  return Packer.toBuffer(wordDoc);
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

export async function extractSectionsFromDocx(buffer: Buffer, fileName: string): Promise<StructuredDocumentContent> {
  const zip = await JSZip.loadAsync(buffer);
  const xmlFile = zip.file("word/document.xml");
  if (!xmlFile) {
    throw new Error("Could not find word/document.xml inside this Word file.");
  }
  const xml = await xmlFile.async("string");
  const paragraphs = Array.from(xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g))
    .map((m) => {
      const runs = Array.from(m[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)).map((r) =>
        decodeXmlEntities(r[1])
      );
      return runs.join("").trim();
    })
    .filter(Boolean);

  return extractSectionsFromLines(paragraphs, fileName.replace(/\.docx$/i, ""));
}

export async function extractSectionsFromPptx(buffer: Buffer, fileName: string): Promise<StructuredDocumentContent> {
  const zip = await JSZip.loadAsync(buffer);
  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error("No slides found inside this PowerPoint file.");
  }

  const sections: DocumentSection[] = [];
  let title = fileName.replace(/\.pptx$/i, "");

  for (let i = 0; i < slidePaths.length; i++) {
    const xml = await zip.file(slidePaths[i])!.async("string");
    const texts = Array.from(xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g))
      .map((m) => {
        const runs = Array.from(m[1].matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g)).map((r) =>
          decodeXmlEntities(r[1])
        );
        return runs.join("").trim();
      })
      .filter(Boolean);

    if (texts.length === 0) continue;
    if (i === 0 && texts.length <= 3) {
      title = texts[0];
      if (texts.length > 1) {
        sections.push({
          heading: "Overview",
          body: texts.slice(1).join(" — "),
          bullets: [],
        });
      }
      continue;
    }

    sections.push({
      heading: texts[0],
      bullets: texts.slice(1),
    });
  }

  return {
    title,
    subtitle: `Converted from ${fileName}`,
    sections: sections.length ? sections : [{ heading: "Content", bullets: ["Empty presentation"] }],
  };
}

export function extractSectionsFromLines(lines: string[], fallbackTitle: string): StructuredDocumentContent {
  const cleaned = lines.map((l) => l.trim()).filter(Boolean);
  if (cleaned.length === 0) {
    return {
      title: fallbackTitle || "Document",
      sections: [{ heading: "Overview", body: "No readable text found.", bullets: [] }],
    };
  }

  let title = fallbackTitle || "Document";
  let startIdx = 0;
  if (cleaned[0].startsWith("# ")) {
    title = cleaned[0].replace(/^#\s+/, "").trim();
    startIdx = 1;
  } else if (cleaned[0].length <= 80 && cleaned.length > 1) {
    title = cleaned[0];
    startIdx = 1;
  }

  const sections: DocumentSection[] = [];
  let current: DocumentSection = { heading: "Overview", bullets: [] };

  for (let i = startIdx; i < cleaned.length; i++) {
    const line = cleaned[i];
    if (/^#{2,3}\s+/.test(line)) {
      if (current.body || current.bullets.length > 0) sections.push(current);
      current = { heading: line.replace(/^#{2,3}\s+/, "").trim(), bullets: [] };
    } else if (/^[-*•]\s+/.test(line)) {
      current.bullets.push(line.replace(/^[-*•]\s+/, "").trim());
    } else if (!current.body) {
      current.body = line;
    } else {
      current.bullets.push(line);
    }
  }

  if (current.body || current.bullets.length > 0) {
    sections.push(current);
  }

  return {
    title,
    sections: sections.length ? sections : [{ heading: "Content", body: cleaned.join(" "), bullets: [] }],
  };
}

export async function extractTextFromPdfBasic(buffer: Buffer): Promise<string> {
  // Basic fallback for uncompressed/plain text streams in PDFs when no AI key is configured
  const latin = buffer.toString("latin1");
  const matches = Array.from(latin.matchAll(/\(([^()]{2,200})\)\s*Tj/g)).map((m) =>
    m[1].replace(/\\([()\\])/g, "$1").trim()
  );
  return matches.filter((t) => /[a-zA-Z0-9]/.test(t)).join("\n");
}
