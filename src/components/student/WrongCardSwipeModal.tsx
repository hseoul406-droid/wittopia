"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from "framer-motion";
import confetti from "canvas-confetti";
import {
  Check,
  CheckCircle2,
  Lock,
  NotebookPen,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import type {
  ConfidenceLevel,
  GradedQuestionReview,
  OptionKey,
  PublicQuestion,
  StatementKey,
} from "@/lib/types";
import { OPTION_KEYS, STATEMENT_KEYS } from "@/lib/grading";
import { loadAllMemoryNotes, saveMemoryNote } from "@/lib/personalStore";
import { playCorrectTing, playWrongSoft } from "@/lib/soundEffects";
import { MathText } from "@/components/ui/MathText";
import { useTheme } from "@/components/theme/ThemeProvider";
import { useAudioSettings } from "@/components/theme/AudioSettingsProvider";

export interface SwipeWrongCardItem {
  question: PublicQuestion;
  originalIndex: number;
  review?: GradedQuestionReview;
  confidence?: ConfidenceLevel;
  category: "wrong" | "unanswered" | "partial";
}

interface WrongCardSwipeModalProps {
  open: boolean;
  items: SwipeWrongCardItem[];
  showAnswers: boolean;
  onClose: () => void;
  onNotesUpdated?: (notes: Record<string, string>) => void;
}

function getPriorityRank(item: SwipeWrongCardItem): number {
  if (item.confidence === "sure") return 0; // "Tự tin nhưng lại sai" -> highest priority
  if (item.confidence === "unsure") return 1; // "Phân vân mà sai"
  return 2; // Remaining wrong/unanswered
}

export function sortWrongItemsSmartly<T extends SwipeWrongCardItem>(
  list: T[]
): T[] {
  return [...list].sort((a, b) => {
    const diff = getPriorityRank(a) - getPriorityRank(b);
    if (diff !== 0) return diff;
    return a.originalIndex - b.originalIndex;
  });
}

function getPriorityBadge(item: SwipeWrongCardItem): {
  label: string;
  cls: string;
} {
  if (item.confidence === "sure") {
    return {
      label: "Tưởng chắc chắn",
      cls: "bg-[#E11D48] text-white",
    };
  }
  if (item.confidence === "unsure") {
    return {
      label: "Phân vân mà sai",
      cls: "bg-[#F59E0B] text-white",
    };
  }
  if (item.category === "unanswered") {
    return {
      label: "Bỏ trống",
      cls: "bg-[#F59E0B]/90 text-white",
    };
  }
  return {
    label: "Cần ôn thêm",
    cls: "bg-[#043F41] text-[#2DD4BF]",
  };
}

/**
 * Tinder-style swipeable frosted-glass flashcard review modal:
 * - Smart ordering: "Tưởng chắc chắn" -> "Phân vân mà sai" -> remaining
 * - Drag right ("✓ Đã nhớ") removes card; drag left ("✗ Còn quên") cycles card to end
 * - Tap gently to flip front <-> back ("Bạn đã chọn" vs "Đáp án đúng" + "Bùa nhớ" note)
 */
export function WrongCardSwipeModal({
  open,
  items,
  showAnswers,
  onClose,
  onNotesUpdated,
}: WrongCardSwipeModalProps) {
  const { lite } = useTheme();
  const { sfxEnabled } = useAudioSettings();

  const sortedInitial = useMemo(() => sortWrongItemsSmartly(items), [items]);
  const [deck, setDeck] = useState<SwipeWrongCardItem[]>(sortedInitial);
  const [masteredCount, setMasteredCount] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [exitDir, setExitDir] = useState<"left" | "right" | null>(null);
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});

  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 220], [-14, 14]);
  const rightStampOpacity = useTransform(x, [25, 110], [0, 1]);
  const leftStampOpacity = useTransform(x, [-110, -25], [1, 0]);
  const dragBorderColor = useTransform(
    x,
    [-120, 0, 120],
    [
      "rgba(251, 113, 133, 0.92)",
      "rgba(255, 255, 255, 0.35)",
      "rgba(45, 212, 191, 0.95)",
    ]
  );

  // Reset deck whenever modal opens
  useEffect(() => {
    if (!open) return;
    setDeck(sortedInitial);
    setMasteredCount(0);
    setIsFlipped(false);
    setExitDir(null);
    x.set(0);
    setNotesMap(loadAllMemoryNotes());
  }, [open, sortedInitial, x]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const totalCount = sortedInitial.length;
  const activeCard = deck[0] ?? null;
  const nextCard = deck[1] ?? null;
  const progressPct = totalCount > 0 ? (masteredCount / totalCount) * 100 : 100;

  const commitSwipe = useCallback(
    (direction: "left" | "right") => {
      if (!activeCard) return;
      setExitDir(direction);

      if (direction === "right") {
        const nextMastered = masteredCount + 1;
        setMasteredCount(nextMastered);
        playCorrectTing(Math.min(nextMastered, 10), sfxEnabled);

        setDeck((prev) => prev.slice(1));

        // Celebratory burst when finishing the whole stack
        if (nextMastered >= totalCount) {
          const reducedMotion =
            typeof window !== "undefined" &&
            window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
          if (!lite && !reducedMotion) {
            void confetti({
              particleCount: 55,
              spread: 68,
              origin: { y: 0.62 },
              colors: ["#2DD4BF", "#10B981", "#FDE047", "#FFFFFF"],
              disableForReducedMotion: true,
            });
          }
        }
      } else {
        // Still forgotten -> cycle to bottom of deck
        playWrongSoft(sfxEnabled);
        setDeck((prev) =>
          prev.length <= 1 ? prev : [...prev.slice(1), prev[0]]
        );
      }

      setIsFlipped(false);
      x.set(0);
    },
    [activeCard, lite, masteredCount, sfxEnabled, totalCount, x]
  );

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.x > 95 || info.velocity.x > 520) {
      commitSwipe("right");
    } else if (info.offset.x < -95 || info.velocity.x < -520) {
      commitSwipe("left");
    }
  };

  const handleCardTap = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("input, textarea, button")) return;
    if (Math.abs(x.get()) > 8) return;
    setIsFlipped((f) => !f);
  };

  const handleNoteChange = (questionId: string, value: string) => {
    saveMemoryNote(questionId, value);
    setNotesMap((prev) => {
      const next = { ...prev, [questionId]: value };
      onNotesUpdated?.(next);
      return next;
    });
  };

  const handleRestartDeck = () => {
    setDeck(sortedInitial);
    setMasteredCount(0);
    setIsFlipped(false);
    setExitDir(null);
    x.set(0);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[#021C1E]/82 backdrop-blur-md">
      {/* Top Bar: Progress + Close */}
      <div className="wt-safe-top wt-safe-x mx-auto flex w-full max-w-xl items-center justify-between gap-3 pt-4 pb-2 text-[#EDF4F3]">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2DD4BF]/20 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#5EEAD4] ring-1 ring-[#2DD4BF]/40">
            <ShieldAlert className="h-3.5 w-3.5" />
            Quẹt thẻ câu sai
          </span>
          <span className="font-display text-sm font-bold tracking-[0.08em] text-white/85">
            {masteredCount}/{totalCount} ĐÃ NHỚ
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng quẹt thẻ"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/22"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Slim Completion Bar */}
      <div className="wt-safe-x mx-auto w-full max-w-xl">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#5EEAD4]"
            animate={{ width: `${progressPct}%` }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
          />
        </div>
      </div>

      {/* Center Swipe Stack */}
      <div className="wt-safe-x relative mx-auto flex w-full max-w-xl flex-1 items-center justify-center py-4">
        {!activeCard ? (
          /* All Cards Mastered Celebration */
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            className="wt-card-elevated w-full rounded-[30px] p-8 text-center shadow-2xl"
          >
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#043F41] text-[#2DD4BF] shadow-md">
              <Sparkles className="h-7 w-7" />
            </div>
            <h3 className="wt-card-text font-display text-3xl font-bold uppercase tracking-wide">
              ĐÃ THUỘC HẾT {totalCount} THẺ!
            </h3>
            <p className="wt-card-muted mt-1.5 text-xs font-semibold uppercase tracking-[0.18em]">
              MỌI GHI CHÚ BÙA NHỚ ĐÃ ĐƯỢC LƯU TỰ ĐỘNG
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={handleRestartDeck}
                className="wt-chip-soft inline-flex min-h-[48px] items-center gap-2 rounded-full px-5 text-xs font-bold uppercase tracking-[0.15em]"
              >
                <RotateCcw className="h-4 w-4" />
                Quẹt lại
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#2DD4BF] px-6 text-xs font-bold uppercase tracking-[0.16em] text-[#043F41] shadow-lg"
              >
                Về kết quả
              </button>
            </div>
          </motion.div>
        ) : (
          <div className="relative flex h-[min(64dvh,510px)] w-full items-center justify-center">
            {/* Ghost Next Card Underneath for Stack Depth */}
            {nextCard && (
              <div
                aria-hidden="true"
                className="wt-card-elevated pointer-events-none absolute inset-x-3 top-3 bottom-0 rounded-[28px] opacity-45 scale-[0.95] transition-transform"
              />
            )}

            <AnimatePresence mode="popLayout" custom={exitDir}>
              <motion.div
                key={`${activeCard.question.id}-${deck.length}`}
                style={{
                  x,
                  rotate,
                  borderColor: dragBorderColor,
                }}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.85}
                onDragEnd={handleDragEnd}
                onClick={handleCardTap}
                initial={{ opacity: 0, scale: 0.94, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  x: exitDir === "right" ? 360 : -360,
                  rotate: exitDir === "right" ? 18 : -18,
                  transition: { duration: 0.24 },
                }}
                transition={{ type: "spring", stiffness: 360, damping: 28 }}
                className="wt-card-elevated relative flex h-full w-full cursor-grab flex-col overflow-hidden rounded-[28px] border-2 p-5 shadow-[0_24px_56px_rgba(2,24,26,0.45)] active:cursor-grabbing sm:p-7"
              >
                {/* Drag Direction Stamps */}
                <motion.div
                  style={{ opacity: rightStampOpacity }}
                  className="pointer-events-none absolute top-5 left-5 z-20 rounded-xl border-2 border-[#0D9488] bg-[#043F41]/92 px-3 py-1 font-display text-sm font-bold uppercase tracking-[0.16em] text-[#2DD4BF]"
                >
                  ✓ ĐÃ NHỚ
                </motion.div>
                <motion.div
                  style={{ opacity: leftStampOpacity }}
                  className="pointer-events-none absolute top-5 right-5 z-20 rounded-xl border-2 border-[#FB7185] bg-[#9F1239]/92 px-3 py-1 font-display text-sm font-bold uppercase tracking-[0.16em] text-[#FFE4E6]"
                >
                  ✗ CÒN QUÊN
                </motion.div>

                {/* Card Top Meta */}
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="wt-card-text font-display text-xl font-bold">
                      CÂU {String(activeCard.originalIndex + 1).padStart(2, "0")}
                    </span>
                    <span
                      className={`rounded-full px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] ${
                        getPriorityBadge(activeCard).cls
                      }`}
                    >
                      {getPriorityBadge(activeCard).label}
                    </span>
                  </div>

                  <span className="wt-chip-soft rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em]">
                    {isFlipped ? "MẶT SAU" : "MẶT TRƯỚC"}
                  </span>
                </div>

                {/* Card Body (Scrollable inside if long question) */}
                <div className="flex-1 overflow-y-auto pr-1">
                  {!isFlipped ? (
                    /* FRONT FACE: Question + Passage + Hint to Flip */
                    <div className="flex h-full flex-col justify-between gap-4">
                      <div className="space-y-3.5">
                        <p className="wt-card-text text-base font-semibold leading-relaxed sm:text-lg">
                          <MathText text={activeCard.question.text} />
                        </p>

                        {activeCard.question.passage && (
                          <blockquote className="wt-passage-box space-y-1 rounded-r-2xl px-3.5 py-2.5 text-sm leading-relaxed">
                            {activeCard.question.passage
                              .split("\n")
                              .map((line, i) => (
                                <p key={i} className="italic">
                                  <MathText text={line} />
                                </p>
                              ))}
                          </blockquote>
                        )}

                        {activeCard.question.imageUrl && (
                          <div className="flex justify-center">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={activeCard.question.imageUrl}
                              alt="Hình minh họa"
                              className="max-h-40 rounded-xl bg-white p-1.5 object-contain"
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-center gap-1.5 pt-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#0D9488]">
                        <RotateCw className="h-3.5 w-3.5" />
                        Chạm nhẹ để lật xem đáp án
                      </div>
                    </div>
                  ) : (
                    /* BACK FACE: Chosen vs Correct + Explanation + "Bùa nhớ" Note */
                    <BackFaceContent
                      item={activeCard}
                      showAnswers={showAnswers}
                      noteValue={notesMap[activeCard.question.id] ?? ""}
                      onChangeNote={(val) =>
                        handleNoteChange(activeCard.question.id, val)
                      }
                    />
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Bottom Minimalist Action Controls (One-handed / Desktop Mouse) */}
      {activeCard && (
        <div className="wt-safe-bottom wt-safe-x mx-auto flex w-full max-w-xl items-center justify-center gap-4 pb-5 pt-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => commitSwipe("left")}
            className="inline-flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-full border border-[#FB7185]/55 bg-[#9F1239]/80 px-4 text-xs font-bold uppercase tracking-[0.15em] text-[#FFE4E6] shadow-lg backdrop-blur-md"
          >
            <X className="h-4 w-4 stroke-[2.6]" />
            Còn quên
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => setIsFlipped((f) => !f)}
            aria-label="Lật thẻ"
            title="Lật thẻ"
            className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/14 text-white shadow-lg backdrop-blur-md hover:bg-white/22"
          >
            <RotateCw className="h-5 w-5" />
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => commitSwipe("right")}
            className="inline-flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-full bg-[#2DD4BF] px-4 text-xs font-bold uppercase tracking-[0.15em] text-[#043F41] shadow-lg"
          >
            <Check className="h-4 w-4 stroke-[2.6]" />
            Đã nhớ
          </motion.button>
        </div>
      )}
    </div>
  );
}

function BackFaceContent({
  item,
  showAnswers,
  noteValue,
  onChangeNote,
}: {
  item: SwipeWrongCardItem;
  showAnswers: boolean;
  noteValue: string;
  onChangeNote: (val: string) => void;
}) {
  const { question: q, review: rev } = item;
  const qType = q.type || "MCQ";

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
    <div className="space-y-3.5">
      {qType === "MCQ" && (
        <div className="space-y-2.5">
          {/* Bạn đã chọn */}
          <div className="rounded-2xl border border-[#FB7185]/45 bg-[#FB7185]/12 p-3">
            <span className="mb-1 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#E11D48]">
              <XCircle className="h-3.5 w-3.5" />
              Bạn đã chọn
            </span>
            {pickedMcq ? (
              <p className="wt-card-text text-sm font-medium">
                <strong className="mr-1.5 font-display">{pickedMcq}.</strong>
                <MathText text={q.options[pickedMcq]} />
              </p>
            ) : (
              <p className="wt-card-muted text-xs font-bold uppercase">
                Bỏ trống
              </p>
            )}
          </div>

          {/* Đáp án đúng */}
          <div className="rounded-2xl border border-[#0D9488]/45 bg-[#0D9488]/12 p-3">
            <span className="mb-1 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#0D9488]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Đáp án đúng
            </span>
            {showAnswers && correctMcq ? (
              <p className="wt-card-text text-sm font-semibold">
                <strong className="mr-1.5 font-display">{correctMcq}.</strong>
                <MathText text={q.options[correctMcq]} />
              </p>
            ) : (
              <p className="wt-card-muted inline-flex items-center gap-1.5 text-xs font-bold uppercase">
                <Lock className="h-3.5 w-3.5" />
                Đang ẩn đáp án từ Admin
              </p>
            )}
          </div>
        </div>
      )}

      {qType === "TRUE_FALSE" && (
        <div className="space-y-1.5">
          {STATEMENT_KEYS.map((sKey) => {
            const stuObj =
              rev?.studentAnswer && typeof rev.studentAnswer === "object"
                ? (rev.studentAnswer as Partial<Record<StatementKey, boolean>>)
                : {};
            const picked = stuObj[sKey];
            const keyVal = rev?.trueFalseAnswers?.[sKey];
            return (
              <div
                key={sKey}
                className="wt-option-tile flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
              >
                <span className="wt-card-text line-clamp-2 flex-1">
                  <strong className="uppercase">{sKey})</strong>{" "}
                  <MathText text={q.statements?.[sKey] || ""} />
                </span>
                <div className="flex shrink-0 items-center gap-1 text-[10px] font-bold">
                  <span className="wt-chip-soft rounded-full px-2 py-0.5">
                    Chọn: {picked === true ? "Đ" : picked === false ? "S" : "—"}
                  </span>
                  {showAnswers && (
                    <span className="rounded-full bg-[#043F41] px-2 py-0.5 text-[#2DD4BF]">
                      Đúng: {keyVal === true ? "Đ" : keyVal === false ? "S" : "—"}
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
          <div className="rounded-2xl border border-[#FB7185]/45 bg-[#FB7185]/12 p-3">
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#E11D48]">
              Bạn đã chọn
            </span>
            <p className="wt-card-text mt-1 font-display text-lg font-bold">
              {typeof rev?.studentAnswer === "string" && rev.studentAnswer.trim()
                ? rev.studentAnswer
                : "Bỏ trống"}
            </p>
          </div>
          <div className="rounded-2xl border border-[#0D9488]/45 bg-[#0D9488]/12 p-3">
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#0D9488]">
              Đáp án đúng
            </span>
            <p className="wt-card-text mt-1 font-display text-lg font-bold">
              {showAnswers
                ? (rev?.shortAnswers ?? []).join(" / ") || "—"
                : "Đang ẩn"}
            </p>
          </div>
        </div>
      )}

      {/* Optional Explanation */}
      {showAnswers && rev?.explanation && (
        <div className="wt-passage-box rounded-r-xl px-3.5 py-2.5 text-xs leading-relaxed">
          <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-[0.18em] text-[#0D9488]">
            Lời giải
          </span>
          <MathText text={rev.explanation} className="wt-card-text" />
        </div>
      )}

      {/* Personal Memory Note ("Bùa nhớ") — persisted per question ID in localStorage */}
      <div
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="space-y-1.5 pt-1"
      >
        <label className="wt-card-muted inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em]">
          <NotebookPen className="h-3.5 w-3.5 text-[#0D9488]" />
          Bùa nhớ (tự lưu)
        </label>
        <input
          type="text"
          value={noteValue}
          onChange={(e) => onChangeNote(e.target.value)}
          placeholder="Ghi mẹo nhớ nhanh câu này..."
          maxLength={160}
          className="wt-input-pill min-h-[44px] w-full rounded-2xl px-3.5 text-sm font-medium focus:ring-2 focus:ring-[#2DD4BF]/50 focus:outline-none"
        />
      </div>
    </div>
  );
}
