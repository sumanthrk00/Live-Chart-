import type { ChartArtifact, ChartDatum, ChartSeries, ChartType } from "@/shared/types/chartbot";
import { uid } from "@/lib/utils";

export const CHART_PALETTE = [
  "#6366f1", // indigo
  "#06b6d4", // cyan
  "#10b981", // emerald
  "#f59e0b", // amber
  "#ec4899", // pink
  "#8b5cf6", // violet
  "#f97316", // orange
  "#14b8a6", // teal
];

export function detectChartType(prompt: string): ChartType {
  const text = prompt.toLowerCase();
  if (/\b(bubble)\b/.test(text)) {
    return "bubble";
  }
  if (/\b(radar|spider|web chart)\b/.test(text)) {
    return "radar";
  }
  if (/\b(heatmap|heat map|matrix)\b/.test(text)) {
    return "heatmap";
  }
  if (/\b(mixed|combo|combination|bar and line|line and bar)\b/.test(text)) {
    return "mixed";
  }
  if (/\b(donut|doughnut)\b/.test(text)) {
    return "doughnut";
  }
  if (/\b(pie|share|percentage|breakdown|proportion)\b/.test(text)) {
    return "pie";
  }
  if (/\b(scatter|correlation|xy|x-y|vs\b|versus|points?)\b/.test(text)) {
    return "scatter";
  }
  if (/\b(area|filled line|cumulative|stacked area)\b/.test(text)) {
    return "area";
  }
  if (/\b(line|trend|over time|trajectory|growth curve|stock|temperature)\b/.test(text)) {
    return "line";
  }
  return "bar";
}

export function recommendChartType(rows: ChartDatum[], columns: string[]): {
  recommended: ChartType;
  reason: string;
} {
  if (!rows.length || !columns.length) {
    return { recommended: "bar", reason: "Bar charts work well for comparing categories." };
  }
  const numericCols = columns.filter((c) => typeof rows[0]?.[c] === "number");
  const textCols = columns.filter((c) => typeof rows[0]?.[c] !== "number");
  if (numericCols.length >= 3 && rows.length <= 12) {
    return {
      recommended: "radar",
      reason: `Detected ${numericCols.length} numeric metrics across ${rows.length} items — Radar or Mixed chart highlights multi-metric comparison.`,
    };
  }
  if (numericCols.length >= 2 && textCols.length === 0) {
    return {
      recommended: "scatter",
      reason: "All columns are numeric — Scatter or Bubble plot best reveals correlation.",
    };
  }
  const firstText = String(rows[0]?.[textCols[0] ?? ""] ?? "");
  if (/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|q[1-4]|20\d{2}|\d{4}-\d{2})/i.test(firstText)) {
    return {
      recommended: "line",
      reason: "Detected time-series labels — Line or Area chart shows progression over time.",
    };
  }
  if (rows.length <= 6 && numericCols.length === 1) {
    return {
      recommended: "pie",
      reason: `Detected ${rows.length} categories with 1 metric — Pie or Doughnut shows share clearly.`,
    };
  }
  return {
    recommended: "bar",
    reason: `Detected ${rows.length} rows and ${numericCols.length} numeric series — Bar chart gives clear comparison.`,
  };
}

function cleanNumber(raw: string): number | null {
  const cleaned = raw.replace(/[$,%\s,]/g, "");
  if (cleaned === "" || cleaned === "-" || cleaned === ".") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function inferTitle(prompt: string, chartType: ChartType): string {
  // Take text before colon if data follows colon
  let head = prompt.split(":")[0].trim();
  head = head
    .replace(/^(create|make|generate|draw|show|plot|build|visualize|give me)\s+(a|an|me)?\s*/i, "")
    .replace(/\b(bar|line|pie|donut|area|scatter)\s+(chart|graph|plot|diagram)\s*(of|for|showing|with)?\s*/i, "")
    .replace(/\b(chart|graph|plot)\s*(of|for|showing|with)?\s*/i, "")
    .trim();

  if (!head || head.length < 3) {
    const labelMap: Record<ChartType, string> = {
      bar: "Comparative Bar Chart",
      line: "Trend Line Chart",
      area: "Area Performance Chart",
      pie: "Category Breakdown",
      doughnut: "Category Doughnut Breakdown",
      scatter: "Correlation Scatter Plot",
      bubble: "Multi-Dimension Bubble Chart",
      radar: "Multi-Metric Radar Chart",
      heatmap: "Data Intensity Heatmap",
      mixed: "Combined Bar & Line Chart",
    };
    return labelMap[chartType];
  }

  // Capitalize first letter
  return head.charAt(0).toUpperCase() + head.slice(1).slice(0, 60);
}

/**
 * Parses inline natural-language pairs like:
 * - "Sales by month: Jan 120, Feb 150, Mar 180"
 * - "Chrome: 64, Safari: 19, Firefox: 10, Edge: 7"
 * - "(10, 20), (15, 35), (22, 40)"
 */
function parseInlineData(
  prompt: string,
  chartType: ChartType
): { data: ChartDatum[]; xKey: string; yKey?: string; series: ChartSeries[] } | null {
  // Scatter coordinate pairs: (10, 20), (15, 30)
  if (chartType === "scatter") {
    const pairRegex = /\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/g;
    const pts: ChartDatum[] = [];
    let m: RegExpExecArray | null;
    while ((m = pairRegex.exec(prompt)) !== null) {
      pts.push({ x: Number(m[1]), y: Number(m[2]), label: `P${pts.length + 1}` });
    }
    if (pts.length >= 2) {
      return {
        data: pts,
        xKey: "x",
        yKey: "y",
        series: [{ key: "y", label: "Value", color: CHART_PALETTE[0] }],
      };
    }
  }

  // Focus on substring after colon if present, otherwise full prompt
  const candidateSection = prompt.includes(":")
    ? prompt.slice(prompt.indexOf(":") + 1).trim()
    : prompt;

  // Match "Label 123", "Label: 123", "Label = $1,200", "Label 45%"
  const chunks = candidateSection
    .split(/[,;\n|]+/)
    .map((c) => c.replace(/\.\.\.|…/g, "").trim())
    .filter(Boolean);

  const parsed: ChartDatum[] = [];
  for (const chunk of chunks) {
    // Allow e.g. "Q1 2026 140", "Jan 120", "iPhone Pro: $999", "Chrome 64%"
    const match = chunk.match(/^([A-Za-z0-9 &/'()._-]{1,30}?)\s*[:=\s]\s*(-?\$?\d[\d,]*(?:\.\d+)?%?)$/);
    if (match) {
      const label = match[1].replace(/^(and|or)\s+/i, "").trim();
      const val = cleanNumber(match[2]);
      if (label && val !== null && !/^(a|an|the|by|of|in|for|to|with)$/i.test(label)) {
        parsed.push({ name: label, value: val });
      }
    }
  }

  if (parsed.length >= 2) {
    // Extract metric label from prompt if possible (e.g., "sales by month")
    const metricMatch = prompt.match(/(?:of|for)\s+([a-zA-Z]+)(?:\s+by|\s*:|\s*$)/i);
    const metricLabel = metricMatch
      ? metricMatch[1].charAt(0).toUpperCase() + metricMatch[1].slice(1)
      : "Value";

    return {
      data: parsed,
      xKey: "name",
      series: [{ key: "value", label: metricLabel, color: CHART_PALETTE[0] }],
    };
  }

  return null;
}

export function buildChartFromTabular(
  rows: ChartDatum[],
  columns: string[],
  prompt: string,
  sourceName: string
): ChartArtifact {
  const chartType = detectChartType(prompt);
  const safeRows = rows.slice(0, 100).map((row) => {
    const normalized: ChartDatum = {};
    for (const col of columns) {
      const val = row[col];
      if (typeof val === "number" && Number.isFinite(val)) {
        normalized[col] = val;
      } else if (typeof val === "string") {
        const maybeNum = cleanNumber(val);
        normalized[col] = maybeNum !== null && /^[\s$€£+-]*\d[\d,]*(\.\d+)?%?$/.test(val.trim())
          ? maybeNum
          : val;
      } else {
        normalized[col] = String(val ?? "");
      }
    }
    return normalized;
  });

  // Classify columns into numeric vs categorical
  const numericCols = columns.filter((col) => {
    const numCount = safeRows.filter((r) => typeof r[col] === "number").length;
    return numCount >= Math.max(1, Math.floor(safeRows.length * 0.6));
  });
  const textCols = columns.filter((col) => !numericCols.includes(col));

  const xKey =
    chartType === "scatter"
      ? numericCols[0] ?? columns[0]
      : textCols[0] ?? columns[0];

  const valueCols =
    chartType === "scatter"
      ? numericCols.slice(1, 2).length > 0
        ? numericCols.slice(1, 2)
        : numericCols.slice(0, 1)
      : numericCols.filter((c) => c !== xKey).slice(0, 5);

  const fallbackCols = valueCols.length > 0 ? valueCols : [columns[1] ?? columns[0]];

  const series: ChartSeries[] = fallbackCols.map((key, idx) => ({
    key,
    label: key,
    color: CHART_PALETTE[idx % CHART_PALETTE.length],
  }));

  const title =
    prompt.trim().length > 4 && !/^upload/i.test(prompt.trim())
      ? inferTitle(prompt, chartType)
      : `${sourceName.replace(/\.(csv|xlsx|xls)$/i, "")} Overview`;

  const insights = computeInsights(safeRows, xKey, series);

  return {
    kind: "chart",
    id: uid("chart"),
    title,
    subtitle: `${safeRows.length} rows · ${series.length} metric${series.length > 1 ? "s" : ""}`,
    chartType,
    xKey,
    yKey: chartType === "scatter" ? series[0]?.key : undefined,
    series,
    data: safeRows,
    insights,
    sourceLabel: `Uploaded file: ${sourceName}`,
    mode: "demo",
    provider: "Local CSV/Excel Analyzer",
    createdAt: new Date().toISOString(),
  };
}

export function buildLocalChartArtifact(
  prompt: string,
  options?: {
    rows?: ChartDatum[];
    columns?: string[];
    sourceName?: string;
  }
): ChartArtifact {
  if (options?.rows && options.rows.length > 0 && options.columns && options.columns.length > 0) {
    return buildChartFromTabular(
      options.rows,
      options.columns,
      prompt,
      options.sourceName ?? "uploaded-data.csv"
    );
  }

  const chartType = detectChartType(prompt);
  const inline = parseInlineData(prompt, chartType);

  if (inline) {
    // Notice if user wrote "..." indicating more months they'd like to preview? Keep exact parsed data!
    const title = inferTitle(prompt, chartType);
    return {
      kind: "chart",
      id: uid("chart"),
      title,
      subtitle: `${inline.data.length} data points extracted from prompt`,
      chartType,
      xKey: inline.xKey,
      yKey: inline.yKey,
      series: inline.series,
      data: inline.data,
      insights: computeInsights(inline.data, inline.xKey, inline.series),
      sourceLabel: "Parsed from prompt",
      mode: "demo",
      provider: "Orbyntra Local Parser",
      createdAt: new Date().toISOString(),
    };
  }

  // Contextual sample dataset when prompt doesn't include explicit numbers
  const lower = prompt.toLowerCase();
  if (chartType === "pie") {
    const data: ChartDatum[] = [
      { name: "Direct", value: 42 },
      { name: "Organic Search", value: 28 },
      { name: "Social Media", value: 18 },
      { name: "Referrals", value: 12 },
    ];
    const series = [{ key: "value", label: "Share (%)", color: CHART_PALETTE[0] }];
    return {
      kind: "chart",
      id: uid("chart"),
      title: inferTitle(prompt, chartType),
      subtitle: "Sample distribution — edit values anytime in Data view",
      chartType,
      xKey: "name",
      series,
      data,
      insights: computeInsights(data, "name", series),
      sourceLabel: "Sample dataset",
      mode: "demo",
      provider: "Orbyntra Local Parser",
      createdAt: new Date().toISOString(),
    };
  }

  if (chartType === "scatter") {
    const data: ChartDatum[] = [
      { x: 12, y: 24, label: "A" },
      { x: 18, y: 31, label: "B" },
      { x: 25, y: 45, label: "C" },
      { x: 32, y: 50, label: "D" },
      { x: 40, y: 66, label: "E" },
      { x: 48, y: 71, label: "F" },
      { x: 55, y: 84, label: "G" },
      { x: 63, y: 89, label: "H" },
    ];
    const series = [{ key: "y", label: "Output Score", color: CHART_PALETTE[1] }];
    return {
      kind: "chart",
      id: uid("chart"),
      title: inferTitle(prompt, chartType),
      subtitle: "Positive correlation sample — edit points in Data view",
      chartType,
      xKey: "x",
      yKey: "y",
      series,
      data,
      insights: "Strong upward trend across all 8 sampled observations.",
      sourceLabel: "Sample dataset",
      mode: "demo",
      provider: "Orbyntra Local Parser",
      createdAt: new Date().toISOString(),
    };
  }

  const isRevenue = /\b(revenue|sales|profit|income|earnings)\b/.test(lower);
  const data: ChartDatum[] = [
    { name: "Jan", sales: 120, target: 110 },
    { name: "Feb", sales: 150, target: 130 },
    { name: "Mar", sales: 185, target: 160 },
    { name: "Apr", sales: 165, target: 170 },
    { name: "May", sales: 210, target: 190 },
    { name: "Jun", sales: 245, target: 215 },
  ];
  const series: ChartSeries[] = [
    { key: "sales", label: isRevenue ? "Sales" : "Actual", color: CHART_PALETTE[0] },
    { key: "target", label: "Target", color: CHART_PALETTE[1] },
  ];

  return {
    kind: "chart",
    id: uid("chart"),
    title: inferTitle(prompt, chartType),
    subtitle: "Sample 6-month dataset — click Data to customize values",
    chartType,
    xKey: "name",
    series,
    data,
    insights: computeInsights(data, "name", series),
    sourceLabel: "Sample dataset",
    mode: "demo",
    provider: "Orbyntra Local Parser",
    createdAt: new Date().toISOString(),
  };
}

export function computeInsights(
  data: ChartDatum[],
  xKey: string,
  series: ChartSeries[]
): string {
  if (!data.length || !series.length) return "";
  const primary = series[0];
  const values = data
    .map((d) => ({ label: String(d[xKey] ?? ""), num: Number(d[primary.key]) }))
    .filter((v) => Number.isFinite(v.num));

  if (!values.length) return "";
  const total = values.reduce((acc, v) => acc + v.num, 0);
  const avg = total / values.length;
  const max = values.reduce((a, b) => (b.num > a.num ? b : a), values[0]);
  const min = values.reduce((a, b) => (b.num < a.num ? b : a), values[0]);

  return `${primary.label} peaks at ${max.label} (${max.num.toLocaleString()}) and dips at ${min.label} (${min.num.toLocaleString()}), averaging ${avg.toLocaleString(undefined, { maximumFractionDigits: 1 })} across ${values.length} points (total ${total.toLocaleString()}).`;
}
