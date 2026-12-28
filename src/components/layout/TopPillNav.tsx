"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Shield, Sparkles, UserRound } from "lucide-react";

interface TopPillNavProps {
  onGoHome: () => void;
  activeStudentLabel?: string;
  activeStudentClass?: string;
}

/**
 * Public Student Floating Pill Header:
 * - Zero role-switcher toggle (students cannot jump into admin view)
 * - Far-right compact Shield/Lock icon links directly to Teacher Login (`/teacher/login`)
 */
export function TopPillNav({
  onGoHome,
  activeStudentLabel,
  activeStudentClass,
}: TopPillNavProps) {
  return (
    <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pt-5 sm:px-6 sm:pt-7">
      {/* Main Floating Pill */}
      <nav className="flex flex-1 items-center justify-between rounded-full border border-white/18 bg-[#043F41] px-4 py-2.5 text-[#EDF4F3] shadow-[0_14px_34px_rgba(4,63,65,0.22)] sm:px-6">
        <button
          type="button"
          onClick={onGoHome}
          className="flex items-center gap-2.5 rounded-full pr-2 text-left transition-opacity hover:opacity-90"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/30 bg-[#064C4F] text-[#5EEAD4]">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <span className="font-display text-lg font-bold tracking-[0.14em] text-[#F5FAFA]">
            WITTOPIA
          </span>
        </button>

        {/* Center Status Micro-Pill */}
        <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#064C4F]/70 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.24em] text-[#D7ECE9]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#2DD4BF] animate-pulse" />
          PHÒNG THI
        </span>

        {/* Right Active Student Chip (if identified) */}
        <div className="flex items-center gap-2">
          {activeStudentLabel ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-[#F5FAFA]">
              <UserRound className="h-3.5 w-3.5 text-[#2DD4BF]" />
              <span className="max-w-[110px] truncate">{activeStudentLabel}</span>
              {activeStudentClass && (
                <span className="text-[#5EEAD4]">· {activeStudentClass}</span>
              )}
            </span>
          ) : (
            <span className="hidden text-[10px] font-semibold uppercase tracking-[0.24em] text-[#9ED1CC] sm:inline">
              LIVE
            </span>
          )}
        </div>
      </nav>

      {/* Separated Far-Right Compact Shield Icon for Teacher Login */}
      <Link href="/teacher/login" aria-label="Đăng nhập Giáo viên" title="Giáo viên">
        <motion.span
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.94 }}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/20 bg-[#043F41] text-[#2DD4BF] shadow-[0_14px_34px_rgba(4,63,65,0.22)] transition-colors hover:bg-[#064C4F] hover:text-[#5EEAD4]"
        >
          <Shield className="h-5 w-5" />
        </motion.span>
      </Link>
    </header>
  );
}
