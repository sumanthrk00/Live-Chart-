"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  ScatterChart,
  Scatter,
  ZAxis,
  ComposedChart,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Brush,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { useTheme } from "next-themes";
import {
  BarChart3,
  LineChart as LineIcon,
  AreaChart as AreaIcon,
  PieChart as PieIcon,
  ScatterChart as ScatterIcon,
  Download,
  FileCode2,
  FileSpreadsheet,
  Table2,
  Copy,
  Check,
  Sparkles,
  Plus,
  Trash2,
  Grid3x3,
  Tag,
  Palette,
  Presentation,
  FileDown,
  ZoomIn,
  Search,
  CircleDot,
  Hexagon,
  Flame,
  Layers,
} from "lucide-react";
import type { ChartArtifact, ChartType } from "@/shared/types/chartbot";
import { CHART_PALETTE, computeInsights } from "@/features/chart/utils/chart-parser";
import { exportChartAsCsv, exportChartAsPdf, exportChartAsPng, exportChartAsSvg } from "@/features/chart/utils/chart-export";
import { Button } from "@/shared/components/ui/button";
import { Badge } from "@/shared/components/ui/badge";
import { cn } from "@/lib/utils";

interface ChartStudioProps {
  artifact: ChartArtifact;
  onUpdate: (updated: ChartArtifact) => void;
  onExportAsDocument?: () => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

const CHART_TYPES: { id: ChartType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "bar", label: "Bar", icon: BarChart3 },
  { id: "line", label: "Line", icon: LineIcon },
  { id: "area", label: "Area", icon: AreaIcon },
  { id: "pie", label: "Pie", icon: PieIcon },
  { id: "doughnut", label: "Doughnut", icon: PieIcon },
  { id: "scatter", label: "Scatter", icon: ScatterIcon },
  { id: "bubble", label: "Bubble", icon: CircleDot },
  { id: "radar", label: "Radar", icon: Hexagon },
  { id: "heatmap", label: "Heatmap", icon: Flame },
  { id: "mixed", label: "Mixed", icon: Layers },
];

const COLOR_THEMES: { id: string; label: string; colors: string[] }[] = [
  { id: "default", label: "Indigo", colors: CHART_PALETTE },
  { id: "emerald", label: "Emerald", colors: ["#10b981", "#14b8a6", "#06b6d4", "#84cc16", "#22c55e"] },
  { id: "sunset", label: "Sunset", colors: ["#f43f5e", "#f97316", "#f59e0b", "#ec4899", "#fb7185"] },
  { id: "ocean", label: "Ocean", colors: ["#0ea5e9", "#2563eb", "#6366f1", "#06b6d4", "#38bdf8"] },
];

export function ChartStudio({ artifact, onUpdate, onExportAsDocument, onNotify }: ChartStudioProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const [showData, setShowData] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showLegend, setShowLegend] = useState(true);
  const [showBrush, setShowBrush] = useState(false);
  const [filterText, setFilterText] = useState("");
  const [chartHeight, setChartHeight] = useState(artifact.heightPx ?? 360);
  const [paletteId, setPaletteId] = useState("default");
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);

  const displayData = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return artifact.data;
    return artifact.data.filter((row) =>
      Object.values(row).some((v) => String(v).toLowerCase().includes(q))
    );
  }, [artifact.data, filterText]);

  const activePalette = useMemo(
    () => COLOR_THEMES.find((t) => t.id === paletteId)?.colors ?? CHART_PALETTE,
    [paletteId]
  );

  const applyColorTheme = (themeId: string) => {
    setPaletteId(themeId);
    const colors = COLOR_THEMES.find((t) => t.id === themeId)?.colors ?? CHART_PALETTE;
    onUpdate({
      ...artifact,
      series: artifact.series.map((s, idx) => ({
        ...s,
        color: colors[idx % colors.length],
      })),
    });
  };

  const axisColor = isDark ? "#94a3b8" : "#64748b";
  const gridColor = isDark ? "rgba(148,163,184,0.14)" : "rgba(100,116,139,0.18)";
  const tooltipStyle = useMemo(
    () => ({
      backgroundColor: isDark ? "#0f172a" : "#ffffff",
      border: `1px solid ${isDark ? "#1e293b" : "#e2e8f0"}`,
      borderRadius: "10px",
      color: isDark ? "#f8fafc" : "#0f172a",
      boxShadow: "0 10px 25px -5px rgba(0,0,0,0.2)",
      fontSize: "12px",
    }),
    [isDark]
  );

  const handleTypeChange = (chartType: ChartType) => {
    onUpdate({
      ...artifact,
      chartType,
      yKey: chartType === "scatter" ? artifact.series[0]?.key : undefined,
    });
  };

  const handleExportPng = async () => {
    if (!chartContainerRef.current) return;
    setExporting("png");
    try {
      await exportChartAsPng(chartContainerRef.current, artifact.title, isDark);
      onNotify("Chart exported as high-res PNG.", "success");
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "PNG export failed.", "error");
    } finally {
      setExporting(null);
    }
  };

  const handleExportSvg = () => {
    if (!chartContainerRef.current) return;
    try {
      exportChartAsSvg(chartContainerRef.current, artifact.title);
      onNotify("Chart exported as vector SVG.", "success");
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "SVG export failed.", "error");
    }
  };

  const handleExportPdf = async () => {
    if (!chartContainerRef.current) return;
    setExporting("pdf");
    try {
      await exportChartAsPdf(chartContainerRef.current, artifact.title, isDark);
      onNotify("Chart exported as PDF.", "success");
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "PDF export failed.", "error");
    } finally {
      setExporting(null);
    }
  };

  const handleExportCsv = () => {
    exportChartAsCsv(artifact);
    onNotify("Data exported as CSV.", "success");
  };

  const handleCopyJson = async () => {
    await navigator.clipboard.writeText(JSON.stringify(artifact.data, null, 2));
    setCopied(true);
    onNotify("Chart JSON copied to clipboard.", "success");
    setTimeout(() => setCopied(false), 1800);
  };

  const updateCell = (rowIndex: number, key: string, rawVal: string) => {
    const isSeriesCol = artifact.series.some((s) => s.key === key);
    const nextData = artifact.data.map((row, idx) => {
      if (idx !== rowIndex) return row;
      const num = Number(rawVal);
      return {
        ...row,
        [key]: isSeriesCol && Number.isFinite(num) && rawVal.trim() !== "" ? num : rawVal,
      };
    });
    onUpdate({
      ...artifact,
      data: nextData,
      insights: computeInsights(nextData, artifact.xKey, artifact.series),
    });
  };

  const addRow = () => {
    const newRow: Record<string, string | number> = {
      [artifact.xKey]: `Item ${artifact.data.length + 1}`,
    };
    for (const s of artifact.series) newRow[s.key] = 0;
    const nextData = [...artifact.data, newRow];
    onUpdate({
      ...artifact,
      data: nextData,
      insights: computeInsights(nextData, artifact.xKey, artifact.series),
    });
  };

  const removeRow = (idx: number) => {
    if (artifact.data.length <= 1) return;
    const nextData = artifact.data.filter((_, i) => i !== idx);
    onUpdate({
      ...artifact,
      data: nextData,
      insights: computeInsights(nextData, artifact.xKey, artifact.series),
    });
  };

  const primarySeries = artifact.series[0];

  const kpis = useMemo(() => {
    if (!primarySeries) return null;
    const nums = artifact.data
      .map((r) => Number(r[primarySeries.key]))
      .filter((n) => Number.isFinite(n));
    if (nums.length === 0) return null;
    const total = nums.reduce((a, b) => a + b, 0);
    const avg = total / nums.length;
    const max = Math.max(...nums);
    const min = Math.min(...nums);
    const first = nums[0];
    const last = nums[nums.length - 1];
    const deltaPct = first !== 0 && nums.length > 1 ? ((last - first) / Math.abs(first)) * 100 : null;
    const fmt = (n: number) =>
      Math.abs(n) >= 1000 ? n.toLocaleString(undefined, { maximumFractionDigits: 1 }) : n.toFixed(Number.isInteger(n) ? 0 : 1);
    return {
      total: fmt(total),
      avg: fmt(avg),
      max: fmt(max),
      min: fmt(min),
      deltaPct,
    };
  }, [artifact.data, primarySeries]);

  return (
    <div className="flex flex-col h-full gap-4 p-4 sm:p-5 overflow-y-auto animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-semibold tracking-tight truncate">
              {artifact.title}
            </h2>
            <Badge variant={artifact.mode === "live" ? "live" : "demo"}>
              {artifact.mode === "live" ? "Gemini Live" : "Local Engine"}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {artifact.subtitle || artifact.sourceLabel || `${artifact.data.length} records`}
          </p>
        </div>

        {/* Export actions */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <Button variant="outline" size="xs" onClick={() => setShowData((v) => !v)}>
            <Table2 className="w-3.5 h-3.5" />
            {showData ? "Hide Data" : "Data"}
          </Button>
          <Button variant="outline" size="xs" onClick={handleCopyJson}>
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            JSON
          </Button>
          <Button variant="outline" size="xs" onClick={handleExportCsv}>
            <FileSpreadsheet className="w-3.5 h-3.5" />
            CSV
          </Button>
          <Button variant="outline" size="xs" onClick={handleExportSvg}>
            <FileCode2 className="w-3.5 h-3.5" />
            SVG
          </Button>
          <Button variant="outline" size="xs" onClick={handleExportPdf} disabled={exporting === "pdf"}>
            <FileDown className="w-3.5 h-3.5 text-rose-500" />
            {exporting === "pdf" ? "Saving..." : "PDF"}
          </Button>
          {onExportAsDocument && (
            <Button variant="outline" size="xs" onClick={onExportAsDocument} title="Convert chart to PowerPoint slide deck">
              <Presentation className="w-3.5 h-3.5 text-amber-500" />
              To PPTX
            </Button>
          )}
          <Button size="xs" onClick={handleExportPng} disabled={exporting === "png"}>
            <Download className="w-3.5 h-3.5" />
            {exporting === "png" ? "Saving..." : "PNG"}
          </Button>
        </div>
      </div>

      {/* Chart type switcher & view options */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-muted/70 border border-border w-fit">
          {CHART_TYPES.map((t) => {
            const Icon = t.icon;
            const active = artifact.chartType === t.id;
            return (
              <button
                key={t.id}
                onClick={() => handleTypeChange(t.id)}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all",
                  active
                    ? "bg-background text-foreground shadow-sm border border-border"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowBrush((b) => !b)}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors",
              showBrush ? "border-primary/40 bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground"
            )}
            title="Toggle interactive zoom brush"
          >
            <ZoomIn className="w-3 h-3" />
            Zoom
          </button>
          <div className="relative">
            <Search className="w-3 h-3 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter rows..."
              className="h-7 w-28 rounded-lg border border-border bg-background/80 pl-6 pr-2 text-[11px] outline-none focus:border-primary/50"
            />
          </div>
          <label className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-2 py-1 text-[10px] text-muted-foreground">
            <span>Size</span>
            <input
              type="range"
              min={260}
              max={560}
              step={20}
              value={chartHeight}
              onChange={(e) => setChartHeight(Number(e.target.value))}
              className="w-16 accent-primary"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors",
              showGrid ? "border-primary/40 bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground"
            )}
            title="Toggle gridlines"
          >
            <Grid3x3 className="w-3 h-3" />
            Grid
          </button>
          <button
            type="button"
            onClick={() => setShowLegend((l) => !l)}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors",
              showLegend ? "border-primary/40 bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground"
            )}
            title="Toggle legend"
          >
            <Tag className="w-3 h-3" />
            Legend
          </button>
          <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-muted/40 px-2 py-1">
            <Palette className="w-3 h-3 text-muted-foreground" />
            {COLOR_THEMES.map((theme) => (
              <button
                key={theme.id}
                type="button"
                onClick={() => applyColorTheme(theme.id)}
                title={`${theme.label} palette`}
                className={cn(
                  "w-3.5 h-3.5 rounded-full border transition-transform",
                  paletteId === theme.id ? "scale-110 ring-2 ring-primary/50 border-white" : "border-transparent opacity-75 hover:opacity-100"
                )}
                style={{ backgroundColor: theme.colors[0] }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Live KPI Summary Strip */}
      {kpis && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <div className="rounded-xl border border-border bg-card/70 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Total</p>
            <p className="text-sm font-bold font-mono mt-0.5">{kpis.total}</p>
          </div>
          <div className="rounded-xl border border-border bg-card/70 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Average</p>
            <p className="text-sm font-bold font-mono mt-0.5">{kpis.avg}</p>
          </div>
          <div className="rounded-xl border border-border bg-card/70 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Peak</p>
            <p className="text-sm font-bold font-mono mt-0.5 text-emerald-500">{kpis.max}</p>
          </div>
          <div className="rounded-xl border border-border bg-card/70 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Low</p>
            <p className="text-sm font-bold font-mono mt-0.5 text-amber-500">{kpis.min}</p>
          </div>
          <div className="rounded-xl border border-border bg-card/70 px-3 py-2 col-span-2 sm:col-span-1">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Change</p>
            <p
              className={cn(
                "text-sm font-bold font-mono mt-0.5",
                kpis.deltaPct === null
                  ? "text-muted-foreground"
                  : kpis.deltaPct >= 0
                    ? "text-emerald-500"
                    : "text-rose-500"
              )}
            >
              {kpis.deltaPct === null
                ? "—"
                : `${kpis.deltaPct >= 0 ? "+" : ""}${kpis.deltaPct.toFixed(1)}%`}
            </p>
          </div>
        </div>
      )}

      {/* Interactive Recharts Canvas */}
      <div
        ref={chartContainerRef}
        style={{ height: `${chartHeight}px` }}
        className="relative shrink-0 rounded-2xl border border-border bg-card p-4 shadow-sm"
      >
        {artifact.chartType === "heatmap" ? (
          <svg
            viewBox={`0 0 ${Math.max(520, artifact.series.length * 110 + 140)} ${Math.max(260, displayData.length * 36 + 70)}`}
            className="w-full h-full"
          >
            {(() => {
              const allVals = displayData.flatMap((row) =>
                artifact.series.map((s) => Number(row[s.key]) || 0)
              );
              const minV = Math.min(...allVals, 0);
              const maxV = Math.max(...allVals, 1);
              const span = Math.max(1e-6, maxV - minV);
              const labelW = 120;
              const cellW = Math.max(70, Math.floor((520 - labelW) / Math.max(1, artifact.series.length)));
              const cellH = 30;
              return (
                <>
                  {artifact.series.map((s, cIdx) => (
                    <text
                      key={s.key}
                      x={labelW + cIdx * cellW + cellW / 2}
                      y={24}
                      textAnchor="middle"
                      fill={axisColor}
                      fontSize={11}
                      fontWeight={600}
                    >
                      {s.label}
                    </text>
                  ))}
                  {displayData.map((row, rIdx) => (
                    <g key={rIdx}>
                      <text
                        x={labelW - 10}
                        y={40 + rIdx * (cellH + 4) + cellH / 2 + 4}
                        textAnchor="end"
                        fill={axisColor}
                        fontSize={11}
                      >
                        {String(row[artifact.xKey] ?? "").slice(0, 14)}
                      </text>
                      {artifact.series.map((s, cIdx) => {
                        const val = Number(row[s.key]) || 0;
                        const norm = (val - minV) / span;
                        const alpha = (0.18 + norm * 0.78).toFixed(2);
                        return (
                          <g key={s.key}>
                            <rect
                              x={labelW + cIdx * cellW + 2}
                              y={40 + rIdx * (cellH + 4)}
                              width={cellW - 4}
                              height={cellH}
                              rx={6}
                              fill={s.color || activePalette[0]}
                              fillOpacity={alpha}
                            />
                            <text
                              x={labelW + cIdx * cellW + cellW / 2}
                              y={40 + rIdx * (cellH + 4) + cellH / 2 + 4}
                              textAnchor="middle"
                              fill={norm > 0.55 ? "#ffffff" : isDark ? "#e2e8f0" : "#0f172a"}
                              fontSize={11}
                              fontWeight={600}
                            >
                              {val}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  ))}
                </>
              );
            })()}
          </svg>
        ) : (
        <ResponsiveContainer width="100%" height="100%">
          {artifact.chartType === "bar" ? (
            <BarChart data={displayData} margin={{ top: 12, right: 20, left: 4, bottom: 8 }}>
              {showGrid && <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />}
              <XAxis dataKey={artifact.xKey} stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: isDark ? "rgba(99,102,241,0.1)" : "rgba(99,102,241,0.06)" }} />
              {showLegend && artifact.series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
              {artifact.series.map((s) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  fill={s.color}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={56}
                />
              ))}
              {showBrush && <Brush dataKey={artifact.xKey} height={22} stroke="#6366f1" />}
            </BarChart>
          ) : artifact.chartType === "line" ? (
            <LineChart data={displayData} margin={{ top: 12, right: 20, left: 4, bottom: 8 }}>
              {showGrid && <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />}
              <XAxis dataKey={artifact.xKey} stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tooltipStyle} />
              {showLegend && artifact.series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
              {artifact.series.map((s) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: s.color }}
                  activeDot={{ r: 6 }}
                />
              ))}
              {showBrush && <Brush dataKey={artifact.xKey} height={22} stroke="#6366f1" />}
            </LineChart>
          ) : artifact.chartType === "area" ? (
            <AreaChart data={displayData} margin={{ top: 12, right: 20, left: 4, bottom: 8 }}>
              <defs>
                {artifact.series.map((s) => (
                  <linearGradient key={s.key} id={`grad_${s.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={s.color} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={s.color} stopOpacity={0.02} />
                  </linearGradient>
                ))}
              </defs>
              {showGrid && <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />}
              <XAxis dataKey={artifact.xKey} stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tooltipStyle} />
              {showLegend && artifact.series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
              {artifact.series.map((s) => (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  strokeWidth={2.2}
                  fill={`url(#grad_${s.key})`}
                />
              ))}
              {showBrush && <Brush dataKey={artifact.xKey} height={22} stroke="#6366f1" />}
            </AreaChart>
          ) : artifact.chartType === "mixed" ? (
            <ComposedChart data={displayData} margin={{ top: 12, right: 20, left: 4, bottom: 8 }}>
              {showGrid && <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />}
              <XAxis dataKey={artifact.xKey} stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={tooltipStyle} />
              {showLegend && <Legend wrapperStyle={{ fontSize: 12 }} />}
              {artifact.series.map((s, idx) =>
                idx % 2 === 0 ? (
                  <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[6, 6, 0, 0]} maxBarSize={44} />
                ) : (
                  <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2.5} dot={{ r: 4 }} />
                )
              )}
              {showBrush && <Brush dataKey={artifact.xKey} height={22} stroke="#6366f1" />}
            </ComposedChart>
          ) : artifact.chartType === "radar" ? (
            <RadarChart data={displayData} cx="50%" cy="50%" outerRadius="75%">
              <PolarGrid stroke={gridColor} />
              <PolarAngleAxis dataKey={artifact.xKey} stroke={axisColor} fontSize={11} />
              <PolarRadiusAxis stroke={axisColor} fontSize={10} />
              <Tooltip contentStyle={tooltipStyle} />
              {showLegend && <Legend wrapperStyle={{ fontSize: 12 }} />}
              {artifact.series.map((s) => (
                <Radar
                  key={s.key}
                  name={s.label}
                  dataKey={s.key}
                  stroke={s.color}
                  fill={s.color}
                  fillOpacity={0.28}
                />
              ))}
            </RadarChart>
          ) : artifact.chartType === "pie" || artifact.chartType === "doughnut" ? (
            <PieChart>
              <Tooltip contentStyle={tooltipStyle} />
              {showLegend && <Legend wrapperStyle={{ fontSize: 12 }} />}
              <Pie
                data={displayData}
                dataKey={primarySeries?.key || "value"}
                nameKey={artifact.xKey}
                cx="50%"
                cy="50%"
                innerRadius={artifact.chartType === "doughnut" ? "54%" : "0%"}
                outerRadius="78%"
                paddingAngle={artifact.chartType === "doughnut" ? 3 : 1}
                label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}
              >
                {displayData.map((_, idx) => (
                  <Cell key={idx} fill={activePalette[idx % activePalette.length]} />
                ))}
              </Pie>
            </PieChart>
          ) : (
            <ScatterChart margin={{ top: 12, right: 20, left: 4, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
              <XAxis
                type={typeof displayData[0]?.[artifact.xKey] === "number" ? "number" : "category"}
                dataKey={artifact.xKey}
                name={artifact.xKey}
                stroke={axisColor}
                fontSize={12}
              />
              <YAxis
                type="number"
                dataKey={artifact.yKey || primarySeries?.key || "value"}
                name={primarySeries?.label || "Value"}
                stroke={axisColor}
                fontSize={12}
              />
              {artifact.chartType === "bubble" && (
                <ZAxis
                  type="number"
                  dataKey={artifact.series[1]?.key || primarySeries?.key || "value"}
                  range={[80, 900]}
                  name={artifact.series[1]?.label || "Size"}
                />
              )}
              <Tooltip contentStyle={tooltipStyle} cursor={{ strokeDasharray: "3 3" }} />
              <Scatter
                name={primarySeries?.label || "Data Points"}
                data={displayData}
                fill={primarySeries?.color || CHART_PALETTE[0]}
              />
            </ScatterChart>
          )}
        </ResponsiveContainer>
        )}
      </div>

      {/* Insight summary */}
      {artifact.insights && (
        <div className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-xs leading-relaxed">
          <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground/90">{artifact.insights}</p>
        </div>
      )}

      {/* Editable inline Data Table */}
      {showData && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="flex items-center justify-between px-3.5 py-2 border-b border-border bg-muted/40">
            <span className="text-xs font-medium">Editable Dataset ({artifact.data.length} rows)</span>
            <Button variant="ghost" size="xs" onClick={addRow}>
              <Plus className="w-3.5 h-3.5" />
              Add Row
            </Button>
          </div>
          <div className="overflow-x-auto max-h-56">
            <table className="w-full text-xs">
              <thead className="bg-muted/30 text-muted-foreground sticky top-0">
                <tr>
                  <th className="text-left px-3 py-2 font-medium">{artifact.xKey}</th>
                  {artifact.series.map((s) => (
                    <th key={s.key} className="text-left px-3 py-2 font-medium">
                      {s.label}
                    </th>
                  ))}
                  <th className="w-9" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {artifact.data.map((row, idx) => (
                  <tr key={idx} className="hover:bg-muted/20">
                    <td className="px-2 py-1.5">
                      <input
                        className="w-full bg-transparent px-1.5 py-1 rounded border border-transparent focus:border-ring focus:outline-none"
                        value={String(row[artifact.xKey] ?? "")}
                        onChange={(e) => updateCell(idx, artifact.xKey, e.target.value)}
                      />
                    </td>
                    {artifact.series.map((s) => (
                      <td key={s.key} className="px-2 py-1.5">
                        <input
                          className="w-full bg-transparent px-1.5 py-1 rounded border border-transparent focus:border-ring focus:outline-none font-mono"
                          value={String(row[s.key] ?? "")}
                          onChange={(e) => updateCell(idx, s.key, e.target.value)}
                        />
                      </td>
                    ))}
                    <td className="px-2 py-1.5 text-right">
                      <button
                        onClick={() => removeRow(idx)}
                        className="p-1 text-muted-foreground hover:text-destructive transition-colors"
                        title="Remove row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
