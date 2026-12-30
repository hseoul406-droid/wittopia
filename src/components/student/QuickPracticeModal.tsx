"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Clock,
  Flame,
  Loader2,
  Lock,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import type { PublicExam, PublicQuestion } from "@/lib/types";
import {
  calculateProportionalMinutes,
  loadWrongQuestionIds,
} from "@/lib/personalStore";

export type QuickPracticeSelectionMode = "random" | "wrong_first";

export interface QuickPracticeStartConfig {
  exam: PublicExam;
  questions: PublicQuestion[];
  durationMinutes: number;
  selectionMode: QuickPracticeSelectionMode;
}

interface QuickPracticeModalProps {
  open: boolean;
  exam: PublicExam | null;
  loading?: boolean;
  error?: string;
  onClose: () => void;
  onStart: (config: QuickPracticeStartConfig) => Promise<void>;
}

const COUNT_PRESETS = [5, 10, 15, 20, 30] as const;

function shuffleCopy<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function isScheduleLocked(exam: PublicExam): string | null {
  if (!exam.isLive) return "PHÒNG ĐANG KHÓA BỞI ADMIN";
  const now = Date.now();
  if (exam.settings.openAt) {
    const t = Date.parse(exam.settings.openAt);
    if (Number.isFinite(t) && now < t) return "CHƯA ĐẾN GIỜ MỞ PHÒNG";
  }
  if (exam.settings.closeAt) {
    const t = Date.parse(exam.settings.closeAt);
    if (Number.isFinite(t) && now > t) return "PHÒNG ĐÃ HẾT GIỜ";
  }
  return null;
}

export function QuickPracticeModal({
  open,
  exam,
  loading = false,
  error = "",
  onClose,
  onStart,
}: QuickPracticeModalProps) {
  const totalQuestions = exam?.questions.length ?? 0;
  const [questionCount, setQuestionCount] = useState(10);
  const [selectionMode, setSelectionMode] =
    useState<QuickPracticeSelectionMode>("random");
  const [priorWrongIds, setPriorWrongIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open || !exam) return;
    const total = exam.questions.length;
    setQuestionCount(Math.min(10, Math.max(1, total)));
    const savedWrong = loadWrongQuestionIds(exam.id).filter((id) =>
      exam.questions.some((q) => q.id === id)
    );
    setPriorWrongIds(savedWrong);
    setSelectionMode(savedWrong.length > 0 ? "wrong_first" : "random");
  }, [open, exam]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const availablePresets = useMemo(() => {
    if (!totalQuestions) return [];
    const list: number[] = COUNT_PRESETS.filter((n) => n <= totalQuestions);
    if (!list.includes(totalQuestions)) {
      list.push(totalQuestions);
    }
    return list;
  }, [totalQuestions]);

  const calculatedMinutes = useMemo(() => {
    if (!exam) return 2;
    return calculateProportionalMinutes(
      questionCount,
      totalQuestions,
      exam.settings.durationMinutes
    );
  }, [exam, questionCount, totalQuestions]);

  const lockReason = exam ? isScheduleLocked(exam) : "CHƯA CHỌN ĐỀ";

  const handleConfirmStart = async () => {
    if (!exam || lockReason || totalQuestions === 0) return;
    const targetCount = Math.max(1, Math.min(questionCount, totalQuestions));

    let picked: PublicQuestion[] = [];
    if (selectionMode === "wrong_first" && priorWrongIds.length > 0) {
      const wrongSet = new Set(priorWrongIds);
      const wrongPool = shuffleCopy(
        exam.questions.filter((q) => wrongSet.has(q.id))
      );
      const restPool = shuffleCopy(
        exam.questions.filter((q) => !wrongSet.has(q.id))
      );
      picked = [...wrongPool, ...restPool].slice(0, targetCount);
    } else {
      picked = shuffleCopy(exam.questions).slice(0, targetCount);
    }

    await onStart({
      exam,
      questions: picked,
      durationMinutes: calculatedMinutes,
      selectionMode,
    });
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#021C1E]/65 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 36, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 28, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="wt-card-elevated wt-safe-bottom relative z-10 w-full max-w-lg rounded-t-[30px] p-5 shadow-[0_28px_70px_rgba(2,24,26,0.5)] sm:rounded-[30px] sm:p-7"
          >
            {/* Mobile drag handle indicator */}
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-current opacity-20 sm:hidden" />

            {/* Top Header */}
            <div className="mb-5 flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#043F41] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#2DD4BF]">
                  <Sparkles className="h-3 w-3" />
                  Luyện nhanh • Không tính điểm
                </span>
                <h3 className="wt-card-text font-display text-2xl font-bold uppercase tracking-[0.04em]">
                  {exam ? `${exam.code} · ${exam.title}` : "Ôn nhanh tùy chỉnh"}
                </h3>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className="wt-chip-soft flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {lockReason ? (
              <div className="wt-passage-box flex flex-col items-center gap-2.5 rounded-2xl !border-l-0 border border-[#FB7185]/35 py-7 text-center">
                <Lock className="h-6 w-6 text-[#E11D48]" />
                <span className="wt-card-text text-xs font-bold uppercase tracking-[0.18em]">
                  {lockReason}
                </span>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Question Count Selector */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="wt-card-muted inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em]">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-[#0D9488]" />
                      Số lượng câu
                    </span>
                    <span className="wt-card-text font-display text-2xl font-bold">
                      {questionCount}
                      <span className="wt-card-muted text-sm font-medium">
                        /{totalQuestions}
                      </span>
                    </span>
                  </div>

                  {/* Quick Pill Presets */}
                  <div className="flex flex-wrap gap-2">
                    {availablePresets.map((n) => {
                      const active = questionCount === n;
                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setQuestionCount(n)}
                          className={`min-h-[40px] rounded-full px-4 font-display text-sm font-bold tracking-[0.06em] transition-all ${
                            active
                              ? "bg-[#043F41] text-[#2DD4BF] shadow-sm"
                              : "wt-chip-soft hover:opacity-90"
                          }`}
                        >
                          {n === totalQuestions ? `Tất cả (${n})` : `${n} câu`}
                        </button>
                      );
                    })}
                  </div>

                  {/* Smooth Range Slider */}
                  {totalQuestions > 1 && (
                    <input
                      type="range"
                      min={1}
                      max={totalQuestions}
                      value={questionCount}
                      onChange={(e) => setQuestionCount(Number(e.target.value))}
                      aria-label="Chọn số câu ôn nhanh"
                      className="h-2 w-full cursor-pointer accent-[#0D9488]"
                    />
                  )}
                </div>

                {/* Question Sampling Mode */}
                <div className="space-y-2">
                  <span className="wt-card-muted text-[11px] font-bold uppercase tracking-[0.18em]">
                    Cách lấy câu hỏi
                  </span>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setSelectionMode("random")}
                      className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3.5 text-xs font-bold transition-all ${
                        selectionMode === "random"
                          ? "wt-option-tile-active shadow-sm"
                          : "wt-option-tile"
                      }`}
                    >
                      <Shuffle className="h-4 w-4 shrink-0" />
                      Ngẫu nhiên
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectionMode("wrong_first")}
                      className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3.5 text-xs font-bold transition-all ${
                        selectionMode === "wrong_first"
                          ? "wt-option-tile-active shadow-sm"
                          : "wt-option-tile"
                      }`}
                    >
                      <Flame className="h-4 w-4 shrink-0" />
                      <span>Ưu tiên câu từng sai</span>
                      {priorWrongIds.length > 0 && (
                        <span className="rounded-full bg-[#2DD4BF] px-2 py-0.5 text-[10px] font-bold text-[#043F41]">
                          {priorWrongIds.length}
                        </span>
                      )}
                    </button>
                  </div>
                </div>

                {/* Auto-calculated Proportional Duration Summary */}
                <div className="wt-passage-box flex items-center justify-between gap-3 rounded-2xl !border-l-0 border border-current/10 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-[#0D9488]" />
                    <span className="wt-card-text text-xs font-bold uppercase tracking-[0.14em]">
                      Thời gian dự kiến
                    </span>
                  </div>
                  <span className="rounded-full bg-[#043F41] px-3.5 py-1 font-display text-sm font-bold tracking-[0.08em] text-[#2DD4BF]">
                    {calculatedMinutes} PHÚT
                  </span>
                </div>

                {error && (
                  <div className="rounded-2xl bg-[#FB7185]/15 px-4 py-2.5 text-center text-xs font-bold uppercase tracking-[0.16em] text-[#E11D48]">
                    {error}
                  </div>
                )}

                {/* Launch Quick Practice CTA */}
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleConfirmStart()}
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#2DD4BF] px-6 text-sm font-bold uppercase tracking-[0.16em] text-[#043F41] shadow-[0_12px_28px_rgba(45,212,191,0.35)] transition-transform hover:bg-[#5EEAD4] active:scale-[0.98] disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <>
                      Bắt đầu ôn nhanh
                      <ArrowRight className="h-4 w-4 stroke-[2.5]" />
                    </>
                  )}
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
