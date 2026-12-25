import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { saveMediaFile } from "@/lib/server-storage";
import { uid } from "@/lib/utils";
import type { DocumentArtifact, DocumentFormat, DocumentSection } from "@/shared/types/chartbot";
import {
  extractSectionsFromDocx,
  extractSectionsFromLines,
  extractSectionsFromPptx,
  extractTextFromPdfBasic,
  generateDocxBuffer,
  generatePdfBuffer,
  generatePptxBuffer,
  type StructuredDocumentContent,
} from "@/features/document/utils/document-engine";

const sectionSchema = z.object({
  heading: z.string(),
  body: z.string().optional(),
  bullets: z.array(z.string()),
  speakerNotes: z.string().optional(),
  table: z
    .object({
      headers: z.array(z.string()),
      rows: z.array(z.array(z.string())),
    })
    .optional(),
});

const requestSchema = z.object({
  prompt: z.string().min(1),
  format: z.enum(["pdf", "pptx", "docx"]).default("pdf"),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string() })).max(12).optional(),
  sourceFormat: z.enum(["pdf", "pptx", "docx", "txt", "md", "prompt"]).optional(),
  sourceFileName: z.string().optional(),
  sourceFileDataUrl: z.string().optional(),
  sourceText: z.string().optional(),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  sections: z.array(sectionSchema).optional(),
});

function getGeminiCandidateModels(): string[] {
  const configured = process.env.GEMINI_TEXT_MODEL?.trim();
  return Array.from(
    new Set(
      [configured, "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"].filter(
        (m): m is string => Boolean(m)
      )
    )
  );
}

async function generateStructuredDocWithGemini(
  prompt: string,
  format: DocumentFormat,
  pdfAttachment?: { mimeType: string; base64: string },
  history: { role: "user" | "assistant"; content: string }[] = []
): Promise<{ content: StructuredDocumentContent; provider: string } | null> {
  const apiKey =
    process.env.GEMINI_DOCUMENT_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const recentContext = history
    .slice(-4)
    .map((h) => `${h.role === "user" ? "User" : "Assistant"}: ${h.content.slice(0, 1200)}`)
    .join("\n\n");

  const instruction = pdfAttachment
    ? `Extract and structure the full content of this PDF document so it can be cleanly converted into a ${format.toUpperCase()} file. Return ONLY valid JSON matching: {"title":"...","subtitle":"...","sections":[{"heading":"...","body":"...","bullets":["..."]}]}.`
    : `You are creating a thorough, publication-grade ${format.toUpperCase()} document just like Gemini/ChatGPT does when a user asks for a document on a topic.
User request: "${prompt}"
${recentContext ? `\nRecent conversation context (use this if the user says "this topic", "above", "it", etc.):\n${recentContext}\n` : ""}
Return ONLY valid JSON (no markdown fences) matching:
{"title":"Clear Document Title","subtitle":"Concise descriptive subtitle","sections":[{"heading":"Section Heading","body":"Detailed, informative 2-4 sentence paragraph explaining the section clearly.","bullets":["Specific key point 1","Specific key point 2","Specific key point 3"]}]}.
Include 5 to 7 well-organized sections covering introduction/overview, core concepts, detailed breakdown, real-world examples/applications, and key takeaways/conclusion.`;

  const parts: Array<Record<string, unknown>> = [{ text: instruction }];
  if (pdfAttachment) {
    parts.push({
      inlineData: {
        mimeType: pdfAttachment.mimeType,
        data: pdfAttachment.base64,
      },
    });
  }

  for (const model of getGeminiCandidateModels()) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(25000),
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig: {
              temperature: 0.4,
              responseMimeType: "application/json",
            },
          }),
        }
      );
      if (!res.ok) continue;
      const json = await res.json();
      const rawText = json?.candidates?.[0]?.content?.parts
        ?.filter((p: { thought?: boolean }) => !p.thought)
        ?.map((p: { text?: string }) => p.text || "")
        .join("")
        .trim();
      if (!rawText) continue;

      const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      const parsed = JSON.parse(cleaned);
      if (parsed?.title && Array.isArray(parsed?.sections) && parsed.sections.length > 0) {
        const sections: DocumentSection[] = parsed.sections.map(
          (s: {
            heading?: string;
            body?: string;
            bullets?: string[];
            speakerNotes?: string;
            table?: { headers?: string[]; rows?: string[][] };
          }) => ({
            heading: String(s.heading || "Section"),
            body: s.body ? String(s.body) : undefined,
            bullets: Array.isArray(s.bullets) ? s.bullets.map(String) : [],
            speakerNotes: s.speakerNotes ? String(s.speakerNotes) : undefined,
            table:
              s.table && Array.isArray(s.table.headers) && Array.isArray(s.table.rows)
                ? {
                    headers: s.table.headers.map(String),
                    rows: s.table.rows.map((r) => (Array.isArray(r) ? r.map(String) : [])),
                  }
                : undefined,
          })
        );
        return {
          content: {
            title: String(parsed.title),
            subtitle: parsed.subtitle ? String(parsed.subtitle) : undefined,
            sections,
          },
          provider: `Google Gemini (${model})`,
        };
      }
    } catch {
      // try next model
    }
  }
  return null;
}

async function generateStructuredDocWithOpenAiCompatible(
  prompt: string,
  format: DocumentFormat,
  history: { role: "user" | "assistant"; content: string }[] = []
): Promise<{ content: StructuredDocumentContent; provider: string } | null> {
  const providers = [
    {
      url: "https://api.groq.com/openai/v1/chat/completions",
      key: process.env.GROQ_API_KEY?.trim(),
      model: process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile",
      label: `Groq (${process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile"})`,
    },
    {
      url: "https://openrouter.ai/api/v1/chat/completions",
      key: process.env.OPENROUTER_API_KEY?.trim(),
      model: process.env.OPENROUTER_MODEL?.trim() || "meta-llama/llama-3.3-70b-instruct:free",
      label: `OpenRouter (${process.env.OPENROUTER_MODEL?.trim() || "llama-3.3-70b-instruct:free"})`,
    },
    {
      url: "https://api.openai.com/v1/chat/completions",
      key: process.env.OPENAI_API_KEY?.trim(),
      model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
      label: `OpenAI (${process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini"})`,
    },
  ];

  const recentContext = history
    .slice(-4)
    .map((h) => `${h.role === "user" ? "User" : "Assistant"}: ${h.content.slice(0, 1000)}`)
    .join("\n\n");

  for (const p of providers) {
    if (!p.key) continue;
    try {
      const res = await fetch(p.url, {
        method: "POST",
        signal: AbortSignal.timeout(20000),
        headers: {
          Authorization: `Bearer ${p.key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: p.model,
          temperature: 0.4,
          messages: [
            {
              role: "system",
              content:
                'Return ONLY valid JSON matching {"title":"...","subtitle":"...","sections":[{"heading":"...","body":"...","bullets":["..."],"speakerNotes":"..."}]}.',
            },
            {
              role: "user",
              content: `Create a thorough ${format.toUpperCase()} document for: "${prompt}".${recentContext ? `\n\nContext:\n${recentContext}` : ""}`,
            },
          ],
        }),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const raw = json?.choices?.[0]?.message?.content?.trim();
      if (!raw) continue;
      const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      const parsed = JSON.parse(cleaned);
      if (parsed?.title && Array.isArray(parsed?.sections) && parsed.sections.length > 0) {
        return {
          content: {
            title: String(parsed.title),
            subtitle: parsed.subtitle ? String(parsed.subtitle) : undefined,
            sections: parsed.sections.map(
              (s: { heading?: string; body?: string; bullets?: string[]; speakerNotes?: string }) => ({
                heading: String(s.heading || "Section"),
                body: s.body ? String(s.body) : undefined,
                bullets: Array.isArray(s.bullets) ? s.bullets.map(String) : [],
                speakerNotes: s.speakerNotes ? String(s.speakerNotes) : undefined,
              })
            ),
          },
          provider: p.label,
        };
      }
    } catch {
      // try next provider
    }
  }
  return null;
}

function buildFallbackDocumentContent(
  prompt: string,
  format: DocumentFormat,
  history: { role: "user" | "assistant"; content: string }[] = []
): StructuredDocumentContent {
  const lastAssistant = [...history].reverse().find((h) => h.role === "assistant" && h.content.trim().length > 40);
  const lastUserTopic = [...history].reverse().find((h) => h.role === "user" && h.content.trim().length > 2);
  const refersToHistory = /\b(this|that|above|it|topic|previous|conversation|answer)\b/i.test(prompt);

  if (refersToHistory && lastAssistant) {
    const cleanText = lastAssistant.content.replace(/```mermaid[\s\S]*?```/gi, "").trim();
    const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const fallbackTitle = lastUserTopic
      ? lastUserTopic.content.replace(/[?!.]+$/g, "").slice(0, 70)
      : "Topic Summary";
    const parsed = extractSectionsFromLines(lines, fallbackTitle);
    return {
      ...parsed,
      subtitle: `${format.toUpperCase()} generated from conversation by Orbyntra`,
    };
  }

  const cleanTitle = prompt
    .replace(/^(create|generate|make|build|write|convert|export)\s+(a|an|the)?\s*/i, "")
    .replace(/\b(pdf|ppt|pptx|powerpoint|presentation|slides|word|docx|document|doc)\b/gi, "")
    .replace(/\s+(on|about|for|into|to)\s+/i, " ")
    .trim();
  const title = cleanTitle
    ? cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1, 70)
    : "Orbyntra Document";

  return {
    title,
    subtitle: `${format.toUpperCase()} generated by Orbyntra Document Studio`,
    sections: [
      {
        heading: "Executive Summary",
        body: `This ${format.toUpperCase()} document outlines the key concepts, structure, and actionable insights for ${title}.`,
        bullets: [
          "Clear, structured overview ready for sharing and editing",
          "Supports instant conversion between PDF, PowerPoint (PPTX), and Word (DOCX)",
        ],
      },
      {
        heading: "Core Objectives",
        bullets: [
          `Define the primary goals and scope of ${title}`,
          "Identify key stakeholders, milestones, and deliverables",
          "Establish measurable success criteria",
        ],
      },
      {
        heading: "Key Highlights & Recommendations",
        bullets: [
          "Focus on high-impact priorities first",
          "Maintain clear documentation across teams",
          "Review progress iteratively and refine based on feedback",
        ],
      },
    ],
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid document prompt or file." },
        { status: 400 }
      );
    }

    const {
      prompt,
      format,
      history = [],
      sourceFormat,
      sourceFileName,
      sourceFileDataUrl,
      sourceText,
      title,
      subtitle,
      sections,
    } = parsed.data;

    let structured: StructuredDocumentContent | null = null;
    let mode: "live" | "demo" = "live";
    let provider = "Orbyntra Document Studio";
    let resolvedSourceFormat = sourceFormat ?? "prompt";

    // Case 1: Converting already-structured sections (e.g. from Document Studio)
    if (sections && sections.length > 0) {
      structured = {
        title: title || "Converted Document",
        subtitle,
        sections,
      };
      provider = "Orbyntra Document Converter";
    }
    // Case 2: Converting an uploaded file (.docx, .pptx, .pdf, .txt, .md)
    else if (sourceFileDataUrl) {
      const match = sourceFileDataUrl.match(/^data:([^;,]+);base64,(.+)$/);
      if (!match) {
        return NextResponse.json({ error: "Invalid uploaded file encoding." }, { status: 400 });
      }
      const mimeType = match[1];
      const base64 = match[2];
      const buf = Buffer.from(base64, "base64");
      const name = sourceFileName || "uploaded-file";
      const ext = name.split(".").pop()?.toLowerCase();

      if (ext === "docx" || mimeType.includes("wordprocessingml")) {
        resolvedSourceFormat = "docx";
        structured = await extractSectionsFromDocx(buf, name);
        provider = "Orbyntra DOCX Converter";
      } else if (ext === "pptx" || mimeType.includes("presentationml")) {
        resolvedSourceFormat = "pptx";
        structured = await extractSectionsFromPptx(buf, name);
        provider = "Orbyntra PPTX Converter";
      } else if (ext === "pdf" || mimeType === "application/pdf") {
        resolvedSourceFormat = "pdf";
        const aiPdf = await generateStructuredDocWithGemini(prompt, format, { mimeType, base64 });
        if (aiPdf) {
          structured = aiPdf.content;
          provider = `${aiPdf.provider} (PDF Converter)`;
        } else {
          const rawText = await extractTextFromPdfBasic(buf);
          if (!rawText.trim()) {
            return NextResponse.json(
              {
                error:
                  "Could not extract text from this scanned/compressed PDF without an active Gemini API connection.",
              },
              { status: 422 }
            );
          }
          structured = extractSectionsFromLines(rawText.split(/\r?\n/), name.replace(/\.pdf$/i, ""));
          mode = "demo";
          provider = "Orbyntra Local PDF Extractor";
        }
      } else {
        resolvedSourceFormat = ext === "md" ? "md" : "txt";
        const text = sourceText || buf.toString("utf8");
        structured = extractSectionsFromLines(text.split(/\r?\n/), name.replace(/\.[^.]+$/, ""));
        provider = "Orbyntra Text Converter";
      }
    }
    // Case 3: Plain text passed directly
    else if (sourceText) {
      resolvedSourceFormat = "txt";
      structured = extractSectionsFromLines(sourceText.split(/\r?\n/), title || "Document");
      provider = "Orbyntra Text Converter";
    }
    // Case 4: Prompt-based generation (Gemini -> Groq/OpenRouter/OpenAI -> Local Fallback)
    else {
      const aiDoc =
        (await generateStructuredDocWithGemini(prompt, format, undefined, history)) ||
        (await generateStructuredDocWithOpenAiCompatible(prompt, format, history));
      if (aiDoc) {
        structured = aiDoc.content;
        provider = aiDoc.provider;
      } else {
        structured = buildFallbackDocumentContent(prompt, format, history);
        mode = "demo";
        provider = "Orbyntra Local Document Studio";
      }
    }

    // Generate binary output in requested format
    let outputBuffer: Buffer;
    if (format === "pdf") {
      outputBuffer = await generatePdfBuffer(structured);
    } else if (format === "pptx") {
      outputBuffer = await generatePptxBuffer(structured);
    } else {
      outputBuffer = await generateDocxBuffer(structured);
    }

    const safeSlug = structured.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 36) || "document";
    const fileName = `${safeSlug}.${format}`;
    const savedName = `${uid("doc")}-${fileName}`;
    const fileUrl = await saveMediaFile(savedName, outputBuffer);

    const artifact: DocumentArtifact = {
      kind: "document",
      id: uid("doc"),
      title: structured.title,
      subtitle: structured.subtitle,
      format,
      sourceFormat: resolvedSourceFormat,
      prompt,
      fileName,
      fileUrl,
      sections: structured.sections,
      mode,
      provider,
      createdAt: new Date().toISOString(),
    };

    const actionLabel =
      resolvedSourceFormat !== "prompt"
        ? `Converted from **${resolvedSourceFormat.toUpperCase()}** to **${format.toUpperCase()}**`
        : `Created **${structured.title}** (${format.toUpperCase()})`;

    const outlineSummary = structured.sections
      .slice(0, 6)
      .map((s, idx) => `${idx + 1}. **${s.heading}**${s.body ? ` — ${s.body.slice(0, 110)}${s.body.length > 110 ? "…" : ""}` : ""}`)
      .join("\n");

    return NextResponse.json({
      artifact,
      message: `${actionLabel} using **${provider}**.\n\n### What's Included\n${outlineSummary}\n\nDownload **${fileName}** below or open the **Document Studio** to preview and convert between **PDF**, **PPTX**, and **DOCX**.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate or convert document." },
      { status: 500 }
    );
  }
}
