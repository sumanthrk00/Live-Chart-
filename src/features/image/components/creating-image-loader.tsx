"use client";

import React, { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";

const STAGES = [
  "Preparing prompt",
  "Generating image",
  "Processing result",
];

/**
 * Orbyntra-branded image generation loader with orbital aurora animation
 * and honest indeterminate status stages (without invented percentages).
 */
export function CreatingImageLoader({ label = "Creating your image..." }: { label?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    const t1 = window.setTimeout(() => setStageIdx(1), 900);
    const t2 = window.setTimeout(() => setStageIdx(2), 6500);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const hexToRgb = (hex: string): [number, number, number] | null => {
      const clean = hex.trim().replace(/^#/, "");
      if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
      return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16),
      ];
    };
    const rootStyles = getComputedStyle(document.documentElement);
    const startRgb = hexToRgb(rootStyles.getPropertyValue("--brand-start")) ?? [235, 89, 57];
    const endRgb = hexToRgb(rootStyles.getPropertyValue("--brand-end")) ?? [245, 158, 11];

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      ctx.clearRect(0, 0, w, h);

      // Soft breathing radial aura
      const auraR = 76 + 10 * Math.sin(t * 1.6);
      const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, auraR);
      aura.addColorStop(0, `rgba(${startRgb[0]}, ${startRgb[1]}, ${startRgb[2]}, 0.36)`);
      aura.addColorStop(0.55, `rgba(${endRgb[0]}, ${endRgb[1]}, ${endRgb[2]}, 0.16)`);
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, w, h);

      // Concentric tilted orbital rings (matching Orbyntra planet/orbit motif)
      for (let i = 0; i < 3; i += 1) {
        const angle = -0.45 + i * 0.55 + t * (0.45 + i * 0.18);
        const rx = 56 + i * 16;
        const ry = 22 + i * 8;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        const rgb = i % 2 === 0 ? startRgb : endRgb;
        ctx.strokeStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(0.45 - i * 0.1).toFixed(2)})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Orbiting light node
        const dotAngle = t * (1.5 - i * 0.25) + i * 2.1;
        const dx = Math.cos(dotAngle) * rx;
        const dy = Math.sin(dotAngle) * ry;
        ctx.beginPath();
        ctx.arc(dx, dy, 3.2 - i * 0.4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.95)`;
        ctx.fill();
        ctx.restore();
      }

      // Central glowing core
      const core = ctx.createRadialGradient(cx, cy, 1, cx, cy, 18);
      core.addColorStop(0, `rgba(${endRgb[0]}, ${endRgb[1]}, ${endRgb[2]}, 0.9)`);
      core.addColorStop(1, `rgba(${startRgb[0]}, ${startRgb[1]}, ${startRgb[2]}, 0)`);
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const currentStage = STAGES[stageIdx] ?? STAGES[0];

  return (
    <div className="w-full max-w-[360px] rounded-2xl border border-border bg-card/95 p-4 shadow-lg backdrop-blur-sm animate-rise">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg brand-gradient text-white shadow-sm">
            <Sparkles className="h-3.5 w-3.5 animate-pulse" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground truncate">{label}</p>
            <p className="text-[11px] text-muted-foreground truncate">{currentStage}…</p>
          </div>
        </div>
      </div>

      <div className="relative flex items-center justify-center rounded-xl border border-border/70 bg-muted/40 overflow-hidden aspect-[16/10]">
        <canvas ref={canvasRef} width={320} height={200} className="w-full h-full" />
      </div>

      <div className="thinking-progress mt-3" aria-hidden="true">
        <span />
      </div>
    </div>
  );
}
