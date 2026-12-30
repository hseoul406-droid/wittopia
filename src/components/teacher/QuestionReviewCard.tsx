"use client";

import React, { useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  BookOpen,
  Check,
  ImagePlus,
  Loader2,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { examService } from "@/lib/examService";
import { hasCompleteAnswer, OPTION_KEYS, STATEMENT_KEYS } from "@/lib/grading";
import type {
  OptionKey,
  Question,
  QuestionType,
  StatementKey,
} from "@/lib/types";
import { MathText } from "@/components/ui/MathText";

interface QuestionReviewCardProps {
  question: Question;
  index: number;
  highlighted?: boolean;
  canDelete: boolean;
  availableLessons?: string[];
  onChange: (updated: Question) => void;
  onDelete: () => void;
}

const TYPE_LABELS: Record<QuestionType, string> = {
  MCQ: "MCQ",
  TRUE_FALSE: "ĐÚNG SAI",
  SHORT_ANSWER: "TRẢ LỜI NGẮN",
};

export function QuestionReviewCard({
  question,
  index,
  highlighted = false,
  canDelete,
  availableLessons = [],
  onChange,
  onDelete,
}: QuestionReviewCardProps) {
  const [editing, setEditing] = useState(!question.text.trim());
  const [uploadingImg, setUploadingImg] = useState(false);
  const [imgError, setImgError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const missingAnswer = !hasCompleteAnswer(question);
  const missingImage = Boolean(question.needsImage && !question.imageUrl);
  const qType: QuestionType = question.type || "MCQ";

  const handleUploadFile = async (file: File) => {
    setUploadingImg(true);
    setImgError("");
    try {
      const url = await examService.uploadQuestionImage(file);
      onChange({ ...question, imageUrl: url, needsImage: false });
    } catch (err) {
      setImgError(err instanceof Error ? err.message : "LỖI ẢNH");
    } finally {
      setUploadingImg(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void handleUploadFile(file);
          return;
        }
      }
    }
  };

  const handleSwitchType = (nextType: QuestionType) => {
    if (nextType === qType) return;
    if (nextType === "TRUE_FALSE") {
      onChange({
        ...question,
        type: "TRUE_FALSE",
        statements: question.statements ?? {
          a: question.options?.A || "",
          b: question.options?.B || "",
          c: question.options?.C || "",
          d: question.options?.D || "",
        },
        trueFalseAnswers: question.trueFalseAnswers ?? {
          a: null,
          b: null,
          c: null,
          d: null,
        },
      });
    } else if (nextType === "SHORT_ANSWER") {
      onChange({
        ...question,
        type: "SHORT_ANSWER",
        shortAnswers: question.shortAnswers ?? [],
      });
    } else {
      onChange({
        ...question,
        type: "MCQ",
        options: question.options ?? { A: "", B: "", C: "", D: "" },
        correctOption: question.correctOption ?? null,
      });
    }
  };

  const setTfAnswer = (key: StatementKey, value: boolean) => {
    const prev = question.trueFalseAnswers ?? { a: null, b: null, c: null, d: null };
    onChange({
      ...question,
      trueFalseAnswers: { ...prev, [key]: prev[key] === value ? null : value },
    });
  };

  return (
    <motion.div
      layout
      tabIndex={0}
      onPaste={handlePaste}
      animate={highlighted ? { x: [0, -6, 6, -4, 4, 0] } : {}}
      transition={{ duration: 0.35 }}
      className={`group rounded-[22px] border bg-[#F5FAFA] p-4 text-[#043F41] shadow-md outline-none transition-all focus:ring-2 focus:ring-[#2DD4BF] ${
        highlighted
          ? "border-[#E11D48] ring-2 ring-[#E11D48]/35"
          : missingAnswer
          ? "border-[#FB7185]/70"
          : missingImage
          ? "border-[#F59E0B]/70"
          : "border-[#043F41]/12"
      }`}
    >
      {/* Hidden image input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadFile(f);
          e.target.value = "";
        }}
      />

      {/* Card Header Strip */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#043F41] font-display text-sm font-bold text-[#2DD4BF]">
            {String(index + 1).padStart(2, "0")}
          </span>

          <span className="rounded-full bg-[#DCEAE7] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#043F41]">
            {TYPE_LABELS[qType]}
          </span>

          {question.lesson && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              title="Bấm để đổi bài của câu này"
              className="inline-flex max-w-[200px] items-center gap-1 truncate rounded-full bg-[#043F41]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#064C4F] hover:bg-[#043F41] hover:text-[#2DD4BF]"
            >
              <BookOpen className="h-3 w-3 shrink-0" />
              <span className="truncate">{question.lesson}</span>
            </button>
          )}

          {missingAnswer && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFE4E6] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#BE123C]">
              <AlertCircle className="h-3 w-3" />
              THIẾU ĐÁP ÁN
            </span>
          )}

          {missingImage && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#B45309]">
              <ImagePlus className="h-3 w-3" />
              CẦN ẢNH
            </span>
          )}

          {imgError && (
            <span className="rounded-full bg-[#FFE4E6] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#BE123C]">
              {imgError}
            </span>
          )}
        </div>

        {/* Quick Actions */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={uploadingImg}
            onClick={() => fileInputRef.current?.click()}
            title="Chọn ảnh hoặc bấm vào thẻ rồi Ctrl+V"
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] transition-colors ${
              missingImage
                ? "bg-[#F59E0B] text-white hover:bg-[#D97706]"
                : "border border-[#043F41]/18 bg-white text-[#043F41] hover:bg-[#043F41] hover:text-[#2DD4BF]"
            }`}
          >
            {uploadingImg ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <ImagePlus className="h-3 w-3" />
            )}
            THÊM ẢNH
          </button>

          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            title={editing ? "Xong" : "Sửa nhanh"}
            className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
              editing
                ? "bg-[#043F41] text-[#2DD4BF]"
                : "border border-[#043F41]/15 bg-white text-[#043F41] hover:bg-[#043F41] hover:text-white"
            }`}
          >
            {editing ? <Check className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
          </button>

          {canDelete && (
            <button
              type="button"
              onClick={onDelete}
              title="Xóa"
              aria-label="Xóa câu"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FFE4E6] text-[#BE123C] transition-colors hover:bg-[#FB7185] hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Attached Diagram Image Preview */}
      {question.imageUrl && (
        <div className="relative mb-3 inline-block overflow-hidden rounded-2xl border border-[#043F41]/15 bg-white p-1.5 shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={question.imageUrl}
            alt={`Hình câu ${index + 1}`}
            className="max-h-44 rounded-xl object-contain"
          />
          <button
            type="button"
            onClick={() => onChange({ ...question, imageUrl: null })}
            aria-label="Gỡ ảnh"
            className="absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#043F41]/85 text-white hover:bg-[#BE123C]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* EDIT MODE vs KATEX PREVIEW MODE */}
      {editing ? (
        <div className="space-y-3">
          {/* Type Switcher Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(["MCQ", "TRUE_FALSE", "SHORT_ANSWER"] as QuestionType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleSwitchType(t)}
                className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] transition-all ${
                  qType === t
                    ? "bg-[#043F41] text-[#2DD4BF]"
                    : "bg-[#E3EEEC] text-[#043F41]/70 hover:text-[#043F41]"
                }`}
              >
                {TYPE_LABELS[t]}
              </button>
            ))}
          </div>

          {/* Optional Lesson / Topic Assignment */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-full border border-[#043F41]/15 bg-white px-3.5 py-1.5">
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
              <input
                type="text"
                list={`lesson-opts-${question.id}`}
                value={question.lesson ?? ""}
                onChange={(e) =>
                  onChange({ ...question, lesson: e.target.value || null })
                }
                placeholder="Bài / Chủ đề (VD: Bài 1: Liên hợp quốc)"
                maxLength={64}
                className="w-full bg-transparent text-xs font-semibold text-[#043F41] placeholder:font-normal placeholder:text-[#043F41]/40 focus:outline-none"
              />
              {availableLessons.length > 0 && (
                <datalist id={`lesson-opts-${question.id}`}>
                  {availableLessons.map((l) => (
                    <option key={l} value={l} />
                  ))}
                </datalist>
              )}
            </div>
          </div>

          {/* Prompt Editor + Live KaTeX Preview */}
          <textarea
            rows={2}
            value={question.text}
            onChange={(e) => onChange({ ...question, text: e.target.value })}
            placeholder="Nội dung câu hỏi / câu dẫn (hỗ trợ LaTeX $...$)"
            className="w-full rounded-2xl border border-[#043F41]/18 bg-white px-3.5 py-2.5 text-sm font-medium text-[#043F41] placeholder:text-[#043F41]/35 focus:border-[#043F41] focus:outline-none"
          />
          {question.text.includes("$") && (
            <div className="rounded-xl bg-[#E8F3F1] px-3.5 py-2 text-sm text-[#043F41]">
              <MathText text={question.text} />
            </div>
          )}

          {/* Optional Source Passage Editor (for TRUE_FALSE / reading excerpts) */}
          {(qType === "TRUE_FALSE" || Boolean(question.passage)) && (
            <textarea
              rows={3}
              value={question.passage ?? ""}
              onChange={(e) =>
                onChange({ ...question, passage: e.target.value || null })
              }
              placeholder="Đoạn tư liệu trích dẫn + nguồn (tùy chọn)"
              className="w-full rounded-2xl border border-[#043F41]/18 bg-[#E8F3F1]/70 px-3.5 py-2.5 text-xs font-medium italic text-[#043F41] placeholder:not-italic placeholder:text-[#043F41]/40 focus:border-[#043F41] focus:bg-white focus:outline-none"
            />
          )}

          {/* Type-specific editor */}
          {qType === "MCQ" && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {OPTION_KEYS.map((key) => {
                const isCorrect = question.correctOption === key;
                return (
                  <div
                    key={key}
                    className={`flex items-center gap-2 rounded-xl border p-1.5 ${
                      isCorrect
                        ? "border-[#043F41] bg-[#E3F3F0]"
                        : "border-[#043F41]/12 bg-white"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onChange({ ...question, correctOption: key as OptionKey })
                      }
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-display text-sm font-bold ${
                        isCorrect
                          ? "bg-[#043F41] text-[#2DD4BF]"
                          : "bg-[#E3EEEC] text-[#043F41]/70 hover:bg-[#043F41] hover:text-white"
                      }`}
                    >
                      {isCorrect ? <Check className="h-3.5 w-3.5" /> : key}
                    </button>
                    <input
                      type="text"
                      value={question.options?.[key] ?? ""}
                      onChange={(e) =>
                        onChange({
                          ...question,
                          options: {
                            ...(question.options ?? { A: "", B: "", C: "", D: "" }),
                            [key]: e.target.value,
                          },
                        })
                      }
                      placeholder={`Đáp án ${key}`}
                      className="w-full bg-transparent text-xs font-medium text-[#043F41] focus:outline-none"
                    />
                  </div>
                );
              })}
            </div>
          )}

          {qType === "TRUE_FALSE" && (
            <div className="space-y-2">
              {STATEMENT_KEYS.map((sKey) => {
                const val = question.trueFalseAnswers?.[sKey] ?? null;
                return (
                  <div
                    key={sKey}
                    className="flex items-center gap-2 rounded-xl border border-[#043F41]/12 bg-white p-1.5"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#E3EEEC] font-display text-sm font-bold uppercase text-[#043F41]">
                      {sKey}
                    </span>
                    <input
                      type="text"
                      value={question.statements?.[sKey] ?? ""}
                      onChange={(e) =>
                        onChange({
                          ...question,
                          statements: {
                            ...(question.statements ?? { a: "", b: "", c: "", d: "" }),
                            [sKey]: e.target.value,
                          },
                        })
                      }
                      placeholder={`Mệnh đề ${sKey}`}
                      className="flex-1 bg-transparent text-xs font-medium text-[#043F41] focus:outline-none"
                    />
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setTfAnswer(sKey, true)}
                        className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                          val === true
                            ? "bg-[#043F41] text-[#2DD4BF]"
                            : "bg-[#E3EEEC] text-[#043F41]/60 hover:text-[#043F41]"
                        }`}
                      >
                        Đ
                      </button>
                      <button
                        type="button"
                        onClick={() => setTfAnswer(sKey, false)}
                        className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ${
                          val === false
                            ? "bg-[#BE123C] text-white"
                            : "bg-[#E3EEEC] text-[#043F41]/60 hover:text-[#043F41]"
                        }`}
                      >
                        S
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {qType === "SHORT_ANSWER" && (
            <input
              type="text"
              value={(question.shortAnswers ?? []).join(" ; ")}
              onChange={(e) =>
                onChange({
                  ...question,
                  shortAnswers: e.target.value
                    .split(/[;|]/)
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              placeholder="Đáp án chấp nhận (cách nhau bằng dấu ; VD: 2.5 ; 2,5 ; 5/2)"
              className="w-full rounded-full border border-[#043F41]/18 bg-white px-4 py-2 text-xs font-bold text-[#043F41] placeholder:font-medium placeholder:text-[#043F41]/35 focus:border-[#043F41] focus:outline-none"
            />
          )}

          {/* Optional short explanation */}
          <input
            type="text"
            value={question.explanation ?? ""}
            onChange={(e) => onChange({ ...question, explanation: e.target.value })}
            placeholder="Giải thích ngắn (tùy chọn, hỗ trợ LaTeX)"
            className="w-full rounded-full border border-[#043F41]/12 bg-white/80 px-4 py-1.5 text-xs text-[#043F41] placeholder:text-[#043F41]/35 focus:border-[#043F41] focus:outline-none"
          />
        </div>
      ) : (
        /* KATEX PREVIEW MODE (instant 1-click answer toggling + click text to edit) */
        <div className="space-y-3">
          <div
            onClick={() => setEditing(true)}
            className="cursor-text text-sm font-semibold leading-relaxed text-[#043F41]"
          >
            <MathText text={question.text || "Nhấn để nhập câu hỏi..."} />
          </div>

          {/* Dedicated Mint Blockquote Frame for Source Passage & Citation */}
          {question.passage && (
            <blockquote
              onClick={() => setEditing(true)}
              className="cursor-text space-y-1.5 rounded-2xl border-l-4 border-[#043F41] bg-[#E3EEEC]/85 px-4 py-3 text-xs leading-relaxed text-[#043F41]"
            >
              {question.passage.split("\n").map((line, i, arr) => {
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

          {qType === "MCQ" && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {OPTION_KEYS.map((key) => {
                const isCorrect = question.correctOption === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      onChange({ ...question, correctOption: key as OptionKey })
                    }
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-all ${
                      isCorrect
                        ? "border-[#043F41] bg-[#043F41] text-[#F5FAFA] shadow-sm"
                        : "border-[#043F41]/12 bg-white text-[#043F41] hover:border-[#043F41]/45"
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-display text-xs font-bold ${
                        isCorrect
                          ? "bg-[#2DD4BF] text-[#043F41]"
                          : "bg-[#E3EEEC] text-[#043F41]"
                      }`}
                    >
                      {key}
                    </span>
                    <span className="flex-1 break-words">
                      <MathText text={question.options?.[key] || `Đáp án ${key}`} />
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {qType === "TRUE_FALSE" && (
            <div className="space-y-1.5">
              {STATEMENT_KEYS.map((sKey) => {
                const val = question.trueFalseAnswers?.[sKey] ?? null;
                return (
                  <div
                    key={sKey}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#043F41]/10 bg-white px-3 py-2 text-xs"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <span className="font-display text-sm font-bold uppercase text-[#064C4F]">
                        {sKey})
                      </span>
                      <MathText
                        text={question.statements?.[sKey] || `Ý ${sKey}`}
                        className="font-medium text-[#043F41]"
                      />
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setTfAnswer(sKey, true)}
                        className={`rounded-lg px-2.5 py-1 text-[10px] font-bold transition-colors ${
                          val === true
                            ? "bg-[#043F41] text-[#2DD4BF]"
                            : "bg-[#E3EEEC] text-[#043F41]/55 hover:text-[#043F41]"
                        }`}
                      >
                        Đ
                      </button>
                      <button
                        type="button"
                        onClick={() => setTfAnswer(sKey, false)}
                        className={`rounded-lg px-2.5 py-1 text-[10px] font-bold transition-colors ${
                          val === false
                            ? "bg-[#BE123C] text-white"
                            : "bg-[#E3EEEC] text-[#043F41]/55 hover:text-[#043F41]"
                        }`}
                      >
                        S
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {qType === "SHORT_ANSWER" && (
            <div className="flex flex-wrap items-center gap-2">
              {(question.shortAnswers ?? []).map((ans, i) => (
                <span
                  key={`${ans}-${i}`}
                  className="rounded-full bg-[#043F41] px-3 py-1 text-xs font-bold text-[#2DD4BF]"
                >
                  {ans}
                </span>
              ))}
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="rounded-full border border-dashed border-[#043F41]/30 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#043F41]/70 hover:border-[#043F41] hover:text-[#043F41]"
              >
                {(question.shortAnswers ?? []).length > 0 ? "SỬA ĐÁP ÁN" : "+ NHẬP ĐÁP ÁN"}
              </button>
            </div>
          )}

          {question.explanation && (
            <div className="rounded-xl border border-[#043F41]/10 bg-[#E8F3F1] px-3 py-1.5 text-[11px] text-[#064C4F]">
              <MathText text={question.explanation} />
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
