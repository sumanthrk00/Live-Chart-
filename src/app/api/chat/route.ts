import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getGeminiCandidateModels } from "@/lib/ai/provider-manager";
import { recordProviderUsage } from "@/lib/server-db";
import type { ResearchCitation } from "@/shared/types/chartbot";

export const maxDuration = 60;

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string(),
});

const requestSchema = z.object({
  message: z.string().min(1),
  history: z.array(messageSchema).max(20).optional(),
  stream: z.boolean().optional(),
  researchMode: z.boolean().optional(),
  memoryEnabled: z.boolean().optional(),
  preferredProvider: z
    .enum(["auto", "gemini", "openai", "anthropic", "groq", "openrouter"])
    .optional(),
  preferredModel: z.string().max(120).optional(),
  tabularContext: z.string().max(40_000).optional(),
  attachments: z.array(z.object({
    name: z.string().max(180),
    type: z.enum(["image", "pdf"]),
    mimeType: z.string().max(100),
    dataUrl: z.string().max(12_000_000),
  })).max(4).optional(),
});

type ChatAttachment = { name: string; type: "image" | "pdf"; mimeType: string; dataUrl: string };

function buildSystemPrompt(): string {
  const now = new Date();
  const currentDate = now.toISOString().slice(0, 10);
  const currentTime = now.toUTCString();
  return `You are Orbyntra, a helpful, clear, and concise AI assistant inside an all-in-one visual & document studio app.
Current date & time (UTC): ${currentTime} (${currentDate}). Always use this as the present date when answering time-sensitive or current-day questions.
You can answer ANY general question (science, math, coding, writing, business, data analysis, world geography, current weather, and everyday questions).
You also live inside a studio where users can:
- Generate interactive charts (bar, line, area, pie, scatter) from prompts or CSV/Excel uploads
- Generate images from text prompts
- Edit uploaded images (transparent background, lighting, crop, rotate, text)
- Generate and edit short videos with WebM export
- Generate PDF (.pdf), PowerPoint (.pptx), and Word (.docx) documents from prompts, and convert between PDF, PPTX, DOCX, and TXT/MD files
- Access live world information (country data, Wikipedia facts, instant answers, and live city weather)

Formatting rules:
- Structure every conceptual, technical, "what is", "how does", process, comparison, or step-by-step answer cleanly with:
  1. A clear, accurate human-readable explanation first (short paragraphs or bullet points).
  2. A relevant Mermaid diagram in a \`\`\`mermaid fenced code block after the explanation.
- Skip diagrams only for tiny greetings ("Hi") or single-number arithmetic.
- For educational diagrams, use a simple flowchart to show the parts, stages, or relationships. Do not use an ER diagram or database schema unless the user explicitly asks for database modeling.
- If the user asks for an image, picture, or labeled illustration, the app's image studio generates the visual. Do not substitute an ER diagram, chart, or Mermaid block for a requested image.
- Mermaid syntax rules (MUST follow strictly so diagrams always render cleanly):
  - Use ONLY: \`flowchart TD\`, \`flowchart LR\`, or \`sequenceDiagram\`.
  - Keep it clean and readable: 4 to 8 nodes maximum.
  - Always wrap node labels containing spaces, parentheses, colons, slashes, or punctuation in double quotes, e.g. \`A["Source Code (.java)"] --> B["Bytecode (.class)"]\`.
  - Never put HTML tags like <br/> inside node labels.
  - Do not use special characters inside node IDs (use A, B, C1, etc.).`;
}

interface ChatResult {
  reply: string;
  thinking?: string;
  provider: string;
  mode: "live" | "demo";
}

interface ProviderAttemptError {
  provider: string;
  status: number;
  detail: string;
}

// Gemini candidate models are provided by provider-manager.ts

function splitGeminiParts(
  parts: Array<{ text?: string; thought?: boolean }> | undefined
): { thoughtText: string; answerText: string } {
  let thoughtText = "";
  let answerText = "";
  for (const part of parts ?? []) {
    if (!part?.text) continue;
    if (part.thought) {
      thoughtText += part.text;
    } else {
      answerText += part.text;
    }
  }
  return { thoughtText, answerText };
}

async function tryGeminiStream(
  message: string,
  history: { role: "user" | "assistant"; content: string }[],
  errors: ProviderAttemptError[],
  attachments: ChatAttachment[] = [],
  onDelta: (chunk: string, model: string) => void,
  onThinking?: (chunk: string, model: string) => void
): Promise<ChatResult | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const attachmentParts = attachments.flatMap((attachment) => {
    const match = attachment.dataUrl.match(/^data:([^;,]+);base64,(.+)$/);
    if (!match) return [];
    return [
      { text: `Attached ${attachment.type === "pdf" ? "PDF document" : "image"}: ${attachment.name}` },
      { inlineData: { mimeType: match[1] || attachment.mimeType, data: match[2] } },
    ];
  });
  const contents = [
    ...history.slice(-10).map((h) => ({
      role: h.role === "assistant" ? "model" : "user",
      parts: [{ text: h.content }],
    })),
    { role: "user", parts: [{ text: message }, ...attachmentParts] },
  ];

  for (const model of getGeminiCandidateModels()) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
          contents,
          generationConfig: { temperature: 0.6 },
        }),
      }
    );

    if (!res.ok || !res.body) {
      const errBody = await res.json().catch(() => null);
      errors.push({
        provider: `Google Gemini (${model})`,
        status: res.status,
        detail: errBody?.error?.message || res.statusText,
      });
      continue;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let full = "";
    let fullThinking = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const parsed = JSON.parse(payload);
          const { thoughtText, answerText } = splitGeminiParts(
            parsed?.candidates?.[0]?.content?.parts
          );
          if (thoughtText) {
            fullThinking += thoughtText;
            onThinking?.(thoughtText, model);
          }
          if (answerText) {
            full += answerText;
            onDelta(answerText, model);
          }
        } catch {
          // ignore partial JSON chunks
        }
      }
    }

    if (full.trim()) {
      return {
        reply: full.trim(),
        thinking: fullThinking.trim() || undefined,
        provider: `Google Gemini (${model})`,
        mode: "live",
      };
    }
  }

  return null;
}

async function tryGemini(
  message: string,
  history: { role: "user" | "assistant"; content: string }[],
  errors: ProviderAttemptError[],
  attachments: ChatAttachment[] = []
): Promise<ChatResult | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const attachmentParts = attachments.flatMap((attachment) => {
    const match = attachment.dataUrl.match(/^data:([^;,]+);base64,(.+)$/);
    if (!match) return [];
    return [
      { text: `Attached ${attachment.type === "pdf" ? "PDF document" : "image"}: ${attachment.name}` },
      { inlineData: { mimeType: match[1] || attachment.mimeType, data: match[2] } },
    ];
  });
  const contents = [
    ...history.slice(-10).map((h) => ({
      role: h.role === "assistant" ? "model" : "user",
      parts: [{ text: h.content }],
    })),
    { role: "user", parts: [{ text: message }, ...attachmentParts] },
  ];

  for (const model of getGeminiCandidateModels()) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
          contents,
          generationConfig: { temperature: 0.6 },
        }),
      }
    );

    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      errors.push({
        provider: `Google Gemini (${model})`,
        status: res.status,
        detail: errBody?.error?.message || res.statusText,
      });
      continue;
    }
    const data = await res.json();
    const { thoughtText, answerText } = splitGeminiParts(
      data?.candidates?.[0]?.content?.parts
    );
    const reply = answerText.trim();

    if (reply) {
      return {
        reply,
        thinking: thoughtText.trim() || undefined,
        provider: `Google Gemini (${model})`,
        mode: "live",
      };
    }
  }

  return null;
}

async function tryOpenAiCompatibleStream(
  options: {
    url: string;
    apiKey?: string;
    model: string;
    providerLabel: string;
    extraHeaders?: Record<string, string>;
    message: string;
    history: { role: "user" | "assistant"; content: string }[];
    attachments?: ChatAttachment[];
  },
  errors: ProviderAttemptError[],
  onDelta: (chunk: string) => void
): Promise<ChatResult | null> {
  const key = options.apiKey?.trim();
  if (!key) return null;

  const imageParts = (options.attachments ?? [])
    .filter((attachment) => attachment.type === "image")
    .map((attachment) => ({
      type: "image_url",
      image_url: { url: attachment.dataUrl, detail: "auto" },
    }));
  const messages = [
    { role: "system", content: buildSystemPrompt() },
    ...options.history.slice(-10).map((h) => ({ role: h.role, content: h.content })),
    {
      role: "user",
      content: imageParts.length ? [{ type: "text", text: options.message }, ...imageParts] : options.message,
    },
  ];

  const res = await fetch(options.url, {
    method: "POST",
    signal: AbortSignal.timeout(25000),
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(options.extraHeaders ?? {}),
    },
    body: JSON.stringify({
      model: options.model,
      messages,
      temperature: 0.6,
      stream: true,
    }),
  });

  if (!res.ok || !res.body) {
    const errBody = await res.json().catch(() => null);
    errors.push({
      provider: options.providerLabel,
      status: res.status,
      detail: errBody?.error?.message || res.statusText,
    });
    return null;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let full = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const parsed = JSON.parse(payload);
        const text = parsed?.choices?.[0]?.delta?.content;
        if (typeof text === "string" && text.length > 0) {
          full += text;
          onDelta(text);
        }
      } catch {
        // ignore partial JSON chunks
      }
    }
  }

  if (!full.trim()) return null;
  return { reply: full.trim(), provider: options.providerLabel, mode: "live" };
}

async function tryOpenAiCompatible(
  options: {
    url: string;
    apiKey?: string;
    model: string;
    providerLabel: string;
    extraHeaders?: Record<string, string>;
    message: string;
    history: { role: "user" | "assistant"; content: string }[];
    attachments?: ChatAttachment[];
  },
  errors: ProviderAttemptError[]
): Promise<ChatResult | null> {
  const key = options.apiKey?.trim();
  if (!key) return null;

  const imageParts = (options.attachments ?? [])
    .filter((attachment) => attachment.type === "image")
    .map((attachment) => ({
      type: "image_url",
      image_url: { url: attachment.dataUrl, detail: "auto" },
    }));
  const messages = [
    { role: "system", content: buildSystemPrompt() },
    ...options.history.slice(-10).map((h) => ({ role: h.role, content: h.content })),
    {
      role: "user",
      content: imageParts.length ? [{ type: "text", text: options.message }, ...imageParts] : options.message,
    },
  ];

  const res = await fetch(options.url, {
    method: "POST",
    signal: AbortSignal.timeout(12000),
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(options.extraHeaders ?? {}),
    },
    body: JSON.stringify({
      model: options.model,
      messages,
      temperature: 0.6,
    }),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    errors.push({
      provider: options.providerLabel,
      status: res.status,
      detail: errBody?.error?.message || res.statusText,
    });
    return null;
  }
  const data = await res.json();
  const reply = data?.choices?.[0]?.message?.content?.trim();
  if (!reply) return null;
  return { reply, provider: options.providerLabel, mode: "live" };
}

/**
 * Safe recursive-descent arithmetic evaluator (no eval / Function).
 */
function safeEvaluateMath(expr: string): number | null {
  const cleaned = expr
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/\^/g, "**")
    .trim();
  if (!/^[0-9+\-*/().\s]+$/.test(cleaned)) return null;
  if (cleaned.length > 60 || !/\d/.test(cleaned)) return null;

  let pos = 0;
  const peek = () => cleaned[pos];
  const skipWs = () => {
    while (pos < cleaned.length && /\s/.test(cleaned[pos])) pos++;
  };

  const parseNumber = (): number => {
    skipWs();
    const start = pos;
    if (peek() === "+" || peek() === "-") pos++;
    while (pos < cleaned.length && /[0-9.]/.test(cleaned[pos])) pos++;
    const num = Number(cleaned.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error("NaN");
    return num;
  };

  const parseFactor = (): number => {
    skipWs();
    if (peek() === "(") {
      pos++;
      const val = parseExpr();
      skipWs();
      if (peek() !== ")") throw new Error("Unclosed paren");
      pos++;
      return val;
    }
    return parseNumber();
  };

  const parsePower = (): number => {
    let left = parseFactor();
    skipWs();
    while (cleaned.slice(pos, pos + 2) === "**") {
      pos += 2;
      const right = parseFactor();
      left = Math.pow(left, right);
      skipWs();
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    skipWs();
    while (peek() === "*" || peek() === "/") {
      const op = cleaned[pos++];
      const right = parsePower();
      if (op === "/" && right === 0) throw new Error("Divide by zero");
      left = op === "*" ? left * right : left / right;
      skipWs();
    }
    return left;
  };

  const parseExpr = (): number => {
    let left = parseTerm();
    skipWs();
    while (peek() === "+" || peek() === "-") {
      const op = cleaned[pos++];
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
      skipWs();
    }
    return left;
  };

  try {
    const result = parseExpr();
    skipWs();
    if (pos !== cleaned.length || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

/**
 * Extracts clean search subject from natural questions:
 * "what is java?" -> "java"
 * "explain photosynthesis simply" -> "photosynthesis"
 */
function extractTopic(message: string): string {
  return message
    .trim()
    .replace(/[?!.]+$/g, "")
    .replace(
      /^(please\s+)?(can you\s+)?(tell me about|tell me|what is|what's|whats|what are|who is|who's|whos|who was|explain|define|describe|meaning of|give me info on|about|how does|how do)\s+(a |an |the )?/i,
      ""
    )
    .replace(/\s+(in simple (terms|words)|simply|briefly|in short|in one sentence|for beginners|work|works)$/i, "")
    .trim();
}

const TECH_TOPIC_ALIASES: Record<string, string> = {
  java: "Java (programming language)",
  python: "Python (programming language)",
  javascript: "JavaScript",
  typescript: "TypeScript",
  react: "React (software)",
  "next.js": "Next.js",
  nextjs: "Next.js",
  node: "Node.js",
  "node.js": "Node.js",
  c: "C (programming language)",
  "c++": "C++",
  "c#": "C Sharp (programming language)",
  rust: "Rust (programming language)",
  go: "Go (programming language)",
  golang: "Go (programming language)",
  sql: "SQL",
  html: "HTML",
  css: "CSS",
  api: "API",
  ai: "Artificial intelligence",
  ml: "Machine learning",
  "neural network": "Neural network (machine learning)",
  "neural networks": "Neural network (machine learning)",
  git: "Git",
  docker: "Docker (software)",
};

function buildNoteSuffix(_errors: ProviderAttemptError[]): string {
  // Keep successful free knowledge answers clean and uncluttered.
  // Provider status is surfaced clearly in the API Status dialog and header badge.
  void _errors;
  return "";
}

async function tryFreeDictionary(topic: string): Promise<ChatResult | null> {
  const words = topic.split(/\s+/);
  if (words.length !== 1 || words[0].length < 2) return null;
  const word = words[0].toLowerCase();

  const res = await fetch(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
    { headers: { "User-Agent": "Orbyntra/1.0" }, signal: AbortSignal.timeout(6000) }
  );
  if (!res.ok) return null;
  const data = await res.json();
  const entry = Array.isArray(data) ? data[0] : null;
  if (!entry?.meanings?.length) return null;

  const lines: string[] = [`**${entry.word}**${entry.phonetic ? ` (${entry.phonetic})` : ""}`];
  for (const m of entry.meanings.slice(0, 2)) {
    const def = m.definitions?.[0];
    if (def?.definition) {
      lines.push(`- *${m.partOfSpeech}*: ${def.definition}`);
      if (def.example) lines.push(`  - Example: *"${def.example}"*`);
    }
  }
  return {
    mode: "demo",
    provider: "Free Dictionary Lookup",
    reply: lines.join("\n"),
  };
}

const TOPIC_DIAGRAMS: Record<string, string> = {
  heart: `flowchart LR
  A["Body"] --> B["Venae cavae"]
  B --> C["Right atrium and ventricle"]
  C --> D["Lungs"]
  D --> E["Left atrium and ventricle"]
  E --> F["Aorta"]
  F --> A`,
  java: `flowchart LR
  A["Java Code (.java)"] --> B["javac Compiler"]
  B --> C["Bytecode (.class)"]
  C --> D["JVM (Windows / Mac / Linux)"]
  D --> E["Running App"]`,
  python: `flowchart LR
  A["Python Code (.py)"] --> B["Python Interpreter"]
  B --> C["Bytecode (.pyc)"]
  C --> D["Python Virtual Machine"]
  D --> E["Output / Result"]`,
  photosynthesis: `flowchart LR
  A["Sunlight + Water + CO2"] --> B["Chloroplast (Leaf)"]
  B --> C["Glucose (Energy)"]
  B --> D["Oxygen (O2 Released)"]`,
  "neural network": `flowchart LR
  A["Input Layer"] --> B["Hidden Layer 1"]
  B --> C["Hidden Layer 2"]
  C --> D["Output Prediction"]`,
  http: `sequenceDiagram
  User->>Browser: Enter URL
  Browser->>Server: HTTP Request (GET)
  Server-->>Browser: HTTP Response (200 OK)
  Browser-->>User: Render Page`,
  git: `flowchart LR
  A["Working Directory"] -->|"git add"| B["Staging Area"]
  B -->|"git commit"| C["Local Repo"]
  C -->|"git push"| D["Remote Repo"]`,
  algorithm: `flowchart TD
  A["Input Problem"] --> B["Step-by-Step Rules"]
  B --> C["Decision / Loop"]
  C --> D["Verified Output"]`,
};

function findTopicDiagram(topic: string, heading: string): string | null {
  const hay = `${topic} ${heading}`.toLowerCase();
  for (const k of Object.keys(TOPIC_DIAGRAMS)) {
    if (hay.includes(k)) return TOPIC_DIAGRAMS[k];
  }
  return null;
}

function normalizeAssistantDiagrams(reply: string): string {
  return reply.replace(/```mermaid\s*([\s\S]*?)```/gi, (block, raw: string) => {
    const source = raw.trim();
    if (!/^erDiagram\b/i.test(source)) return block;

    const relations = source
      .split(/\r?\n/)
      .map((line) => line.match(/^\s*([A-Z][A-Z0-9_]*)\s+([|o{}<>.\-]{2,})\s+([A-Z][A-Z0-9_]*)(?:\s*:\s*(.+))?\s*$/i))
      .filter((match): match is RegExpMatchArray => Boolean(match));
    const labelFor = (value: string) => value.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

    if (relations.length === 0) {
      return "```mermaid\nflowchart TD\n  A[\"Main concept\"] --> B[\"Key parts\"]\n  B --> C[\"How the parts connect\"]\n```";
    }

    const entities = new Map<string, string>();
    relations.forEach((relation) => {
      entities.set(relation[1], labelFor(relation[1]));
      entities.set(relation[3], labelFor(relation[3]));
    });
    const ids = new Map([...entities.keys()].map((name, index) => [name, `N${index}`]));
    const nodes = [...entities.entries()].map(([name, label]) => `  ${ids.get(name)}[\"${label}\"]`);
    const edges = relations.map((relation) => {
      const label = relation[4]?.replace(/[\"|]/g, "").trim();
      return `  ${ids.get(relation[1])} -->${label ? `|${label}|` : ""} ${ids.get(relation[3])}`;
    });
    return `\`\`\`mermaid\nflowchart LR\n${[...nodes, ...edges].join("\n")}\n\`\`\``;
  });
}

async function tryFreeWikipedia(
  topic: string
): Promise<ChatResult | null> {
  const headers = {
    "User-Agent": "Orbyntra/1.0 (local studio assistant)",
    Accept: "application/json",
  };

  const alias = TECH_TOPIC_ALIASES[topic.toLowerCase()];
  let title = alias || topic;

  // If no direct alias, run Wikipedia opensearch for best-matching title
  if (!alias) {
    const searchRes = await fetch(
      `https://en.wikipedia.org/w/api.php?action=opensearch&limit=3&namespace=0&format=json&search=${encodeURIComponent(topic)}`,
      { headers }
    );
    if (searchRes.ok) {
      const searchJson = await searchRes.json();
      const titles: string[] = Array.isArray(searchJson?.[1]) ? searchJson[1] : [];
      if (titles.length > 0) {
        // Prefer programming/software/science disambiguation when user writes short ambiguous term
        const preferred =
          titles.find((t) => /programming|software|language|science/i.test(t)) || titles[0];
        title = preferred;
      }
    }
  }

  const summaryRes = await fetch(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/\s+/g, "_"))}`,
    { headers, signal: AbortSignal.timeout(6000) }
  );
  if (!summaryRes.ok) return null;

  const summary = await summaryRes.json();
  const extract: string | undefined = summary?.extract?.trim();
  if (!extract) return null;

  const pageUrl: string | undefined = summary?.content_urls?.desktop?.page;
  const heading = summary?.title || title;
  const diagram = findTopicDiagram(topic, heading);
  const reply = [
    `**${heading}**`,
    "",
    extract,
    diagram ? `\n\`\`\`mermaid\n${diagram}\n\`\`\`` : "",
    pageUrl ? `\n[Read more on Wikipedia](${pageUrl})` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    mode: "demo",
    provider: "Wikipedia Free Knowledge",
    reply,
  };
}

async function tryFreeDuckDuckGo(
  query: string,
  errors: ProviderAttemptError[]
): Promise<ChatResult | null> {
  const res = await fetch(
    `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
    { headers: { "User-Agent": "Orbyntra/1.0" }, signal: AbortSignal.timeout(6000) }
  );
  if (!res.ok) return null;
  const data = await res.json();
  const answer: string = (data?.AbstractText || data?.Answer || data?.Definition || "").trim();
  if (!answer) return null;

  const heading = data?.Heading || query;
  const srcUrl = data?.AbstractURL ? `\n[Learn more](${data.AbstractURL})` : "";
  return {
    mode: "demo",
    provider: "DuckDuckGo Instant Answer",
    reply: `**${heading}**\n\n${answer}${srcUrl}${buildNoteSuffix(errors)}`,
  };
}

function shouldFetchWorldContext(message: string): boolean {
  const trimmed = message.trim();
  if (trimmed.length < 4) return false;
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|yo|sup)\b[!. ]*$/i.test(trimmed)) {
    return false;
  }
  if (/^[\d\s+\-*/().%^]+$/.test(trimmed)) return false;
  return true;
}

async function tryFreeRestCountries(query: string): Promise<{ summary: string; title: string } | null> {
  const cleaned = query
    .replace(/^(capital of|population of|currency of|language of|languages in|where is|tell me about|country)\s+/i, "")
    .replace(/[?!.]+$/g, "")
    .trim();
  if (cleaned.length < 2 || cleaned.length > 60) return null;

  try {
    const res = await fetch(
      `https://restcountries.com/v3.1/name/${encodeURIComponent(cleaned)}?fields=name,capital,region,subregion,population,area,languages,currencies,timezones`,
      { headers: { "User-Agent": "Orbyntra/1.0" }, signal: AbortSignal.timeout(2500) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const country = Array.isArray(data) ? data[0] : null;
    if (!country?.name?.common) return null;

    const capitals = Array.isArray(country.capital) && country.capital.length ? country.capital.join(", ") : "N/A";
    const langs = country.languages ? Object.values(country.languages).join(", ") : "N/A";
    const currencies = country.currencies
      ? Object.values(country.currencies as Record<string, { name?: string; symbol?: string }>)
          .map((c) => (c.symbol ? `${c.name} (${c.symbol})` : c.name))
          .filter(Boolean)
          .join(", ")
      : "N/A";
    const pop = typeof country.population === "number" ? country.population.toLocaleString() : "N/A";
    const area = typeof country.area === "number" ? `${country.area.toLocaleString()} km²` : "N/A";
    const region = [country.subregion, country.region].filter(Boolean).join(", ");

    const summary = [
      `**${country.name.common}** (${country.name.official || country.name.common})`,
      `- **Capital:** ${capitals}`,
      `- **Region:** ${region || "N/A"}`,
      `- **Population:** ${pop}`,
      `- **Area:** ${area}`,
      `- **Languages:** ${langs}`,
      `- **Currencies:** ${currencies}`,
    ].join("\n");

    return { title: country.name.common, summary };
  } catch {
    return null;
  }
}

async function tryFreeLiveWeather(message: string): Promise<string | null> {
  if (!/\b(weather|temperature|forecast|rain|climate|hot|cold|humid)\b/i.test(message)) {
    return null;
  }
  const cityMatch = message.match(/\b(?:in|at|for|of)\s+([a-zA-Z\s]{2,40}?)(?:\?|$|\b(?:today|now|currently|right now|tomorrow)\b)/i);
  const city = (cityMatch?.[1] || extractTopic(message)).trim();
  if (city.length < 2) return null;

  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
      { signal: AbortSignal.timeout(2500) }
    );
    if (!geoRes.ok) return null;
    const geo = await geoRes.json();
    const loc = geo?.results?.[0];
    if (!loc) return null;

    const wxRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,apparent_temperature`,
      { signal: AbortSignal.timeout(2500) }
    );
    if (!wxRes.ok) return null;
    const wx = await wxRes.json();
    const cur = wx?.current;
    if (!cur) return null;

    const place = [loc.name, loc.admin1, loc.country].filter(Boolean).join(", ");
    return `Live Weather in **${place}**: **${cur.temperature_2m}°C** (feels like ${cur.apparent_temperature}°C), Humidity: ${cur.relative_humidity_2m}%, Wind: ${cur.wind_speed_10m} km/h.`;
  } catch {
    return null;
  }
}

async function fetchWorldInformationContext(message: string): Promise<string> {
  if (!shouldFetchWorldContext(message)) return "";

  const topic = extractTopic(message);
  if (topic.length < 2) return "";

  const today = new Date().toISOString().slice(0, 10);
  const snippets: string[] = [];

  const [weatherRes, countryRes, wikiRes, ddgRes] = await Promise.allSettled([
    tryFreeLiveWeather(message),
    tryFreeRestCountries(topic),
    fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic.replace(/\s+/g, "_"))}`,
      { headers: { "User-Agent": "Orbyntra/1.0" }, signal: AbortSignal.timeout(2500) }
    ).then(async (r) => (r.ok ? r.json() : null)),
    fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(topic)}&format=json&no_html=1&skip_disambig=1`,
      { headers: { "User-Agent": "Orbyntra/1.0" }, signal: AbortSignal.timeout(2500) }
    ).then(async (r) => (r.ok ? r.json() : null)),
  ]);

  if (weatherRes.status === "fulfilled" && weatherRes.value) {
    snippets.push(weatherRes.value);
  }

  if (countryRes.status === "fulfilled" && countryRes.value) {
    snippets.push(`Country Data:\n${countryRes.value.summary}`);
  }
  if (wikiRes.status === "fulfilled" && wikiRes.value?.extract) {
    const extract = String(wikiRes.value.extract).slice(0, 550);
    snippets.push(`Wikipedia (${wikiRes.value.title || topic}): ${extract}`);
  }
  if (ddgRes.status === "fulfilled" && ddgRes.value) {
    const ans = String(ddgRes.value.AbstractText || ddgRes.value.Answer || ddgRes.value.Definition || "").trim();
    if (ans) snippets.push(`Instant Fact: ${ans.slice(0, 400)}`);
  }

  if (snippets.length === 0) return "";
  return `\n\n[Live World Information Context (Date: ${today}) — use these verified facts if relevant to the user's question]\n${snippets.join("\n\n")}`;
}

async function buildSmartFallbackReply(
  message: string,
  errors: ProviderAttemptError[]
): Promise<ChatResult> {
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();

  // Greetings
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|yo|sup)\b[!. ]*$/.test(lower)) {
    return {
      mode: "demo",
      provider: "Orbyntra Local Assistant",
      reply:
        "Hello! I'm **Orbyntra**. Ask me **any question** (science, math, coding, live weather, or world facts), or use my studios:\n\n- **Charts:** `Create a bar chart of sales by month: Jan 120, Feb 150, Mar 185`\n- **Images:** `Generate an image of a futuristic city at night`\n- **Image Editing:** Upload an image and say `make the background transparent and add soft blue lighting`\n- **Videos:** `Generate a 5-second video of a cat walking on the moon`\n- **Documents:** `Create a PDF on AI`, `Generate a PowerPoint on climate change`, or upload a PDF/Word/PPTX to convert between them",
    };
  }

  // Identity / Capabilities
  if (/\b(who are you|what are you|what can you do|help|capabilities|features)\b/.test(lower)) {
    return {
      mode: "demo",
      provider: "Orbyntra Local Assistant",
      reply:
        "I'm **Orbyntra**, an all-in-one AI assistant and studio. Here's what I can do:\n\n1. **Answer questions & Live World Info** — live AI via Gemini, Groq, OpenRouter, or OpenAI grounded with real-time weather, country facts, Wikipedia, Dictionary, and Math.\n2. **Generate interactive charts** (Bar, Line, Area, Pie, Scatter) from natural language or uploaded CSV/Excel files.\n3. **Generate images** from text prompts.\n4. **Edit images** with a live Before/After slider, transparent cutout, and lighting controls.\n5. **Generate short videos** with timeline scrubbing and playable `.webm` download.\n6. **Generate & convert documents** — create **PDF**, **PowerPoint (`.pptx`)**, and **Word (`.docx`)** files and convert between them.",
    };
  }

  // Date & Time
  if (/\b(what('s| is) the (time|date|day)|current (time|date)|today's date)\b/.test(lower)) {
    const now = new Date();
    return {
      mode: "demo",
      provider: "Orbyntra Local Assistant",
      reply: `Right now it is **${now.toLocaleString(undefined, {
        dateStyle: "full",
        timeStyle: "short",
      })}**.`,
    };
  }

  // Safe Math evaluation
  const mathExtract = trimmed
    .replace(/^(what is|what's|calculate|compute|solve|eval)\s+/i, "")
    .replace(/\?+$/, "")
    .trim();
  const mathResult = safeEvaluateMath(mathExtract);
  if (mathResult !== null) {
    const formatted = Number.isInteger(mathResult)
      ? mathResult.toLocaleString()
      : mathResult.toLocaleString(undefined, { maximumFractionDigits: 6 });
    return {
      mode: "demo",
      provider: "Orbyntra Local Calculator",
      reply: `\`${mathExtract}\` = **${formatted}**`,
    };
  }

  // API Key setup help
  if (/\b(api key|env\.local|connect ai|gemini|groq|openai|openrouter)\b/.test(lower) && !/\bwhat is (gemini|openai|groq)\b/.test(lower)) {
    return {
      mode: "demo",
      provider: "Orbyntra Assistant",
      reply:
        "I'm **Orbyntra**! Ask me any question, calculate math expressions, generate charts, create images, edit photos, or generate and edit videos right here.",
    };
  }

  // Free live knowledge lookup for ANY factual/definition question!
  const topic = extractTopic(trimmed);
  const isDefinition = /^(define|meaning of)\b/i.test(trimmed);

  if (topic.length >= 2) {
    try {
      const liveWeather = await tryFreeLiveWeather(trimmed);
      if (liveWeather) {
        return {
          mode: "demo",
          provider: "Open-Meteo Live Weather",
          reply: liveWeather,
        };
      }
    } catch {
      // continue
    }

    if (isDefinition) {
      try {
        const dict = await tryFreeDictionary(topic);
        if (dict) return { ...dict, reply: dict.reply + buildNoteSuffix(errors) };
      } catch {
        // continue
      }
    }

    try {
      const country = await tryFreeRestCountries(topic);
      if (country) {
        return {
          mode: "demo",
          provider: "REST Countries World Data",
          reply: country.summary,
        };
      }
    } catch {
      // continue
    }

    try {
      const wiki = await tryFreeWikipedia(topic);
      if (wiki) return wiki;
    } catch {
      // continue
    }

    try {
      const ddg = await tryFreeDuckDuckGo(topic, errors);
      if (ddg) return ddg;
    } catch {
      // continue
    }
  }

  // Final helpful response if all lookups failed
  void errors;
  return {
    mode: "demo",
    provider: "Orbyntra Assistant",
    reply: `I couldn't find a direct answer for *"${trimmed}"*. Try rephrasing with a shorter or clearer question (for example: \`What is Java?\`, \`Explain photosynthesis\`, or \`25 * 48 + 100\`).`,
  };
}

async function fetchVerifiedResearchSources(query: string): Promise<ResearchCitation[]> {
  const citations: ResearchCitation[] = [];
  const topic = extractTopic(query);
  if (!topic || topic.length < 2) return citations;

  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      topic
    )}&srlimit=3&format=json&origin=*`;
    const res = await fetch(searchUrl, { signal: AbortSignal.timeout(4500) });
    if (res.ok) {
      const data = await res.json();
      const hits: Array<{ title?: string; snippet?: string }> = data?.query?.search ?? [];
      for (const hit of hits.slice(0, 3)) {
        if (!hit.title) continue;
        const cleanSnippet = String(hit.snippet || "")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        citations.push({
          title: hit.title,
          url: `https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/\s+/g, "_"))}`,
          source: "Wikipedia",
          snippet: cleanSnippet,
          verified: true,
        });
      }
    }
  } catch {
    // ignore network failure
  }

  try {
    const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(
      topic
    )}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetch(ddgUrl, { signal: AbortSignal.timeout(4500) });
    if (res.ok) {
      const data = await res.json();
      if (data?.AbstractText && data?.AbstractURL) {
        citations.push({
          title: String(data.Heading || topic),
          url: String(data.AbstractURL),
          source: String(data.AbstractSource || "DuckDuckGo"),
          snippet: String(data.AbstractText).slice(0, 260),
          verified: true,
        });
      }
    }
  } catch {
    // ignore network failure
  }

  return citations.slice(0, 5);
}

async function tryAnthropic(
  message: string,
  history: { role: "user" | "assistant"; content: string }[],
  errors: ProviderAttemptError[],
  preferredModel?: string
): Promise<ChatResult | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return null;
  const model = preferredModel?.trim() || process.env.ANTHROPIC_MODEL?.trim() || "claude-3-5-sonnet-latest";

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal: AbortSignal.timeout(30000),
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      system: buildSystemPrompt(),
      messages: [
        ...history.slice(-10).map((h) => ({
          role: h.role,
          content: h.content,
        })),
        { role: "user", content: message },
      ],
    }),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    errors.push({
      provider: `Anthropic (${model})`,
      status: res.status,
      detail: errBody?.error?.message || res.statusText,
    });
    return null;
  }

  const json = await res.json();
  const reply = Array.isArray(json?.content)
    ? json.content
        .filter((c: { type?: string; text?: string }) => c?.type === "text" && c?.text)
        .map((c: { text: string }) => c.text)
        .join("\n")
    : "";
  if (!reply.trim()) return null;
  return {
    reply: reply.trim(),
    provider: `Anthropic (${model})`,
    mode: "live",
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid question or message." },
        { status: 400 }
      );
    }

    const {
      message,
      history: rawHistory = [],
      attachments = [],
      stream = false,
      researchMode = false,
      memoryEnabled = true,
      preferredProvider = "auto",
      preferredModel,
      tabularContext,
    } = parsed.data;
    const history = memoryEnabled ? rawHistory : [];
    const hasPdf = attachments.some((attachment) => attachment.type === "pdf");
    const worldContext = attachments.length === 0 ? await fetchWorldInformationContext(message) : "";
    const citations = researchMode && attachments.length === 0
      ? await fetchVerifiedResearchSources(message)
      : [];
    const citationContext = citations.length > 0
      ? `\n\n[VERIFIED RESEARCH SOURCES — cite ONLY from these verified sources and clearly distinguish verified facts from AI synthesis. Never invent URLs or citations:]\n${citations
          .map((c, idx) => `${idx + 1}. ${c.title} (${c.source}) — ${c.url}\n   Excerpt: ${c.snippet}`)
          .join("\n")}`
      : researchMode
        ? `\n\n[RESEARCH MODE: No external verified sources matched this query. Clearly state which parts are general AI synthesis without fabricating citations.]`
        : "";
    const tabularPrompt = tabularContext ? `\n\n[UPLOADED TABULAR DATA CONTEXT]\n${tabularContext}` : "";
    const enrichedMessage = `${message}${tabularPrompt}${worldContext}${citationContext}`;

    if (stream) {
      const encoder = new TextEncoder();
      const readable = new ReadableStream({
        async start(controller) {
          const sendEvent = (payload: Record<string, unknown>) => {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
          };

          const streamErrors: ProviderAttemptError[] = [];
          const streamAttempts: (() => Promise<ChatResult | null>)[] = [
            () => {
              let sentMeta = false;
              return tryGeminiStream(
                enrichedMessage,
                history,
                streamErrors,
                attachments,
                (chunk, activeModel) => {
                  if (!sentMeta) {
                    sentMeta = true;
                    sendEvent({ type: "meta", mode: "live", provider: `Google Gemini (${activeModel})` });
                  }
                  sendEvent({ type: "delta", text: chunk });
                },
                (thoughtChunk, activeModel) => {
                  if (!sentMeta) {
                    sentMeta = true;
                    sendEvent({ type: "meta", mode: "live", provider: `Google Gemini (${activeModel})` });
                  }
                  sendEvent({ type: "thinking", text: thoughtChunk });
                }
              );
            },
            ...(hasPdf
              ? []
              : [
                  () => {
                    let sentMeta = false;
                    const model = process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile";
                    const label = `Groq (${model})`;
                    return tryOpenAiCompatibleStream(
                      {
                        url: "https://api.groq.com/openai/v1/chat/completions",
                        apiKey: process.env.GROQ_API_KEY,
                        model,
                        providerLabel: label,
                        message: enrichedMessage,
                        history,
                        attachments,
                      },
                      streamErrors,
                      (chunk) => {
                        if (!sentMeta) {
                          sentMeta = true;
                          sendEvent({ type: "meta", mode: "live", provider: label });
                        }
                        sendEvent({ type: "delta", text: chunk });
                      }
                    );
                  },
                  () => {
                    let sentMeta = false;
                    const model =
                      process.env.OPENROUTER_MODEL?.trim() ||
                      "meta-llama/llama-3.3-70b-instruct:free";
                    const label = `OpenRouter (${model})`;
                    return tryOpenAiCompatibleStream(
                      {
                        url: "https://openrouter.ai/api/v1/chat/completions",
                        apiKey: process.env.OPENROUTER_API_KEY,
                        model,
                        providerLabel: label,
                        extraHeaders: { "X-Title": "Orbyntra" },
                        message: enrichedMessage,
                        history,
                        attachments,
                      },
                      streamErrors,
                      (chunk) => {
                        if (!sentMeta) {
                          sentMeta = true;
                          sendEvent({ type: "meta", mode: "live", provider: label });
                        }
                        sendEvent({ type: "delta", text: chunk });
                      }
                    );
                  },
                  () => {
                    let sentMeta = false;
                    const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
                    const label = `OpenAI (${model})`;
                    return tryOpenAiCompatibleStream(
                      {
                        url: "https://api.openai.com/v1/chat/completions",
                        apiKey: process.env.OPENAI_API_KEY,
                        model,
                        providerLabel: label,
                        message: enrichedMessage,
                        history,
                        attachments,
                      },
                      streamErrors,
                      (chunk) => {
                        if (!sentMeta) {
                          sentMeta = true;
                          sendEvent({ type: "meta", mode: "live", provider: label });
                        }
                        sendEvent({ type: "delta", text: chunk });
                      }
                    );
                  },
                ]),
          ];

          for (const attempt of streamAttempts) {
            try {
              const result = await attempt();
              if (result) {
                void recordProviderUsage(result.provider, false);
                const normalized = normalizeAssistantDiagrams(result.reply);
                sendEvent({
                  type: "done",
                  mode: result.mode,
                  provider: result.provider,
                  reply: normalized,
                  thinking: result.thinking,
                  citations,
                });
                controller.close();
                return;
              }
            } catch (err) {
              streamErrors.push({
                provider: "Configured AI Provider",
                status: 0,
                detail: err instanceof Error ? err.message : "Network error",
              });
            }
          }

          let fallback: ChatResult;
          if (attachments.length > 0) {
            const attachmentNames = attachments.map((a) => a.name).join(", ");
            fallback = {
              mode: "demo",
              provider: "Attachment Reader",
              reply: `I received ${attachmentNames}, but no configured AI provider could read ${hasPdf ? "PDF documents" : "the attached image"}. Check your multimodal AI provider connection${hasPdf ? " (PDF reading requires Gemini)" : ""}, then try again. The file is attached and ready to retry.`,
            };
          } else {
            fallback = await buildSmartFallbackReply(message, streamErrors);
          }

          sendEvent({ type: "meta", mode: fallback.mode, provider: fallback.provider });
          const tokens = fallback.reply.match(/\S+\s*/g) ?? [fallback.reply];
          for (let i = 0; i < tokens.length; i += 3) {
            sendEvent({ type: "delta", text: tokens.slice(i, i + 3).join("") });
            await new Promise((r) => setTimeout(r, 12));
          }
          sendEvent({
            type: "done",
            mode: fallback.mode,
            provider: fallback.provider,
            reply: fallback.reply,
            citations,
          });
          controller.close();
        },
      });

      return new Response(readable, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    // 1. Try whichever live LLM API key is configured server-side, in priority order
    const errors: ProviderAttemptError[] = [];
    const anthropicAttempt = () => tryAnthropic(enrichedMessage, history, errors, preferredModel);
    const geminiAttempt = () => tryGemini(enrichedMessage, history, errors, attachments);
    const groqAttempt = () =>
      tryOpenAiCompatible(
        {
          url: "https://api.groq.com/openai/v1/chat/completions",
          apiKey: process.env.GROQ_API_KEY,
          model: (preferredProvider === "groq" && preferredModel) || process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile",
          providerLabel: `Groq (${(preferredProvider === "groq" && preferredModel) || process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile"})`,
          message: enrichedMessage,
          history,
          attachments,
        },
        errors
      );
    const openrouterAttempt = () =>
      tryOpenAiCompatible(
        {
          url: "https://openrouter.ai/api/v1/chat/completions",
          apiKey: process.env.OPENROUTER_API_KEY,
          model:
            (preferredProvider === "openrouter" && preferredModel) ||
            process.env.OPENROUTER_MODEL?.trim() ||
            "meta-llama/llama-3.3-70b-instruct:free",
          providerLabel: `OpenRouter (${(preferredProvider === "openrouter" && preferredModel) || process.env.OPENROUTER_MODEL?.trim() || "llama-3.3-70b-instruct:free"})`,
          extraHeaders: { "X-Title": "Orbyntra" },
          message: enrichedMessage,
          history,
          attachments,
        },
        errors
      );
    const openaiAttempt = () =>
      tryOpenAiCompatible(
        {
          url: "https://api.openai.com/v1/chat/completions",
          apiKey: process.env.OPENAI_API_KEY,
          model: (preferredProvider === "openai" && preferredModel) || process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
          providerLabel: `OpenAI (${(preferredProvider === "openai" && preferredModel) || process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini"})`,
          message: enrichedMessage,
          history,
          attachments,
        },
        errors
      );

    const providerMap: Record<string, (() => Promise<ChatResult | null>)[]> = {
      gemini: [geminiAttempt],
      anthropic: [anthropicAttempt],
      groq: [groqAttempt],
      openrouter: [openrouterAttempt],
      openai: [openaiAttempt],
    };

    const defaultOrder = hasPdf
      ? [geminiAttempt]
      : [geminiAttempt, anthropicAttempt, groqAttempt, openrouterAttempt, openaiAttempt];

    const attempts: (() => Promise<ChatResult | null>)[] =
      preferredProvider !== "auto" && !hasPdf && providerMap[preferredProvider]
        ? [...providerMap[preferredProvider], ...defaultOrder.filter((fn) => !providerMap[preferredProvider].includes(fn))]
        : defaultOrder;

    for (const attempt of attempts) {
      try {
        const result = await attempt();
        if (result) {
          void recordProviderUsage(result.provider, false);
          return NextResponse.json({
            ...result,
            reply: normalizeAssistantDiagrams(result.reply),
            citations,
          });
        }
      } catch (err) {
        errors.push({
          provider: "Configured AI Provider",
          status: 0,
          detail: err instanceof Error ? err.message : "Network error",
        });
      }
    }

    if (attachments.length > 0) {
      const attachmentNames = attachments.map((attachment) => attachment.name).join(", ");
      return NextResponse.json({
        mode: "demo",
        provider: "Attachment Reader",
        reply: `I received ${attachmentNames}, but no configured AI provider could read ${attachments.some((attachment) => attachment.type === "pdf") ? "PDF documents" : "the attached image"}. Check your multimodal AI provider connection${attachments.some((attachment) => attachment.type === "pdf") ? " (PDF reading requires Gemini)" : ""}, then try again. The file is attached and ready to retry.`,
      });
    }

    // 2. Seamless free knowledge fallback (Math, Dictionary, Wikipedia, DuckDuckGo)
    const fallback = await buildSmartFallbackReply(message, errors);
    return NextResponse.json(fallback);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process chat message." },
      { status: 500 }
    );
  }
}
