"use client";

import React, { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

/**
 * Ambient symmetrical teal circuit-board backdrop inspired by ChatGO.
 * Draws delicate glowing traces, nodes, and a soft radial aqua glow along the bottom edge.
 */
export function CircuitBackdrop({ dimmed = false }: { dimmed?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w <= 0 || h <= 0) return;

      const scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.scale(scale, scale);
      ctx.clearRect(0, 0, w, h);

      const isDark = resolvedTheme !== "light";

      // Soft bottom radial aqua glow
      const glow = ctx.createRadialGradient(w / 2, h, 0, w / 2, h, w * 0.62);
      glow.addColorStop(0, isDark ? "rgba(39, 198, 185, 0.16)" : "rgba(18, 105, 94, 0.09)");
      glow.addColorStop(1, "rgba(39, 198, 185, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural micro-dot grid
      ctx.fillStyle = isDark ? "rgba(112, 229, 220, 0.14)" : "rgba(18, 105, 94, 0.11)";
      for (let x = (w / 2) % 18; x < w; x += 18) {
        for (let y = h * 0.22; y < h; y += 18) {
          ctx.fillRect(x, y, 1.4, 1.4);
        }
      }

      // Symmetrical left & right circuit traces
      for (const side of [1, -1]) {
        ctx.save();
        if (side < 0) {
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
        }
        const count = Math.min(16, Math.max(5, Math.floor(w / 46)));
        for (let i = 0; i < count; i++) {
          const t = i / count;
          const x = w * (0.045 + 0.42 * t);
          const y = h * (0.32 + 0.62 * t);
          const bend = Math.min(x * 0.65, h * 0.23);
          const end = y - bend - ((i * 37) % 67);
          const lit = i % 4 === 2;

          ctx.strokeStyle = lit
            ? isDark
              ? "rgba(86, 218, 204, 0.58)"
              : "rgba(18, 105, 94, 0.36)"
            : isDark
              ? "rgba(92, 220, 204, 0.24)"
              : "rgba(18, 105, 94, 0.15)";
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(x - bend, y);
          ctx.lineTo(x, y - bend);
          ctx.lineTo(x, end);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(x, end, lit ? 3 : 2.4, 0, Math.PI * 2);
          ctx.shadowBlur = lit && isDark ? 12 : 0;
          ctx.shadowColor = "#53ffed";
          ctx.fillStyle = lit
            ? isDark
              ? "#91fff0"
              : "#12695e"
            : isDark
              ? "#16303a"
              : "#dff0ee";
          ctx.fill();
          ctx.stroke();
          ctx.shadowBlur = 0;

          if (i % 3 === 1) {
            ctx.fillStyle = isDark ? "rgba(104, 216, 206, 0.85)" : "rgba(18, 105, 94, 0.45)";
            ctx.fillRect((x - bend) * 0.6, y - 1, 10, 2);
          }
        }
        ctx.restore();
      }
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [resolvedTheme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-x-0 bottom-0 w-full transition-opacity duration-500",
        dimmed ? "h-[46%] opacity-55" : "h-[54%] opacity-100"
      )}
      style={{
        maskImage: "linear-gradient(transparent, black 26%)",
        WebkitMaskImage: "linear-gradient(transparent, black 26%)",
      }}
    />
  );
}
