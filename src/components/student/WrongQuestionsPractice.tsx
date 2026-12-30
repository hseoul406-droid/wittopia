"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  EyeOff,
  Flame,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import type {
  GradedQuestionReview,
  OptionKey,
  PublicQuestion,
  StatementKey,
} from "@/lib/types";
import {
  OPTION_KEYS,
  STATEMENT_KEYS,
  shortAnswersMatch,
} from "@/lib/grading";
import {
  playCorrectTing,
  playWrongSoft,
} from "@/lib/soundEffects";
import { loadStruckOptions, saveStruckOptions } from "@/lib/personalStore";
import { MathText } from "@/components/ui/MathText";
import { NotchedBox } from "@/components/ui/NotchedBox";
import { useTheme } from "@/components/theme/ThemeProvider";
import { useAudioSettings } from "@/components/theme/AudioSettingsProvider";

export interface PracticeItem {
  question: PublicQuestion;
  originalIndex: number;
  review: GradedQuestionReview;
}

interface WrongQuestionsPracticeProps {
  examId: string;
  examCode: string;
  items: PracticeItem[];
  onExit: () => void;
}

/**
 * Instant-feedback personal drill for wrong & unanswered questions:
 * - Supports MCQ (with Strikethrough + right-click), TRUE_FALSE, SHORT_ANSWER
 * - Real Correct/Wrong Combo Streak (x3, x5, x10) with animated pop badge
 * - Gentle Web Audio "ting" SFX with Mute/Unmute toggle
 */
export function WrongQuestionsPractice({
  examId,
  examCode,
  items,
  onExit,
}: WrongQuestionsPracticeProps) {
  const { lite } = useTheme();
  const { sfxEnabled, toggleSfx } = useAudioSettings();
  const [idx, setIdx] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [masteredCount, setMasteredCount] = useState(0);
  const [completed, setCompleted] = useState(false);

  const [struckMap, setStruckMap] = useState<Record<string, OptionKey[]>>({});

  // Current question local attempt state
  const [checked, setChecked] = useState(false);
  const [wasCorrect, setWasCorrect] = useState(false);
  const [mcqChoice, setMcqChoice] = useState<OptionKey | null>(null);
  const [tfChoice, setTfChoice] = useState<Partial<Record<StatementKey, boolean>>>({});
  const [shortInput, setShortInput] = useState("");
  const [comboMilestoneBanner, setComboMilestoneBanner] = useState<number | null>(null);

  const strikeKey = `practice_${examId}`;

  useEffect(() => {
    setStruckMap(loadStruckOptions(strikeKey));
  }, [strikeKey]);

  const toggleStrike = useCallback(
    (qId: string, opt: OptionKey) => {
      setStruckMap((prev) => {
        const existing = prev[qId] ?? [];
        const nextList = existing.includes(opt)
          ? existing.filter((k) => k !== opt)
          : [...existing, opt];
        const next = { ...prev, [qId]: nextList };
        saveStruckOptions(strikeKey, next);
        return next;
      });
    },
    [strikeKey]
  );

  const current = items[idx];

  const resetQuestionState = () => {
    setChecked(false);
    setWasCorrect(false);
    setMcqChoice(null);
    setTfChoice({});
    setShortInput("");
  };

  const recordOutcome = (isRight: boolean) => {
    setChecked(true);
    setWasCorrect(isRight);
    if (isRight) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      setMasteredCount((c) => c + 1);
      playCorrectTing(nextCombo, sfxEnabled);

      if (nextCombo === 3 || nextCombo === 5 || nextCombo === 10) {
        setComboMilestoneBanner(nextCombo);
        window.setTimeout(() => setComboMilestoneBanner(null), 1500);
      }
    } else {
      setCombo(0);
      playWrongSoft(sfxEnabled);
    }
  };

  const handlePickMcq = (opt: OptionKey) => {
    if (checked || !current) return;
    // Un-strike automatically if struck
    if ((struckMap[current.question.id] ?? []).includes(opt)) {
      toggleStrike(current.question.id, opt);
    }
    setMcqChoice(opt);
    const isRight = opt === current.review.correctOption;
    recordOutcome(isRight);
  };

  const handleCheckTf = () => {
    if (checked || !current) return;
    const keyMap = current.review.trueFalseAnswers;
    const isRight = Boolean(
      keyMap &&
        STATEMENT_KEYS.every(
          (k) => typeof keyMap[k] === "boolean" && tfChoice[k] === keyMap[k]
        )
    );
    recordOutcome(isRight);
  };

  const handleCheckShort = () => {
    if (checked || !current || !shortInput.trim()) return;
    const accepted = current.review.shortAnswers ?? [];
    const isRight = accepted.some((acc) => shortAnswersMatch(shortInput, acc));
    recordOutcome(isRight);
  };

  const handleNext = () => {
    if (idx < items.length - 1) {
      setIdx((i) => i + 1);
      resetQuestionState();
    } else {
      setCompleted(true);
      const reducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      if (!lite && !reducedMotion && masteredCount / (items.length || 1) >= 0.8) {
        void confetti({
          particleCount: 65,
          spread: 68,
          origin: { y: 0.65 },
          colors: ["#2DD4BF", "#10B981", "#FDE047", "#FFFFFF"],
          disableForReducedMotion: true,
        });
      }
    }
  };

  const handleRestart = () => {
    setIdx(0);
    setCombo(0);
    setMaxCombo(0);
    setMasteredCount(0);
    setCompleted(false);
    resetQuestionState();
  };

  const progressPct = ((idx + (checked ? 1 : 0)) / (items.length || 1)) * 100;

  if (completed) {
    const rate = Math.round((masteredCount / (items.length || 1)) * 100);
    return (
      <div className="wt-safe-x mx-auto w-full max-w-3xl pt-6 pb-12">
        <NotchedBox
          notch="bottom-right"
          radius={30}
          notchRadius={18}
          notchSize={{ w: 144, h: 56 }}
          strokeColor="var(--wt-surface-border)"
          dropShadow="drop-shadow(0 24px 42px rgba(4, 63, 65, 0.26))"
          innerClassName="wt-surface-deep p-7 sm:p-9 text-[#EDF4F3]"
          notchOverlay={
            <button
              type="button"
              onClick={onExit}
              className="wt-card-elevated absolute right-0 bottom-0 z-20 inline-flex h-[48px] w-[134px] items-center justify-center gap-1.5 rounded-full text-xs font-bold uppercase tracking-[0.16em] shadow-lg"
            >
              <ArrowLeft className="h-4 w-4" />
              KẾT QUẢ
            </button>
          }
        >
          <div className="flex flex-col items-center space-y-5 pb-12 text-center sm:pb-4">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#2DD4BF]/20 px-4 py-1 text-[10px] font-bold uppercase tracking-[0.24em] text-[#5EEAD4] ring-1 ring-[#2DD4BF]/40">
              <Sparkles className="h-3.5 w-3.5" />
              HOÀN THÀNH LUYỆN TẬP
            </span>

            <div className="flex items-baseline gap-2">
              <span className="font-display text-7xl font-bold text-[#2DD4BF]">
                {masteredCount}
              </span>
              <span className="font-display text-3xl text-white/45">
                / {items.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-bold">
                <Trophy className="h-3.5 w-3.5 text-[#2DD4BF]" />
                {rate}% ĐÚNG
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F59E0B]/20 px-4 py-1.5 text-xs font-bold text-[#FDE68A] ring-1 ring-[#F59E0B]/40">
                <Flame className="h-3.5 w-3.5 text-[#FBBF24]" />
                MAX COMBO x{maxCombo}
              </span>
            </div>

            <button
              type="button"
              onClick={handleRestart}
              className="mt-2 inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#2DD4BF] px-6 py-2.5 text-xs font-bold uppercase tracking-[0.18em] text-[#043F41] shadow-lg transition-transform hover:scale-[1.02] active:scale-95"
            >
              <RotateCcw className="h-4 w-4" />
              LÀM LẠI VÒNG NÀY
            </button>
          </div>
        </NotchedBox>
      </div>
    );
  }

  if (!current) return null;
  const q = current.question;
  const qType = q.type || "MCQ";
  const currentStruck = struckMap[q.id] ?? [];

  return (
    <div className="wt-safe-x mx-auto w-full max-w-4xl space-y-5 pt-4 pb-12">
      {/* Floating Combo Milestone Toast (x3, x5, x10) */}
      <AnimatePresence>
        {comboMilestoneBanner !== null && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.75 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -24, scale: 0.85 }}
            transition={{ type: "spring", stiffness: 460, damping: 18 }}
            className="fixed top-[max(4.5rem,env(safe-area-inset-top))] left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#FDE047]/60 bg-gradient-to-r from-[#043F41] via-[#0D9488] to-[#043F41] px-6 py-2 text-sm font-bold uppercase tracking-[0.2em] text-[#FDE68A] shadow-[0_14px_34px_rgba(4,63,65,0.4)]"
          >
            <Flame className="h-4 w-4 text-[#FBBF24]" />
            COMBO x{comboMilestoneBanner}!
          </motion.div>
        )}
      </AnimatePresence>

      {/* STICKY PRACTICE HEADER: Back + Progress + Real Combo Badge + SFX Toggle */}
      <div className="sticky top-0 z-30 pt-2">
        <div className="wt-pill-nav relative overflow-hidden rounded-full px-3.5 py-2 text-[#EDF4F3] sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#F5FAFA] hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#2DD4BF]" />
              <span className="hidden sm:inline">KẾT QUẢ</span>
            </button>

            <div className="flex items-center gap-2.5">
              <span className="rounded-full border border-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#B8E3DD]">
                LUYỆN CÂU SAI · {examCode}
              </span>
              <span className="font-display text-sm font-bold text-[#2DD4BF]">
                {String(idx + 1).padStart(2, "0")}/{String(items.length).padStart(2, "0")}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {/* Real Combo Streak Pill */}
              <AnimatePresence mode="popLayout">
                {combo >= 1 && (
                  <motion.span
                    key={`combo-${combo}`}
                    initial={{ scale: 0.65, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.7, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 500, damping: 18 }}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-display text-xs font-bold tracking-[0.1em] ${
                      combo >= 5
                        ? "bg-gradient-to-r from-[#F59E0B] to-[#FBBF24] text-[#043F41] shadow-md"
                        : combo >= 3
                        ? "bg-[#2DD4BF] text-[#043F41] shadow-sm"
                        : "bg-white/14 text-[#5EEAD4]"
                    }`}
                  >
                    <Flame className="h-3.5 w-3.5" />
                    x{combo}
                  </motion.span>
                )}
              </AnimatePresence>

              {/* SFX Mute/Unmute Toggle */}
              <button
                type="button"
                onClick={toggleSfx}
                title={sfxEnabled ? "Tắt âm hiệu ứng" : "Bật âm hiệu ứng"}
                aria-label={sfxEnabled ? "Tắt SFX" : "Bật SFX"}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                  sfxEnabled
                    ? "bg-[#2DD4BF]/20 text-[#5EEAD4] hover:bg-[#2DD4BF]/30"
                    : "bg-white/10 text-white/45 hover:text-white"
                }`}
              >
                {sfxEnabled ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div className="absolute right-0 bottom-0 left-0 h-[3px] bg-white/10">
            <motion.div
              className="h-full bg-gradient-to-r from-[#2DD4BF] to-[#5EEAD4]"
              animate={{ width: `${progressPct}%` }}
              transition={{ type: "spring", stiffness: 260, damping: 28 }}
            />
          </div>
        </div>
      </div>

      {/* PRACTICE QUESTION CARD */}
      <div className="wt-surface-frame rounded-[30px] p-4 sm:p-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={q.id}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.2 }}
            className="wt-card-elevated rounded-[24px] p-5 sm:p-7"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <span className="wt-chip-soft rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em]">
                CÂU GỐC #{String(current.originalIndex + 1).padStart(2, "0")}
              </span>
              {checked && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] ${
                    wasCorrect
                      ? "bg-[#043F41] text-[#2DD4BF]"
                      : "bg-[#FFE4E6] text-[#BE123C]"
                  }`}
                >
                  {wasCorrect ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      CHÍNH XÁC
                    </>
                  ) : (
                    <>
                      <XCircle className="h-3.5 w-3.5" />
                      CHƯA ĐÚNG
                    </>
                  )}
                </span>
              )}
            </div>

            <h2 className="wt-card-text mb-4 text-base font-semibold leading-relaxed sm:text-xl">
              <MathText text={q.text} />
            </h2>

            {q.passage && (
              <blockquote className="wt-passage-box mb-5 space-y-1.5 rounded-r-2xl px-4 py-3.5 text-[15px] leading-relaxed">
                {q.passage.split("\n").map((line, i, arr) => {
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

            {q.imageUrl && (
              <div className="mb-5 flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={q.imageUrl}
                  alt="Hình minh họa"
                  className="max-h-60 rounded-2xl border border-white/30 bg-white p-2 object-contain"
                />
              </div>
            )}

            {/* MCQ Practice with Strikethrough */}
            {qType === "MCQ" && (
              <div className="grid grid-cols-1 gap-3">
                {OPTION_KEYS.map((key) => {
                  const isPicked = mcqChoice === key;
                  const isCorrectOpt = current.review.correctOption === key;
                  const isStruck = !checked && currentStruck.includes(key);

                  let stateCls = "wt-option-tile";
                  if (checked) {
                    if (isCorrectOpt) {
                      stateCls =
                        "border-[#0D9488] bg-[#043F41] text-[#F5FAFA] shadow-md";
                    } else if (isPicked && !isCorrectOpt) {
                      stateCls = "border-[#FB7185] bg-[#FFE4E6] text-[#9F1239]";
                    } else {
                      stateCls = "wt-option-tile opacity-55";
                    }
                  } else if (isStruck) {
                    stateCls = "wt-option-tile opacity-45";
                  }

                  return (
                    <div
                      key={key}
                      onContextMenu={(e) => {
                        if (checked) return;
                        e.preventDefault();
                        toggleStrike(q.id, key);
                      }}
                      className={`flex min-h-[54px] items-center gap-2 rounded-2xl border pr-2.5 transition-all ${stateCls}`}
                    >
                      <button
                        type="button"
                        disabled={checked}
                        onClick={() => handlePickMcq(key)}
                        className="flex min-h-[52px] flex-1 items-center gap-3.5 py-3 pl-3.5 text-left"
                      >
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-xl font-bold ${
                            checked && isCorrectOpt
                              ? "bg-[#2DD4BF] text-[#043F41]"
                              : checked && isPicked && !isCorrectOpt
                              ? "bg-[#FB7185] text-white"
                              : "wt-chip-soft"
                          }`}
                        >
                          {key}
                        </span>
                        <span
                          className={`flex-1 break-words text-[15px] font-medium sm:text-base ${
                            isStruck ? "line-through decoration-2" : ""
                          }`}
                        >
                          <MathText text={q.options[key]} />
                        </span>
                        {checked && isCorrectOpt && (
                          <Check className="h-5 w-5 shrink-0 text-[#2DD4BF]" />
                        )}
                      </button>

                      {!checked && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleStrike(q.id, key);
                          }}
                          title="Gạch bỏ đáp án"
                          aria-label={`Gạch bỏ đáp án ${key}`}
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                            isStruck
                              ? "bg-[#043F41] text-[#2DD4BF]"
                              : "wt-card-muted opacity-55 hover:opacity-100"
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

            {/* TRUE_FALSE Practice */}
            {qType === "TRUE_FALSE" && (
              <div className="space-y-3">
                {STATEMENT_KEYS.map((sKey) => {
                  const chosen = tfChoice[sKey];
                  const keyVal = current.review.trueFalseAnswers?.[sKey];
                  const right = checked && chosen === keyVal;

                  return (
                    <div
                      key={sKey}
                      className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
                        checked
                          ? right
                            ? "border-[#2DD4BF]/50 bg-[#0D9488]/12"
                            : "border-[#FB7185]/50 bg-[#FB7185]/12"
                          : "wt-option-tile"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span className="wt-chip-soft flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-display text-base font-bold uppercase">
                          {sKey}
                        </span>
                        <span className="text-[15px] font-medium leading-relaxed">
                          <MathText text={q.statements?.[sKey] || ""} />
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {checked ? (
                          <span className="rounded-full bg-[#043F41] px-3 py-1.5 text-[11px] font-bold text-[#2DD4BF]">
                            ĐÚNG: {keyVal === true ? "ĐÚNG" : "SAI"}
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setTfChoice((p) => ({ ...p, [sKey]: true }))
                              }
                              className={`min-h-[46px] rounded-full px-4 text-xs font-bold uppercase ${
                                chosen === true
                                  ? "bg-[#043F41] text-[#2DD4BF]"
                                  : "wt-chip-soft"
                              }`}
                            >
                              ĐÚNG
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setTfChoice((p) => ({ ...p, [sKey]: false }))
                              }
                              className={`min-h-[46px] rounded-full px-4 text-xs font-bold uppercase ${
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

                {!checked && (
                  <button
                    type="button"
                    disabled={STATEMENT_KEYS.some((k) => typeof tfChoice[k] !== "boolean")}
                    onClick={handleCheckTf}
                    className="mt-2 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#043F41] text-xs font-bold uppercase tracking-[0.18em] text-[#2DD4BF] shadow-md transition-opacity disabled:opacity-40"
                  >
                    KIỂM TRA
                  </button>
                )}
              </div>
            )}

            {/* SHORT_ANSWER Practice */}
            {qType === "SHORT_ANSWER" && (
              <div className="space-y-3">
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <input
                    type="text"
                    disabled={checked}
                    value={shortInput}
                    onChange={(e) => setShortInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCheckShort();
                    }}
                    placeholder="NHẬP ĐÁP ÁN..."
                    className="wt-input-pill min-h-[54px] flex-1 rounded-full px-5 font-display text-xl font-bold focus:ring-2 focus:ring-[#2DD4BF] focus:outline-none"
                  />
                  {!checked && (
                    <button
                      type="button"
                      disabled={!shortInput.trim()}
                      onClick={handleCheckShort}
                      className="min-h-[54px] rounded-full bg-[#043F41] px-6 text-xs font-bold uppercase tracking-[0.18em] text-[#2DD4BF] disabled:opacity-40"
                    >
                      KIỂM TRA
                    </button>
                  )}
                </div>

                {checked && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#043F41] px-4 py-1.5 text-xs font-bold text-[#2DD4BF]">
                      ĐÁP ÁN: {(current.review.shortAnswers ?? []).join(" / ") || "—"}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Explanation + Next Button after Checking */}
            {checked && (
              <div className="mt-5 space-y-4 border-t border-black/10 pt-4">
                {current.review.explanation && (
                  <div className="wt-passage-box rounded-r-xl px-4 py-2.5 text-xs font-medium">
                    <MathText text={current.review.explanation} />
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#2DD4BF] px-6 py-2.5 text-xs font-bold uppercase tracking-[0.18em] text-[#043F41] shadow-lg transition-transform hover:scale-[1.02] active:scale-95"
                  >
                    {idx < items.length - 1 ? "CÂU TIẾP" : "HOÀN TẤT"}
                    <ArrowRight className="h-4 w-4 stroke-[2.5]" />
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
