"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Layers,
  Pencil,
  Plus,
  Power,
  Repeat,
  RotateCcw,
} from "lucide-react";
import type { Exam, StudentSubmission } from "@/lib/types";
import { computeRoomStats } from "@/lib/examService";
import { NotchedBox } from "@/components/ui/NotchedBox";
import { RibbonTitle } from "@/components/ui/RibbonTitle";
import { ScoreChartCard } from "./ScoreChartCard";
import { LeaderboardSection } from "./LeaderboardSection";

interface TeacherDashboardProps {
  exams: Exam[];
  submissions: StudentSubmission[];
  selectedExamId: string;
  isDemoMode: boolean;
  onSelectExam: (examId: string) => void;
  onOpenCreate: () => void;
  onOpenEdit: (exam: Exam) => void;
  onToggleLive: (examId: string) => Promise<void>;
  onDeleteSubmission: (submissionId: string) => Promise<void>;
  onResetDemo?: () => Promise<void>;
}

export function TeacherDashboard({
  exams,
  submissions,
  selectedExamId,
  isDemoMode,
  onSelectExam,
  onOpenCreate,
  onOpenEdit,
  onToggleLive,
  onDeleteSubmission,
  onResetDemo,
}: TeacherDashboardProps) {
  const [copied, setCopied] = useState(false);

  const activeExam = useMemo(
    () => exams.find((e) => e.id === selectedExamId) ?? exams[0] ?? null,
    [exams, selectedExamId]
  );

  const roomSubmissions = useMemo(
    () =>
      activeExam ? submissions.filter((s) => s.examId === activeExam.id) : [],
    [activeExam, submissions]
  );

  const stats = useMemo(() => computeRoomStats(roomSubmissions), [roomSubmissions]);

  const handleCopyCode = async () => {
    if (!activeExam) return;
    try {
      await navigator.clipboard.writeText(activeExam.code);
    } catch {
      // Clipboard fallback ignored
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (!activeExam) {
    return (
      <div className="mx-auto flex min-h-[55vh] w-full max-w-6xl flex-col items-center justify-center gap-4 px-4">
        <button
          type="button"
          onClick={onOpenCreate}
          className="inline-flex items-center gap-2 rounded-full bg-[#043F41] px-7 py-3.5 text-xs font-bold uppercase tracking-[0.22em] text-[#2DD4BF] shadow-xl"
        >
          <Plus className="h-4 w-4" />
          TẠO ĐỀ ĐẦU TIÊN
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 pt-6 sm:px-6">
      {/* TOP ROOM SWITCHER PILL STRIP */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {exams.map((exam) => {
            const isSelected = exam.id === activeExam.id;
            return (
              <button
                key={exam.id}
                type="button"
                onClick={() => onSelectExam(exam.id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold uppercase tracking-[0.16em] transition-all ${
                  isSelected
                    ? "bg-[#043F41] text-[#F5FAFA] shadow-[0_10px_22px_rgba(4,63,65,0.22)]"
                    : "border border-[#043F41]/18 bg-[#F2F8F7] text-[#043F41] hover:border-[#043F41]"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    exam.isLive
                      ? "bg-[#2DD4BF] animate-pulse"
                      : "bg-[#043F41]/30"
                  }`}
                />
                <span>{exam.code}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {isDemoMode && onResetDemo && (
            <button
              type="button"
              onClick={() => void onResetDemo()}
              title="Khôi phục dữ liệu mẫu"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#043F41]/20 bg-[#F2F8F7] text-[#043F41] transition-colors hover:bg-[#043F41] hover:text-[#2DD4BF]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenCreate}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#043F41] px-4 py-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#2DD4BF] shadow-md transition-all hover:bg-[#064C4F] active:scale-95"
          >
            <Plus className="h-3.5 w-3.5" />
            TẠO ĐỀ
          </button>
        </div>
      </div>

      {/* ROW 1: CUTOUT BENTO GRID (LIVE ROOM + SCORE DISTRIBUTION) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <NotchedBox
            notch="bottom-right"
            radius={30}
            notchRadius={18}
            notchSize={{ w: 72, h: 72 }}
            strokeColor="rgba(255,255,255,0.28)"
            dropShadow="drop-shadow(0 24px 40px rgba(4, 63, 65, 0.24))"
            className="h-full"
            innerClassName="bg-gradient-to-br from-[#043F41] via-[#05484B] to-[#033133] p-6 sm:p-7 text-[#EDF4F3]"
            notchOverlay={
              <motion.button
                type="button"
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.94 }}
                onClick={onOpenCreate}
                title="Tạo đề mới"
                className="absolute right-0 bottom-0 z-20 flex h-[60px] w-[60px] items-center justify-center rounded-[20px] border border-white/40 bg-[#2DD4BF] text-[#043F41] shadow-[0_12px_24px_rgba(45,212,191,0.34)] transition-colors hover:bg-[#5EEAD4]"
              >
                <Plus className="h-6 w-6 stroke-[2.5]" />
              </motion.button>
            }
          >
            <div className="pointer-events-none absolute inset-3.5 rounded-[22px] border border-white/18" />

            <div className="relative z-10 flex h-full flex-col justify-between gap-5">
              {/* Top Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onToggleLive(activeExam.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.22em] transition-all ${
                      activeExam.isLive
                        ? "bg-[#10B981]/20 text-[#6EE7B7] ring-1 ring-[#10B981]/50"
                        : "bg-white/10 text-[#9FBDBA] ring-1 ring-white/20"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        activeExam.isLive ? "bg-[#34D399] animate-pulse" : "bg-white/40"
                      }`}
                    />
                    {activeExam.isLive ? "LIVE" : "ĐÃ ĐÓNG"}
                    <Power className="ml-0.5 h-3 w-3" />
                  </button>

                  <span className="max-w-[160px] truncate text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9ED1CC]">
                    {activeExam.title}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenEdit(activeExam)}
                  className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-[#064C4F] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#EDF4F3] transition-colors hover:bg-white hover:text-[#043F41]"
                >
                  <Pencil className="h-3 w-3" />
                  SỬA
                </button>
              </div>

              {/* Monumental 1-Tap Copy Room Code */}
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="group flex flex-col items-center justify-center rounded-2xl py-2 transition-transform active:scale-[0.98]"
              >
                <RibbonTitle
                  title={activeExam.code}
                  ribbon={copied ? "ĐÃ COPY" : "MÃ PHÒNG"}
                  size="room"
                />
                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.22em] text-[#D7ECE9] transition-colors group-hover:bg-[#2DD4BF] group-hover:text-[#043F41]">
                    {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copied ? "ĐÃ COPY" : "COPY MÃ"}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-[#064C4F]/80 px-2.5 py-1 text-[10px] font-bold text-[#CBE3E0]">
                    <Clock className="h-3 w-3 text-[#2DD4BF]" />
                    {activeExam.settings.durationMinutes}p
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-[#064C4F]/80 px-2.5 py-1 text-[10px] font-bold text-[#CBE3E0]">
                    <Layers className="h-3 w-3 text-[#2DD4BF]" />
                    {activeExam.questions.length} CÂU
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-[#064C4F]/80 px-2.5 py-1 text-[10px] font-bold text-[#CBE3E0]">
                    <Repeat className="h-3 w-3 text-[#2DD4BF]" />
                    {activeExam.settings.maxAttempts === 0
                      ? "∞"
                      : `${activeExam.settings.maxAttempts} LẦN`}
                  </span>
                </div>
              </button>

              {/* 3 Compact Elevated Mint Live Stat Tiles */}
              <div className="grid grid-cols-3 gap-2.5 pb-16 sm:pb-0 sm:pr-20">
                <div className="rounded-2xl bg-[#F2F8F7] px-3 py-2.5 text-[#043F41] shadow-md">
                  <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.18em] text-[#043F41]/60">
                    <span className="h-2 w-2 rounded-full bg-[#10B981] animate-pulse" />
                    ĐANG LÀM
                  </div>
                  <div className="mt-0.5 font-display text-3xl font-bold leading-none text-[#043F41]">
                    {String(stats.activeCount).padStart(2, "0")}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#F2F8F7] px-3 py-2.5 text-[#043F41] shadow-md">
                  <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.18em] text-[#043F41]/60">
                    <CheckCircle2 className="h-2.5 w-2.5 text-[#0D9488]" />
                    ĐÃ NỘP
                  </div>
                  <div className="mt-0.5 font-display text-3xl font-bold leading-none text-[#043F41]">
                    {String(stats.submittedCount).padStart(2, "0")}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#F2F8F7] px-3 py-2.5 text-[#043F41] shadow-md">
                  <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.18em] text-[#043F41]/60">
                    <AlertTriangle className="h-2.5 w-2.5 text-[#D97706]" />
                    RỜI TAB
                  </div>
                  <div className="mt-0.5 font-display text-3xl font-bold leading-none text-[#043F41]">
                    {String(stats.totalTabLeaves).padStart(2, "0")}
                  </div>
                </div>
              </div>
            </div>
          </NotchedBox>
        </div>

        <div className="lg:col-span-6">
          <ScoreChartCard stats={stats} />
        </div>
      </div>

      {/* ROW 2: LEADERBOARD & PROCTORING */}
      <LeaderboardSection
        exam={activeExam}
        submissions={roomSubmissions}
        onDeleteSubmission={onDeleteSubmission}
      />
    </div>
  );
}
