"use client";

import React from "react";
import { useTheme } from "@/components/theme/ThemeProvider";

/**
 * Ambient diagonal botanical sunlight & leaf shadow overlay (Classic Mint theme).
 */
export function SunlightOverlay() {
  const { mode, lite } = useTheme();
  if (lite) return null;

  const isDark = mode === "dark";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden select-none"
    >
      <svg
        className={`h-full w-full ${
          isDark ? "opacity-[0.16] mix-blend-screen" : "opacity-[0.14] mix-blend-multiply"
        }`}
        viewBox="0 0 1440 1024"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <filter id="quzia-leaf-blur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="24" />
          </filter>
          <filter id="quzia-soft-blur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="38" />
          </filter>
          <linearGradient id="quzia-shadow-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isDark ? "#2DD4BF" : "#043F41"} stopOpacity="0.65" />
            <stop offset="60%" stopColor={isDark ? "#14B8A6" : "#064C4F"} stopOpacity="0.35" />
            <stop offset="100%" stopColor={isDark ? "#0D9488" : "#043F41"} stopOpacity="0.08" />
          </linearGradient>
        </defs>

        <g filter="url(#quzia-soft-blur)">
          <path d="M-120 120 L520 -180 L640 -40 L-20 260 Z" fill="url(#quzia-shadow-grad)" />
          <path d="M840 -140 L1580 310 L1460 470 L730 10 Z" fill="url(#quzia-shadow-grad)" />
          <path d="M-140 620 L480 280 L570 430 L-60 780 Z" fill="url(#quzia-shadow-grad)" />
          <path d="M920 560 L1580 220 L1660 390 L1020 730 Z" fill="url(#quzia-shadow-grad)" />
        </g>

        <g filter="url(#quzia-leaf-blur)" fill={isDark ? "#2DD4BF" : "#043F41"}>
          <ellipse cx="140" cy="480" rx="220" ry="38" transform="rotate(-32 140 480)" opacity="0.45" />
          <ellipse cx="220" cy="560" rx="190" ry="28" transform="rotate(-24 220 560)" opacity="0.35" />
          <ellipse cx="1290" cy="240" rx="260" ry="42" transform="rotate(-34 1290 240)" opacity="0.42" />
          <ellipse cx="1360" cy="360" rx="210" ry="30" transform="rotate(-26 1360 360)" opacity="0.32" />
          <ellipse cx="1210" cy="840" rx="250" ry="38" transform="rotate(-30 1210 840)" opacity="0.4" />
          <ellipse cx="190" cy="910" rx="210" ry="32" transform="rotate(-28 190 910)" opacity="0.32" />
        </g>
      </svg>
    </div>
  );
}
