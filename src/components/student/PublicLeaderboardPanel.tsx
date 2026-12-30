"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Clock,
  Crown,
  Flame,
  Loader2,
  Lock,
  Medal,
  ShieldCheck,
  Trophy,
  UserRound,
} from "lucide-react";
import type {
  PublicLeaderboardEntry,
  PublicLeaderboardResponse,
} from "@/lib/types";
import { examService, formatScore, formatSeconds } from "@/lib/examService";

interface PublicLeaderboardPanelProps {
  examId: string;
  /** Initial hint from PublicExam settings; when false, skips peer fetch immediately */
  enabledHint?: boolean;
  submissionId?: string;
  isPracticeMode?: boolean;
  onStatusResolved?: (status: {
    enabled: boolean;
    currentUserRank: number | null;
  }) => void;
}

const PODIUM_STYLES = [
  {
    rank: 1,
    label: "TOP 1",
    ring: "border-[#F59E0B]/60 bg-gradient-to-b from-[#FEF3C7]/25 to-transparent",
    badge: "bg-gradient-to-r from-[#F59E0B] to-[#FBBF24] text-[#043F41]",
    iconColor: "text-[#F59E0B]",
  },
  {
    rank: 2,
    label: "TOP 2",
    ring: "border-[#94A3B8]/55 bg-gradient-to-b from-[#E2E8F0]/20 to-transparent",
    badge: "bg-[#CBD5E1] text-[#0F172A]",
    iconColor: "text-[#94A3B8]",
  },
  {
    rank: 3,
    label: "TOP 3",
    ring: "border-[#D97706]/55 bg-gradient-to-b from-[#FDE68A]/18 to-transparent",
    badge: "bg-[#D97706] text-white",
    iconColor: "text-[#D97706]",
  },
] as const;

/**
 * Student-facing Public Leaderboard Panel:
 * - Strictly respects Admin toggle (`publicLeaderboard`). Never leaks emails/answers.
 * - Mobile-first stacked cards (zero horizontal overflow).
 * - Highlights Top 3 podium medals + current student's exact standing.
 * - First official attempt only (Quick Practice never enters rankings).
 */
export function PublicLeaderboardPanel({
  examId,
  enabledHint,
  submissionId,
  isPracticeMode = false,
  onStatusResolved,
}: PublicLeaderboardPanelProps) {
  const [loading, setLoading] = useState(Boolean(enabledHint !== false));
  const [data, setData] = useState<PublicLeaderboardResponse | null>(null);
  const [error, setError] = useState("");
  const onStatusResolvedRef = useRef(onStatusResolved);
  onStatusResolvedRef.current = onStatusResolved;

  useEffect(() => {
    if (!examId) return;

    // Respect Admin lock immediately — do NOT even query peer list when disabled
    if (enabledHint === false) {
      setLoading(false);
      setData({
        enabled: false,
        examCode: "",
        examTitle: "",
        totalRanked: 0,
        entries: [],
        currentUserEntry: null,
      });
      onStatusResolvedRef.current?.({ enabled: false, currentUserRank: null });
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError("");

    examService
      .getPublicLeaderboard(examId, submissionId)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        onStatusResolvedRef.current?.({
          enabled: res.enabled,
          currentUserRank: res.currentUserEntry?.rank ?? null,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Không tải được BXH");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [examId, enabledHint, submissionId]);

  if (loading) {
    return (
      <div className="wt-card-elevated flex items-center justify-center gap-2.5 rounded-2xl py-10">
        <Loader2 className="h-5 w-5 animate-spin text-[#0D9488]" />
        <span className="wt-card-muted text-xs font-bold uppercase tracking-[0.18em]">
          Đang tải bảng xếp hạng...
        </span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="wt-card-elevated rounded-2xl px-5 py-7 text-center">
        <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#E11D48]">
          {error}
        </span>
      </div>
    );
  }

  // Admin turned OFF public leaderboard
  if (!data || !data.enabled) {
    return (
      <div className="wt-card-elevated flex flex-col items-center justify-center gap-2.5 rounded-2xl px-6 py-8 text-center">
        <span className="wt-chip-soft flex h-11 w-11 items-center justify-center rounded-2xl">
          <Lock className="h-5 w-5 text-[#0D9488]" />
        </span>
        <p className="wt-card-text text-sm font-semibold">
          Bảng xếp hạng hiện đang tạm ẩn bởi giáo viên
        </p>
        <span className="wt-card-muted text-[11px] font-medium">
          Bạn vẫn xem đầy đủ điểm số, mục tiêu và sổ tay cá nhân của mình.
        </span>
      </div>
    );
  }

  if (data.entries.length === 0) {
    return (
      <div className="wt-card-elevated flex flex-col items-center justify-center gap-2 rounded-2xl px-6 py-8 text-center">
        <Trophy className="wt-card-muted h-7 w-7 opacity-60" />
        <p className="wt-card-text text-sm font-semibold">
          Chưa có lượt thi chính thức nào trên bảng xếp hạng
        </p>
      </div>
    );
  }

  const topThree = data.entries.slice(0, 3);
  const restEntries = data.entries.slice(3);
  const me = data.currentUserEntry;

  return (
    <div className="space-y-4">
      {/* Current User Highlight Banner */}
      {me && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2DD4BF]/50 bg-[#043F41] px-4 py-3 text-[#EDF4F3] shadow-md">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 items-center justify-center rounded-full bg-[#2DD4BF] px-3 font-display text-xs font-bold tracking-[0.1em] text-[#043F41]">
              HẠNG {me.rank} CỦA BẠN
            </span>
            <span className="text-xs font-semibold text-white/90">
              {me.displayName}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs font-bold">
            <span className="font-display text-base text-[#2DD4BF]">
              {formatScore(me.score)}đ
            </span>
            <span className="inline-flex items-center gap-1 text-white/75">
              <Clock className="h-3.5 w-3.5 text-[#5EEAD4]" />
              {formatSeconds(me.durationSeconds)}
            </span>
            {me.maxStreak > 0 && (
              <span className="inline-flex items-center gap-1 text-[#FDE68A]">
                <Flame className="h-3.5 w-3.5 text-[#FBBF24]" />x{me.maxStreak}
              </span>
            )}
          </div>
        </div>
      )}

      {/* TOP 3 PODIUM CARDS (Responsive: 1-col stacked on tiny mobile, 3-col podium on sm+) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {topThree.map((entry, idx) => {
          const style = PODIUM_STYLES[idx] ?? PODIUM_STYLES[2];
          return (
            <motion.div
              key={`${entry.rank}-${entry.displayName}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className={`wt-card-elevated relative flex flex-col justify-between gap-3 rounded-2xl border-2 p-4 shadow-md ${
                style.ring
              } ${entry.isCurrentUser ? "ring-2 ring-[#2DD4BF]" : ""}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-display text-[11px] font-bold tracking-[0.1em] ${style.badge}`}
                >
                  {idx === 0 ? (
                    <Crown className="h-3 w-3" />
                  ) : (
                    <Medal className="h-3 w-3" />
                  )}
                  {style.label}
                </span>

                {entry.isCurrentUser && (
                  <span className="rounded-full bg-[#043F41] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#2DD4BF]">
                    BẠN
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <p className="wt-card-text truncate text-sm font-bold">
                  {entry.displayName}
                </p>
                {entry.studentClass && (
                  <span className="wt-card-muted text-[11px] font-semibold">
                    Lớp {entry.studentClass}
                  </span>
                )}
              </div>

              <div className="flex items-end justify-between gap-2 border-t border-current/10 pt-2.5">
                <span className="wt-card-text font-display text-3xl font-bold leading-none">
                  {formatScore(entry.score)}
                </span>
                <div className="flex flex-col items-end gap-0.5 text-[11px] font-semibold">
                  <span className="wt-card-muted inline-flex items-center gap-1">
                    <Clock className="h-3 w-3 text-[#0D9488]" />
                    {formatSeconds(entry.durationSeconds)}
                  </span>
                  {entry.maxStreak > 0 && (
                    <span className="inline-flex items-center gap-1 text-[#D97706]">
                      <Flame className="h-3 w-3" />
                      Streak x{entry.maxStreak}
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* REMAINING RANKS (#4+) — Clean Mobile-Safe Stacked Cards */}
      {restEntries.length > 0 && (
        <div className="space-y-2">
          {restEntries.map((entry: PublicLeaderboardEntry) => (
            <div
              key={`${entry.rank}-${entry.displayName}`}
              className={`wt-card-elevated flex items-center justify-between gap-3 rounded-2xl px-4 py-3 shadow-xs transition-all ${
                entry.isCurrentUser
                  ? "ring-2 ring-[#2DD4BF] shadow-md"
                  : ""
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-display text-sm font-bold ${
                    entry.isCurrentUser
                      ? "bg-[#043F41] text-[#2DD4BF]"
                      : "wt-chip-soft"
                  }`}
                >
                  #{String(entry.rank).padStart(2, "0")}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="wt-card-text truncate text-sm font-bold">
                      {entry.displayName}
                    </span>
                    {entry.isCurrentUser && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#043F41] px-2 py-0.5 text-[10px] font-bold text-[#2DD4BF]">
                        <UserRound className="h-2.5 w-2.5" />
                        Hạng {entry.rank} của bạn
                      </span>
                    )}
                  </div>
                  <div className="wt-card-muted mt-0.5 flex flex-wrap items-center gap-2.5 text-[11px] font-semibold">
                    {entry.studentClass && <span>{entry.studentClass}</span>}
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-[#0D9488]" />
                      {formatSeconds(entry.durationSeconds)}
                    </span>
                    {entry.maxStreak > 0 && (
                      <span className="inline-flex items-center gap-1 text-[#D97706]">
                        <Flame className="h-3 w-3" />x{entry.maxStreak}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <span className="wt-card-text shrink-0 font-display text-2xl font-bold">
                {formatScore(entry.score)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Anti-Farming Fairness Micro-Note */}
      <div className="flex items-center justify-center gap-1.5 pt-1 text-center text-[10px] font-semibold uppercase tracking-[0.14em] text-[#B8E3DD]">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#2DD4BF]" />
        <span>
          {isPracticeMode
            ? "Chỉ tính lần thi chính thức đầu tiên · Lượt Ôn nhanh không vào BXH"
            : `Ghi nhận lần thi chính thức đầu tiên · ${data.totalRanked} thí sinh`}
        </span>
      </div>
    </div>
  );
}
