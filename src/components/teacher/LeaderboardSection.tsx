"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  Clock,
  Download,
  Search,
  Trash2,
  Trophy,
  Zap,
} from "lucide-react";
import type { Exam, LeaderboardSort, StudentSubmission } from "@/lib/types";
import {
  exportSubmissionsToCSV,
  formatScore,
  formatSeconds,
} from "@/lib/examService";

interface LeaderboardSectionProps {
  exam: Exam;
  submissions: StudentSubmission[];
  onDeleteSubmission: (submissionId: string) => Promise<void>;
}

export function LeaderboardSection({
  exam,
  submissions,
  onDeleteSubmission,
}: LeaderboardSectionProps) {
  const [sortBy, setSortBy] = useState<LeaderboardSort>("score");
  const [query, setQuery] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const sortedSubmissions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = submissions.filter(
      (s) =>
        !q ||
        s.studentName.toLowerCase().includes(q) ||
        s.studentClass.toLowerCase().includes(q)
    );

    return [...filtered].sort((a, b) => {
      if (sortBy === "tabLeaves") {
        if (b.tabLeaves !== a.tabLeaves) return b.tabLeaves - a.tabLeaves;
        return b.score - a.score;
      }

      if (a.status !== b.status) return a.status === "submitted" ? -1 : 1;

      if (sortBy === "fastest") {
        if (a.durationSeconds !== b.durationSeconds) {
          return a.durationSeconds - b.durationSeconds;
        }
        return b.score - a.score;
      }

      if (b.score !== a.score) return b.score - a.score;
      return a.durationSeconds - b.durationSeconds;
    });
  }, [submissions, sortBy, query]);

  const sortOptions: { id: LeaderboardSort; label: string; icon: React.ReactNode }[] = [
    { id: "score", label: "ĐIỂM CAO", icon: <Trophy className="h-3.5 w-3.5" /> },
    { id: "fastest", label: "NỘP SỚM", icon: <Zap className="h-3.5 w-3.5" /> },
    { id: "tabLeaves", label: "RỜI TAB", icon: <AlertTriangle className="h-3.5 w-3.5" /> },
  ];

  const officialRankMap = useMemo(() => {
    const map = new Map<string, number>();
    submissions
      .filter((s) => s.status === "submitted")
      .sort((a, b) =>
        b.score !== a.score ? b.score - a.score : a.durationSeconds - b.durationSeconds
      )
      .forEach((s, i) => map.set(s.id, i + 1));
    return map;
  }, [submissions]);

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteSubmission(id);
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  return (
    <section className="relative rounded-[30px] border border-white/25 bg-[#043F41] p-5 text-[#EDF4F3] shadow-[0_24px_42px_rgba(4,63,65,0.22)] sm:p-7">
      <div className="pointer-events-none absolute inset-3.5 rounded-[22px] border border-white/18" />

      <div className="relative z-10 space-y-5">
        {/* Toolbar Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#EDF4F3] px-4 py-1.5 text-[10px] font-bold uppercase tracking-[0.24em] text-[#043F41]">
              XẾP HẠNG & GIÁM SÁT
            </span>
            <span className="font-display text-base font-bold tracking-[0.12em] text-[#8AC4BE]">
              {String(sortedSubmissions.length).padStart(2, "0")}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-full border border-white/25 bg-[#064C4F] px-3 py-1.5">
              <Search className="mr-1.5 h-3.5 w-3.5 text-[#8AC4BE]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tên / lớp..."
                className="w-24 bg-transparent text-xs font-medium text-[#F5FAFA] placeholder:text-[#8AC4BE] focus:w-36 focus:outline-none transition-all sm:w-28"
              />
            </div>

            <div className="flex items-center gap-1 rounded-full border border-white/20 bg-[#033234] p-1">
              {sortOptions.map((opt) => {
                const active = sortBy === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSortBy(opt.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] transition-all ${
                      active
                        ? "bg-[#2DD4BF] text-[#043F41]"
                        : "text-[#CBE3E0] hover:text-white"
                    }`}
                  >
                    {opt.icon}
                    <span className="hidden sm:inline">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => exportSubmissionsToCSV(exam, submissions)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F5FAFA] px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#043F41] shadow-md transition-all hover:bg-[#2DD4BF] active:scale-95"
            >
              <Download className="h-3.5 w-3.5" />
              XUẤT EXCEL
            </button>
          </div>
        </div>

        {/* Stacked Pill Rows */}
        {sortedSubmissions.length === 0 ? (
          <div className="flex h-36 items-center justify-center rounded-2xl border border-dashed border-white/20 text-xs font-semibold uppercase tracking-[0.24em] text-[#9ED1CC]">
            CHƯA CÓ THÍ SINH
          </div>
        ) : (
          <div className="space-y-2.5">
            {sortedSubmissions.map((sub, idx) => {
              const isLive = sub.status === "in_progress";
              const rank = officialRankMap.get(sub.id);
              const isTop3 = !isLive && rank !== undefined && rank <= 3;

              const barPercent = isLive
                ? Math.round(
                    (Object.keys(sub.answers).length / (sub.totalQuestions || 1)) * 100
                  )
                : Math.round((sub.score / 10) * 100);

              const isConfirming = confirmDeleteId === sub.id;

              return (
                <motion.div
                  key={sub.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(idx * 0.025, 0.2) }}
                  className="grid grid-cols-12 items-center gap-2.5 rounded-[22px] bg-[#F2F8F7] px-4 py-3 text-[#043F41] shadow-[0_8px_20px_rgba(2,26,28,0.2)] sm:rounded-full sm:px-5"
                >
                  {/* Rank / Live Pill */}
                  <div className="col-span-3 flex items-center sm:col-span-1">
                    {isLive ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D1FAE5] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#047857]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#10B981] animate-ping" />
                        LIVE
                      </span>
                    ) : (
                      <span
                        className={`flex h-8 w-10 items-center justify-center rounded-full font-display text-sm font-bold tracking-[0.06em] ${
                          isTop3
                            ? "bg-[#043F41] text-[#2DD4BF]"
                            : "bg-[#DCEAE7] text-[#043F41]"
                        }`}
                      >
                        #{String(rank ?? idx + 1).padStart(2, "0")}
                      </span>
                    )}
                  </div>

                  {/* Student Name + Class Chip */}
                  <div className="col-span-9 flex items-center gap-2 min-w-0 sm:col-span-3">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        isLive ? "bg-[#10B981] animate-pulse" : "bg-[#043F41]"
                      }`}
                    />
                    <span className="truncate text-sm font-bold text-[#043F41]">
                      {sub.studentName}
                    </span>
                    {sub.studentClass && (
                      <span className="shrink-0 rounded-full bg-[#DCEAE7] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#043F41]/80">
                        {sub.studentClass}
                      </span>
                    )}
                  </div>

                  {/* Visual Score Progress Bar */}
                  <div className="col-span-6 flex items-center gap-3 sm:col-span-4">
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#D5E6E3]">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(4, barPercent)}%` }}
                        transition={{ duration: 0.5, ease: "easeOut" }}
                        className={`h-full rounded-full ${
                          isLive
                            ? "bg-gradient-to-r from-[#10B981] to-[#34D399]"
                            : sub.score >= 8
                            ? "bg-gradient-to-r from-[#043F41] to-[#2DD4BF]"
                            : sub.score >= 5
                            ? "bg-[#064C4F]"
                            : "bg-[#E11D48]"
                        }`}
                      />
                    </div>
                    <span className="w-12 text-right font-display text-xl font-bold text-[#043F41]">
                      {isLive
                        ? `${Object.keys(sub.answers).length}/${sub.totalQuestions}`
                        : formatScore(sub.score)}
                    </span>
                  </div>

                  {/* Duration */}
                  <div className="col-span-3 flex items-center justify-end sm:col-span-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E3EEEC] px-2.5 py-1 text-xs font-semibold text-[#043F41]">
                      <Clock className="h-3 w-3 text-[#064C4F]" />
                      {formatSeconds(sub.durationSeconds)}
                    </span>
                  </div>

                  {/* Tab-leave Badge + Delete Cheating Attempt Action */}
                  <div className="col-span-3 flex items-center justify-end gap-1.5 sm:col-span-2">
                    {sub.tabLeaves === 0 ? (
                      <span
                        title="Không rời tab"
                        className="inline-flex items-center gap-1 rounded-full bg-[#E3EEEC] px-2.5 py-1 text-xs font-bold text-[#064C4F]/65"
                      >
                        <Check className="h-3.5 w-3.5 text-[#0D9488]" />0
                      </span>
                    ) : (
                      <span
                        title="Số lần rời tab"
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                          sub.tabLeaves >= 3
                            ? "bg-[#FFE4E6] text-[#BE123C]"
                            : "bg-[#FEF3C7] text-[#B45309]"
                        }`}
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {sub.tabLeaves}
                      </span>
                    )}

                    {isConfirming ? (
                      <button
                        type="button"
                        disabled={deletingId === sub.id}
                        onClick={() => void handleConfirmDelete(sub.id)}
                        onMouseLeave={() => setConfirmDeleteId(null)}
                        className="rounded-full bg-[#BE123C] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white transition-colors hover:bg-[#9F1239]"
                      >
                        XÓA?
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(sub.id)}
                        title="Xóa bài làm"
                        aria-label="Xóa bài làm"
                        className="flex h-7 w-7 items-center justify-center rounded-full text-[#043F41]/40 transition-colors hover:bg-[#FFE4E6] hover:text-[#BE123C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
