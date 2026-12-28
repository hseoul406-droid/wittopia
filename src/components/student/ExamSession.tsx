"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Flag,
  LayoutGrid,
  Loader2,
  Send,
  X,
} from "lucide-react";
import type {
  OptionKey,
  PublicExam,
  PublicQuestion,
  StatementKey,
  StudentAnswersMap,
  StudentSubmission,
  SubmitExamResult,
} from "@/lib/types";
import { examService, formatSeconds } from "@/lib/examService";
import { isQuestionAnswered, OPTION_KEYS, STATEMENT_KEYS } from "@/lib/grading";
import { NotchedBox } from "@/components/ui/NotchedBox";
import { MathText } from "@/components/ui/MathText";

interface ExamSessionProps {
  exam: PublicExam;
  submission: StudentSubmission;
  onComplete: (result: SubmitExamResult) => void;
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

export function ExamSession({ exam, submission, onComplete }: ExamSessionProps) {
  const orderedQuestions: PublicQuestion[] = useMemo(() => {
    return exam.settings.shuffleQuestions ? shuffleArray(exam.questions) : exam.questions;
  }, [exam.id, exam.questions, exam.settings.shuffleQuestions]);

  // Deterministic option visual permutation per question when `shuffleOptions` is ON
  const optionOrderByQ = useMemo(() => {
    const map: Record<string, OptionKey[]> = {};
    for (const q of orderedQuestions) {
      map[q.id] = exam.settings.shuffleOptions
        ? shuffleArray(OPTION_KEYS)
        : OPTION_KEYS;
    }
    return map;
  }, [orderedQuestions, exam.settings.shuffleOptions]);

  const totalDuration = exam.settings.durationMinutes * 60;
  const initialRemaining = Math.max(
    1,
    totalDuration - (submission.durationSeconds || 0)
  );

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<StudentAnswersMap>(
    submission.answers || {}
  );
  const [flaggedIds, setFlaggedIds] = useState<string[]>(
    submission.flaggedIds || []
  );
  const [secondsLeft, setSecondsLeft] = useState(initialRemaining);
  const [tabLeaves, setTabLeaves] = useState(submission.tabLeaves || 0);
  const [leaveToast, setLeaveToast] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [mobileMatrixOpen, setMobileMatrixOpen] = useState(false);
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const answersRef = useRef(answers);
  const flaggedRef = useRef(flaggedIds);
  const tabLeavesRef = useRef(tabLeaves);
  const secondsLeftRef = useRef(secondsLeft);
  const lastLeaveTimestampRef = useRef(0);
  const submittedRef = useRef(false);

  answersRef.current = answers;
  flaggedRef.current = flaggedIds;
  tabLeavesRef.current = tabLeaves;
  secondsLeftRef.current = secondsLeft;

  const finalizeSubmit = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setIsSubmitting(true);
    setSubmitError("");
    const elapsed = Math.max(1, totalDuration - secondsLeftRef.current);

    try {
      const graded = await examService.submitExam({
        submissionId: submission.id,
        examId: exam.id,
        answers: answersRef.current,
        flaggedIds: flaggedRef.current,
        durationSeconds: elapsed,
        tabLeaves: tabLeavesRef.current,
      });
      onComplete(graded);
    } catch (err) {
      submittedRef.current = false;
      setIsSubmitting(false);
      setSubmitError(err instanceof Error ? err.message : "LỖI NỘP BÀI");
    }
  }, [exam.id, onComplete, submission.id, totalDuration]);

  // Countdown timer + auto-submit
  useEffect(() => {
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          void finalizeSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [finalizeSubmit]);

  // Live heartbeat sync
  useEffect(() => {
    const syncInterval = window.setInterval(() => {
      if (submittedRef.current) return;
      const elapsed = Math.max(0, totalDuration - secondsLeftRef.current);
      void examService.syncStudentProgress({
        submissionId: submission.id,
        answers: answersRef.current,
        flaggedIds: flaggedRef.current,
        tabLeaves: tabLeavesRef.current,
        durationSeconds: elapsed,
      });
    }, 5000);
    return () => window.clearInterval(syncInterval);
  }, [submission.id, totalDuration]);

  // Tab-leave detection
  useEffect(() => {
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
  }, [submission.id, totalDuration]);

  const syncAnswerUpdate = useCallback(
    (next: StudentAnswersMap) => {
      void examService.syncStudentProgress({
        submissionId: submission.id,
        answers: next,
        durationSeconds: Math.max(0, totalDuration - secondsLeftRef.current),
      });
    },
    [submission.id, totalDuration]
  );

  const handleSelectMcq = useCallback(
    (questionId: string, option: OptionKey) => {
      setAnswers((prev) => {
        const next = { ...prev, [questionId]: option };
        syncAnswerUpdate(next);
        return next;
      });
    },
    [syncAnswerUpdate]
  );

  const handleSelectTrueFalse = useCallback(
    (questionId: string, sKey: StatementKey, value: boolean) => {
      setAnswers((prev) => {
        const existing =
          prev[questionId] && typeof prev[questionId] === "object"
            ? (prev[questionId] as Partial<Record<StatementKey, boolean>>)
            : {};
        const next: StudentAnswersMap = {
          ...prev,
          [questionId]: { ...existing, [sKey]: value },
        };
        syncAnswerUpdate(next);
        return next;
      });
    },
    [syncAnswerUpdate]
  );

  const handleShortAnswerChange = useCallback((questionId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  }, []);

  // Keyboard shortcuts (ignored when typing inside input/textarea)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showConfirm || zoomImage) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      const q = orderedQuestions[currentIndex];
      if (!q) return;

      const key = e.key.toUpperCase();
      if (key === "ARROWLEFT" && currentIndex > 0) {
        setCurrentIndex((i) => i - 1);
      } else if (key === "ARROWRIGHT" && currentIndex < orderedQuestions.length - 1) {
        setCurrentIndex((i) => i + 1);
      } else if ((q.type || "MCQ") === "MCQ") {
        const order = optionOrderByQ[q.id] ?? OPTION_KEYS;
        const letterIdx = OPTION_KEYS.indexOf(key as OptionKey);
        if (letterIdx >= 0 && order[letterIdx]) {
          handleSelectMcq(q.id, order[letterIdx]);
        } else if (["1", "2", "3", "4"].includes(key)) {
          const mapped = order[Number(key) - 1];
          if (mapped) handleSelectMcq(q.id, mapped);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    currentIndex,
    handleSelectMcq,
    optionOrderByQ,
    orderedQuestions,
    showConfirm,
    zoomImage,
  ]);

  const currentQuestion = orderedQuestions[currentIndex];
  const answeredCount = orderedQuestions.filter((q) =>
    isQuestionAnswered(q.type || "MCQ", answers[q.id])
  ).length;
  const progressPercent = (answeredCount / (orderedQuestions.length || 1)) * 100;
  const timePercent = (secondsLeft / (totalDuration || 1)) * 100;
  const isTimeCritical = secondsLeft <= 60;
  const isTimeWarning = secondsLeft <= 180 && secondsLeft > 60;

  const toggleFlag = (questionId: string) => {
    setFlaggedIds((prev) =>
      prev.includes(questionId)
        ? prev.filter((id) => id !== questionId)
        : [...prev, questionId]
    );
  };

  const ringRadius = 15;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - timePercent / 100);

  const qType = currentQuestion?.type || "MCQ";
  const displayOptionOrder = currentQuestion
    ? optionOrderByQ[currentQuestion.id] ?? OPTION_KEYS
    : OPTION_KEYS;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 pt-5 pb-12 sm:px-6">
      <AnimatePresence>
        {leaveToast && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.92 }}
            className="fixed top-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#FDA4AF]/50 bg-[#9F1239] px-5 py-2 text-xs font-bold uppercase tracking-[0.2em] text-white shadow-xl"
          >
            <AlertTriangle className="h-4 w-4 text-[#FDE047]" />
            RỜI TAB · {tabLeaves}
          </motion.div>
        )}
      </AnimatePresence>

      {/* TOP FLOATING FOCUS PILL BAR */}
      <div className="sticky top-4 z-30 flex items-center justify-between gap-3 rounded-full border border-white/20 bg-[#043F41]/95 px-4 py-2.5 text-[#EDF4F3] shadow-[0_18px_36px_rgba(4,63,65,0.26)] backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-3">
          <div className="relative flex h-10 w-10 items-center justify-center">
            <svg className="h-10 w-10 -rotate-90" viewBox="0 0 38 38">
              <circle
                cx="19"
                cy="19"
                r={ringRadius}
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="3"
                fill="none"
              />
              <circle
                cx="19"
                cy="19"
                r={ringRadius}
                stroke={isTimeCritical ? "#FB7185" : isTimeWarning ? "#FBBF24" : "#2DD4BF"}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                fill="none"
                className="transition-all duration-700"
              />
            </svg>
            <span
              className={`h-2 w-2 rounded-full ${
                isTimeCritical ? "bg-[#FB7185] animate-ping" : "bg-[#2DD4BF]"
              }`}
            />
          </div>

          <div className="flex items-baseline gap-2.5">
            <span
              className={`font-display text-2xl font-bold tracking-[0.06em] sm:text-3xl ${
                isTimeCritical
                  ? "text-[#FDA4AF]"
                  : isTimeWarning
                  ? "text-[#FDE68A]"
                  : "text-[#F5FAFA]"
              }`}
            >
              {formatSeconds(secondsLeft)}
            </span>
            <span className="hidden rounded-full border border-white/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9ED1CC] md:inline-block">
              {exam.code}
            </span>
          </div>
        </div>

        <div className="hidden flex-1 max-w-xs items-center gap-3 sm:flex">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#5EEAD4]"
              animate={{ width: `${progressPercent}%` }}
              transition={{ type: "spring", stiffness: 260, damping: 28 }}
            />
          </div>
          <span className="font-display text-sm font-bold tracking-[0.08em] text-[#D7ECE9]">
            {String(answeredCount).padStart(2, "0")}/
            {String(orderedQuestions.length).padStart(2, "0")}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            title="Số lần rời tab"
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold ${
              tabLeaves > 0
                ? "bg-[#9F1239] text-[#FFE4E6]"
                : "border border-white/20 bg-[#064C4F] text-[#9ED1CC]"
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {tabLeaves}
          </span>

          <button
            type="button"
            onClick={() => setMobileMatrixOpen(true)}
            aria-label="Danh sách câu hỏi"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-[#064C4F] text-[#EDF4F3] lg:hidden"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => setShowConfirm(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#2DD4BF] px-4 py-2 text-xs font-bold uppercase tracking-[0.16em] text-[#043F41] shadow-md transition-all hover:bg-[#5EEAD4] active:scale-95"
          >
            {isSubmitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            NỘP
          </button>
        </div>
      </div>

      {/* Slim Mobile Progress Strip */}
      <div className="flex items-center gap-3 px-2 sm:hidden">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#043F41]/15">
          <motion.div
            className="h-full rounded-full bg-[#043F41]"
            animate={{ width: `${progressPercent}%` }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
          />
        </div>
        <span className="font-display text-xs font-bold tracking-[0.12em] text-[#043F41]">
          {String(answeredCount).padStart(2, "0")}/
          {String(orderedQuestions.length).padStart(2, "0")}
        </span>
      </div>

      {/* MAIN FOCUS GRID */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="relative rounded-[30px] border border-white/25 bg-[#043F41] p-4 shadow-[0_24px_44px_rgba(4,63,65,0.24)] sm:p-6">
            <div className="pointer-events-none absolute inset-3 rounded-[22px] border border-white/20" />

            {currentQuestion && (
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentQuestion.id}
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -14 }}
                  transition={{ duration: 0.2 }}
                >
                  <NotchedBox
                    notch="bottom-both"
                    radius={26}
                    notchRadius={16}
                    notchSize={{ w: 66, h: 64 }}
                    secondaryNotchSize={{ w: 66, h: 64 }}
                    dropShadow="drop-shadow(0 18px 34px rgba(2, 26, 28, 0.35))"
                    innerClassName="bg-gradient-to-br from-[#F5FAFA] to-[#EBF4F2] p-6 pb-20 sm:p-8 sm:pb-20"
                    notchOverlay={
                      <>
                        <button
                          type="button"
                          disabled={currentIndex === 0}
                          onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                          aria-label="Câu trước"
                          className="absolute bottom-0 left-0 z-20 flex h-[54px] w-[54px] items-center justify-center rounded-[18px] border border-white/35 bg-[#064C4F] text-[#F5FAFA] shadow-lg transition-all hover:bg-[#2DD4BF] hover:text-[#043F41] disabled:opacity-35"
                        >
                          <ArrowLeft className="h-5 w-5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (currentIndex < orderedQuestions.length - 1) {
                              setCurrentIndex((i) => i + 1);
                            } else {
                              setShowConfirm(true);
                            }
                          }}
                          aria-label="Câu tiếp theo"
                          className="absolute right-0 bottom-0 z-20 flex h-[54px] w-[54px] items-center justify-center rounded-[18px] border border-white/40 bg-[#2DD4BF] text-[#043F41] shadow-lg transition-all hover:bg-[#5EEAD4]"
                        >
                          {currentIndex < orderedQuestions.length - 1 ? (
                            <ArrowRight className="h-5 w-5 stroke-[2.4]" />
                          ) : (
                            <Check className="h-5 w-5 stroke-[2.6]" />
                          )}
                        </button>
                      </>
                    }
                  >
                    {/* Header */}
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-display text-4xl font-bold tracking-[0.04em] text-[#043F41]">
                            {String(currentIndex + 1).padStart(2, "0")}
                          </span>
                          <span className="font-display text-lg font-medium text-[#043F41]/40">
                            / {String(orderedQuestions.length).padStart(2, "0")}
                          </span>
                        </div>
                        <span className="rounded-full bg-[#DCEAE7] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#043F41]">
                          {TYPE_TAG[qType]}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleFlag(currentQuestion.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] transition-all ${
                          flaggedIds.includes(currentQuestion.id)
                            ? "bg-[#FEF3C7] text-[#B45309] ring-1 ring-[#F59E0B]"
                            : "border border-[#043F41]/18 bg-white/80 text-[#043F41]/70 hover:border-[#043F41]"
                        }`}
                      >
                        <Flag className="h-3.5 w-3.5" />
                        GẮN CỜ
                      </button>
                    </div>

                    {/* Question Prompt (KaTeX) */}
                    <h2 className="mb-4 text-lg font-semibold leading-relaxed text-[#043F41] sm:text-xl">
                      <MathText text={currentQuestion.text} />
                    </h2>

                    {/* Optional Source Passage Blockquote (History/Literature/GDPT 2018) */}
                    {currentQuestion.passage && (
                      <blockquote className="mb-5 space-y-1.5 rounded-2xl border-l-4 border-[#043F41] bg-[#E3EEEC]/80 px-4 py-3.5 text-sm leading-relaxed text-[#043F41]">
                        {currentQuestion.passage.split("\n").map((line, i, arr) => {
                          const isCitation =
                            i === arr.length - 1 && /^\s*\(.+\)\s*\.?$/.test(line);
                          return (
                            <p
                              key={i}
                              className={
                                isCitation
                                  ? "text-right text-xs font-semibold not-italic text-[#064C4F]/80"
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
                      <div className="mb-6 flex justify-center">
                        <button
                          type="button"
                          onClick={() => setZoomImage(currentQuestion.imageUrl ?? null)}
                          className="overflow-hidden rounded-2xl border border-[#043F41]/15 bg-white p-2 shadow-sm transition-transform hover:scale-[1.01]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={currentQuestion.imageUrl}
                            alt={`Hình câu ${currentIndex + 1}`}
                            className="max-h-64 rounded-xl object-contain"
                          />
                        </button>
                      </div>
                    )}

                    {/* FORMAT 1: MCQ */}
                    {qType === "MCQ" && (
                      <div className="grid grid-cols-1 gap-3.5">
                        {displayOptionOrder.map((originalKey, visualIdx) => {
                          const visualLabel = OPTION_KEYS[visualIdx];
                          const selected = answers[currentQuestion.id] === originalKey;
                          return (
                            <motion.button
                              key={originalKey}
                              type="button"
                              whileTap={{ scale: 0.99 }}
                              onClick={() =>
                                handleSelectMcq(currentQuestion.id, originalKey)
                              }
                              className={`group flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition-all ${
                                selected
                                  ? "border-[#043F41] bg-[#043F41] text-[#F5FAFA] shadow-[0_12px_26px_rgba(4,63,65,0.22)]"
                                  : "border-[#043F41]/14 bg-white/90 text-[#043F41] hover:border-[#043F41]/45 hover:bg-white"
                              }`}
                            >
                              <span
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-xl font-bold transition-colors ${
                                  selected
                                    ? "bg-[#2DD4BF] text-[#043F41]"
                                    : "bg-[#E3EEEC] text-[#043F41] group-hover:bg-[#043F41] group-hover:text-[#F5FAFA]"
                                }`}
                              >
                                {visualLabel}
                              </span>
                              <span className="flex-1 text-sm font-medium sm:text-[15px]">
                                <MathText text={currentQuestion.options[originalKey]} />
                              </span>
                              {selected && (
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2DD4BF]/20 text-[#2DD4BF]">
                                  <Check className="h-4 w-4 stroke-[2.6]" />
                                </span>
                              )}
                            </motion.button>
                          );
                        })}
                      </div>
                    )}

                    {/* FORMAT 2: TRUE / FALSE (4 statements a..d) */}
                    {qType === "TRUE_FALSE" && (
                      <div className="space-y-3">
                        {STATEMENT_KEYS.map((sKey) => {
                          const tfObj =
                            answers[currentQuestion.id] &&
                            typeof answers[currentQuestion.id] === "object"
                              ? (answers[currentQuestion.id] as Partial<
                                  Record<StatementKey, boolean>
                                >)
                              : {};
                          const chosen = tfObj[sKey];

                          return (
                            <div
                              key={sKey}
                              className="flex flex-col justify-between gap-3 rounded-2xl border border-[#043F41]/14 bg-white/95 p-4 sm:flex-row sm:items-center"
                            >
                              <div className="flex items-start gap-3">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E3EEEC] font-display text-base font-bold uppercase text-[#043F41]">
                                  {sKey}
                                </span>
                                <span className="text-sm font-medium leading-relaxed text-[#043F41]">
                                  <MathText
                                    text={currentQuestion.statements?.[sKey] || ""}
                                  />
                                </span>
                              </div>

                              <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectTrueFalse(currentQuestion.id, sKey, true)
                                  }
                                  className={`rounded-full px-4 py-2 text-xs font-bold uppercase tracking-[0.16em] transition-all ${
                                    chosen === true
                                      ? "bg-[#043F41] text-[#2DD4BF] shadow-md"
                                      : "border border-[#043F41]/20 bg-[#EDF4F3] text-[#043F41] hover:border-[#043F41]"
                                  }`}
                                >
                                  ĐÚNG
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectTrueFalse(currentQuestion.id, sKey, false)
                                  }
                                  className={`rounded-full px-4 py-2 text-xs font-bold uppercase tracking-[0.16em] transition-all ${
                                    chosen === false
                                      ? "bg-[#BE123C] text-white shadow-md"
                                      : "border border-[#043F41]/20 bg-[#EDF4F3] text-[#043F41] hover:border-[#BE123C]"
                                  }`}
                                >
                                  SAI
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* FORMAT 3: SHORT ANSWER */}
                    {qType === "SHORT_ANSWER" && (
                      <div className="space-y-3">
                        <input
                          type="text"
                          value={
                            typeof answers[currentQuestion.id] === "string"
                              ? (answers[currentQuestion.id] as string)
                              : ""
                          }
                          onChange={(e) =>
                            handleShortAnswerChange(currentQuestion.id, e.target.value)
                          }
                          onBlur={() => syncAnswerUpdate(answersRef.current)}
                          placeholder="NHẬP ĐÁP ÁN..."
                          className="w-full rounded-full border-2 border-[#043F41]/25 bg-white px-6 py-4 font-display text-2xl font-bold tracking-[0.06em] text-[#043F41] shadow-inner placeholder:font-sans placeholder:text-xs placeholder:font-bold placeholder:tracking-[0.24em] placeholder:text-[#043F41]/35 focus:border-[#043F41] focus:outline-none"
                        />
                      </div>
                    )}
                  </NotchedBox>
                </motion.div>
              </AnimatePresence>
            )}
          </div>
        </div>

        {/* Desktop Navigator */}
        <aside className="hidden lg:col-span-4 lg:block">
          <NotchedBox
            notch="bottom-right"
            radius={28}
            notchRadius={16}
            notchSize={{ w: 124, h: 52 }}
            strokeColor="rgba(255, 255, 255, 0.25)"
            dropShadow="drop-shadow(0 20px 34px rgba(4, 63, 65, 0.22))"
            innerClassName="bg-[#043F41] p-6 pb-20 text-[#EDF4F3]"
            notchOverlay={
              <button
                type="button"
                onClick={() => setShowConfirm(true)}
                className="absolute right-0 bottom-0 z-20 flex h-[44px] w-[114px] items-center justify-center gap-1.5 rounded-full bg-[#2DD4BF] text-xs font-bold uppercase tracking-[0.16em] text-[#043F41] shadow-lg transition-colors hover:bg-[#5EEAD4]"
              >
                <Send className="h-3.5 w-3.5" />
                NỘP BÀI
              </button>
            }
          >
            <div className="mb-5 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#9FD1CC]">
                BẢNG CÂU HỎI
              </span>
              <span className="rounded-full bg-[#064C4F] px-3 py-1 font-display text-sm font-bold text-[#2DD4BF]">
                {answeredCount}/{orderedQuestions.length}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2.5">
              {orderedQuestions.map((q, idx) => {
                const isDone = isQuestionAnswered(q.type || "MCQ", answers[q.id]);
                const isFlagged = flaggedIds.includes(q.id);
                const isCurrent = idx === currentIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`relative flex h-11 items-center justify-center rounded-xl font-display text-base font-bold transition-all ${
                      isDone
                        ? "bg-[#2DD4BF] text-[#043F41]"
                        : "border border-white/25 bg-[#064C4F]/70 text-[#DCECE9] hover:border-white/60"
                    } ${
                      isCurrent
                        ? "ring-2 ring-white ring-offset-2 ring-offset-[#043F41] scale-105"
                        : ""
                    }`}
                  >
                    {String(idx + 1).padStart(2, "0")}
                    {isFlagged && (
                      <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full border-2 border-[#043F41] bg-[#F59E0B]" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-6 flex items-center gap-4 border-t border-white/15 pt-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A8D5D0]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2DD4BF]" />
                ĐÃ CHỌN
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
                GẮN CỜ
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-white/40" />
                TRỐNG
              </span>
            </div>
          </NotchedBox>
        </aside>
      </div>

      {/* IMAGE ZOOM LIGHTBOX */}
      <AnimatePresence>
        {zoomImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoomImage(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#021C1E]/85 p-4 backdrop-blur-sm"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomImage}
              alt="Phóng to hình"
              className="max-h-[88vh] max-w-[92vw] rounded-2xl bg-white p-2 shadow-2xl"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* MOBILE MATRIX DRAWER */}
      <AnimatePresence>
        {mobileMatrixOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end bg-[#021C1E]/60 backdrop-blur-sm lg:hidden"
            onClick={() => setMobileMatrixOpen(false)}
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full rounded-t-[30px] border-t border-white/25 bg-[#043F41] p-6 text-[#EDF4F3]"
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.26em] text-[#9FD1CC]">
                  BẢNG CÂU HỎI · {answeredCount}/{orderedQuestions.length}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMatrixOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-5 gap-2.5">
                {orderedQuestions.map((q, idx) => {
                  const isDone = isQuestionAnswered(q.type || "MCQ", answers[q.id]);
                  const isFlagged = flaggedIds.includes(q.id);
                  const isCurrent = idx === currentIndex;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx);
                        setMobileMatrixOpen(false);
                      }}
                      className={`relative flex h-11 items-center justify-center rounded-xl font-display text-base font-bold ${
                        isDone
                          ? "bg-[#2DD4BF] text-[#043F41]"
                          : "border border-white/25 bg-[#064C4F] text-[#DCECE9]"
                      } ${isCurrent ? "ring-2 ring-white" : ""}`}
                    >
                      {String(idx + 1).padStart(2, "0")}
                      {isFlagged && (
                        <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SUBMIT CONFIRM MODAL */}
      <AnimatePresence>
        {showConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#021C1E]/65 p-4 backdrop-blur-sm"
            onClick={() => setShowConfirm(false)}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-[28px] border border-white/25 bg-[#043F41] p-6 text-center text-[#EDF4F3] shadow-2xl"
            >
              <span className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#8AC4BE]">
                XÁC NHẬN NỘP BÀI
              </span>

              <div className="my-5 flex items-baseline justify-center gap-2">
                <span className="font-display text-6xl font-bold text-[#2DD4BF]">
                  {String(answeredCount).padStart(2, "0")}
                </span>
                <span className="font-display text-3xl text-white/40">
                  / {String(orderedQuestions.length).padStart(2, "0")}
                </span>
              </div>

              {orderedQuestions.length - answeredCount > 0 && (
                <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7]/15 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE68A]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  CÒN {orderedQuestions.length - answeredCount} TRỐNG
                </div>
              )}

              {submitError && (
                <div className="mb-4 rounded-full bg-[#9F1239] px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-white">
                  {submitError}
                </div>
              )}

              <div className="mt-2 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setShowConfirm(false)}
                  className="rounded-full border border-white/25 py-2.5 text-xs font-bold uppercase tracking-[0.18em] text-[#EDF4F3] transition-colors hover:bg-white/10"
                >
                  LÀM TIẾP
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void finalizeSubmit()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#2DD4BF] py-2.5 text-xs font-bold uppercase tracking-[0.18em] text-[#043F41] transition-colors hover:bg-[#5EEAD4] disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  NỘP NGAY
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
