"use client";

import React from "react";
import { Home } from "lucide-react";

interface BottomPillBarProps {
  onGoHome: () => void;
  leftLabel?: string;
  rightLabel?: string;
}

/**
 * Signature bottom floating dark-teal pill with centered elevated circular Home button.
 */
export function BottomPillBar({
  onGoHome,
  leftLabel = "WITTOPIA · STUDIO",
  rightLabel = "LIVE ASSESSMENT",
}: BottomPillBarProps) {
  return (
    <footer className="relative z-20 mx-auto mt-10 mb-8 w-full max-w-6xl px-4 sm:px-6">
      <div className="relative flex h-12 items-center justify-between rounded-full border border-white/20 bg-[#043F41] px-6 shadow-[0_14px_30px_rgba(4,63,65,0.2)] sm:px-10">
        <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[#CDE3E0]">
          {leftLabel}
        </span>

        <button
          type="button"
          onClick={onGoHome}
          aria-label="Trang chủ"
          className="absolute top-1/2 left-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-4 border-[#E3EEEC] bg-[#F5FAFA] text-[#043F41] shadow-[0_10px_24px_rgba(4,63,65,0.25)] transition-transform hover:scale-105 active:scale-95"
        >
          <Home className="h-5 w-5" />
        </button>

        <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[#CDE3E0]">
          {rightLabel}
        </span>
      </div>
    </footer>
  );
}
