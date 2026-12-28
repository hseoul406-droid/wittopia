"use client";

import React from "react";

interface RibbonTitleProps {
  title: string;
  ribbon: string;
  size?: "hero" | "score" | "room";
  className?: string;
}

/**
 * Condensed monumental uppercase typography sliced diagonally
 * by a signature dark-teal technical pill ribbon.
 */
export function RibbonTitle({
  title,
  ribbon,
  size = "hero",
  className = "",
}: RibbonTitleProps) {
  const sizeClass =
    size === "score"
      ? "text-[6.2rem] sm:text-[7.5rem] leading-[0.86] tracking-[-0.02em]"
      : size === "room"
      ? "text-[4.2rem] sm:text-[5.4rem] leading-[0.9] tracking-[0.04em]"
      : "text-[4.5rem] sm:text-[5.8rem] leading-[0.88] tracking-[0.02em]";

  return (
    <div className={`relative inline-flex items-center justify-center select-none ${className}`}>
      <span
        className={`font-display font-bold uppercase text-[#E5F1EF] ${sizeClass}`}
      >
        {title}
      </span>
      <span
        className="pointer-events-none absolute -rotate-6 rounded-full border border-white/35 bg-[#043F41] px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.26em] text-[#EDF4F3] shadow-[0_8px_22px_rgba(2,26,28,0.55)] whitespace-nowrap"
      >
        {ribbon}
      </span>
    </div>
  );
}
