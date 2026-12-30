"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Shield, Sparkles, UserRound } from "lucide-react";
import { ThemeControls } from "@/components/theme/ThemeControls";

interface TopPillNavProps {
  onGoHome: () => void;
  activeStudentLabel?: string;
  activeStudentClass?: string;
}

/**
 * Public Student Floating Pill Header:
 * - Zero role-switcher toggle
 * - Compact Theme / Light-Dark / Lite switcher + Shield icon for Teacher Login
 */
export function TopPillNav({
  onGoHome,
  activeStudentLabel,
  activeStudentClass,
}: TopPillNavProps) {
  return (
    <header className="wt-safe-top wt-safe-x relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between gap-2 sm:gap-3 sm:pt-7">
      {/* Main Floating Pill */}
      <nav className="wt-pill-nav flex min-w-0 flex-1 items-center justify-between rounded-full px-3.5 py-2 text-[#EDF4F3] sm:px-6 sm:py-2.5">
        <button
          type="button"
          onClick={onGoHome}
          className="flex shrink-0 items-center gap-2 rounded-full pr-1 text-left transition-opacity hover:opacity-90"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/30 bg-white/12 text-[#5EEAD4]">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <span className="font-display text-base font-bold tracking-[0.14em] text-[#F5FAFA] sm:text-lg">
            WITTOPIA
          </span>
        </button>

        {/* Center Status Micro-Pill */}
        <span className="hidden items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.24em] text-[#D7ECE9] md:inline-flex">
          <span className="h-1.5 w-1.5 rounded-full bg-[#2DD4BF] animate-pulse" />
          PHÒNG THI
        </span>

        {/* Active Student Chip or Live Tag */}
        <div className="flex items-center gap-2">
          {activeStudentLabel ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/12 px-2.5 py-1 text-[11px] font-semibold text-[#F5FAFA]">
              <UserRound className="h-3.5 w-3.5 text-[#2DD4BF]" />
              <span className="max-w-[90px] truncate sm:max-w-[120px]">
                {activeStudentLabel}
              </span>
              {activeStudentClass && (
                <span className="hidden text-[#5EEAD4] sm:inline">
                  · {activeStudentClass}
                </span>
              )}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#9ED1CC]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2DD4BF] animate-pulse md:hidden" />
              LIVE
            </span>
          )}
        </div>
      </nav>

      {/* Top-Right Compact Theme / Light-Dark / Lite Controls */}
      <ThemeControls />

      {/* Separated Far-Right Shield Icon for Teacher Login */}
      <Link href="/teacher/login" aria-label="Đăng nhập Giáo viên" title="Giáo viên">
        <motion.span
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.94 }}
          className="wt-pill-nav flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#2DD4BF] transition-colors hover:text-[#5EEAD4] sm:h-11 sm:w-11"
        >
          <Shield className="h-4 w-4 sm:h-5 sm:w-5" />
        </motion.span>
      </Link>
    </header>
  );
}
