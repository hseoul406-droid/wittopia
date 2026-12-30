"use client";

import React, { useEffect, useRef } from "react";
import { useTheme } from "./ThemeProvider";

interface Snowflake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftPhase: number;
  driftSpeed: number;
  driftAmp: number;
  opacity: number;
}

/**
 * Lightweight pure HTML5 Canvas snowfall overlay for the seasonal Christmas theme.
 * - `fixed inset-0 pointer-events-none z-[1]`: never intercepts taps, drags, or swipes
 * - Adaptive flake density (fewer flakes on mobile to stay 60fps & unobtrusive)
 * - Strictly respects Lite Mode (`lite`) and `prefers-reduced-motion: reduce`
 * - Automatically pauses when browser tab is hidden
 */
export function SnowOverlay() {
  const { theme, mode, lite } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (theme !== "christmas" || lite) return;
    if (typeof window === "undefined") return;

    const motionMq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (motionMq?.matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let flakes: Snowflake[] = [];

    const createFlakes = (w: number, h: number): Snowflake[] => {
      const isMobile = w < 640;
      const count = isMobile ? 26 : 56;
      const arr: Snowflake[] = [];
      for (let i = 0; i < count; i++) {
        const radius = 1.1 + Math.random() * (isMobile ? 2.1 : 2.6);
        arr.push({
          x: Math.random() * w,
          y: Math.random() * h,
          r: radius,
          speedY: 0.35 + (radius / 3.7) * 0.65 + Math.random() * 0.2,
          driftPhase: Math.random() * Math.PI * 2,
          driftSpeed: 0.008 + Math.random() * 0.014,
          driftAmp: 0.25 + Math.random() * 0.45,
          opacity:
            mode === "dark"
              ? 0.22 + Math.random() * 0.46
              : 0.35 + Math.random() * 0.45,
        });
      }
      return arr;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      flakes = createFlakes(width, height);
    };

    resize();
    window.addEventListener("resize", resize);

    const flakeRgb = mode === "dark" ? "244, 250, 248" : "255, 255, 255";

    const renderFrame = () => {
      if (!document.hidden) {
        ctx.clearRect(0, 0, width, height);
        for (const f of flakes) {
          f.driftPhase += f.driftSpeed;
          f.y += f.speedY;
          f.x += Math.sin(f.driftPhase) * f.driftAmp;

          if (f.y > height + 8) {
            f.y = -8;
            f.x = Math.random() * width;
          }
          if (f.x > width + 8) f.x = -8;
          if (f.x < -8) f.x = width + 8;

          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${flakeRgb}, ${f.opacity.toFixed(2)})`;
          ctx.fill();
        }
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [theme, mode, lite]);

  if (theme !== "christmas" || lite) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] select-none"
    />
  );
}
