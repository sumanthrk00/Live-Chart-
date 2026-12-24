import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string(),
});

const requestSchema = z.object({
  message: z.string().min(1),
  history: z.array(messageSchema).max(20).optional(),
  stream: z.boolean().optional(),
  attachments: z.array(z.object({
    name: z.string().max(180),
    type: z.enum(["image", "pdf"]),
    mimeType: z.string().max(100),
    dataUrl: z.string().max(12_000_000),
  })).max(4).optional(),
});

type ChatAttachment = { name: string; type: "image" | "pdf"; mimeType: string; dataUrl: string };

const SYSTEM_PROMPT = `You are Orbyntra, a helpful, clear, and concise AI assistant inside an all-in-one visual studio app.
You can answer ANY general question (science, math, coding, writing, business, data analysis, everyday questions).
You also live inside a studio where users can:
- Generate interactive charts (bar, line, area, pie, scatter) from prompts or CSV/Excel uploads
- Generate images from text prompts
- Edit uploaded images (transparent background, lighting, crop, rotate, text)
- Generate and edit short videos with WebM export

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

interface ChatResult {
  reply: string;
  provider: string;
  mode: "live" | "demo";
}

interface ProviderAttemptError {
  provider: string;
  status: number;
  detail: string;
}

async function tryGeminiStream(
  message: string,
  history: { role: "user" | "assistant"; content: string }[],
  errors: ProviderAttemptError[],
  attachments: ChatAttachment[] = [],
  onDelta: (chunk: string) => void
): Promise<ChatResult | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const model = process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.5-flash-lite";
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

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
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
        const text = parsed?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p.text || "")
          .join("");
        if (text) {
          full += text;
          onDelta(text);
        }
      } catch {
        // ignore partial JSON chunks
      }
    }
  }

  if (!full.trim()) return null;
  return { reply: full.trim(), provider: `Google Gemini (${model})`, mode: "live" };
}

async function tryGemini(
  message: string,
  history: { role: "user" | "assistant"; content: string }[],
  errors: ProviderAttemptError[],
  attachments: ChatAttachment[] = []
): Promise<ChatResult | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const model = process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.5-flash-lite";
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

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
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
    return null;
  }
  const data = await res.json();
  const reply = data?.candidates?.[0]?.content?.parts
    ?.map((p: { text?: string }) => p.text || "")
    .join("")
    .trim();

  if (!reply) return null;
  return { reply, provider: `Google Gemini (${model})`, mode: "live" };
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
    { role: "system", content: SYSTEM_PROMPT },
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
    { role: "system", content: SYSTEM_PROMPT },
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
        "Hello! I'm **Orbyntra**. Ask me **any question** (like `What is Java?`, `Explain photosynthesis`, or `25 * 48 + 100`), or try my studios:\n\n- **Charts:** `Create a bar chart of sales by month: Jan 120, Feb 150, Mar 185`\n- **Images:** `Generate an image of a futuristic city at night`\n- **Image Editing:** Upload an image and say `make the background transparent and add soft blue lighting`\n- **Videos:** `Generate a 5-second video of a cat walking on the moon`",
    };
  }

  // Identity / Capabilities
  if (/\b(who are you|what are you|what can you do|help|capabilities|features)\b/.test(lower)) {
    return {
      mode: "demo",
      provider: "Orbyntra Local Assistant",
      reply:
        "I'm **Orbyntra**, an AI assistant and media studio. Here's what I can do:\n\n1. **Answer questions** — live AI via Gemini, Groq, OpenRouter, or OpenAI, plus free Wikipedia/Dictionary/Math lookup whenever no active LLM credits are available.\n2. **Generate interactive charts** (Bar, Line, Area, Pie, Scatter) from natural language or uploaded CSV/Excel files.\n3. **Generate images** from text prompts.\n4. **Edit images** with a live Before/After slider, transparent cutout, and lighting controls.\n5. **Generate short videos** with timeline scrubbing and playable `.webm` download.",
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
    if (isDefinition) {
      try {
        const dict = await tryFreeDictionary(topic);
        if (dict) return { ...dict, reply: dict.reply + buildNoteSuffix(errors) };
      } catch {
        // continue
      }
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

    const { message, history = [], attachments = [], stream = false } = parsed.data;
    const hasPdf = attachments.some((attachment) => attachment.type === "pdf");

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
              const model = process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.5-flash-lite";
              return tryGeminiStream(message, history, streamErrors, attachments, (chunk) => {
                if (!sentMeta) {
                  sentMeta = true;
                  sendEvent({ type: "meta", mode: "live", provider: `Google Gemini (${model})` });
                }
                sendEvent({ type: "delta", text: chunk });
              });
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
                        message,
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
                        message,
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
                        message,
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
                const normalized = normalizeAssistantDiagrams(result.reply);
                sendEvent({
                  type: "done",
                  mode: result.mode,
                  provider: result.provider,
                  reply: normalized,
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
    const attempts: (() => Promise<ChatResult | null>)[] = [
      () => tryGemini(message, history, errors, attachments),
      ...(hasPdf ? [] : [
      () =>
        tryOpenAiCompatible(
          {
            url: "https://api.groq.com/openai/v1/chat/completions",
            apiKey: process.env.GROQ_API_KEY,
            model: process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile",
            providerLabel: `Groq (${process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile"})`,
            message,
            history,
            attachments,
          },
          errors
        ),
      () =>
        tryOpenAiCompatible(
          {
            url: "https://openrouter.ai/api/v1/chat/completions",
            apiKey: process.env.OPENROUTER_API_KEY,
            model:
              process.env.OPENROUTER_MODEL?.trim() || "meta-llama/llama-3.3-70b-instruct:free",
            providerLabel: `OpenRouter (${process.env.OPENROUTER_MODEL?.trim() || "llama-3.3-70b-instruct:free"})`,
            extraHeaders: { "X-Title": "Orbyntra" },
            message,
            history,
            attachments,
          },
          errors
        ),
      () =>
        tryOpenAiCompatible(
          {
            url: "https://api.openai.com/v1/chat/completions",
            apiKey: process.env.OPENAI_API_KEY,
            model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
            providerLabel: `OpenAI (${process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini"})`,
            message,
            history,
            attachments,
          },
          errors
        ),
      ]),
    ];

    for (const attempt of attempts) {
      try {
        const result = await attempt();
        if (result) {
          return NextResponse.json({
            ...result,
            reply: normalizeAssistantDiagrams(result.reply),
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
