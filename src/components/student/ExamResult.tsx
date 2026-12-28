"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Lock,
  RotateCcw,
  Trophy,
  XCircle,
} from "lucide-react";
import type {
  GradedQuestionReview,
  PublicExam,
  StatementKey,
  SubmitExamResult,
} from "@/lib/types";
import { formatScore, formatSeconds } from "@/lib/examService";
import { OPTION_KEYS, STATEMENT_KEYS } from "@/lib/grading";
import { NotchedBox } from "@/components/ui/NotchedBox";
import { RibbonTitle } from "@/components/ui/RibbonTitle";
import { MathText } from "@/components/ui/MathText";

interface ExamResultProps {
  exam: PublicExam;
  result: SubmitExamResult;
  onBackToLobby: () => void;
  onRetry?: () => void;
}

export function ExamResult({
  exam,
  result,
  onBackToLobby,
  onRetry,
}: ExamResultProps) {
  const { submission, rank, showAnswers, review } = result;
  const [selectedQuestionIdx, setSelectedQuestionIdx] = useState<number>(0);

  const reviewMap = useMemo(() => {
    const map = new Map<string, GradedQuestionReview>();
    for (const item of review) {
      map.set(item.questionId, item);
    }
    return map;
  }, [review]);

  const accuracy = Math.round((submission.score / 10) * 100);
  const wrongCount = submission.totalQuestions - submission.correctCount;

  const ribbonLabel =
    submission.score >= 9
      ? "XUẤT SẮC"
      : submission.score >= 7.5
      ? "TỐT"
      : submission.score >= 5
      ? "ĐẠT"
      : "CỐ GẮNG";

  const ringRadius = 56;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - accuracy / 100);

  const activeQuestion = exam.questions[selectedQuestionIdx];
  const activeReview = activeQuestion ? reviewMap.get(activeQuestion.id) : undefined;
  const canRetry = Boolean(onRetry) && exam.settings.maxAttempts !== 1;
  const activeType = activeQuestion?.type || "MCQ";

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 pt-6 sm:px-6">
      {/* ROW 1: MONUMENTAL SCORE HERO + CIRCULAR ACCURACY CARD */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-7"
        >
          <NotchedBox
            notch="bottom-right"
            radius={30}
            notchRadius={18}
            notchSize={{ w: 140, h: 58 }}
            strokeColor="rgba(255,255,255,0.28)"
            dropShadow="drop-shadow(0 24px 40px rgba(4, 63, 65, 0.24))"
            className="h-full"
            innerClassName="bg-gradient-to-br from-[#043F41] via-[#064C4F] to-[#032E30] p-7 sm:p-9"
            notchOverlay={
              <button
                type="button"
                onClick={onBackToLobby}
                className="absolute right-0 bottom-0 z-20 inline-flex h-[48px] w-[130px] items-center justify-center gap-2 rounded-full border border-[#043F41]/15 bg-[#F5FAFA] text-xs font-bold uppercase tracking-[0.16em] text-[#043F41] shadow-lg transition-transform hover:scale-[1.03] active:scale-95"
              >
                <ArrowLeft className="h-4 w-4" />
                VỀ SẢNH
              </button>
            }
          >
            <div className="pointer-events-none absolute inset-4 rounded-[22px] border border-white/18" />

            <div className="relative z-10 flex h-full flex-col justify-between gap-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full border border-white/25 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#CBE3E0]">
                  {exam.code} · {submission.studentName}
                  {submission.studentClass ? ` (${submission.studentClass})` : ""}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2DD4BF] px-3.5 py-1 font-display text-sm font-bold tracking-[0.12em] text-[#043F41]">
                  <Trophy className="h-3.5 w-3.5" />#{String(rank).padStart(2, "0")}
                </span>
              </div>

              <div className="flex justify-center py-4 sm:justify-start">
                <RibbonTitle
                  title={formatScore(submission.score)}
                  ribbon={ribbonLabel}
                  size="score"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pb-14 sm:pb-0 sm:pr-36">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-[#EDF4F3]">
                  <Clock className="h-3.5 w-3.5 text-[#5EEAD4]" />
                  {formatSeconds(submission.durationSeconds)}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    submission.tabLeaves > 0
                      ? "bg-[#9F1239] text-[#FFE4E6]"
                      : "border border-white/20 bg-white/10 text-[#EDF4F3]"
                  }`}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {submission.tabLeaves}
                </span>
              </div>
            </div>
          </NotchedBox>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="lg:col-span-5"
        >
          <NotchedBox
            notch={canRetry ? "bottom-right" : "none"}
            radius={30}
            notchRadius={18}
            notchSize={{ w: 68, h: 68 }}
            strokeColor="rgba(4, 63, 65, 0.08)"
            dropShadow="drop-shadow(0 20px 36px rgba(4, 63, 65, 0.16))"
            className="h-full"
            innerClassName="bg-gradient-to-br from-[#F5FAFA] to-[#E8F3F1] p-7"
            notchOverlay={
              canRetry && onRetry ? (
                <button
                  type="button"
                  onClick={onRetry}
                  title="Làm lại"
                  className="absolute right-0 bottom-0 z-20 flex h-[56px] w-[56px] items-center justify-center rounded-[18px] bg-[#043F41] text-[#2DD4BF] shadow-lg transition-transform hover:scale-105 active:scale-95"
                >
                  <RotateCcw className="h-5 w-5" />
                </button>
              ) : undefined
            }
          >
            <div className="flex h-full flex-col items-center justify-between gap-5">
              <div className="flex w-full items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.26em] text-[#043F41]/60">
                  TỶ LỆ ĐIỂM
                </span>
                <span className="rounded-full bg-[#043F41] px-3 py-0.5 font-display text-xs font-bold tracking-[0.12em] text-[#2DD4BF]">
                  {submission.correctCount}/{submission.totalQuestions}
                </span>
              </div>

              <div className="relative flex items-center justify-center">
                <svg className="h-36 w-36 -rotate-90" viewBox="0 0 140 140">
                  <circle
                    cx="70"
                    cy="70"
                    r={ringRadius}
                    stroke="#D6E6E3"
                    strokeWidth="12"
                    fill="none"
                  />
                  <motion.circle
                    cx="70"
                    cy="70"
                    r={ringRadius}
                    stroke="#043F41"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    initial={{ strokeDashoffset: ringCirc }}
                    animate={{ strokeDashoffset: ringOffset }}
                    transition={{ duration: 0.9, ease: "easeOut" }}
                    fill="none"
                  />
                </svg>
                <div className="absolute flex flex-col items-center">
                  <span className="font-display text-4xl font-bold text-[#043F41]">
                    {accuracy}%
                  </span>
                </div>
              </div>

              <div
                className={`flex w-full items-center gap-2.5 ${
                  canRetry ? "pr-[76px]" : ""
                }`}
              >
                <span className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#043F41] py-2 text-xs font-bold text-[#2DD4BF]">
                  <CheckCircle2 className="h-4 w-4" />
                  {submission.correctCount} ĐÚNG
                </span>
                <span className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#FFE4E6] py-2 text-xs font-bold text-[#BE123C]">
                  <XCircle className="h-4 w-4" />
                  {wrongCount} CHƯA ĐỦ
                </span>
              </div>
            </div>
          </NotchedBox>
        </motion.div>
      </div>

      {/* ROW 2: SERVER-GRADED REVIEW MATRIX */}
      <section className="relative rounded-[30px] border border-white/25 bg-[#043F41] p-6 text-[#EDF4F3] shadow-[0_22px_38px_rgba(4,63,65,0.2)] sm:p-7">
        <div className="pointer-events-none absolute inset-3.5 rounded-[22px] border border-white/18" />

        <div className="relative z-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full bg-[#EDF4F3] px-4 py-1 text-[10px] font-bold uppercase tracking-[0.24em] text-[#043F41]">
              CHI TIẾT TỪNG CÂU
            </span>
            <div className="flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#A8D5D0]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2DD4BF]" />
                ĐÚNG
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
                1 PHẦN
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#FB7185]" />
                SAI
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {exam.questions.map((q, idx) => {
              const rev = reviewMap.get(q.id);
              const isFull = rev?.isCorrect ?? false;
              const isPartial = !isFull && (rev?.earnedCredit ?? 0) > 0;
              const isSelected = idx === selectedQuestionIdx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setSelectedQuestionIdx(idx)}
                  className={`flex h-11 w-11 items-center justify-center rounded-2xl font-display text-base font-bold transition-all ${
                    isFull
                      ? "bg-[#2DD4BF] text-[#043F41]"
                      : isPartial
                      ? "bg-[#F59E0B] text-white"
                      : "bg-[#FB7185] text-white"
                  } ${
                    isSelected
                      ? "ring-2 ring-white ring-offset-2 ring-offset-[#043F41] scale-105"
                      : "opacity-85 hover:opacity-100"
                  }`}
                >
                  {String(idx + 1).padStart(2, "0")}
                </button>
              );
            })}
          </div>

          {activeQuestion && (
            <div className="rounded-[22px] bg-[#F5FAFA] p-5 text-[#043F41] shadow-lg sm:p-6">
              {!showAnswers || !activeReview ? (
                <div className="flex items-center justify-center gap-2 py-4 text-xs font-bold uppercase tracking-[0.22em] text-[#043F41]/60">
                  <Lock className="h-4 w-4" />
                  ĐÃ ẨN ĐÁP ÁN
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-xl font-bold text-[#043F41]">
                      CÂU {String(selectedQuestionIdx + 1).padStart(2, "0")}
                    </span>

                    <div className="flex items-center gap-2">
                      {activeType === "TRUE_FALSE" && (
                        <span className="rounded-full bg-[#043F41] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#2DD4BF]">
                          +{activeReview.earnedCredit} Đ
                        </span>
                      )}
                      {activeType === "MCQ" && (
                        <>
                          <span className="rounded-full bg-[#E3EEEC] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#043F41]">
                            CHỌN:{" "}
                            {typeof activeReview.studentAnswer === "string"
                              ? activeReview.studentAnswer
                              : "—"}
                          </span>
                          <span className="rounded-full bg-[#043F41] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#2DD4BF]">
                            ĐÚNG: {activeReview.correctOption ?? "—"}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <p className="text-sm font-semibold text-[#043F41] sm:text-base">
                    <MathText text={activeQuestion.text} />
                  </p>

                  {activeQuestion.passage && (
                    <blockquote className="space-y-1 rounded-2xl border-l-4 border-[#043F41] bg-[#E3EEEC]/80 px-4 py-3 text-xs leading-relaxed text-[#043F41]">
                      {activeQuestion.passage.split("\n").map((line, i, arr) => {
                        const isCitation =
                          i === arr.length - 1 && /^\s*\(.+\)\s*\.?$/.test(line);
                        return (
                          <p
                            key={i}
                            className={
                              isCitation
                                ? "text-right text-[11px] font-semibold not-italic text-[#064C4F]/80"
                                : "italic"
                            }
                          >
                            <MathText text={line} />
                          </p>
                        );
                      })}
                    </blockquote>
                  )}

                  {activeQuestion.imageUrl && (
                    <div className="overflow-hidden rounded-xl border border-[#043F41]/12 bg-white p-2 inline-block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activeQuestion.imageUrl}
                        alt={`Hình câu ${selectedQuestionIdx + 1}`}
                        className="max-h-48 rounded-lg object-contain"
                      />
                    </div>
                  )}

                  {/* MCQ Review */}
                  {activeType === "MCQ" && (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {OPTION_KEYS.map((key) => {
                        const isCorrectOpt = activeReview.correctOption === key;
                        const isWrongPicked =
                          activeReview.studentAnswer === key && !isCorrectOpt;
                        return (
                          <div
                            key={key}
                            className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
                              isCorrectOpt
                                ? "border-[#043F41] bg-[#043F41] text-[#F5FAFA]"
                                : isWrongPicked
                                ? "border-[#FB7185] bg-[#FFE4E6] text-[#9F1239]"
                                : "border-[#043F41]/12 bg-white text-[#043F41]/75"
                            }`}
                          >
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-display text-sm font-bold ${
                                isCorrectOpt
                                  ? "bg-[#2DD4BF] text-[#043F41]"
                                  : isWrongPicked
                                  ? "bg-[#FB7185] text-white"
                                  : "bg-[#E3EEEC] text-[#043F41]"
                              }`}
                            >
                              {key}
                            </span>
                            <span className="break-words">
                              <MathText text={activeQuestion.options[key]} />
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* TRUE_FALSE Review */}
                  {activeType === "TRUE_FALSE" && (
                    <div className="space-y-2">
                      {STATEMENT_KEYS.map((sKey) => {
                        const stuObj =
                          activeReview.studentAnswer &&
                          typeof activeReview.studentAnswer === "object"
                            ? (activeReview.studentAnswer as Partial<
                                Record<StatementKey, boolean>
                              >)
                            : {};
                        const picked = stuObj[sKey];
                        const keyVal = activeReview.trueFalseAnswers?.[sKey];
                        const right = typeof keyVal === "boolean" && picked === keyVal;

                        return (
                          <div
                            key={sKey}
                            className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm ${
                              right
                                ? "border-[#0D9488]/30 bg-[#E6F5F2]"
                                : "border-[#FB7185]/40 bg-[#FFF1F2]"
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <span className="font-display text-sm font-bold uppercase text-[#043F41]">
                                {sKey})
                              </span>
                              <MathText
                                text={activeQuestion.statements?.[sKey] || ""}
                                className="font-medium text-[#043F41]"
                              />
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5 text-[10px] font-bold">
                              <span className="rounded-full bg-white px-2.5 py-1 text-[#043F41]">
                                CHỌN: {picked === true ? "Đ" : picked === false ? "S" : "—"}
                              </span>
                              <span className="rounded-full bg-[#043F41] px-2.5 py-1 text-[#2DD4BF]">
                                ĐÚNG: {keyVal === true ? "Đ" : keyVal === false ? "S" : "—"}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* SHORT_ANSWER Review */}
                  {activeType === "SHORT_ANSWER" && (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                          activeReview.isCorrect
                            ? "bg-[#043F41] text-[#2DD4BF]"
                            : "bg-[#FFE4E6] text-[#9F1239]"
                        }`}
                      >
                        BẠN NHẬP:{" "}
                        {typeof activeReview.studentAnswer === "string" &&
                        activeReview.studentAnswer.trim()
                          ? activeReview.studentAnswer
                          : "—"}
                      </span>
                      <span className="rounded-full bg-[#043F41] px-4 py-1.5 text-xs font-bold text-[#2DD4BF]">
                        ĐÁP ÁN: {(activeReview.shortAnswers ?? []).join(" / ") || "—"}
                      </span>
                    </div>
                  )}

                  {/* Optional short AI / Teacher explanation */}
                  {activeReview.explanation && (
                    <div className="rounded-xl border border-[#043F41]/12 bg-[#E8F3F1] px-4 py-2.5 text-xs font-medium text-[#043F41]">
                      <MathText text={activeReview.explanation} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
