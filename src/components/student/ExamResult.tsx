"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  Clock,
  Flame,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Lock,
  NotebookPen,
  RotateCcw,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  XCircle,
} from "lucide-react";
import type {
  ExamSessionMeta,
  GradedQuestionReview,
  OptionKey,
  PublicExam,
  StatementKey,
  SubmitExamResult,
} from "@/lib/types";
import { formatScore, formatSeconds } from "@/lib/examService";
import {
  isQuestionAnswered,
  OPTION_KEYS,
  STATEMENT_KEYS,
} from "@/lib/grading";
import {
  appendAttemptHistory,
  loadAllMemoryNotes,
  saveMemoryNote,
  syncWrongQuestionHistory,
  type AttemptHistoryEntry,
} from "@/lib/personalStore";
import { NotchedBox } from "@/components/ui/NotchedBox";
import { RibbonTitle } from "@/components/ui/RibbonTitle";
import { MathText } from "@/components/ui/MathText";
import { useTheme } from "@/components/theme/ThemeProvider";
import {
  WrongQuestionsPractice,
  type PracticeItem,
} from "./WrongQuestionsPractice";
import {
  sortWrongItemsSmartly,
  WrongCardSwipeModal,
  type SwipeWrongCardItem,
} from "./WrongCardSwipeModal";
import {
  AchievementCardModal,
  type AchievementCardData,
} from "./AchievementCardModal";
import { PublicLeaderboardPanel } from "./PublicLeaderboardPanel";

interface ExamResultProps {
  exam: PublicExam;
  result: SubmitExamResult;
  sessionMeta?: ExamSessionMeta;
  onBackToLobby: () => void;
  onRetry?: () => void;
}

export function ExamResult({
  exam,
  result,
  sessionMeta,
  onBackToLobby,
  onRetry,
}: ExamResultProps) {
  const { submission, rank, showAnswers, review } = result;
  const { lite } = useTheme();

  const mode = sessionMeta?.mode ?? "official";
  const isPractice = mode === "quick_practice";
  const lessonLabel = sessionMeta?.lessonLabel ?? null;
  const goalScore = sessionMeta?.goalScore ?? null;
  const maxStreak = sessionMeta?.maxStreak ?? 0;

  // Live-synced public leaderboard visibility & rank (strictly honors Admin setting)
  const [leaderboardEnabled, setLeaderboardEnabled] = useState(
    Boolean(exam.settings.publicLeaderboard)
  );
  const [resolvedRank, setResolvedRank] = useState<number>(rank);

  useEffect(() => {
    setLeaderboardEnabled(Boolean(exam.settings.publicLeaderboard));
    setResolvedRank(rank);
  }, [exam.id, exam.settings.publicLeaderboard, rank]);

  const effectiveRank = leaderboardEnabled ? resolvedRank : 0;
  const hideRank = Boolean(
    sessionMeta?.hideRank || isPractice || !leaderboardEnabled || effectiveRank <= 0
  );

  const [swipeModalOpen, setSwipeModalOpen] = useState(false);
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [practiceDrillMode, setPracticeDrillMode] = useState(false);

  // Tier 3 section switcher: Sổ tay câu sai (collapsible) | Bảng xếp hạng công khai
  const [tier3Section, setTier3Section] = useState<"notebook" | "leaderboard">(
    exam.settings.publicLeaderboard ? "leaderboard" : "notebook"
  );
  const [notebookOpen, setNotebookOpen] = useState(false);
  const [notebookTab, setNotebookTab] = useState<"wrong" | "all">("wrong");
  const [expandedQuestionId, setExpandedQuestionId] = useState<string | null>(
    null
  );
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [attemptHistory, setAttemptHistory] = useState<AttemptHistoryEntry[]>(
    []
  );

  const confettiFiredRef = useRef<string | null>(null);
  const recordedSubmissionRef = useRef<string | null>(null);

  const reviewMap = useMemo(() => {
    const map = new Map<string, GradedQuestionReview>();
    for (const item of review) {
      map.set(item.questionId, item);
    }
    return map;
  }, [review]);

  // Build smart-sorted wrong & unanswered entries
  const wrongEntries = useMemo<SwipeWrongCardItem[]>(() => {
    const list: SwipeWrongCardItem[] = [];
    const confMap = sessionMeta?.confidenceMap ?? {};
    exam.questions.forEach((question, originalIndex) => {
      const rev = reviewMap.get(question.id);
      if (rev?.isCorrect) return;
      const qType = question.type || "MCQ";
      const answered = isQuestionAnswered(qType, rev?.studentAnswer);
      const category: SwipeWrongCardItem["category"] = !answered
        ? "unanswered"
        : (rev?.earnedCredit ?? 0) > 0
        ? "partial"
        : "wrong";
      list.push({
        question,
        originalIndex,
        review: rev,
        confidence: confMap[question.id],
        category,
      });
    });
    return sortWrongItemsSmartly(list);
  }, [exam.questions, reviewMap, sessionMeta?.confidenceMap]);

  const sureButWrongCount = useMemo(
    () => wrongEntries.filter((e) => e.confidence === "sure").length,
    [wrongEntries]
  );

  const practiceItems = useMemo<PracticeItem[]>(() => {
    return wrongEntries
      .filter(
        (
          entry
        ): entry is SwipeWrongCardItem & { review: GradedQuestionReview } =>
          Boolean(entry.review)
      )
      .map((entry) => ({
        question: entry.question,
        originalIndex: entry.originalIndex,
        review: entry.review,
      }));
  }, [wrongEntries]);

  // Hydrate notes + record personal attempt history & wrong history once per submission
  useEffect(() => {
    setNotesMap(loadAllMemoryNotes());

    if (recordedSubmissionRef.current === submission.id) return;
    recordedSubmissionRef.current = submission.id;

    const wrongIds = wrongEntries.map((e) => e.question.id);
    const correctIds = exam.questions
      .filter((q) => reviewMap.get(q.id)?.isCorrect)
      .map((q) => q.id);
    syncWrongQuestionHistory(exam.id, wrongIds, correctIds);

    const historyScopeId = lessonLabel ? `${exam.id}::${lessonLabel}` : exam.id;
    const updatedHistory = appendAttemptHistory(
      historyScopeId,
      submission.studentName,
      {
        id: submission.id,
        score: submission.score,
        correctCount: submission.correctCount,
        totalQuestions: submission.totalQuestions,
        maxStreak,
        durationSeconds: submission.durationSeconds,
        mode,
        timestamp: submission.submittedAt || new Date().toISOString(),
      }
    );
    setAttemptHistory(updatedHistory);
  }, [
    exam.id,
    exam.questions,
    lessonLabel,
    maxStreak,
    mode,
    reviewMap,
    submission.correctCount,
    submission.durationSeconds,
    submission.id,
    submission.score,
    submission.studentName,
    submission.submittedAt,
    submission.totalQuestions,
    wrongEntries,
  ]);

  // Lightweight confetti when score >= 8.0
  useEffect(() => {
    if (submission.score < 8) return;
    if (confettiFiredRef.current === submission.id) return;
    confettiFiredRef.current = submission.id;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (lite || reducedMotion) return;

    const colors = ["#2DD4BF", "#10B981", "#5EEAD4", "#FDE047", "#FFFFFF"];

    const t1 = window.setTimeout(() => {
      void confetti({
        particleCount: 40,
        angle: 62,
        spread: 54,
        origin: { x: 0.1, y: 0.68 },
        colors,
        disableForReducedMotion: true,
      });
      void confetti({
        particleCount: 40,
        angle: 118,
        spread: 54,
        origin: { x: 0.9, y: 0.68 },
        colors,
        disableForReducedMotion: true,
      });
    }, 220);

    const t2 = window.setTimeout(() => {
      void confetti({
        particleCount: 32,
        spread: 68,
        origin: { x: 0.5, y: 0.56 },
        colors,
        disableForReducedMotion: true,
      });
    }, 540);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [submission.id, submission.score, lite]);

  // Goal score comparison calculation
  const goalBadge = useMemo(() => {
    if (goalScore === null) return null;
    const diff = Math.round((submission.score - goalScore) * 100) / 100;
    if (diff > 0) {
      return {
        achieved: true,
        text: `Vượt mục tiêu +${diff}đ`,
      };
    }
    if (diff === 0) {
      return {
        achieved: true,
        text: `Đạt đúng mục tiêu ${goalScore.toFixed(1)}đ`,
      };
    }
    const questionsNeeded = Math.max(
      1,
      Math.ceil(
        ((goalScore - submission.score) / 10) *
          Math.max(1, submission.totalQuestions)
      )
    );
    return {
      achieved: false,
      text: `Cách mục tiêu ${questionsNeeded} câu`,
    };
  }, [goalScore, submission.score, submission.totalQuestions]);

  // Delta compared to immediately previous attempt on same exam
  const previousAttemptDelta = useMemo(() => {
    if (attemptHistory.length < 2) return null;
    const prev = attemptHistory[attemptHistory.length - 2];
    const curr = attemptHistory[attemptHistory.length - 1];
    return Math.round((curr.score - prev.score) * 100) / 100;
  }, [attemptHistory]);

  const cardData = useMemo<AchievementCardData>(() => {
    const dt = new Date(submission.submittedAt || Date.now());
    const dateLabel = `${String(dt.getDate()).padStart(2, "0")}/${String(
      dt.getMonth() + 1
    ).padStart(2, "0")}/${dt.getFullYear()}`;
    return {
      examTitle: exam.title,
      examCode: exam.code,
      subject: exam.subject,
      studentName: submission.studentName,
      studentClass: submission.studentClass,
      score: submission.score,
      correctCount: submission.correctCount,
      totalQuestions: submission.totalQuestions,
      durationSeconds: submission.durationSeconds,
      maxStreak,
      goalScore,
      rank: effectiveRank,
      hideRank,
      mode,
      lessonLabel,
      dateLabel,
    };
  }, [
    effectiveRank,
    exam.code,
    exam.subject,
    exam.title,
    goalScore,
    hideRank,
    lessonLabel,
    maxStreak,
    mode,
    submission.correctCount,
    submission.durationSeconds,
    submission.score,
    submission.studentClass,
    submission.studentName,
    submission.submittedAt,
    submission.totalQuestions,
  ]);

  const canPracticeDrill = showAnswers && practiceItems.length > 0;

  if (practiceDrillMode && canPracticeDrill) {
    return (
      <WrongQuestionsPractice
        examId={exam.id}
        examCode={exam.code}
        items={practiceItems}
        onExit={() => {
          setPracticeDrillMode(false);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    );
  }

  const accuracy = Math.round((submission.score / 10) * 100);
  const ribbonLabel =
    submission.score >= 9
      ? "XUẤT SẮC"
      : submission.score >= 7.5
      ? "TỐT"
      : submission.score >= 5
      ? "ĐẠT"
      : "CỐ GẮNG";

  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - accuracy / 100);

  const canRetry =
    Boolean(onRetry) && (isPractice || exam.settings.maxAttempts !== 1);

  const listToRender =
    notebookTab === "wrong"
      ? wrongEntries
      : exam.questions.map((question, originalIndex) => {
          const rev = reviewMap.get(question.id);
          const answered = isQuestionAnswered(
            question.type || "MCQ",
            rev?.studentAnswer
          );
          return {
            question,
            originalIndex,
            review: rev,
            confidence: sessionMeta?.confidenceMap?.[question.id],
            category: rev?.isCorrect
              ? ("correct" as const)
              : !answered
              ? ("unanswered" as const)
              : (rev?.earnedCredit ?? 0) > 0
              ? ("partial" as const)
              : ("wrong" as const),
          };
        });

  const handleUpdateNote = (questionId: string, val: string) => {
    saveMemoryNote(questionId, val);
    setNotesMap((prev) => ({ ...prev, [questionId]: val }));
  };

  return (
    <div className="wt-safe-x mx-auto w-full max-w-4xl space-y-5 pt-5 pb-14 sm:space-y-6 sm:pt-6">
      {/* =====================================================================
          TIER 1: SCORE + GOAL COMPARISON + MINI PROGRESS HISTORY
         ===================================================================== */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <NotchedBox
          notch="bottom-right"
          radius={30}
          notchRadius={18}
          notchSize={{ w: 136, h: 56 }}
          strokeColor="var(--wt-surface-border)"
          dropShadow="drop-shadow(0 24px 40px rgba(4, 63, 65, 0.24))"
          innerClassName="wt-surface-deep p-6 text-[#EDF4F3] sm:p-8"
          notchOverlay={
            <button
              type="button"
              onClick={onBackToLobby}
              className="wt-card-elevated absolute right-0 bottom-0 z-20 inline-flex h-[46px] w-[126px] items-center justify-center gap-1.5 rounded-full text-xs font-bold uppercase tracking-[0.16em] shadow-lg transition-transform hover:scale-[1.03] active:scale-95"
            >
              <ArrowLeft className="h-4 w-4" />
              VỀ SẢNH
            </button>
          }
        >
          <div className="pointer-events-none absolute inset-4 rounded-[22px] border border-white/16" />

          <div className="relative z-10 space-y-5">
            {/* Top Context Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {isPractice ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2DD4BF]/20 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#5EEAD4] ring-1 ring-[#2DD4BF]/40">
                      <Sparkles className="h-3 w-3" />
                      {lessonLabel
                        ? "Luyện theo bài • Không tính BXH"
                        : "Luyện nhanh • Không tính điểm"}
                    </span>
                    {lessonLabel && (
                      <span className="max-w-[240px] truncate rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[10px] font-bold text-[#F5FAFA]">
                        {lessonLabel}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="rounded-full border border-white/25 bg-white/10 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E4F4F1]">
                    {exam.code} · {submission.studentName}
                    {submission.studentClass ? ` (${submission.studentClass})` : ""}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {!hideRank && (
                  <button
                    type="button"
                    onClick={() => setTier3Section("leaderboard")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#2DD4BF] px-3.5 py-1 font-display text-sm font-bold tracking-[0.12em] text-[#043F41] transition-transform hover:scale-105"
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    {effectiveRank <= 3
                      ? `TOP ${effectiveRank}`
                      : `#${String(effectiveRank).padStart(2, "0")}`}
                  </button>
                )}
                {canRetry && onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    title="Làm lại"
                    aria-label="Làm lại đề"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/10 text-[#5EEAD4] transition-colors hover:bg-white/20"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Score Hero + Compact Accuracy Ring */}
            <div className="flex flex-col items-center justify-between gap-6 py-1 sm:flex-row">
              <div className="flex flex-col items-center gap-3 sm:items-start">
                <RibbonTitle
                  title={formatScore(submission.score)}
                  ribbon={ribbonLabel}
                  size="score"
                />

                {/* Goal Score Comparison Badge */}
                {goalBadge && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold tracking-[0.06em] shadow-sm ${
                      goalBadge.achieved
                        ? "bg-[#2DD4BF] text-[#043F41]"
                        : "bg-[#F59E0B]/25 text-[#FDE68A] ring-1 ring-[#F59E0B]/45"
                    }`}
                  >
                    <Target className="h-3.5 w-3.5" />
                    {goalBadge.text}
                  </span>
                )}
              </div>

              {/* Compact Accuracy Ring */}
              <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 112 112">
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    stroke="rgba(255,255,255,0.16)"
                    strokeWidth="10"
                    fill="none"
                  />
                  <motion.circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    stroke="#2DD4BF"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    initial={{ strokeDashoffset: ringCirc }}
                    animate={{ strokeDashoffset: ringOffset }}
                    transition={{ duration: 0.85, ease: "easeOut" }}
                    fill="none"
                  />
                </svg>
                <div className="absolute flex flex-col items-center">
                  <span className="font-display text-2xl font-bold text-[#F5FAFA]">
                    {submission.correctCount}/{submission.totalQuestions}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9ED1CC]">
                    {accuracy}%
                  </span>
                </div>
              </div>
            </div>

            {/* Clean Key Metric Pills */}
            <div className="flex flex-wrap items-center gap-2 pb-12 sm:pb-0 sm:pr-36">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold">
                <Clock className="h-3.5 w-3.5 text-[#5EEAD4]" />
                {formatSeconds(submission.durationSeconds)}
              </span>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/16 px-3.5 py-1.5 text-xs font-bold text-[#FDE68A]">
                <Flame className="h-3.5 w-3.5 text-[#FBBF24]" />
                Max Streak x{maxStreak}
              </span>

              {/* Mini Progress History Pill Strip (shown when retaking same exam) */}
              {attemptHistory.length >= 2 && (
                <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-white/20 bg-white/8 px-3.5 py-1.5 text-[11px] font-semibold text-[#D7ECE9]">
                  <TrendingUp className="h-3.5 w-3.5 text-[#2DD4BF]" />
                  {attemptHistory.slice(-4).map((h, i, arr) => (
                    <React.Fragment key={h.id}>
                      <span
                        className={
                          i === arr.length - 1
                            ? "font-bold text-[#2DD4BF]"
                            : "opacity-75"
                        }
                      >
                        {formatScore(h.score)}
                      </span>
                      {i < arr.length - 1 && (
                        <span className="opacity-40">→</span>
                      )}
                    </React.Fragment>
                  ))}
                  {previousAttemptDelta !== null && previousAttemptDelta !== 0 && (
                    <span
                      className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        previousAttemptDelta > 0
                          ? "bg-[#2DD4BF]/25 text-[#5EEAD4]"
                          : "bg-[#FB7185]/25 text-[#FDA4AF]"
                      }`}
                    >
                      {previousAttemptDelta > 0 ? "+" : ""}
                      {previousAttemptDelta}đ
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </NotchedBox>
      </motion.section>

      {/* =====================================================================
          TIER 2: STRICTLY 2 PROMINENT PRIMARY ACTIONS
          1) Quẹt thẻ câu sai (Tinder Review)   2) Tạo Card khoe thành tích (Story 9:16)
         ===================================================================== */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        {/* Primary Action 1: Tinder-Style Wrong Card Swipe */}
        <motion.button
          type="button"
          disabled={wrongEntries.length === 0}
          whileHover={wrongEntries.length > 0 ? { y: -2 } : undefined}
          whileTap={wrongEntries.length > 0 ? { scale: 0.985 } : undefined}
          onClick={() => setSwipeModalOpen(true)}
          className="wt-card-elevated group flex min-h-[104px] items-center justify-between gap-4 rounded-[26px] p-5 text-left shadow-[0_16px_32px_rgba(4,63,65,0.14)] transition-all disabled:opacity-65"
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#043F41] text-[#2DD4BF] shadow-sm">
                <Layers className="h-5 w-5" />
              </span>
              {wrongEntries.length > 0 ? (
                <span className="rounded-full bg-[#FB7185]/16 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#E11D48]">
                  {wrongEntries.length} thẻ
                  {sureButWrongCount > 0
                    ? ` · ${sureButWrongCount} tưởng chắc`
                    : ""}
                </span>
              ) : (
                <span className="rounded-full bg-[#0D9488]/16 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#0D9488]">
                  100% chuẩn
                </span>
              )}
            </div>
            <h3 className="wt-card-text font-display text-xl font-bold uppercase tracking-[0.04em]">
              Quẹt thẻ câu sai
            </h3>
            <p className="wt-card-muted text-xs font-medium">
              {wrongEntries.length > 0
                ? "Lật xem lỗi sai & ghi Bùa nhớ"
                : "Không có câu sai để ôn"}
            </p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#2DD4BF] text-[#043F41] shadow-md transition-transform group-hover:scale-105">
            <Flame className="h-5 w-5" />
          </span>
        </motion.button>

        {/* Primary Action 2: Story 9:16 Glass Achievement Card */}
        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.985 }}
          onClick={() => setCardModalOpen(true)}
          className="wt-card-elevated group flex min-h-[104px] items-center justify-between gap-4 rounded-[26px] p-5 text-left shadow-[0_16px_32px_rgba(4,63,65,0.14)] transition-all"
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#043F41] text-[#5EEAD4] shadow-sm">
                <ImageIcon className="h-5 w-5" />
              </span>
              <span className="wt-chip-soft rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em]">
                Story 9:16 · PNG
              </span>
            </div>
            <h3 className="wt-card-text font-display text-xl font-bold uppercase tracking-[0.04em]">
              Tạo Card khoe thành tích
            </h3>
            <p className="wt-card-muted text-xs font-medium">
              Xuất ảnh kính mờ nét căng & chia sẻ
            </p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#043F41] text-[#2DD4BF] shadow-md transition-transform group-hover:scale-105">
            <Sparkles className="h-5 w-5" />
          </span>
        </motion.button>
      </motion.section>

      {/* =====================================================================
          TIER 3: CLEAN TABBED SECTION — SỔ TAY CÂU SAI (ACCORDION) | BẢNG XẾP HẠNG
         ===================================================================== */}
      <section className="wt-surface-frame relative rounded-[28px] p-4 text-[#EDF4F3] sm:p-6">
        <div className="pointer-events-none absolute inset-3 rounded-[20px] border border-white/14" />

        <div className="relative z-10 space-y-4">
          {/* Clean Tier-3 Section Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex rounded-full border border-white/20 bg-white/10 p-1">
              <button
                type="button"
                onClick={() => {
                  setTier3Section("notebook");
                  setNotebookOpen(true);
                }}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-[11px] font-bold uppercase tracking-[0.14em] transition-all ${
                  tier3Section === "notebook"
                    ? "bg-[#EDF4F3] text-[#043F41] shadow-sm"
                    : "text-[#D7ECE9] hover:text-white"
                }`}
              >
                <BookOpenCheck className="h-3.5 w-3.5 text-[#0D9488]" />
                Sổ tay ({wrongEntries.length})
              </button>

              <button
                type="button"
                onClick={() => setTier3Section("leaderboard")}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-[11px] font-bold uppercase tracking-[0.14em] transition-all ${
                  tier3Section === "leaderboard"
                    ? "bg-[#2DD4BF] text-[#043F41] shadow-sm"
                    : "text-[#D7ECE9] hover:text-white"
                }`}
              >
                {leaderboardEnabled ? (
                  <Trophy className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5 opacity-80" />
                )}
                Bảng xếp hạng
              </button>
            </div>

            {tier3Section === "notebook" && (
              <button
                type="button"
                onClick={() => setNotebookOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#D7ECE9] hover:bg-white/15"
              >
                {notebookOpen ? "Thu gọn" : "Mở danh sách"}
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    notebookOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
            )}
          </div>

          {tier3Section === "leaderboard" ? (
            <PublicLeaderboardPanel
              examId={exam.id}
              enabledHint={exam.settings.publicLeaderboard}
              submissionId={!isPractice ? submission.id : undefined}
              isPracticeMode={isPractice}
              onStatusResolved={({ enabled, currentUserRank }) => {
                setLeaderboardEnabled(enabled);
                if (enabled && currentUserRank) {
                  setResolvedRank(currentUserRank);
                }
              }}
            />
          ) : (
            <div>
              {notebookOpen && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-full border border-white/20 bg-white/8 p-0.5 text-[10px] font-bold uppercase tracking-[0.14em]">
                    <button
                      type="button"
                      onClick={() => setNotebookTab("wrong")}
                      className={`rounded-full px-3 py-1 transition-colors ${
                        notebookTab === "wrong"
                          ? "bg-[#2DD4BF] text-[#043F41]"
                          : "text-[#D3ECE8]"
                      }`}
                    >
                      Câu sai ({wrongEntries.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotebookTab("all")}
                      className={`rounded-full px-3 py-1 transition-colors ${
                        notebookTab === "all"
                          ? "bg-[#2DD4BF] text-[#043F41]"
                          : "text-[#D3ECE8]"
                      }`}
                    >
                      Tất cả ({exam.questions.length})
                    </button>
                  </div>

                  {canPracticeDrill && (
                    <button
                      type="button"
                      onClick={() => {
                        setPracticeDrillMode(true);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#2DD4BF]/45 bg-[#2DD4BF]/15 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#5EEAD4] hover:bg-[#2DD4BF] hover:text-[#043F41]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Làm lại trắc nghiệm
                    </button>
                  )}
                </div>
              )}

              {/* Expandable List */}
              <AnimatePresence initial={false}>
                {notebookOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.22 }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-2.5">
                  {listToRender.length === 0 ? (
                    <div className="wt-card-elevated rounded-2xl p-6 text-center">
                      <span className="wt-card-text font-display text-lg font-bold uppercase">
                        100% chính xác · Không có câu sai
                      </span>
                    </div>
                  ) : (
                    listToRender.map((entry) => {
                      const { question: q, originalIndex, review: rev } = entry;
                      const isExpanded = expandedQuestionId === q.id;
                      const qType = q.type || "MCQ";
                      const savedNote = notesMap[q.id] ?? "";

                      const statusPill =
                        entry.category === "correct"
                          ? { label: "Đúng", cls: "bg-[#0D9488] text-white" }
                          : entry.confidence === "sure"
                          ? {
                              label: "Tưởng chắc chắn",
                              cls: "bg-[#E11D48] text-white",
                            }
                          : entry.confidence === "unsure"
                          ? {
                              label: "Phân vân",
                              cls: "bg-[#F59E0B] text-white",
                            }
                          : entry.category === "unanswered"
                          ? {
                              label: "Bỏ trống",
                              cls: "bg-[#F59E0B] text-white",
                            }
                          : { label: "Sai", cls: "bg-[#FB7185] text-white" };

                      const pickedMcq: OptionKey | null =
                        qType === "MCQ" &&
                        typeof rev?.studentAnswer === "string" &&
                        OPTION_KEYS.includes(rev.studentAnswer as OptionKey)
                          ? (rev.studentAnswer as OptionKey)
                          : null;

                      const correctMcq: OptionKey | null =
                        qType === "MCQ" &&
                        rev?.correctOption &&
                        OPTION_KEYS.includes(rev.correctOption)
                          ? rev.correctOption
                          : null;

                      return (
                        <div
                          key={q.id}
                          className="wt-card-elevated overflow-hidden rounded-2xl shadow-sm"
                        >
                          {/* Compact Summary Row */}
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedQuestionId((prev) =>
                                prev === q.id ? null : q.id
                              )
                            }
                            className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              <span className="wt-card-text shrink-0 font-display text-base font-bold">
                                #{String(originalIndex + 1).padStart(2, "0")}
                              </span>
                              <span
                                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] ${statusPill.cls}`}
                              >
                                {statusPill.label}
                              </span>
                              <span className="wt-card-text truncate text-sm font-medium">
                                <MathText text={q.text} />
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              {savedNote && (
                                <span
                                  title="Có ghi chú Bùa nhớ"
                                  className="wt-chip-soft hidden items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold sm:inline-flex"
                                >
                                  <NotebookPen className="h-3 w-3 text-[#0D9488]" />
                                  Bùa nhớ
                                </span>
                              )}
                              <ChevronDown
                                className={`wt-card-muted h-4 w-4 transition-transform ${
                                  isExpanded ? "rotate-180" : ""
                                }`}
                              />
                            </div>
                          </button>

                          {/* Expanded Question Detail */}
                          {isExpanded && (
                            <div className="space-y-3.5 border-t border-current/10 px-4 pt-3.5 pb-4">
                              <p className="wt-card-text text-[15px] font-semibold leading-relaxed">
                                <MathText text={q.text} />
                              </p>

                              {q.passage && (
                                <blockquote className="wt-passage-box space-y-1 rounded-r-xl px-3.5 py-2.5 text-sm leading-relaxed">
                                  {q.passage.split("\n").map((line, i) => (
                                    <p key={i} className="italic">
                                      <MathText text={line} />
                                    </p>
                                  ))}
                                </blockquote>
                              )}

                              {qType === "MCQ" && (
                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                  <div className="rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 p-3">
                                    <span className="mb-1 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#E11D48]">
                                      <XCircle className="h-3.5 w-3.5" />
                                      Bạn đã chọn
                                    </span>
                                    <p className="wt-card-text text-sm font-medium">
                                      {pickedMcq ? (
                                        <>
                                          <strong className="mr-1 font-display">
                                            {pickedMcq}.
                                          </strong>
                                          <MathText text={q.options[pickedMcq]} />
                                        </>
                                      ) : (
                                        "Bỏ trống"
                                      )}
                                    </p>
                                  </div>

                                  <div className="rounded-xl border border-[#0D9488]/40 bg-[#0D9488]/10 p-3">
                                    <span className="mb-1 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#0D9488]">
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      Đáp án đúng
                                    </span>
                                    {showAnswers && correctMcq ? (
                                      <p className="wt-card-text text-sm font-semibold">
                                        <strong className="mr-1 font-display">
                                          {correctMcq}.
                                        </strong>
                                        <MathText text={q.options[correctMcq]} />
                                      </p>
                                    ) : (
                                      <p className="wt-card-muted inline-flex items-center gap-1 text-xs font-bold uppercase">
                                        <Lock className="h-3.5 w-3.5" />
                                        Đang ẩn đáp án
                                      </p>
                                    )}
                                  </div>
                                </div>
                              )}

                              {qType === "TRUE_FALSE" && (
                                <div className="space-y-1.5">
                                  {STATEMENT_KEYS.map((sKey) => {
                                    const stuObj =
                                      rev?.studentAnswer &&
                                      typeof rev.studentAnswer === "object"
                                        ? (rev.studentAnswer as Partial<
                                            Record<StatementKey, boolean>
                                          >)
                                        : {};
                                    const picked = stuObj[sKey];
                                    const keyVal = rev?.trueFalseAnswers?.[sKey];
                                    return (
                                      <div
                                        key={sKey}
                                        className="wt-option-tile flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                                      >
                                        <span className="wt-card-text flex-1">
                                          <strong className="uppercase">
                                            {sKey})
                                          </strong>{" "}
                                          <MathText
                                            text={q.statements?.[sKey] || ""}
                                          />
                                        </span>
                                        <div className="flex items-center gap-1.5 text-[10px] font-bold">
                                          <span className="wt-chip-soft rounded-full px-2 py-0.5">
                                            Chọn:{" "}
                                            {picked === true
                                              ? "Đ"
                                              : picked === false
                                              ? "S"
                                              : "—"}
                                          </span>
                                          {showAnswers && (
                                            <span className="rounded-full bg-[#043F41] px-2 py-0.5 text-[#2DD4BF]">
                                              Đúng:{" "}
                                              {keyVal === true
                                                ? "Đ"
                                                : keyVal === false
                                                ? "S"
                                                : "—"}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {qType === "SHORT_ANSWER" && (
                                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                  <div className="rounded-xl border border-[#FB7185]/40 bg-[#FB7185]/10 p-3">
                                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#E11D48]">
                                      Bạn đã chọn
                                    </span>
                                    <p className="wt-card-text mt-0.5 font-display text-base font-bold">
                                      {typeof rev?.studentAnswer === "string" &&
                                      rev.studentAnswer.trim()
                                        ? rev.studentAnswer
                                        : "Bỏ trống"}
                                    </p>
                                  </div>
                                  <div className="rounded-xl border border-[#0D9488]/40 bg-[#0D9488]/10 p-3">
                                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#0D9488]">
                                      Đáp án đúng
                                    </span>
                                    <p className="wt-card-text mt-0.5 font-display text-base font-bold">
                                      {showAnswers
                                        ? (rev?.shortAnswers ?? []).join(" / ") ||
                                          "—"
                                        : "Đang ẩn"}
                                    </p>
                                  </div>
                                </div>
                              )}

                              {showAnswers && rev?.explanation && (
                                <div className="wt-passage-box space-y-1 rounded-r-xl px-3.5 py-2.5 text-xs leading-relaxed">
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#0D9488]">
                                    <Lightbulb className="h-3.5 w-3.5" />
                                    Lời giải
                                  </span>
                                  <div className="wt-card-text">
                                    <MathText text={rev.explanation} />
                                  </div>
                                </div>
                              )}

                              {/* Inline "Bùa nhớ" editor */}
                              <div className="flex items-center gap-2">
                                <NotebookPen className="h-4 w-4 shrink-0 text-[#0D9488]" />
                                <input
                                  type="text"
                                  value={savedNote}
                                  onChange={(e) =>
                                    handleUpdateNote(q.id, e.target.value)
                                  }
                                  placeholder="Ghi Bùa nhớ cho câu này..."
                                  maxLength={160}
                                  className="wt-input-pill min-h-[40px] flex-1 rounded-xl px-3 text-xs font-medium focus:ring-2 focus:ring-[#2DD4BF]/50 focus:outline-none"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </section>

      {/* Modals: Tinder Swipe Review & Story 9:16 Achievement Card */}
      <WrongCardSwipeModal
        open={swipeModalOpen}
        items={wrongEntries}
        showAnswers={showAnswers}
        onClose={() => setSwipeModalOpen(false)}
        onNotesUpdated={(updated) => setNotesMap(updated)}
      />

      <AchievementCardModal
        open={cardModalOpen}
        data={cardData}
        onClose={() => setCardModalOpen(false)}
      />
    </div>
  );
}
