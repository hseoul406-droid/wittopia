"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  EyeOff,
  Flame,
  HelpCircle,
  Lightbulb,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import type {
  ConfidenceLevel,
  ExamRunMode,
  ExamSessionMeta,
  InstantCheckResult,
  OptionKey,
  PublicExam,
  PublicQuestion,
  StatementKey,
  StudentAnswersMap,
  StudentAnswerValue,
  StudentSubmission,
  SubmitExamResult,
} from "@/lib/types";
import { examService, formatSeconds } from "@/lib/examService";
import { isQuestionAnswered, OPTION_KEYS, STATEMENT_KEYS } from "@/lib/grading";
import {
  addWrongQuestionId,
  loadConfidenceMap,
  loadStruckOptions,
  saveConfidenceMap,
  saveStruckOptions,
} from "@/lib/personalStore";
import { playCorrectTing, playWrongSoft } from "@/lib/soundEffects";
import { MathText } from "@/components/ui/MathText";
import { SettingsPopover } from "@/components/theme/SettingsPopover";
import { useAudioSettings } from "@/components/theme/AudioSettingsProvider";

interface ExamSessionProps {
  exam: PublicExam;
  submission: StudentSubmission;
  mode: ExamRunMode;
  lessonLabel?: string | null;
  goalScore: number | null;
  onComplete: (result: SubmitExamResult, meta: ExamSessionMeta) => void;
  /** Only used in Quick Practice / Lesson Study mode to return to Lobby without submitting */
  onExitPractice?: () => void;
}

const TYPE_TAG: Record<PublicQuestion["type"], string> = {
  MCQ: "TRẮC NGHIỆM",
  TRUE_FALSE: "ĐÚNG / SAI",
  SHORT_ANSWER: "TRẢ LỜI NGẮN",
};

function shuffleArray<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function ExamSession({
  exam,
  submission,
  mode,
  lessonLabel = null,
  goalScore,
  onComplete,
  onExitPractice,
}: ExamSessionProps) {
  const { sfxEnabled } = useAudioSettings();
  const isPractice = mode === "quick_practice";

  // In quick practice, questions are already selected/ordered by QuickPracticeModal.
  // In official mode, preserve exam's shuffleQuestions setting.
  const orderedQuestions: PublicQuestion[] = useMemo(() => {
    if (isPractice) return exam.questions;
    return exam.settings.shuffleQuestions
      ? shuffleArray(exam.questions)
      : exam.questions;
  }, [exam.id, exam.questions, exam.settings.shuffleQuestions, isPractice]);

  const optionOrderByQ = useMemo(() => {
    const map: Record<string, OptionKey[]> = {};
    for (const q of orderedQuestions) {
      map[q.id] = exam.settings.shuffleOptions
        ? shuffleArray(OPTION_KEYS)
        : OPTION_KEYS;
    }
    return map;
  }, [orderedQuestions, exam.settings.shuffleOptions]);

  const sessionStorageKey = submission.id || `${mode}_${exam.id}`;
  const totalDuration = Math.max(60, exam.settings.durationMinutes * 60);
  const initialRemaining = Math.max(
    1,
    totalDuration - (submission.durationSeconds || 0)
  );

  // Resume cleanly at first unanswered question if reloading an official in-progress session
  const initialIndex = useMemo(() => {
    const existing = submission.answers || {};
    const idx = orderedQuestions.findIndex(
      (q) => !isQuestionAnswered(q.type || "MCQ", existing[q.id])
    );
    return idx >= 0 ? idx : Math.max(0, orderedQuestions.length - 1);
  }, [orderedQuestions, submission.answers]);

  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [answers, setAnswers] = useState<StudentAnswersMap>(
    submission.answers || {}
  );
  const [lockedByQ, setLockedByQ] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    const existing = submission.answers || {};
    for (const q of orderedQuestions) {
      if (isQuestionAnswered(q.type || "MCQ", existing[q.id])) {
        init[q.id] = true;
      }
    }
    return init;
  });
  const [feedbackByQ, setFeedbackByQ] = useState<
    Record<string, InstantCheckResult>
  >({});
  const [checkingQuestion, setCheckingQuestion] = useState(false);

  const [confidenceMap, setConfidenceMap] = useState<
    Record<string, ConfidenceLevel>
  >({});
  const [struckOptions, setStruckOptions] = useState<
    Record<string, OptionKey[]>
  >({});

  // Real Combo Streak (or silent focus streak when Admin locks answer reveal)
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [streakMilestone, setStreakMilestone] = useState<number | null>(null);
  const [wrongShakeKey, setWrongShakeKey] = useState(0);

  const [secondsLeft, setSecondsLeft] = useState(initialRemaining);
  const [tabLeaves, setTabLeaves] = useState(submission.tabLeaves || 0);
  const [leaveToast, setLeaveToast] = useState(false);
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const answersRef = useRef(answers);
  const tabLeavesRef = useRef(tabLeaves);
  const secondsLeftRef = useRef(secondsLeft);
  const maxStreakRef = useRef(maxStreak);
  const confidenceRef = useRef(confidenceMap);
  const lastLeaveTimestampRef = useRef(0);
  const submittedRef = useRef(false);

  answersRef.current = answers;
  tabLeavesRef.current = tabLeaves;
  secondsLeftRef.current = secondsLeft;
  maxStreakRef.current = maxStreak;
  confidenceRef.current = confidenceMap;

  // Hydrate persisted Strikethrough & Confidence maps from localStorage
  useEffect(() => {
    setStruckOptions(loadStruckOptions(sessionStorageKey));
    setConfidenceMap(loadConfidenceMap(sessionStorageKey));
  }, [sessionStorageKey]);

  const toggleStrike = useCallback(
    (questionId: string, optionKey: OptionKey) => {
      setStruckOptions((prev) => {
        const existing = prev[questionId] ?? [];
        const updatedList = existing.includes(optionKey)
          ? existing.filter((k) => k !== optionKey)
          : [...existing, optionKey];
        const next = { ...prev, [questionId]: updatedList };
        saveStruckOptions(sessionStorageKey, next);
        return next;
      });
    },
    [sessionStorageKey]
  );

  const clearStrikeForOption = useCallback(
    (questionId: string, optionKey: OptionKey) => {
      setStruckOptions((prev) => {
        const existing = prev[questionId];
        if (!existing || !existing.includes(optionKey)) return prev;
        const next = {
          ...prev,
          [questionId]: existing.filter((k) => k !== optionKey),
        };
        saveStruckOptions(sessionStorageKey, next);
        return next;
      });
    },
    [sessionStorageKey]
  );

  const setQuestionConfidence = useCallback(
    (questionId: string, level: ConfidenceLevel) => {
      setConfidenceMap((prev) => {
        const next = { ...prev };
        if (next[questionId] === level) {
          delete next[questionId];
        } else {
          next[questionId] = level;
        }
        saveConfidenceMap(sessionStorageKey, next);
        return next;
      });
    },
    [sessionStorageKey]
  );

  // Final submission (Official -> Supabase /api/submit-exam | Quick Practice -> read-only server grading)
  const finalizeExam = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setIsSubmitting(true);
    setSubmitError("");
    const elapsed = Math.max(1, totalDuration - secondsLeftRef.current);

    const sessionMeta: ExamSessionMeta = {
      mode,
      maxStreak: maxStreakRef.current,
      confidenceMap: confidenceRef.current,
      goalScore,
      lessonLabel,
      hideRank: isPractice,
    };

    try {
      if (isPractice) {
        const graded = await examService.gradeQuickPractice({
          examId: exam.id,
          questionIds: orderedQuestions.map((q) => q.id),
          answers: answersRef.current,
          durationSeconds: elapsed,
          studentName: submission.studentName,
          studentClass: submission.studentClass,
        });
        onComplete(graded, sessionMeta);
      } else {
        const graded = await examService.submitExam({
          submissionId: submission.id,
          examId: exam.id,
          answers: answersRef.current,
          flaggedIds: [],
          durationSeconds: elapsed,
          tabLeaves: tabLeavesRef.current,
          maxStreak: maxStreakRef.current,
        });
        onComplete(graded, sessionMeta);
      }
    } catch (err) {
      submittedRef.current = false;
      setIsSubmitting(false);
      setSubmitError(err instanceof Error ? err.message : "LỖI NỘP BÀI");
    }
  }, [
    exam.id,
    goalScore,
    isPractice,
    lessonLabel,
    mode,
    onComplete,
    orderedQuestions,
    submission.id,
    submission.studentClass,
    submission.studentName,
    totalDuration,
  ]);

  // Countdown timer + auto-submit
  useEffect(() => {
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          void finalizeExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [finalizeExam]);

  // Official-only heartbeat & anti-cheat tab-leave detection
  useEffect(() => {
    if (isPractice) return;
    const syncInterval = window.setInterval(() => {
      if (submittedRef.current) return;
      const elapsed = Math.max(0, totalDuration - secondsLeftRef.current);
      void examService.syncStudentProgress({
        submissionId: submission.id,
        answers: answersRef.current,
        flaggedIds: [],
        tabLeaves: tabLeavesRef.current,
        durationSeconds: elapsed,
      });
    }, 5000);
    return () => window.clearInterval(syncInterval);
  }, [isPractice, submission.id, totalDuration]);

  useEffect(() => {
    if (isPractice) return;
    const recordLeave = () => {
      if (submittedRef.current) return;
      const now = Date.now();
      if (now - lastLeaveTimestampRef.current < 1500) return;
      lastLeaveTimestampRef.current = now;

      setTabLeaves((prev) => {
        const next = prev + 1;
        void examService.syncStudentProgress({
          submissionId: submission.id,
          tabLeaves: next,
          durationSeconds: Math.max(0, totalDuration - secondsLeftRef.current),
        });
        return next;
      });
      setLeaveToast(true);
      window.setTimeout(() => setLeaveToast(false), 2200);
    };

    const handleVisibility = () => {
      if (document.hidden) recordLeave();
    };
    const handleBlur = () => recordLeave();

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
    };
  }, [isPractice, submission.id, totalDuration]);

  // Lock & immediately grade the current question (honoring Admin lock)
  const lockAndCheckQuestion = useCallback(
    async (question: PublicQuestion, answerValue: StudentAnswerValue) => {
      if (lockedByQ[question.id] || checkingQuestion) return;

      const updatedAnswers: StudentAnswersMap = {
        ...answersRef.current,
        [question.id]: answerValue,
      };
      setAnswers(updatedAnswers);
      setLockedByQ((prev) => ({ ...prev, [question.id]: true }));
      setCheckingQuestion(true);
      setSubmitError("");

      // Sync progress immediately in Official mode
      if (!isPractice) {
        void examService.syncStudentProgress({
          submissionId: submission.id,
          answers: updatedAnswers,
          durationSeconds: Math.max(0, totalDuration - secondsLeftRef.current),
        });
      }

      try {
        const checkRes = await examService.checkSingleAnswer({
          examId: exam.id,
          questionId: question.id,
          studentAnswer: answerValue,
        });

        setFeedbackByQ((prev) => ({ ...prev, [question.id]: checkRes }));

        if (checkRes.revealAllowed) {
          if (checkRes.isCorrect) {
            setStreak((prev) => {
              const next = prev + 1;
              setMaxStreak((m) => Math.max(m, next));
              playCorrectTing(next, sfxEnabled);
              if (next === 3 || next === 5 || next === 10) {
                setStreakMilestone(next);
                window.setTimeout(() => setStreakMilestone(null), 1400);
              }
              return next;
            });
          } else {
            setStreak(0);
            setWrongShakeKey((k) => k + 1);
            playWrongSoft(sfxEnabled);
            addWrongQuestionId(exam.id, question.id);
          }
        } else {
          // Admin locked answer reveal: increment focus counter quietly without leaking correctness
          setStreak((prev) => {
            const next = prev + 1;
            setMaxStreak((m) => Math.max(m, next));
            return next;
          });
        }
      } catch {
        // Fallback safely to locked neutral state if transient network hiccup occurs
        setFeedbackByQ((prev) => ({
          ...prev,
          [question.id]: { revealAllowed: false },
        }));
      } finally {
        setCheckingQuestion(false);
      }
    },
    [
      checkingQuestion,
      exam.id,
      isPractice,
      lockedByQ,
      sfxEnabled,
      submission.id,
      totalDuration,
    ]
  );

  const handleSelectMcq = useCallback(
    (question: PublicQuestion, option: OptionKey) => {
      if (lockedByQ[question.id] || checkingQuestion) return;
      clearStrikeForOption(question.id, option);
      void lockAndCheckQuestion(question, option);
    },
    [checkingQuestion, clearStrikeForOption, lockAndCheckQuestion, lockedByQ]
  );

  const handleToggleTfDraft = useCallback(
    (questionId: string, sKey: StatementKey, value: boolean) => {
      if (lockedByQ[questionId] || checkingQuestion) return;
      setAnswers((prev) => {
        const existing =
          prev[questionId] && typeof prev[questionId] === "object"
            ? (prev[questionId] as Partial<Record<StatementKey, boolean>>)
            : {};
        return {
          ...prev,
          [questionId]: { ...existing, [sKey]: value },
        };
      });
    },
    [checkingQuestion, lockedByQ]
  );

  const handleShortDraft = useCallback(
    (questionId: string, value: string) => {
      if (lockedByQ[questionId] || checkingQuestion) return;
      setAnswers((prev) => ({ ...prev, [questionId]: value }));
    },
    [checkingQuestion, lockedByQ]
  );

  const currentQuestion = orderedQuestions[currentIndex];
  const qType = currentQuestion?.type || "MCQ";
  const isCurrentLocked = currentQuestion
    ? Boolean(lockedByQ[currentQuestion.id])
    : false;
  const currentFeedback = currentQuestion
    ? feedbackByQ[currentQuestion.id]
    : undefined;
  const isLastQuestion = currentIndex >= orderedQuestions.length - 1;

  const handleAdvance = useCallback(() => {
    if (!isCurrentLocked || checkingQuestion || isSubmitting) return;
    if (isLastQuestion) {
      void finalizeExam();
    } else {
      setCurrentIndex((i) => Math.min(orderedQuestions.length - 1, i + 1));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [
    checkingQuestion,
    finalizeExam,
    isCurrentLocked,
    isLastQuestion,
    isSubmitting,
    orderedQuestions.length,
  ]);

  // Keyboard shortcuts (zero skipping allowed before lock)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (zoomImage || !currentQuestion) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      const key = e.key.toUpperCase();
      if (isCurrentLocked) {
        if (key === "ENTER" || key === "ARROWRIGHT") {
          e.preventDefault();
          handleAdvance();
        }
        return;
      }

      if ((currentQuestion.type || "MCQ") === "MCQ") {
        const order = optionOrderByQ[currentQuestion.id] ?? OPTION_KEYS;
        const letterIdx = OPTION_KEYS.indexOf(key as OptionKey);
        if (letterIdx >= 0 && order[letterIdx]) {
          handleSelectMcq(currentQuestion, order[letterIdx]);
        } else if (["1", "2", "3", "4"].includes(key)) {
          const mapped = order[Number(key) - 1];
          if (mapped) handleSelectMcq(currentQuestion, mapped);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    currentQuestion,
    handleAdvance,
    handleSelectMcq,
    isCurrentLocked,
    optionOrderByQ,
    zoomImage,
  ]);

  const lockedCount = orderedQuestions.filter((q) => lockedByQ[q.id]).length;
  const progressPercent = (lockedCount / (orderedQuestions.length || 1)) * 100;
  const isTimeCritical = secondsLeft <= 60;
  const isTimeWarning = secondsLeft <= 180 && secondsLeft > 60;

  const displayOptionOrder = currentQuestion
    ? optionOrderByQ[currentQuestion.id] ?? OPTION_KEYS
    : OPTION_KEYS;
  const currentStruck = currentQuestion
    ? struckOptions[currentQuestion.id] ?? []
    : [];
  const currentConfidence = currentQuestion
    ? confidenceMap[currentQuestion.id]
    : undefined;

  // Determine whether TF / SHORT draft is ready to lock
  const canLockTf =
    qType === "TRUE_FALSE" &&
    currentQuestion &&
    typeof answers[currentQuestion.id] === "object" &&
    STATEMENT_KEYS.every(
      (k) =>
        typeof (
          answers[currentQuestion.id] as Partial<Record<StatementKey, boolean>>
        )?.[k] === "boolean"
    );

  const canLockShort =
    qType === "SHORT_ANSWER" &&
    currentQuestion &&
    typeof answers[currentQuestion.id] === "string" &&
    (answers[currentQuestion.id] as string).trim().length > 0;

  const visualLabelForOriginalKey = (origKey: OptionKey | null | undefined): string => {
    if (!origKey) return "—";
    const idx = displayOptionOrder.indexOf(origKey);
    return idx >= 0 ? OPTION_KEYS[idx] : origKey;
  };

  return (
    <div className="w-full overflow-x-hidden pb-28">
      {/* Compact Tab-Leave Toast (Official mode only) */}
      <AnimatePresence>
        {leaveToast && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.92 }}
            className="fixed top-[max(1rem,env(safe-area-inset-top))] left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#FDA4AF]/50 bg-[#9F1239] px-5 py-2 text-xs font-bold uppercase tracking-[0.2em] text-white shadow-xl"
          >
            <AlertTriangle className="h-4 w-4 text-[#FDE047]" />
            RỜI TAB · {tabLeaves}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Combo Milestone Pop Toast (x3, x5, x10) */}
      <AnimatePresence>
        {streakMilestone !== null && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.78 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.85 }}
            transition={{ type: "spring", stiffness: 460, damping: 18 }}
            className="fixed top-[max(4.5rem,env(safe-area-inset-top))] left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#FDE047]/60 bg-gradient-to-r from-[#043F41] via-[#0D9488] to-[#043F41] px-5 py-2 text-xs font-bold uppercase tracking-[0.2em] text-[#FDE68A] shadow-[0_14px_34px_rgba(4,63,65,0.42)]"
          >
            <Flame className="h-4 w-4 text-[#FBBF24]" />
            COMBO x{streakMilestone}!
          </motion.div>
        )}
      </AnimatePresence>

      {/* STICKY TOP HEADER — STRICTLY 4 CLEAN ELEMENTS:
          1) Progress + Counter (03/20)  2) Clock  3) Streak Badge  4) Unified Settings (⚙️) */}
      <header className="sticky top-0 z-30 w-full">
        <div className="wt-safe-sticky-top wt-safe-x mx-auto max-w-3xl pb-2 pt-2.5 sm:pt-4">
          <div className="wt-pill-nav relative flex items-center justify-between gap-2.5 rounded-full px-3.5 py-2 text-[#EDF4F3] sm:px-5">
            {/* 1. Progress Counter + Slim Track */}
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="shrink-0 font-display text-base font-bold tracking-[0.06em] text-[#2DD4BF] sm:text-lg">
                {String(currentIndex + 1).padStart(2, "0")}
                <span className="text-white/50">
                  /{String(orderedQuestions.length).padStart(2, "0")}
                </span>
              </span>
              <div className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-white/15 sm:block">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#5EEAD4]"
                  animate={{ width: `${progressPercent}%` }}
                  transition={{ type: "spring", stiffness: 260, damping: 28 }}
                />
              </div>
            </div>

            {/* 2. Countdown Clock */}
            <div
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-display text-lg font-bold tracking-[0.08em] sm:text-xl ${
                isTimeCritical
                  ? "bg-[#9F1239]/70 text-[#FFE4E6]"
                  : isTimeWarning
                  ? "bg-[#F59E0B]/20 text-[#FDE68A]"
                  : "bg-white/10 text-[#F5FAFA]"
              }`}
            >
              <Clock
                className={`h-3.5 w-3.5 ${
                  isTimeCritical ? "animate-pulse text-[#FDA4AF]" : "text-[#2DD4BF]"
                }`}
              />
              {formatSeconds(secondsLeft)}
            </div>

            {/* 3. Streak Badge + 4. Single Settings Button */}
            <div className="flex items-center gap-2">
              <motion.span
                key={`streak-badge-${streak}`}
                initial={streak > 0 ? { scale: 0.72 } : false}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 520, damping: 18 }}
                className={`inline-flex h-9 items-center gap-1 rounded-full px-3 font-display text-sm font-bold tracking-[0.06em] transition-colors ${
                  streak >= 5
                    ? "bg-gradient-to-r from-[#F59E0B] to-[#FBBF24] text-[#043F41] shadow-sm"
                    : streak >= 2
                    ? "bg-[#2DD4BF] text-[#043F41]"
                    : streak === 1
                    ? "bg-white/16 text-[#5EEAD4]"
                    : "bg-white/8 text-white/45"
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                x{streak}
              </motion.span>

              <SettingsPopover
                compact
                className="[&>button]:!border-white/20 [&>button]:!bg-white/10 [&>button]:!shadow-none"
              />
            </div>

            {/* Integrated Ultra-Slim Progress Track (clips cleanly inside pill) */}
            <div className="pointer-events-none absolute right-5 bottom-0 left-5 h-[3px] overflow-hidden rounded-full bg-white/12">
              <motion.div
                className="h-full bg-gradient-to-r from-[#2DD4BF] to-[#5EEAD4]"
                animate={{ width: `${progressPercent}%` }}
                transition={{ type: "spring", stiffness: 260, damping: 28 }}
              />
            </div>
          </div>
        </div>
      </header>

      {/* MAIN SINGLE-COLUMN FOCUS CONTAINER */}
      <main className="wt-safe-x mx-auto mt-2 w-full max-w-3xl space-y-4 sm:mt-4">
        {/* Quick Practice / Lesson Study Identifier Pill (never clutters Official exam) */}
        {isPractice && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#043F41] px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#2DD4BF] shadow-sm">
                <Sparkles className="h-3 w-3" />
                {lessonLabel
                  ? "Luyện theo bài • Không tính BXH"
                  : "Luyện nhanh • Không tính điểm"}
              </span>
              {lessonLabel && (
                <span className="wt-chip-soft max-w-[220px] truncate rounded-full px-3 py-1 text-[10px] font-bold">
                  {lessonLabel}
                </span>
              )}
            </div>
            {onExitPractice && (
              <button
                type="button"
                onClick={onExitPractice}
                className="wt-chip-soft inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em]"
              >
                <ArrowLeft className="h-3 w-3" />
                Thoát
              </button>
            )}
          </div>
        )}

        {/* Question Card Frame */}
        <div className="wt-surface-frame relative rounded-[28px] p-3 sm:rounded-[30px] sm:p-5">
          <div className="pointer-events-none absolute inset-3 hidden rounded-[22px] border border-white/16 sm:block" />

          {currentQuestion && (
            <AnimatePresence mode="wait">
              <motion.div
                key={currentQuestion.id}
                initial={{ opacity: 0, x: 26 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -26 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
              >
                <motion.div
                  key={`shake-${wrongShakeKey}`}
                  animate={
                    wrongShakeKey > 0 &&
                    currentFeedback?.revealAllowed &&
                    !currentFeedback?.isCorrect
                      ? { x: [0, -7, 7, -5, 5, -2, 0] }
                      : { x: 0 }
                  }
                  transition={{ duration: 0.36 }}
                  className="wt-card-elevated rounded-[24px] p-5 shadow-[0_18px_36px_rgba(2,26,28,0.22)] sm:p-7"
                >
                  {/* Card Meta Row: Question Number + Minimal Confidence Pill */}
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <span className="wt-card-text font-display text-2xl font-bold tracking-[0.04em] sm:text-3xl">
                        CÂU {String(currentIndex + 1).padStart(2, "0")}
                      </span>
                      {qType !== "MCQ" && (
                        <span className="wt-chip-soft rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em]">
                          {TYPE_TAG[qType]}
                        </span>
                      )}
                    </div>

                    {/* Minimal Confidence Pill: Chắc chắn / Phân vân (before locking) */}
                    <div
                      className={`inline-flex items-center gap-1 rounded-full border border-current/10 p-0.5 ${
                        isCurrentLocked ? "opacity-65" : ""
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isCurrentLocked}
                        onClick={() =>
                          setQuestionConfidence(currentQuestion.id, "sure")
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold transition-all ${
                          currentConfidence === "sure"
                            ? "bg-[#043F41] text-[#2DD4BF] shadow-xs"
                            : "wt-card-muted hover:opacity-100"
                        }`}
                      >
                        <ShieldCheck className="h-3 w-3" />
                        Chắc chắn
                      </button>
                      <button
                        type="button"
                        disabled={isCurrentLocked}
                        onClick={() =>
                          setQuestionConfidence(currentQuestion.id, "unsure")
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold transition-all ${
                          currentConfidence === "unsure"
                            ? "bg-[#F59E0B] text-white shadow-xs"
                            : "wt-card-muted hover:opacity-100"
                        }`}
                      >
                        <HelpCircle className="h-3 w-3" />
                        Phân vân
                      </button>
                    </div>
                  </div>

                  {/* Question Prompt (>= 16px on mobile, crisp KaTeX) */}
                  <h2 className="wt-card-text mb-4 text-base font-semibold leading-relaxed sm:text-xl">
                    <MathText text={currentQuestion.text} />
                  </h2>

                  {/* Passage Blockquote */}
                  {currentQuestion.passage && (
                    <blockquote className="wt-passage-box mb-5 space-y-1.5 rounded-r-2xl px-4 py-3.5 text-[15px] leading-relaxed">
                      {currentQuestion.passage.split("\n").map((line, i, arr) => {
                        const isCitation =
                          i === arr.length - 1 && /^\s*\(.+\)\s*\.?$/.test(line);
                        return (
                          <p
                            key={i}
                            className={
                              isCitation
                                ? "wt-card-muted text-right text-xs font-semibold not-italic"
                                : "italic"
                            }
                          >
                            <MathText text={line} />
                          </p>
                        );
                      })}
                    </blockquote>
                  )}

                  {/* Optional Diagram Image */}
                  {currentQuestion.imageUrl && (
                    <div className="mb-5 flex justify-center">
                      <button
                        type="button"
                        onClick={() =>
                          setZoomImage(currentQuestion.imageUrl ?? null)
                        }
                        className="overflow-hidden rounded-2xl border border-white/40 bg-white p-2 shadow-sm transition-transform hover:scale-[1.01]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={currentQuestion.imageUrl}
                          alt={`Hình câu ${currentIndex + 1}`}
                          className="max-h-60 rounded-xl object-contain"
                        />
                      </button>
                    </div>
                  )}

                  {/* FORMAT 1: MCQ (1-tap locks immediately + Strikethrough button & PC right-click) */}
                  {qType === "MCQ" && (
                    <div className="grid grid-cols-1 gap-3">
                      {displayOptionOrder.map((originalKey, visualIdx) => {
                        const visualLabel = OPTION_KEYS[visualIdx];
                        const isPicked =
                          answers[currentQuestion.id] === originalKey;
                        const isStruck =
                          !isCurrentLocked && currentStruck.includes(originalKey);

                        const reveal = currentFeedback?.revealAllowed;
                        const isCorrectOpt =
                          reveal && currentFeedback?.correctOption === originalKey;
                        const isWrongPicked =
                          reveal && isPicked && !isCorrectOpt;

                        let tileCls = "wt-option-tile";
                        if (isCurrentLocked && reveal) {
                          if (isCorrectOpt) {
                            tileCls =
                              "border-[#0D9488] bg-[#043F41] text-[#F5FAFA] shadow-[0_10px_24px_rgba(4,63,65,0.28)]";
                          } else if (isWrongPicked) {
                            tileCls =
                              "border-[#FB7185] bg-[#FB7185]/16 text-[#BE123C]";
                          } else {
                            tileCls = "wt-option-tile opacity-55";
                          }
                        } else if (isCurrentLocked && isPicked) {
                          tileCls = "wt-option-tile-active";
                        } else if (isStruck) {
                          tileCls = "wt-option-tile opacity-45";
                        }

                        return (
                          <div
                            key={originalKey}
                            onContextMenu={(e) => {
                              if (isCurrentLocked) return;
                              e.preventDefault();
                              toggleStrike(currentQuestion.id, originalKey);
                            }}
                            className={`group flex min-h-[54px] w-full items-center gap-2 rounded-2xl border pr-2.5 transition-all ${tileCls}`}
                          >
                            <motion.button
                              type="button"
                              disabled={isCurrentLocked || checkingQuestion}
                              whileTap={isCurrentLocked ? undefined : { scale: 0.99 }}
                              onClick={() =>
                                handleSelectMcq(currentQuestion, originalKey)
                              }
                              className="flex min-h-[52px] flex-1 items-center gap-3.5 py-3 pl-3.5 text-left"
                            >
                              <span
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-xl font-bold transition-colors ${
                                  isCorrectOpt
                                    ? "bg-[#2DD4BF] text-[#043F41]"
                                    : isWrongPicked
                                    ? "bg-[#FB7185] text-white"
                                    : isPicked
                                    ? "bg-[#2DD4BF] text-[#043F41]"
                                    : "wt-chip-soft group-hover:bg-[#043F41] group-hover:text-[#F5FAFA]"
                                }`}
                              >
                                {visualLabel}
                              </span>

                              <span
                                className={`flex-1 break-words text-[15px] font-medium leading-snug sm:text-base ${
                                  isStruck ? "line-through decoration-2" : ""
                                } ${
                                  isWrongPicked ? "wt-card-text" : ""
                                }`}
                              >
                                <MathText
                                  text={currentQuestion.options[originalKey]}
                                />
                              </span>

                              {isCorrectOpt && (
                                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#2DD4BF]" />
                              )}
                              {isWrongPicked && (
                                <XCircle className="h-5 w-5 shrink-0 text-[#FB7185]" />
                              )}
                              {isCurrentLocked && !reveal && isPicked && (
                                <Check className="h-5 w-5 shrink-0 text-[#2DD4BF]" />
                              )}
                            </motion.button>

                            {!isCurrentLocked && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleStrike(currentQuestion.id, originalKey);
                                }}
                                title={isStruck ? "Bỏ gạch đáp án" : "Gạch bỏ đáp án"}
                                aria-label={`Gạch bỏ đáp án ${visualLabel}`}
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                                  isStruck
                                    ? "bg-[#043F41] text-[#2DD4BF]"
                                    : "wt-card-muted opacity-50 hover:opacity-100"
                                }`}
                              >
                                <EyeOff className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* FORMAT 2: TRUE_FALSE (select a–d then lock with "Chốt đáp án") */}
                  {qType === "TRUE_FALSE" && (
                    <div className="space-y-3">
                      {STATEMENT_KEYS.map((sKey) => {
                        const ansObj =
                          answers[currentQuestion.id] &&
                          typeof answers[currentQuestion.id] === "object"
                            ? (answers[currentQuestion.id] as Partial<
                                Record<StatementKey, boolean>
                              >)
                            : {};
                        const chosen = ansObj[sKey];
                        const reveal = currentFeedback?.revealAllowed;
                        const keyVal = currentFeedback?.trueFalseAnswers?.[sKey];
                        const isRightStmt =
                          reveal && typeof keyVal === "boolean" && chosen === keyVal;

                        return (
                          <div
                            key={sKey}
                            className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
                              isCurrentLocked && reveal
                                ? isRightStmt
                                  ? "border-[#2DD4BF]/50 bg-[#0D9488]/12"
                                  : "border-[#FB7185]/50 bg-[#FB7185]/12"
                                : "wt-option-tile"
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <span className="wt-chip-soft flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-display text-base font-bold uppercase">
                                {sKey}
                              </span>
                              <span className="wt-card-text text-[15px] font-medium leading-relaxed">
                                <MathText
                                  text={currentQuestion.statements?.[sKey] || ""}
                                />
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              {isCurrentLocked && reveal ? (
                                <span className="rounded-full bg-[#043F41] px-3 py-1.5 text-[11px] font-bold text-[#2DD4BF]">
                                  ĐÚNG: {keyVal === true ? "ĐÚNG" : "SAI"}
                                </span>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={isCurrentLocked}
                                    onClick={() =>
                                      handleToggleTfDraft(
                                        currentQuestion.id,
                                        sKey,
                                        true
                                      )
                                    }
                                    className={`min-h-[46px] flex-1 rounded-full px-4 text-xs font-bold uppercase sm:flex-none ${
                                      chosen === true
                                        ? "bg-[#043F41] text-[#2DD4BF]"
                                        : "wt-chip-soft"
                                    }`}
                                  >
                                    ĐÚNG
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isCurrentLocked}
                                    onClick={() =>
                                      handleToggleTfDraft(
                                        currentQuestion.id,
                                        sKey,
                                        false
                                      )
                                    }
                                    className={`min-h-[46px] flex-1 rounded-full px-4 text-xs font-bold uppercase sm:flex-none ${
                                      chosen === false
                                        ? "bg-[#BE123C] text-white"
                                        : "wt-chip-soft"
                                    }`}
                                  >
                                    SAI
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {!isCurrentLocked && (
                        <button
                          type="button"
                          disabled={!canLockTf || checkingQuestion}
                          onClick={() =>
                            void lockAndCheckQuestion(
                              currentQuestion,
                              answers[currentQuestion.id]
                            )
                          }
                          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#043F41] text-xs font-bold uppercase tracking-[0.18em] text-[#2DD4BF] shadow-md transition-opacity disabled:opacity-35"
                        >
                          {checkingQuestion ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            "Chốt đáp án"
                          )}
                        </button>
                      )}
                    </div>
                  )}

                  {/* FORMAT 3: SHORT_ANSWER */}
                  {qType === "SHORT_ANSWER" && (
                    <div className="space-y-3">
                      <div className="flex flex-col gap-2.5 sm:flex-row">
                        <input
                          type="text"
                          disabled={isCurrentLocked}
                          value={
                            typeof answers[currentQuestion.id] === "string"
                              ? (answers[currentQuestion.id] as string)
                              : ""
                          }
                          onChange={(e) =>
                            handleShortDraft(currentQuestion.id, e.target.value)
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && canLockShort) {
                              void lockAndCheckQuestion(
                                currentQuestion,
                                answers[currentQuestion.id]
                              );
                            }
                          }}
                          placeholder="NHẬP ĐÁP ÁN..."
                          className="wt-input-pill min-h-[54px] flex-1 rounded-full px-5 font-display text-xl font-bold focus:ring-2 focus:ring-[#2DD4BF] focus:outline-none disabled:opacity-75"
                        />
                        {!isCurrentLocked && (
                          <button
                            type="button"
                            disabled={!canLockShort || checkingQuestion}
                            onClick={() =>
                              void lockAndCheckQuestion(
                                currentQuestion,
                                answers[currentQuestion.id]
                              )
                            }
                            className="min-h-[54px] rounded-full bg-[#043F41] px-6 text-xs font-bold uppercase tracking-[0.16em] text-[#2DD4BF] disabled:opacity-35"
                          >
                            {checkingQuestion ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              "Chốt đáp án"
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* COMPACT INLINE FEEDBACK PANEL (appears immediately upon locking) */}
                  <AnimatePresence>
                    {isCurrentLocked && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2 }}
                        className="mt-5"
                      >
                        {checkingQuestion && !currentFeedback ? (
                          <div className="wt-passage-box flex items-center gap-2 rounded-2xl !border-l-0 px-4 py-3 text-xs font-bold">
                            <Loader2 className="h-4 w-4 animate-spin text-[#0D9488]" />
                            Đang chấm câu này...
                          </div>
                        ) : currentFeedback?.revealAllowed ? (
                          <div
                            className={`space-y-2.5 rounded-2xl border p-4 ${
                              currentFeedback.isCorrect
                                ? "border-[#0D9488]/40 bg-[#0D9488]/12"
                                : "border-[#FB7185]/45 bg-[#FB7185]/12"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] ${
                                  currentFeedback.isCorrect
                                    ? "text-[#0D9488]"
                                    : "text-[#E11D48]"
                                }`}
                              >
                                {currentFeedback.isCorrect ? (
                                  <>
                                    <CheckCircle2 className="h-4 w-4" />
                                    CHÍNH XÁC!
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="h-4 w-4" />
                                    CHƯA ĐÚNG
                                  </>
                                )}
                              </span>

                              {!currentFeedback.isCorrect &&
                                qType === "MCQ" &&
                                currentFeedback.correctOption && (
                                  <span className="rounded-full bg-[#043F41] px-3 py-1 text-[11px] font-bold text-[#2DD4BF]">
                                    Đáp án đúng:{" "}
                                    {visualLabelForOriginalKey(
                                      currentFeedback.correctOption
                                    )}
                                  </span>
                                )}

                              {qType === "SHORT_ANSWER" && (
                                <span className="rounded-full bg-[#043F41] px-3 py-1 text-[11px] font-bold text-[#2DD4BF]">
                                  Đáp án:{" "}
                                  {(currentFeedback.shortAnswers ?? []).join(" / ") ||
                                    "—"}
                                </span>
                              )}

                              {qType === "TRUE_FALSE" &&
                                !currentFeedback.isCorrect && (
                                  <span className="rounded-full bg-[#043F41] px-3 py-1 text-[11px] font-bold text-[#2DD4BF]">
                                    +{currentFeedback.earnedCredit ?? 0} điểm câu
                                  </span>
                                )}
                            </div>

                            {!currentFeedback.isCorrect &&
                              qType === "MCQ" &&
                              currentFeedback.correctOption && (
                                <p className="wt-card-text text-sm font-medium leading-snug">
                                  <MathText
                                    text={
                                      currentQuestion.options[
                                        currentFeedback.correctOption
                                      ]
                                    }
                                  />
                                </p>
                              )}

                            {currentFeedback.explanation && (
                              <div className="wt-passage-box space-y-1 rounded-r-xl px-3.5 py-2.5 text-xs leading-relaxed">
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#0D9488]">
                                  <Lightbulb className="h-3.5 w-3.5" />
                                  Lời giải
                                </span>
                                <div className="wt-card-text">
                                  <MathText text={currentFeedback.explanation} />
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          /* Admin Answer-Lock Mode: zero leakage */
                          <div className="wt-passage-box flex items-center gap-2 rounded-2xl !border-l-0 border border-current/12 px-4 py-3 text-xs font-semibold">
                            <Lock className="h-4 w-4 shrink-0 text-[#0D9488]" />
                            <span className="wt-card-muted">
                              Đã ghi nhận đáp án · Chờ Admin mở chữa đề sau khi nộp.
                            </span>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {submitError && (
                    <div className="mt-4 rounded-2xl bg-[#FB7185]/15 px-4 py-2.5 text-center text-xs font-bold uppercase tracking-[0.16em] text-[#E11D48]">
                      {submitError}
                    </div>
                  )}
                </motion.div>
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </main>

      {/* FIXED SINGLE-ACTION THUMB BAR (NO PASS / NO BACK / NO CLUTTER) */}
      <div className="wt-mobile-bar wt-safe-bottom fixed inset-x-0 bottom-0 z-30 border-t px-4 pt-3">
        <div className="mx-auto max-w-3xl">
          <motion.button
            type="button"
            disabled={!isCurrentLocked || checkingQuestion || isSubmitting}
            whileTap={isCurrentLocked ? { scale: 0.985 } : undefined}
            onClick={handleAdvance}
            className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-bold uppercase tracking-[0.16em] transition-all ${
              isCurrentLocked
                ? "bg-[#2DD4BF] text-[#043F41] shadow-[0_10px_26px_rgba(45,212,191,0.34)] hover:bg-[#5EEAD4]"
                : "bg-white/12 text-white/45"
            }`}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Đang tổng hợp kết quả...
              </>
            ) : !isCurrentLocked ? (
              qType === "MCQ" ? (
                "Chọn đáp án để tiếp tục"
              ) : (
                "Chốt đáp án để tiếp tục"
              )
            ) : isLastQuestion ? (
              <>
                Xem kết quả
                <ArrowRight className="h-5 w-5 stroke-[2.5]" />
              </>
            ) : (
              <>
                Câu tiếp theo
                <ArrowRight className="h-5 w-5 stroke-[2.5]" />
              </>
            )}
          </motion.button>
        </div>
      </div>

      {/* Image Zoom Lightbox */}
      <AnimatePresence>
        {zoomImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoomImage(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#021C1E]/85 p-4 backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => setZoomImage(null)}
              aria-label="Đóng ảnh"
              className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomImage}
              alt="Phóng to hình"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[85vh] max-w-[92vw] rounded-2xl bg-white p-2 object-contain shadow-2xl"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
