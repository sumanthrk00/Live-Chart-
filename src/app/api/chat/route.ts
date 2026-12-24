import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string(),
});

const requestSchema = z.object({
  message: z.string().min(1),
  history: z.array(messageSchema).max(20).optional(),
});

const SYSTEM_PROMPT = `You are ChartBot, a helpful, clear, and concise AI assistant inside an all-in-one studio app.
You can answer ANY general question (science, math, coding, writing, business, data analysis, everyday questions).
You also live inside a studio where users can:
- Generate interactive charts (bar, line, area, pie, scatter) from prompts or CSV/Excel uploads
- Generate images from text prompts
- Edit uploaded images (transparent background, soft blue lighting, filters)
- Generate short 5-second videos from prompts or images

Formatting rules:
- Be accurate, direct, and well-structured.
- Use short paragraphs, bullet points, or fenced code blocks when helpful.
- If the user asks something that could also be visualized, you can briefly mention they can ask you to "create a chart" or "generate an image".`;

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

async function tryGemini(
  message: string,
  history: { role: "user" | "assistant"; content: string }[],
  errors: ProviderAttemptError[]
): Promise<ChatResult | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const model = process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.5-flash-lite";
  const contents = [
    ...history.slice(-10).map((h) => ({
      role: h.role === "assistant" ? "model" : "user",
      parts: [{ text: h.content }],
    })),
    { role: "user", parts: [{ text: message }] },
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

async function tryOpenAiCompatible(
  options: {
    url: string;
    apiKey?: string;
    model: string;
    providerLabel: string;
    extraHeaders?: Record<string, string>;
    message: string;
    history: { role: "user" | "assistant"; content: string }[];
  },
  errors: ProviderAttemptError[]
): Promise<ChatResult | null> {
  const key = options.apiKey?.trim();
  if (!key) return null;

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...options.history.slice(-10).map((h) => ({ role: h.role, content: h.content })),
    { role: "user", content: options.message },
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
    { headers: { "User-Agent": "ChartBot/1.0" }, signal: AbortSignal.timeout(6000) }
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

async function tryFreeWikipedia(
  topic: string
): Promise<ChatResult | null> {
  const headers = {
    "User-Agent": "ChartBot/1.0 (local studio assistant)",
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
  const reply = [
    `**${heading}**`,
    "",
    extract,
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
    { headers: { "User-Agent": "ChartBot/1.0" }, signal: AbortSignal.timeout(6000) }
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
      provider: "ChartBot Local Assistant",
      reply:
        "Hello! I'm **ChartBot**. Ask me **any question** (like `What is Java?`, `Explain photosynthesis`, or `25 * 48 + 100`), or try my studios:\n\n- **Charts:** `Create a bar chart of sales by month: Jan 120, Feb 150, Mar 185`\n- **Images:** `Generate an image of a futuristic city at night`\n- **Image Editing:** Upload an image and say `make the background transparent and add soft blue lighting`\n- **Videos:** `Generate a 5-second video of a cat walking on the moon`",
    };
  }

  // Identity / Capabilities
  if (/\b(who are you|what are you|what can you do|help|capabilities|features)\b/.test(lower)) {
    return {
      mode: "demo",
      provider: "ChartBot Local Assistant",
      reply:
        "I'm **ChartBot**, an AI assistant and media studio. Here's what I can do:\n\n1. **Answer questions** — live AI via Gemini, Groq, OpenRouter, or OpenAI, plus free Wikipedia/Dictionary/Math lookup whenever no active LLM credits are available.\n2. **Generate interactive charts** (Bar, Line, Area, Pie, Scatter) from natural language or uploaded CSV/Excel files.\n3. **Generate images** from text prompts.\n4. **Edit images** with a live Before/After slider, transparent cutout, and lighting controls.\n5. **Generate short videos** with timeline scrubbing and playable `.webm` download.",
    };
  }

  // Date & Time
  if (/\b(what('s| is) the (time|date|day)|current (time|date)|today's date)\b/.test(lower)) {
    const now = new Date();
    return {
      mode: "demo",
      provider: "ChartBot Local Assistant",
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
      provider: "ChartBot Local Calculator",
      reply: `\`${mathExtract}\` = **${formatted}**`,
    };
  }

  // API Key setup help
  if (/\b(api key|env\.local|connect ai|gemini|groq|openai|openrouter)\b/.test(lower) && !/\bwhat is (gemini|openai|groq)\b/.test(lower)) {
    return {
      mode: "demo",
      provider: "ChartBot Local Assistant",
      reply:
        "To connect a live LLM to ChartBot:\n\n1. Open `.env.local` in your project root.\n2. Add **any one** valid key:\n   - `GEMINI_API_KEY` (free tier at https://aistudio.google.com/apikey)\n   - `GROQ_API_KEY` (free tier at https://console.groq.com/keys)\n   - `OPENROUTER_API_KEY` (free models at https://openrouter.ai/keys)\n   - `OPENAI_API_KEY` (requires active credits)\n3. Restart `npm run dev`.\n\nEven without paid credits, ChartBot now answers factual questions via **Free Wikipedia / Dictionary / DuckDuckGo** lookup.",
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

  // Final helpful response if all live APIs & free knowledge lookups failed
  const errDetail =
    errors.length > 0
      ? `\n\nProvider status:\n${errors.map((e) => `- **${e.provider}** (HTTP ${e.status}): ${e.detail}`).join("\n")}`
      : "";

  return {
    mode: "demo",
    provider: "ChartBot Local Assistant",
    reply: `I couldn't find a direct encyclopedia entry for *"${trimmed}"*.${errDetail}\n\nTry rephrasing with a shorter topic (e.g. \`What is Java?\`, \`Explain photosynthesis\`), or add a free **\`GEMINI_API_KEY\`** (https://aistudio.google.com/apikey) or **\`GROQ_API_KEY\`** (https://console.groq.com/keys) in \`.env.local\` and restart \`npm run dev\` for full AI answers to any question.`,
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

    const { message, history = [] } = parsed.data;

    // 1. Try whichever live LLM API key is configured server-side, in priority order
    const errors: ProviderAttemptError[] = [];
    const attempts: (() => Promise<ChatResult | null>)[] = [
      () => tryGemini(message, history, errors),
      () =>
        tryOpenAiCompatible(
          {
            url: "https://api.groq.com/openai/v1/chat/completions",
            apiKey: process.env.GROQ_API_KEY,
            model: process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile",
            providerLabel: `Groq (${process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile"})`,
            message,
            history,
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
            extraHeaders: { "X-Title": "ChartBot" },
            message,
            history,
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
          },
          errors
        ),
    ];

    for (const attempt of attempts) {
      try {
        const result = await attempt();
        if (result) return NextResponse.json(result);
      } catch (err) {
        errors.push({
          provider: "Configured AI Provider",
          status: 0,
          detail: err instanceof Error ? err.message : "Network error",
        });
      }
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
