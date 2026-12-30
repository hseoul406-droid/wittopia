"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { LogOut, Plus, Radio, ShieldCheck, Sparkles } from "lucide-react";
import type { TeacherProfile } from "@/lib/types";
import { ThemeControls } from "@/components/theme/ThemeControls";

interface TeacherTopNavProps {
  teacher: TeacherProfile;
  realtimeConnected: boolean;
  onOpenCreateExam: () => void;
  onSignOut: () => void;
}

export function TeacherTopNav({
  teacher,
  realtimeConnected,
  onOpenCreateExam,
  onSignOut,
}: TeacherTopNavProps) {
  return (
    <header className="wt-safe-top wt-safe-x relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between gap-2 sm:gap-3 sm:pt-7">
      {/* Main Admin Pill */}
      <nav className="wt-pill-nav flex min-w-0 flex-1 items-center justify-between rounded-full px-3.5 py-2 text-[#EDF4F3] sm:px-6 sm:py-2.5">
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-full pr-1 transition-opacity hover:opacity-90"
            title="Sảnh học sinh"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/30 bg-white/12 text-[#5EEAD4]">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <span className="font-display text-base font-bold tracking-[0.14em] text-[#F5FAFA] sm:text-lg">
              WITTOPIA
            </span>
          </Link>

          <span className="hidden rounded-full bg-[#2DD4BF] px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.22em] text-[#043F41] sm:inline-block">
            ADMIN
          </span>
        </div>

        {/* Live Realtime Indicator */}
        <span className="hidden items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D7ECE9] md:inline-flex">
          <Radio
            className={`h-3.5 w-3.5 ${
              realtimeConnected ? "text-[#2DD4BF] animate-pulse" : "text-white/40"
            }`}
          />
          {teacher.mode === "supabase" ? "REALTIME" : "DEMO LIVE"}
        </span>

        {/* Quick Create Exam Button */}
        <button
          type="button"
          onClick={onOpenCreateExam}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#2DD4BF]/50 bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#5EEAD4] transition-colors hover:bg-[#2DD4BF] hover:text-[#043F41]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden xs:inline sm:inline">TẠO ĐỀ</span>
        </button>
      </nav>

      {/* Theme / Mode / Lite Switcher */}
      <ThemeControls compact />

      {/* Teacher Profile + Logout Pill */}
      <div className="wt-pill-nav flex shrink-0 items-center gap-1.5 rounded-full py-1.5 pr-1.5 pl-2 text-[#EDF4F3]">
        <span className="hidden h-7 w-7 items-center justify-center rounded-full bg-[#EDF4F3] text-[#043F41] sm:flex">
          <ShieldCheck className="h-4 w-4" />
        </span>
        <span className="hidden max-w-[120px] truncate text-[11px] font-semibold text-[#F5FAFA] lg:inline">
          {teacher.email}
        </span>
        <motion.button
          type="button"
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.94 }}
          onClick={onSignOut}
          title="Đăng xuất"
          aria-label="Đăng xuất"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-white/12 text-[#FDA4AF] transition-colors hover:bg-[#9F1239] hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
        </motion.button>
      </div>
    </header>
  );
}
