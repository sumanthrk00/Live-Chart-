import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildLocalChartArtifact, CHART_PALETTE, computeInsights } from "@/features/chart/utils/chart-parser";
import { uid } from "@/lib/utils";
import type { ChartArtifact, ChartDatum, ChartSeries, ChartType } from "@/shared/types/chartbot";

export const maxDuration = 60;

const requestSchema = z.object({
  prompt: z.string().min(1),
  rows: z.array(z.record(z.union([z.string(), z.number()]))).optional(),
  columns: z.array(z.string()).optional(),
  sourceName: z.string().optional(),
});

async function tryGeminiChart(
  prompt: string,
  rows?: ChartDatum[],
  columns?: string[]
): Promise<ChartArtifact | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const model = process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.5-flash-lite";
  const sampleData = rows ? JSON.stringify(rows.slice(0, 25)) : "None";
  const colsText = columns ? columns.join(", ") : "None";

  const systemPrompt = `You are Orbyntra, an expert data visualization generator.
Return STRICT JSON only (no markdown fences) matching this shape:
{
  "title": "Concise chart title",
  "subtitle": "Short subtitle",
  "chartType": "bar" | "line" | "area" | "pie" | "doughnut" | "scatter",
  "xKey": "key name for X axis or category",
  "yKey": "optional key name for scatter Y axis",
  "series": [{ "key": "numericColumn", "label": "Friendly Label", "color": "#6366f1" }],
  "data": [{ "name": "Jan", "value": 120 }],
  "insights": "1 concise sentence summarizing the key pattern"
}
Rules:
- Use the exact values provided by the user prompt or uploaded dataset.
- If the prompt includes "..." with partial data, keep the provided values and clearly note it in subtitle (or add plausible illustrative continuation only if appropriate).
- Limit data to at most 40 points.
- Every series key must exist as a number in every data item.`;

  const userText = `User request: ${prompt}\nUploaded columns: ${colsText}\nUploaded rows sample: ${sampleData}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: `${systemPrompt}\n\n${userText}` }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
    }
  );

  if (!res.ok) return null;
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return null;

  const cleaned = text.replace(/```json\s*/gi, "").replace(/```/g, "").trim();
  const parsed = JSON.parse(cleaned);
  if (!Array.isArray(parsed.data) || parsed.data.length === 0 || !Array.isArray(parsed.series)) {
    return null;
  }

  const allowedTypes: ChartType[] = [
    "bar",
    "line",
    "area",
    "pie",
    "doughnut",
    "scatter",
    "bubble",
    "radar",
    "heatmap",
    "mixed",
  ];
  const chartType: ChartType = allowedTypes.includes(parsed.chartType) ? parsed.chartType : "bar";
  const series: ChartSeries[] = parsed.series.map((s: ChartSeries, idx: number) => ({
    key: String(s.key),
    label: String(s.label || s.key),
    color: s.color || CHART_PALETTE[idx % CHART_PALETTE.length],
  }));

  return {
    kind: "chart",
    id: uid("chart"),
    title: String(parsed.title || "Generated Chart"),
    subtitle: parsed.subtitle ? String(parsed.subtitle) : undefined,
    chartType,
    xKey: String(parsed.xKey || Object.keys(parsed.data[0])[0]),
    yKey: parsed.yKey ? String(parsed.yKey) : undefined,
    series,
    data: parsed.data,
    insights: parsed.insights
      ? String(parsed.insights)
      : computeInsights(parsed.data, String(parsed.xKey || "name"), series),
    sourceLabel: rows?.length ? "Uploaded dataset + Gemini" : "Generated with Gemini",
    mode: "live",
    provider: `Google Gemini (${model})`,
    createdAt: new Date().toISOString(),
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid chart prompt." },
        { status: 400 }
      );
    }

    const { prompt, rows, columns, sourceName } = parsed.data;

    try {
      const liveArtifact = await tryGeminiChart(prompt, rows, columns);
      if (liveArtifact) {
        return NextResponse.json({
          artifact: liveArtifact,
          message: `Created "${liveArtifact.title}" (${liveArtifact.chartType} chart) using ${liveArtifact.provider}.`,
        });
      }
    } catch {
      // Fall through cleanly to local parser
    }

    const artifact = buildLocalChartArtifact(prompt, { rows, columns, sourceName });
    const message =
      rows && rows.length > 0
        ? `Analyzed ${sourceName || "your spreadsheet"} (${rows.length} rows) and generated an interactive ${artifact.chartType} chart.`
        : `Generated an interactive ${artifact.chartType} chart: "${artifact.title}". You can switch chart types, edit data values, or export PNG/SVG in the preview studio.`;

    return NextResponse.json({ artifact, message });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate chart." },
      { status: 500 }
    );
  }
}
