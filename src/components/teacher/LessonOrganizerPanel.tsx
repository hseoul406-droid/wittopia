"use client";

import React, { useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  GitMerge,
  Layers,
  Loader2,
  Pencil,
  Sparkles,
  Split,
  X,
} from "lucide-react";
import type { Question } from "@/lib/types";
import {
  groupQuestionsByLesson,
  mergeLessonsInQuestions,
  renameLessonInQuestions,
  UNASSIGNED_LESSON_LABEL,
} from "@/lib/lessonUtils";
import { calculateProportionalMinutes } from "@/lib/personalStore";

export type LessonSaveMode = "single" | "split";

interface LessonOrganizerPanelProps {
  questions: Question[];
  durationMinutes: number;
  selectedLessonFilter: string | null;
  saveMode: LessonSaveMode;
  classifying: boolean;
  classifyEngineBadge?: string;
  onSelectLessonFilter: (lesson: string | null) => void;
  onChangeSaveMode: (mode: LessonSaveMode) => void;
  onRunAiClassify: () => Promise<void>;
  onUpdateQuestions: (next: Question[]) => void;
}

/**
 * Admin Lesson Organizer Panel inside ExamCreatorModal:
 * - "Phân tích chia bài (AI)" button works on both freshly parsed AND existing long (173+ Q) exams
 * - Shows discovered lessons with question counts; supports click-to-filter, inline rename, and merge
 * - Presents 2 explicit save modes when >= 2 lessons exist:
 *   1) Keep 1 exam (with lesson tags for student scope selection)
 *   2) Split into N separate child exams with auto-proportional duration
 */
export function LessonOrganizerPanel({
  questions,
  durationMinutes,
  selectedLessonFilter,
  saveMode,
  classifying,
  classifyEngineBadge,
  onSelectLessonFilter,
  onChangeSaveMode,
  onRunAiClassify,
  onUpdateQuestions,
}: LessonOrganizerPanelProps) {
  const [renamingLesson, setRenamingLesson] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [mergingLesson, setMergingLesson] = useState<string | null>(null);

  const hasAnyLesson = useMemo(
    () => questions.some((q) => Boolean(q.lesson?.trim())),
    [questions]
  );

  const lessonGroups = useMemo(
    () => (hasAnyLesson ? groupQuestionsByLesson(questions, true) : []),
    [questions, hasAnyLesson]
  );

  const canSplit = lessonGroups.length >= 2;

  const commitRename = () => {
    if (!renamingLesson) return;
    const clean = renameDraft.trim();
    if (clean && clean !== renamingLesson) {
      onUpdateQuestions(renameLessonInQuestions(questions, renamingLesson, clean));
      if (selectedLessonFilter === renamingLesson) {
        onSelectLessonFilter(clean);
      }
    }
    setRenamingLesson(null);
    setRenameDraft("");
  };

  const handleMerge = (source: string, target: string) => {
    onUpdateQuestions(mergeLessonsInQuestions(questions, source, target));
    if (selectedLessonFilter === source) {
      onSelectLessonFilter(target);
    }
    setMergingLesson(null);
  };

  if (questions.length < 2) return null;

  return (
    <div className="space-y-3 rounded-[22px] border border-white/18 bg-[#033234]/95 p-4 text-[#EDF4F3]">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#5EEAD4]">
            <BookOpen className="h-3.5 w-3.5" />
            Chia bài / Chủ đề
          </span>
          {lessonGroups.length > 0 && (
            <span className="rounded-full bg-[#2DD4BF]/18 px-2.5 py-0.5 font-display text-xs font-bold text-[#2DD4BF]">
              {lessonGroups.length} BÀI
            </span>
          )}
          {classifyEngineBadge && (
            <span className="rounded-full border border-white/20 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#B8E3DD]">
              {classifyEngineBadge}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={classifying}
          onClick={() => void onRunAiClassify()}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#2DD4BF] px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#043F41] shadow-md transition-all hover:bg-[#5EEAD4] active:scale-95 disabled:opacity-60"
        >
          {classifying ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Đang chia {questions.length} câu...
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              Phân tích chia bài (AI)
            </>
          )}
        </button>
      </div>

      {/* Preview Pills of Discovered Lessons + Rename / Merge */}
      {lessonGroups.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectLessonFilter(null)}
              className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition-all ${
                selectedLessonFilter === null
                  ? "bg-[#F5FAFA] text-[#043F41] shadow-xs"
                  : "border border-white/20 bg-white/8 text-[#D7ECE9] hover:bg-white/15"
              }`}
            >
              Tất cả ({questions.length})
            </button>

            {lessonGroups.map((group) => {
              const isSelected = selectedLessonFilter === group.name;
              const isRenaming = renamingLesson === group.name;
              const isMerging = mergingLesson === group.name;
              const estMin = calculateProportionalMinutes(
                group.count,
                questions.length,
                durationMinutes
              );

              if (isRenaming) {
                return (
                  <div
                    key={group.name}
                    className="inline-flex items-center gap-1 rounded-full border border-[#2DD4BF] bg-[#064C4F] px-2.5 py-1"
                  >
                    <input
                      type="text"
                      value={renameDraft}
                      autoFocus
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitRename();
                        if (e.key === "Escape") setRenamingLesson(null);
                      }}
                      maxLength={64}
                      className="w-44 bg-transparent text-xs font-semibold text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={commitRename}
                      aria-label="Lưu tên bài"
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2DD4BF] text-[#043F41]"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingLesson(null)}
                      aria-label="Hủy đổi tên"
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-white/80"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              }

              return (
                <div
                  key={group.name}
                  className={`inline-flex items-center gap-1 rounded-full border pl-3 pr-1.5 py-1 text-xs transition-all ${
                    isSelected
                      ? "border-[#2DD4BF] bg-[#2DD4BF] text-[#043F41] shadow-sm"
                      : group.name === UNASSIGNED_LESSON_LABEL
                      ? "border-[#F59E0B]/50 bg-[#F59E0B]/15 text-[#FDE68A]"
                      : "border-white/20 bg-[#064C4F]/90 text-[#EDF4F3]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onSelectLessonFilter(isSelected ? null : group.name)
                    }
                    className="flex items-center gap-1.5 text-left font-semibold"
                  >
                    <span className="max-w-[180px] truncate">{group.name}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 font-display text-[11px] font-bold ${
                        isSelected
                          ? "bg-[#043F41]/15 text-[#043F41]"
                          : "bg-white/12 text-[#5EEAD4]"
                      }`}
                    >
                      {group.count} câu · ~{estMin}p
                    </span>
                  </button>

                  {/* Rename Button */}
                  <button
                    type="button"
                    title="Đổi tên bài"
                    onClick={() => {
                      setMergingLesson(null);
                      setRenamingLesson(group.name);
                      setRenameDraft(
                        group.name === UNASSIGNED_LESSON_LABEL ? "" : group.name
                      );
                    }}
                    className={`flex h-6 w-6 items-center justify-center rounded-full transition-colors ${
                      isSelected
                        ? "hover:bg-[#043F41]/15"
                        : "text-white/70 hover:bg-white/15 hover:text-white"
                    }`}
                  >
                    <Pencil className="h-3 w-3" />
                  </button>

                  {/* Merge into another lesson */}
                  {lessonGroups.length >= 2 && (
                    <div className="relative">
                      <button
                        type="button"
                        title="Gộp vào bài khác"
                        onClick={() =>
                          setMergingLesson(isMerging ? null : group.name)
                        }
                        className={`flex h-6 w-6 items-center justify-center rounded-full transition-colors ${
                          isSelected
                            ? "hover:bg-[#043F41]/15"
                            : "text-white/70 hover:bg-white/15 hover:text-white"
                        }`}
                      >
                        <GitMerge className="h-3 w-3" />
                      </button>

                      {isMerging && (
                        <div className="absolute top-full right-0 z-30 mt-1.5 w-56 rounded-2xl border border-white/25 bg-[#043F41] p-2 shadow-2xl">
                          <div className="mb-1 flex items-center justify-between px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#9ED1CC]">
                            <span>Gộp vào bài:</span>
                            <button
                              type="button"
                              onClick={() => setMergingLesson(null)}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                          <div className="max-h-40 space-y-1 overflow-y-auto">
                            {lessonGroups
                              .filter((other) => other.name !== group.name)
                              .map((other) => (
                                <button
                                  key={other.name}
                                  type="button"
                                  onClick={() => handleMerge(group.name, other.name)}
                                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-[11px] font-semibold text-[#F5FAFA] hover:bg-[#2DD4BF] hover:text-[#043F41]"
                                >
                                  <span className="truncate">{other.name}</span>
                                  <span className="ml-2 shrink-0 opacity-75">
                                    ({other.count})
                                  </span>
                                </button>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 2 Clear Save Mode Options (when >= 2 lessons exist) */}
          {canSplit && (
            <div className="grid grid-cols-1 gap-2 border-t border-white/12 pt-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onChangeSaveMode("single")}
                className={`flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-all ${
                  saveMode === "single"
                    ? "border-[#2DD4BF] bg-[#2DD4BF]/18 text-[#F5FAFA]"
                    : "border-white/15 bg-white/5 text-[#CBE3E0] hover:bg-white/10"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                    saveMode === "single"
                      ? "bg-[#2DD4BF] text-[#043F41]"
                      : "bg-white/10 text-[#5EEAD4]"
                  }`}
                >
                  <Layers className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold">Giữ chung 1 đề (kèm chia bài)</p>
                  <p className="mt-0.5 text-[10px] opacity-75">
                    Giữ 1 mã phòng; học sinh tự chọn từng bài hoặc làm cả đề.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onChangeSaveMode("split")}
                className={`flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-all ${
                  saveMode === "split"
                    ? "border-[#2DD4BF] bg-[#2DD4BF]/18 text-[#F5FAFA]"
                    : "border-white/15 bg-white/5 text-[#CBE3E0] hover:bg-white/10"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                    saveMode === "split"
                      ? "bg-[#2DD4BF] text-[#043F41]"
                      : "bg-white/10 text-[#5EEAD4]"
                  }`}
                >
                  <Split className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold">
                    Tách thành {lessonGroups.length} đề riêng theo bài
                  </p>
                  <p className="mt-0.5 text-[10px] opacity-75">
                    Tự tạo {lessonGroups.length} mã phòng riêng & tính thời gian theo tỉ lệ số câu.
                  </p>
                </div>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
