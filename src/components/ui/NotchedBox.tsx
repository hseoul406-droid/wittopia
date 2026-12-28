"use client";

import React, { useEffect, useRef, useState } from "react";

export type NotchPreset =
  | "none"
  | "bottom-right"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "top-left-bottom-right"
  | "bottom-both";

interface NotchSize {
  w: number;
  h: number;
}

interface NotchedBoxProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  notch?: NotchPreset;
  radius?: number;
  notchRadius?: number;
  notchSize?: NotchSize;
  secondaryNotchSize?: NotchSize;
  strokeColor?: string;
  dropShadow?: string;
  /** Elements placed cleanly inside the cutout notch(es) — never clipped */
  notchOverlay?: React.ReactNode;
  onClick?: () => void;
}

function buildNotchedPath(
  w: number,
  h: number,
  preset: NotchPreset,
  outerR: number,
  innerR: number,
  primary: NotchSize,
  secondary: NotchSize
): string {
  if (w <= 0 || h <= 0) return "";
  const R = Math.min(outerR, w / 3.5, h / 3.5);

  if (preset === "none") {
    return `M ${R} 0 L ${w - R} 0 A ${R} ${R} 0 0 1 ${w} ${R} L ${w} ${h - R} A ${R} ${R} 0 0 1 ${w - R} ${h} L ${R} ${h} A ${R} ${R} 0 0 1 0 ${h - R} L 0 ${R} A ${R} ${R} 0 0 1 ${R} 0 Z`;
  }

  const nw = Math.min(primary.w, w * 0.55);
  const nh = Math.min(primary.h, h * 0.55);
  const r = Math.max(4, Math.min(innerR, nw / 2.3, nh / 2.3, (w - nw) / 3, (h - nh) / 3));

  if (preset === "bottom-right") {
    return [
      `M ${R} 0`,
      `L ${w - R} 0`,
      `A ${R} ${R} 0 0 1 ${w} ${R}`,
      `L ${w} ${h - nh - r}`,
      `A ${r} ${r} 0 0 1 ${w - r} ${h - nh}`,
      `L ${w - nw + r} ${h - nh}`,
      `A ${r} ${r} 0 0 0 ${w - nw} ${h - nh + r}`,
      `L ${w - nw} ${h - r}`,
      `A ${r} ${r} 0 0 1 ${w - nw - r} ${h}`,
      `L ${R} ${h}`,
      `A ${R} ${R} 0 0 1 0 ${h - R}`,
      `L 0 ${R}`,
      `A ${R} ${R} 0 0 1 ${R} 0 Z`,
    ].join(" ");
  }

  if (preset === "top-left") {
    return [
      `M ${nw + r} 0`,
      `L ${w - R} 0`,
      `A ${R} ${R} 0 0 1 ${w} ${R}`,
      `L ${w} ${h - R}`,
      `A ${R} ${R} 0 0 1 ${w - R} ${h}`,
      `L ${R} ${h}`,
      `A ${R} ${R} 0 0 1 0 ${h - R}`,
      `L 0 ${nh + r}`,
      `A ${r} ${r} 0 0 1 ${r} ${nh}`,
      `L ${nw - r} ${nh}`,
      `A ${r} ${r} 0 0 0 ${nw} ${nh - r}`,
      `L ${nw} ${r}`,
      `A ${r} ${r} 0 0 1 ${nw + r} 0 Z`,
    ].join(" ");
  }

  if (preset === "top-right") {
    return [
      `M ${R} 0`,
      `L ${w - nw - r} 0`,
      `A ${r} ${r} 0 0 1 ${w - nw} ${r}`,
      `L ${w - nw} ${nh - r}`,
      `A ${r} ${r} 0 0 0 ${w - nw + r} ${nh}`,
      `L ${w - r} ${nh}`,
      `A ${r} ${r} 0 0 1 ${w} ${nh + r}`,
      `L ${w} ${h - R}`,
      `A ${R} ${R} 0 0 1 ${w - R} ${h}`,
      `L ${R} ${h}`,
      `A ${R} ${R} 0 0 1 0 ${h - R}`,
      `L 0 ${R}`,
      `A ${R} ${R} 0 0 1 ${R} 0 Z`,
    ].join(" ");
  }

  if (preset === "bottom-left") {
    return [
      `M ${R} 0`,
      `L ${w - R} 0`,
      `A ${R} ${R} 0 0 1 ${w} ${R}`,
      `L ${w} ${h - R}`,
      `A ${R} ${R} 0 0 1 ${w - R} ${h}`,
      `L ${nw + r} ${h}`,
      `A ${r} ${r} 0 0 1 ${nw} ${h - r}`,
      `L ${nw} ${h - nh + r}`,
      `A ${r} ${r} 0 0 0 ${nw - r} ${h - nh}`,
      `L ${r} ${h - nh}`,
      `A ${r} ${r} 0 0 1 0 ${h - nh - r}`,
      `L 0 ${R}`,
      `A ${R} ${R} 0 0 1 ${R} 0 Z`,
    ].join(" ");
  }

  if (preset === "top-left-bottom-right") {
    const tlW = Math.min(primary.w, w * 0.42);
    const tlH = Math.min(primary.h, h * 0.42);
    const brW = Math.min(secondary.w, w * 0.42);
    const brH = Math.min(secondary.h, h * 0.42);
    const r1 = Math.max(4, Math.min(innerR, tlW / 2.3, tlH / 2.3));
    const r2 = Math.max(4, Math.min(innerR, brW / 2.3, brH / 2.3));

    return [
      `M ${tlW + r1} 0`,
      `L ${w - R} 0`,
      `A ${R} ${R} 0 0 1 ${w} ${R}`,
      `L ${w} ${h - brH - r2}`,
      `A ${r2} ${r2} 0 0 1 ${w - r2} ${h - brH}`,
      `L ${w - brW + r2} ${h - brH}`,
      `A ${r2} ${r2} 0 0 0 ${w - brW} ${h - brH + r2}`,
      `L ${w - brW} ${h - r2}`,
      `A ${r2} ${r2} 0 0 1 ${w - brW - r2} ${h}`,
      `L ${R} ${h}`,
      `A ${R} ${R} 0 0 1 0 ${h - R}`,
      `L 0 ${tlH + r1}`,
      `A ${r1} ${r1} 0 0 1 ${r1} ${tlH}`,
      `L ${tlW - r1} ${tlH}`,
      `A ${r1} ${r1} 0 0 0 ${tlW} ${tlH - r1}`,
      `L ${tlW} ${r1}`,
      `A ${r1} ${r1} 0 0 1 ${tlW + r1} 0 Z`,
    ].join(" ");
  }

  // bottom-both
  const blW = Math.min(primary.w, w * 0.35);
  const blH = Math.min(primary.h, h * 0.42);
  const brW = Math.min(secondary.w, w * 0.35);
  const brH = Math.min(secondary.h, h * 0.42);
  const r1 = Math.max(4, Math.min(innerR, blW / 2.3, blH / 2.3));
  const r2 = Math.max(4, Math.min(innerR, brW / 2.3, brH / 2.3));

  return [
    `M ${R} 0`,
    `L ${w - R} 0`,
    `A ${R} ${R} 0 0 1 ${w} ${R}`,
    `L ${w} ${h - brH - r2}`,
    `A ${r2} ${r2} 0 0 1 ${w - r2} ${h - brH}`,
    `L ${w - brW + r2} ${h - brH}`,
    `A ${r2} ${r2} 0 0 0 ${w - brW} ${h - brH + r2}`,
    `L ${w - brW} ${h - r2}`,
    `A ${r2} ${r2} 0 0 1 ${w - brW - r2} ${h}`,
    `L ${blW + r1} ${h}`,
    `A ${r1} ${r1} 0 0 1 ${blW} ${h - r1}`,
    `L ${blW} ${h - blH + r1}`,
    `A ${r1} ${r1} 0 0 0 ${blW - r1} ${h - blH}`,
    `L ${r1} ${h - blH}`,
    `A ${r1} ${r1} 0 0 1 0 ${h - blH - r1}`,
    `L 0 ${R}`,
    `A ${R} ${R} 0 0 1 ${R} 0 Z`,
  ].join(" ");
}

export function NotchedBox({
  children,
  className = "",
  innerClassName = "",
  notch = "bottom-right",
  radius = 26,
  notchRadius = 18,
  notchSize = { w: 68, h: 68 },
  secondaryNotchSize = { w: 68, h: 68 },
  strokeColor,
  dropShadow,
  notchOverlay,
  onClick,
}: NotchedBoxProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      setSize((prev) =>
        Math.abs(prev.w - rect.width) > 0.5 || Math.abs(prev.h - rect.height) > 0.5
          ? { w: rect.width, h: rect.height }
          : prev
      );
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const path =
    size.w > 0 && size.h > 0
      ? buildNotchedPath(
          size.w,
          size.h,
          notch,
          radius,
          notchRadius,
          notchSize,
          secondaryNotchSize
        )
      : "";

  return (
    <div
      ref={containerRef}
      onClick={onClick}
      className={`relative ${className}`}
      style={dropShadow ? { filter: dropShadow } : undefined}
    >
      <div
        className={`relative h-full w-full ${!path ? "rounded-[26px]" : ""} ${innerClassName}`}
        style={path ? { clipPath: `path('${path}')` } : undefined}
      >
        {children}
      </div>

      {strokeColor && path && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible"
          viewBox={`0 0 ${size.w} ${size.h}`}
          fill="none"
        >
          <path d={path} stroke={strokeColor} strokeWidth="1.25" />
        </svg>
      )}

      {notchOverlay}
    </div>
  );
}
