"use client";

import React, { useEffect, useRef, useState } from "react";

/**
 * Animated blue dot-matrix grid with live percentage pill, shown while generating an image.
 */
export function CreatingImageLoader({ label = "Creating image" }: { label?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [percent, setPercent] = useState(8);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setPercent((prev) => {
        if (prev >= 95) return 95;
        const step = prev < 45 ? 3 : prev < 75 ? 2 : 1;
        return Math.min(95, prev + step);
      });
    }, 240);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();
    const cols = 19;
    const rows = 19;

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const padX = 18;
      const padY = 18;
      const stepX = (w - padX * 2) / (cols - 1);
      const stepY = (h - padY * 2) / (rows - 1);

      // Orbiting focal center for the glowing wave
      const cx = (cols - 1) * (0.48 + 0.18 * Math.cos(t * 1.15));
      const cy = (rows - 1) * (0.5 + 0.18 * Math.sin(t * 0.95));

      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const dx = c - cx;
          const dy = r - cy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const wave = Math.max(0, Math.cos(dist * 0.52 - t * 3.4));
          const falloff = Math.exp(-dist * 0.14);
          const intensity = Math.min(1, 0.12 + falloff * (0.45 + 0.55 * wave));

          const radius = 1.2 + intensity * 2.1;
          ctx.beginPath();
          ctx.arc(padX + c * stepX, padY + r * stepY, radius, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(14, 165, 233, ${intensity.toFixed(3)})`;
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="w-full max-w-[340px] rounded-2xl bg-[#06080c] border border-white/10 p-4 shadow-xl">
      <p className="text-[13px] font-medium text-white/90 mb-3">{label}</p>
      <div className="relative flex items-center justify-center rounded-xl bg-black/80 overflow-hidden aspect-square">
        <canvas ref={canvasRef} width={280} height={280} className="w-full h-full" />
        <span className="absolute bottom-2.5 right-2.5 rounded-full bg-white/10 backdrop-blur px-2.5 py-1 text-[11px] font-mono font-semibold text-sky-400 border border-white/10">
          {percent}%
        </span>
      </div>
    </div>
  );
}
