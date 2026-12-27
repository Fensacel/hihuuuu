"use client";

import { useEffect, useRef } from "react";

// Rain lives above the map canvas, below its controls. A separate low-rate
// pass means precipitation alone never forces a full MapLibre redraw.
export function MapRain({ lightweight }: { lightweight: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0,
      previous = 0;
    const drops = Array.from({ length: lightweight ? 72 : 185 }, () => ({
      x: Math.random(),
      y: Math.random(),
      depth: 0.55 + Math.random() * 0.6,
    }));
    function draw(now: number) {
      if (!ctx || !canvas) return;
      if (!motion.matches) frame = requestAnimationFrame(draw);
      if (now && now - previous < (lightweight ? 62 : 38)) return;
      previous = now;
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "rgba(20,50,80,.10)";
      ctx.fillRect(0, 0, width, height);
      ctx.lineWidth = 1.35;
      ctx.strokeStyle = "rgba(220,240,255,.70)";
      ctx.beginPath();
      for (const d of drops) {
        const y =
          ((d.y * (height + 32) + now * d.depth * 0.66) % (height + 32)) - 16;
        const x = (d.x * width - y * 0.26 + width * 2) % width;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4 * d.depth, y + 15 * d.depth);
      }
      ctx.stroke();
    }
    function resize() {
      if (!canvas) return;
      cancelAnimationFrame(frame);
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
      draw(0);
    }
    resize();
    window.addEventListener("resize", resize);
    motion.addEventListener("change", resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      motion.removeEventListener("change", resize);
    };
  }, [lightweight]);
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
