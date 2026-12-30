"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CalendarClock,
  Check,
  ClipboardPaste,
  Clock,
  Dices,
  Eye,
  FileText,
  ImagePlus,
  Loader2,
  Plus,
  Repeat,
  Rocket,
  Shuffle,
  Sparkles,
  Trash2,
  Trophy,
  UploadCloud,
  X,
} from "lucide-react";
import type { Exam, NebulaTheme, Question, QuestionType } from "@/lib/types";
import { examService, generateRoomCode } from "@/lib/examService";
import { hasCompleteAnswer } from "@/lib/grading";
import { QUICK_PASTE_SAMPLE } from "@/lib/examParser";
import {
  buildSplitExamsByLesson,
  groupQuestionsByLesson,
  UNASSIGNED_LESSON_LABEL,
} from "@/lib/lessonUtils";
import { QuestionReviewCard } from "./QuestionReviewCard";
import {
  LessonOrganizerPanel,
  type LessonSaveMode,
} from "./LessonOrganizerPanel";

interface ExamCreatorModalProps {
  open: boolean;
  editingExam?: Exam | null;
  existingExamCodes?: string[];
  autoClassifyOnOpen?: boolean;
  onClose: () => void;
  onSave: (exam: Exam) => Promise<void>;
  onSaveMany?: (exams: Exam[]) => Promise<void>;
  onDelete?: (examId: string) => Promise<void>;
}

const SUBJECTS = [
  "TOÁN",
  "VẬT LÝ",
  "HÓA",
  "SINH",
  "ANH",
  "SỬ",
  "ĐỊA",
  "VĂN",
  "KHÁC",
];
const ATTEMPT_OPTIONS = [
  { value: 1, label: "1 LẦN" },
  { value: 2, label: "2 LẦN" },
  { value: 0, label: "∞" },
];
const THEMES: { id: NebulaTheme; cls: string }[] = [
  { id: "abyss", cls: "nebula-abyss" },
  { id: "storm", cls: "nebula-storm" },
  { id: "aurora", cls: "nebula-aurora" },
  { id: "cosmos", cls: "nebula-cosmos" },
];

type FilterTab = "all" | "missing_answer" | "needs_image";

function createBlankQuestion(type: QuestionType = "MCQ"): Question {
  const id = `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  if (type === "TRUE_FALSE") {
    return {
      id,
      type: "TRUE_FALSE",
      text: "",
      options: { A: "", B: "", C: "", D: "" },
      statements: { a: "", b: "", c: "", d: "" },
      trueFalseAnswers: { a: null, b: null, c: null, d: null },
    };
  }
  if (type === "SHORT_ANSWER") {
    return {
      id,
      type: "SHORT_ANSWER",
      text: "",
      options: { A: "", B: "", C: "", D: "" },
      shortAnswers: [],
    };
  }
  return {
    id,
    type: "MCQ",
    text: "",
    options: { A: "", B: "", C: "", D: "" },
    correctOption: null,
  };
}

function toLocalDatetimeInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function ExamCreatorModal({
  open,
  editingExam,
  existingExamCodes = [],
  autoClassifyOnOpen = false,
  onClose,
  onSave,
  onSaveMany,
  onDelete,
}: ExamCreatorModalProps) {
  const [title, setTitle] = useState(editingExam?.title ?? "");
  const [subject, setSubject] = useState(editingExam?.subject ?? "TOÁN");
  const [code, setCode] = useState(editingExam?.code ?? generateRoomCode("QZ"));
  const [theme, setTheme] = useState<NebulaTheme>(editingExam?.theme ?? "abyss");
  const [durationMinutes, setDurationMinutes] = useState(
    editingExam?.settings.durationMinutes ?? 15
  );
  const [shuffleQuestions, setShuffleQuestions] = useState(
    editingExam?.settings.shuffleQuestions ?? false
  );
  const [shuffleOptions, setShuffleOptions] = useState(
    editingExam?.settings.shuffleOptions ?? false
  );
  const [showAnswersAfterSubmit, setShowAnswersAfterSubmit] = useState(
    editingExam?.settings.showAnswersAfterSubmit ?? true
  );
  const [publicLeaderboard, setPublicLeaderboard] = useState(
    editingExam?.settings.publicLeaderboard ?? false
  );
  const [maxAttempts, setMaxAttempts] = useState(
    editingExam?.settings.maxAttempts ?? 1
  );
  const [openAt, setOpenAt] = useState(
    toLocalDatetimeInput(editingExam?.settings.openAt)
  );
  const [closeAt, setCloseAt] = useState(
    toLocalDatetimeInput(editingExam?.settings.closeAt)
  );
  const [showSchedule, setShowSchedule] = useState(
    Boolean(editingExam?.settings.openAt || editingExam?.settings.closeAt)
  );

  const [questions, setQuestions] = useState<Question[]>(
    editingExam?.questions?.length ? editingExam.questions : []
  );

  // AI Import state
  const [importMode, setImportMode] = useState<"file" | "text">("file");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState("");
  const [aiSolve, setAiSolve] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parseProgress, setParseProgress] = useState(0);
  const [engineBadge, setEngineBadge] = useState("");
  const [importExpanded, setImportExpanded] = useState(!editingExam);

  // Review filter & highlight state
  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [selectedLessonFilter, setSelectedLessonFilter] = useState<string | null>(
    null
  );
  const [lessonSaveMode, setLessonSaveMode] = useState<LessonSaveMode>("single");
  const [classifyingLessons, setClassifyingLessons] = useState(false);
  const [classifyBadge, setClassifyBadge] = useState("");
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [errorBadge, setErrorBadge] = useState("");
  const [saving, setSaving] = useState(false);
  const [savingLabel, setSavingLabel] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const autoClassifiedRef = useRef(false);

  // Smooth animated progress while AI parses long 40-50 question exams
  useEffect(() => {
    if (!parsing) {
      setParseProgress(0);
      return;
    }
    setParseProgress(14);
    const t1 = window.setTimeout(() => setParseProgress(42), 500);
    const t2 = window.setTimeout(() => setParseProgress(68), 1600);
    const t3 = window.setTimeout(() => setParseProgress(86), 3400);
    const t4 = window.setTimeout(() => setParseProgress(94), 6200);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [parsing]);

  const missingAnswerIds = useMemo(
    () => questions.filter((q) => !hasCompleteAnswer(q)).map((q) => q.id),
    [questions]
  );

  const needsImageIds = useMemo(
    () => questions.filter((q) => q.needsImage && !q.imageUrl).map((q) => q.id),
    [questions]
  );

  const lessonGroups = useMemo(() => {
    const hasAny = questions.some((q) => Boolean(q.lesson?.trim()));
    return hasAny ? groupQuestionsByLesson(questions, true) : [];
  }, [questions]);

  const availableLessons = useMemo(
    () =>
      lessonGroups
        .map((g) => g.name)
        .filter((name) => name !== UNASSIGNED_LESSON_LABEL),
    [lessonGroups]
  );

  const visibleQuestions = useMemo(() => {
    return questions
      .map((q, origIdx) => ({ q, origIdx }))
      .filter(({ q }) => {
        if (filterTab === "missing_answer" && hasCompleteAnswer(q)) return false;
        if (filterTab === "needs_image" && !(q.needsImage && !q.imageUrl)) {
          return false;
        }
        if (selectedLessonFilter !== null) {
          const curLesson = q.lesson?.trim() || UNASSIGNED_LESSON_LABEL;
          if (curLesson !== selectedLessonFilter) return false;
        }
        return true;
      });
  }, [questions, filterTab, selectedLessonFilter]);

  const handleClassifyLessons = async () => {
    const valid = questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => q.text.trim().length > 0);
    if (valid.length < 2) {
      setErrorBadge("CẦN ÍT NHẤT 2 CÂU");
      return;
    }

    setClassifyingLessons(true);
    setErrorBadge("");
    setClassifyBadge("");

    try {
      const res = await examService.classifyExamLessons({
        examTitle: title.trim() || editingExam?.title || "",
        subject,
        questions: valid.map(({ q, idx }) => ({
          index: idx,
          text: q.text,
          passage: q.passage,
          currentLesson: q.lesson,
        })),
      });

      const lessonByIdx = new Map<number, string>();
      for (const a of res.assignments) {
        lessonByIdx.set(a.index, a.lesson);
      }

      setQuestions((prev) =>
        prev.map((q, idx) => {
          const assigned = lessonByIdx.get(idx);
          return assigned ? { ...q, lesson: assigned } : q;
        })
      );
      setClassifyBadge(res.engine === "gemini" ? "GEMINI AI" : "CHIA TỰ ĐỘNG");
      setSelectedLessonFilter(null);
    } catch (err) {
      setErrorBadge(err instanceof Error ? err.message : "LỖI CHIA BÀI");
    } finally {
      setClassifyingLessons(false);
    }
  };

  // Trigger AI classification automatically when opened via Dashboard "CHIA BÀI AI" shortcut
  useEffect(() => {
    if (
      open &&
      autoClassifyOnOpen &&
      !autoClassifiedRef.current &&
      questions.length >= 2
    ) {
      autoClassifiedRef.current = true;
      void handleClassifyLessons();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, autoClassifyOnOpen]);

  const handleFilePick = (file: File | null) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setErrorBadge("FILE QUÁ 10MB");
      return;
    }
    setErrorBadge("");
    setSelectedFile(file);
  };

  const handleAnalyze = async () => {
    if (importMode === "file" && !selectedFile) {
      setErrorBadge("CHỌN FILE");
      return;
    }
    if (importMode === "text" && !rawText.trim()) {
      setErrorBadge("DÁN NỘI DUNG");
      return;
    }

    setParsing(true);
    setErrorBadge("");
    setEngineBadge("");

    try {
      const result = await examService.parseExamWithAI({
        file: importMode === "file" ? selectedFile : null,
        rawText: importMode === "text" ? rawText : undefined,
        aiSolve,
      });

      setParseProgress(100);
      setQuestions((prev) =>
        prev.length > 0 && prev.some((q) => q.text.trim())
          ? [...prev, ...result.questions]
          : result.questions
      );
      if (!title.trim() && result.suggestedTitle) {
        setTitle(result.suggestedTitle);
      }
      if (result.suggestedSubject && SUBJECTS.includes(result.suggestedSubject)) {
        setSubject(result.suggestedSubject);
      }
      setEngineBadge(result.engine === "gemini" ? "GEMINI AI" : "BÓC TÁCH NHANH");
      setSelectedFile(null);
      setRawText("");
      setImportExpanded(false);
      setFilterTab("all");
    } catch (err) {
      setErrorBadge(err instanceof Error ? err.message : "LỖI PHÂN TÍCH");
    } finally {
      window.setTimeout(() => setParsing(false), 180);
    }
  };

  const jumpToQuestion = (id: string) => {
    setFilterTab("all");
    setSelectedLessonFilter(null);
    setHighlightedId(id);
    window.setTimeout(() => {
      cardRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
    window.setTimeout(() => setHighlightedId(null), 1800);
  };

  const handlePublish = async () => {
    const cleanTitle = title.trim();
    const cleanCode = code.trim().toUpperCase();
    const validQuestions = questions.filter((q) => q.text.trim().length > 0);

    if (!cleanTitle) {
      setErrorBadge("NHẬP TÊN ĐỀ");
      return;
    }
    if (!cleanCode) {
      setErrorBadge("NHẬP MÃ PHÒNG");
      return;
    }
    if (validQuestions.length === 0) {
      setErrorBadge("CẦN ÍT NHẤT 1 CÂU");
      return;
    }

    // Block publish if ANY question lacks an authoritative answer & auto-scroll to it
    const firstIncomplete = validQuestions.find((q) => !hasCompleteAnswer(q));
    if (firstIncomplete) {
      setErrorBadge(`THIẾU ${missingAnswerIds.length} ĐÁP ÁN`);
      jumpToQuestion(firstIncomplete.id);
      return;
    }

    setSaving(true);
    setErrorBadge("");

    const payload: Exam = {
      id: editingExam?.id ?? `exam-${Date.now()}`,
      code: cleanCode,
      title: cleanTitle.toUpperCase(),
      subject,
      theme,
      isLive: editingExam?.isLive ?? true,
      createdAt: editingExam?.createdAt ?? new Date().toISOString(),
      questionCount: validQuestions.length,
      settings: {
        durationMinutes,
        shuffleQuestions,
        shuffleOptions,
        showAnswersAfterSubmit,
        publicLeaderboard,
        maxAttempts,
        openAt: openAt ? new Date(openAt).toISOString() : null,
        closeAt: closeAt ? new Date(closeAt).toISOString() : null,
      },
      questions: validQuestions,
    };

    try {
      const canSplitNow =
        lessonSaveMode === "split" &&
        lessonGroups.length >= 2 &&
        Boolean(onSaveMany);

      if (canSplitNow && onSaveMany) {
        const splitExams = buildSplitExamsByLesson(payload, existingExamCodes);
        setSavingLabel(`ĐANG TÁCH ${splitExams.length} ĐỀ...`);
        await onSaveMany(splitExams);
      } else {
        setSavingLabel("ĐANG LƯU...");
        await onSave(payload);
      }
      onClose();
    } catch (err) {
      setErrorBadge(err instanceof Error ? err.message : "LỖI XUẤT BẢN");
    } finally {
      setSaving(false);
      setSavingLabel("");
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#021C1E]/70 p-2 backdrop-blur-sm sm:p-5"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()}
            className="wt-surface-frame flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-[30px] shadow-2xl"
          >
            {/* TOP STUDIO HEADER */}
            <div className="flex items-center justify-between border-b border-white/15 px-5 py-3.5 text-[#EDF4F3] sm:px-6">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-full bg-[#2DD4BF] px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.22em] text-[#043F41]">
                  {editingExam ? "SỬA ĐỀ" : "TẠO ĐỀ AI"}
                </span>
                <span className="font-display text-lg font-bold tracking-[0.14em] text-[#F5FAFA]">
                  {code || "WITTOPIA"}
                </span>
                {engineBadge && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#2DD4BF]/40 bg-[#064C4F] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#5EEAD4]">
                    <Sparkles className="h-3 w-3" />
                    {engineBadge}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setImportExpanded((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] transition-colors ${
                    importExpanded
                      ? "bg-[#2DD4BF] text-[#043F41]"
                      : "border border-white/25 bg-[#064C4F] text-[#EDF4F3] hover:bg-white hover:text-[#043F41]"
                  }`}
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  TẢI FILE
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Đóng"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-[#064C4F] text-[#EDF4F3] transition-colors hover:bg-white hover:text-[#043F41]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* SCROLLABLE STUDIO BODY */}
            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
              {/* COMPACT EXAM METADATA BAR */}
              <div className="space-y-3 rounded-[24px] bg-[#F4FAFA] p-4 text-[#043F41] shadow-lg">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      setErrorBadge("");
                    }}
                    placeholder="TÊN ĐỀ THI"
                    className="sm:col-span-8 rounded-full border border-[#043F41]/18 bg-white px-4 py-2 text-sm font-bold text-[#043F41] placeholder:text-xs placeholder:font-medium placeholder:tracking-[0.18em] placeholder:text-[#043F41]/40 focus:border-[#043F41] focus:outline-none"
                  />

                  <div className="sm:col-span-4 flex items-center rounded-full border border-[#043F41]/18 bg-white pl-4 pr-1.5">
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      placeholder="MÃ PHÒNG"
                      maxLength={10}
                      className="w-full bg-transparent font-display text-base font-bold uppercase tracking-[0.14em] text-[#043F41] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setCode(generateRoomCode(subject))}
                      title="Tạo mã ngẫu nhiên"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#043F41] text-[#2DD4BF]"
                    >
                      <Dices className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {SUBJECTS.map((sub) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => setSubject(sub)}
                        className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] transition-all ${
                          subject === sub
                            ? "bg-[#043F41] text-[#2DD4BF]"
                            : "bg-[#E3EEEC] text-[#043F41]/75 hover:bg-[#D4E6E3]"
                        }`}
                      >
                        {sub}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    {THEMES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTheme(t.id)}
                        aria-label={`Chủ đề ${t.id}`}
                        className={`h-6 w-6 rounded-full ${t.cls} transition-transform ${
                          theme === t.id
                            ? "ring-2 ring-[#043F41] ring-offset-2 ring-offset-[#F4FAFA] scale-110"
                            : "opacity-75 hover:opacity-100"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* AI FILE / TEXT PARSER PANEL */}
              <AnimatePresence initial={false}>
                {importExpanded && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-3 rounded-[24px] border border-white/20 bg-[#064C4F]/85 p-4 text-[#EDF4F3]">
                      {/* Source Switcher + AI TỰ GIẢI Toggle */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex rounded-full border border-white/20 bg-[#033234] p-1">
                          <button
                            type="button"
                            onClick={() => setImportMode("file")}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] transition-all ${
                              importMode === "file"
                                ? "bg-[#2DD4BF] text-[#043F41]"
                                : "text-[#CBE3E0] hover:text-white"
                            }`}
                          >
                            <UploadCloud className="h-3.5 w-3.5" />
                            TẢI FILE
                          </button>
                          <button
                            type="button"
                            onClick={() => setImportMode("text")}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] transition-all ${
                              importMode === "text"
                                ? "bg-[#2DD4BF] text-[#043F41]"
                                : "text-[#CBE3E0] hover:text-white"
                            }`}
                          >
                            <ClipboardPaste className="h-3.5 w-3.5" />
                            DÁN TEXT
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setAiSolve((v) => !v)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] transition-all ${
                              aiSolve
                                ? "bg-[#2DD4BF] text-[#043F41] shadow-md"
                                : "border border-white/25 bg-[#033234] text-[#CBE3E0]"
                            }`}
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            AI TỰ GIẢI
                            <span
                              className={`ml-0.5 inline-block h-2 w-2 rounded-full ${
                                aiSolve ? "bg-[#043F41]" : "bg-white/30"
                              }`}
                            />
                          </button>

                          {importMode === "text" && (
                            <button
                              type="button"
                              onClick={() => setRawText(QUICK_PASTE_SAMPLE)}
                              className="inline-flex items-center gap-1 rounded-full border border-white/25 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#5EEAD4] hover:bg-white/10"
                            >
                              MẪU
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Upload Dropzone OR Text Area */}
                      {importMode === "file" ? (
                        <div
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            handleFilePick(e.dataTransfer.files?.[0] ?? null);
                          }}
                          onClick={() => fileInputRef.current?.click()}
                          className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/35 bg-[#033234]/75 px-4 py-6 text-center transition-colors hover:border-[#2DD4BF]"
                        >
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                            className="hidden"
                            onChange={(e) =>
                              handleFilePick(e.target.files?.[0] ?? null)
                            }
                          />
                          {selectedFile ? (
                            <div className="flex items-center gap-2.5 rounded-full bg-[#F5FAFA] px-4 py-2 text-[#043F41]">
                              <FileText className="h-4 w-4 text-[#064C4F]" />
                              <span className="max-w-[240px] truncate text-xs font-bold">
                                {selectedFile.name}
                              </span>
                              <span className="rounded-full bg-[#E3EEEC] px-2 py-0.5 text-[10px] font-bold">
                                {(selectedFile.size / 1024 / 1024).toFixed(2)}MB
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedFile(null);
                                }}
                                className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FFE4E6] text-[#BE123C]"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <UploadCloud className="h-7 w-7 text-[#2DD4BF]" />
                              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-[#D7ECE9]">
                                <span>.PDF</span>
                                <span className="opacity-40">·</span>
                                <span>.DOCX</span>
                                <span className="opacity-40">·</span>
                                <span>.TXT</span>
                                <span className="opacity-40">·</span>
                                <span className="text-[#5EEAD4]">≤ 10MB</span>
                              </div>
                            </>
                          )}
                        </div>
                      ) : (
                        <textarea
                          rows={6}
                          value={rawText}
                          onChange={(e) => setRawText(e.target.value)}
                          placeholder={`Câu 1: ...\nA. ... B. ... C. ... D. ...\n\nCâu 2: ...\na) ... (Đ)  b) ... (S)`}
                          className="w-full rounded-2xl border border-white/20 bg-[#033234] p-3.5 font-mono text-xs leading-relaxed text-[#F5FAFA] placeholder:text-[#8ABBB6] focus:border-[#2DD4BF] focus:outline-none"
                        />
                      )}

                      {/* Progress Bar OR Analyze CTA */}
                      {parsing ? (
                        <div className="space-y-2 rounded-2xl bg-[#033234] p-3.5">
                          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.2em]">
                            <span className="inline-flex items-center gap-1.5 text-[#5EEAD4]">
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              {parseProgress < 40
                                ? "ĐỌC FILE"
                                : parseProgress < 80
                                ? "TÁCH CÂU"
                                : "LATEX & ĐÁP ÁN"}
                            </span>
                            <span className="font-display text-sm text-[#2DD4BF]">
                              {parseProgress}%
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                            <motion.div
                              className="h-full rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#5EEAD4]"
                              animate={{ width: `${parseProgress}%` }}
                              transition={{ duration: 0.4 }}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => void handleAnalyze()}
                            className="inline-flex items-center gap-2 rounded-full bg-[#2DD4BF] px-5 py-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#043F41] shadow-lg transition-all hover:bg-[#5EEAD4] active:scale-95"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            PHÂN TÍCH
                          </button>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* AI LESSON ORGANIZER (Preview / Rename / Merge / Split vs Single Save) */}
              <LessonOrganizerPanel
                questions={questions}
                durationMinutes={durationMinutes}
                selectedLessonFilter={selectedLessonFilter}
                saveMode={lessonSaveMode}
                classifying={classifyingLessons}
                classifyEngineBadge={classifyBadge}
                onSelectLessonFilter={setSelectedLessonFilter}
                onChangeSaveMode={setLessonSaveMode}
                onRunAiClassify={handleClassifyLessons}
                onUpdateQuestions={setQuestions}
              />

              {/* FILTER PILLS + QUICK ADD QUESTION BUTTONS */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-white/20 bg-[#033234] p-1">
                  <button
                    type="button"
                    onClick={() => setFilterTab("all")}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] transition-all ${
                      filterTab === "all"
                        ? "bg-[#F5FAFA] text-[#043F41]"
                        : "text-[#CBE3E0] hover:text-white"
                    }`}
                  >
                    TẤT CẢ
                    <span className="rounded-full bg-[#043F41]/15 px-1.5 py-0.2 font-display text-xs">
                      {questions.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFilterTab("missing_answer")}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] transition-all ${
                      filterTab === "missing_answer"
                        ? "bg-[#FB7185] text-white"
                        : "text-[#FDA4AF] hover:text-white"
                    }`}
                  >
                    <AlertCircle className="h-3 w-3" />
                    THIẾU ĐÁP ÁN
                    <span className="rounded-full bg-black/20 px-1.5 font-display text-xs">
                      {missingAnswerIds.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFilterTab("needs_image")}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] transition-all ${
                      filterTab === "needs_image"
                        ? "bg-[#F59E0B] text-white"
                        : "text-[#FDE68A] hover:text-white"
                    }`}
                  >
                    <ImagePlus className="h-3 w-3" />
                    CẦN ẢNH
                    <span className="rounded-full bg-black/20 px-1.5 font-display text-xs">
                      {needsImageIds.length}
                    </span>
                  </button>
                </div>

                {/* Add Blank Question Pills */}
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { type: "MCQ", label: "MCQ" },
                      { type: "TRUE_FALSE", label: "Đ/S" },
                      { type: "SHORT_ANSWER", label: "NGẮN" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => {
                        setFilterTab("all");
                        setQuestions((prev) => [
                          ...prev,
                          createBlankQuestion(item.type),
                        ]);
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-[#064C4F] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#5EEAD4] transition-colors hover:bg-[#2DD4BF] hover:text-[#043F41]"
                    >
                      <Plus className="h-3 w-3" />
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* REVIEW QUESTION CARDS LIST */}
              {visibleQuestions.length === 0 ? (
                <div className="flex h-32 items-center justify-center rounded-2xl border border-dashed border-white/25 text-xs font-bold uppercase tracking-[0.22em] text-[#9ED1CC]">
                  {questions.length === 0 ? "CHƯA CÓ CÂU HỎI" : "KHÔNG CÓ CÂU NÀO"}
                </div>
              ) : (
                <div className="space-y-3">
                  {visibleQuestions.map(({ q, origIdx }) => (
                    <div
                      key={q.id}
                      ref={(el) => {
                        cardRefs.current[q.id] = el;
                      }}
                    >
                      <QuestionReviewCard
                        question={q}
                        index={origIdx}
                        highlighted={highlightedId === q.id}
                        canDelete={questions.length > 0}
                        availableLessons={availableLessons}
                        onChange={(updated) =>
                          setQuestions((prev) =>
                            prev.map((item) => (item.id === q.id ? updated : item))
                          )
                        }
                        onDelete={() =>
                          setQuestions((prev) => prev.filter((item) => item.id !== q.id))
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* COMPACT PUBLISH BAR (All Settings Pills + Publish Guard) */}
            <div className="space-y-2.5 border-t border-white/15 bg-[#033234] px-4 py-3.5 sm:px-6">
              {/* Settings Pills Row */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Duration */}
                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#064C4F] px-3 py-1.5 text-[#F5FAFA]">
                  <Clock className="h-3.5 w-3.5 text-[#2DD4BF]" />
                  <span className="font-display text-sm font-bold min-w-[30px]">
                    {durationMinutes}p
                  </span>
                  <input
                    type="range"
                    min={5}
                    max={120}
                    step={5}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="h-1 w-16 cursor-pointer accent-[#2DD4BF]"
                  />
                </div>

                {/* Open/Close Schedule Toggle */}
                <button
                  type="button"
                  onClick={() => setShowSchedule((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] transition-all ${
                    showSchedule || openAt || closeAt
                      ? "bg-[#2DD4BF] text-[#043F41]"
                      : "border border-white/20 bg-[#064C4F] text-[#CBE3E0]"
                  }`}
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  LỊCH MỞ
                </button>

                {/* Max Attempts */}
                <div className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-[#064C4F] p-0.5">
                  <Repeat className="ml-2 h-3 w-3 text-[#2DD4BF]" />
                  {ATTEMPT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMaxAttempts(opt.value)}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase transition-all ${
                        maxAttempts === opt.value
                          ? "bg-[#2DD4BF] text-[#043F41]"
                          : "text-[#CBE3E0] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Shuffle Questions */}
                <button
                  type="button"
                  onClick={() => setShuffleQuestions((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] transition-all ${
                    shuffleQuestions
                      ? "bg-[#2DD4BF] text-[#043F41]"
                      : "border border-white/20 bg-[#064C4F] text-[#CBE3E0]"
                  }`}
                >
                  <Shuffle className="h-3 w-3" />
                  TRỘN CÂU
                </button>

                {/* Shuffle Options */}
                <button
                  type="button"
                  onClick={() => setShuffleOptions((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] transition-all ${
                    shuffleOptions
                      ? "bg-[#2DD4BF] text-[#043F41]"
                      : "border border-white/20 bg-[#064C4F] text-[#CBE3E0]"
                  }`}
                >
                  <Shuffle className="h-3 w-3" />
                  TRỘN ĐÁP ÁN
                </button>

                {/* Show Answers After Submit */}
                <button
                  type="button"
                  onClick={() => setShowAnswersAfterSubmit((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] transition-all ${
                    showAnswersAfterSubmit
                      ? "bg-[#2DD4BF] text-[#043F41]"
                      : "border border-white/20 bg-[#064C4F] text-[#CBE3E0]"
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  XEM ĐÁP ÁN
                </button>

                {/* Public Leaderboard Toggle */}
                <button
                  type="button"
                  onClick={() => setPublicLeaderboard((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] transition-all ${
                    publicLeaderboard
                      ? "bg-[#2DD4BF] text-[#043F41]"
                      : "border border-white/20 bg-[#064C4F] text-[#CBE3E0]"
                  }`}
                >
                  <Trophy className="h-3 w-3" />
                  CÔNG KHAI BXH
                </button>
              </div>

              {/* Optional Compact Schedule Pickers */}
              {showSchedule && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9ED1CC]">
                  <label className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#064C4F] px-3 py-1">
                    <span>MỞ</span>
                    <input
                      type="datetime-local"
                      value={openAt}
                      onChange={(e) => setOpenAt(e.target.value)}
                      className="bg-transparent text-[11px] font-semibold text-white focus:outline-none"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#064C4F] px-3 py-1">
                    <span>ĐÓNG</span>
                    <input
                      type="datetime-local"
                      value={closeAt}
                      onChange={(e) => setCloseAt(e.target.value)}
                      className="bg-transparent text-[11px] font-semibold text-white focus:outline-none"
                    />
                  </label>
                </div>
              )}

              {/* Bottom Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  {editingExam && onDelete && (
                    <button
                      type="button"
                      onClick={async () => {
                        await onDelete(editingExam.id);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#9F1239] px-4 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#BE123C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      XÓA
                    </button>
                  )}

                  {errorBadge && (
                    <span className="rounded-full bg-[#FFE4E6] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#BE123C]">
                      {errorBadge}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-full border border-white/25 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#EDF4F3] hover:bg-white/10"
                  >
                    HỦY
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handlePublish()}
                    className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-[11px] font-bold uppercase tracking-[0.18em] shadow-lg transition-all active:scale-95 disabled:opacity-60 ${
                      missingAnswerIds.length > 0
                        ? "bg-[#FB7185] text-white hover:bg-[#F43F5E]"
                        : "bg-[#2DD4BF] text-[#043F41] hover:bg-[#5EEAD4]"
                    }`}
                  >
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : missingAnswerIds.length > 0 ? (
                      <AlertCircle className="h-3.5 w-3.5" />
                    ) : (
                      <Rocket className="h-3.5 w-3.5" />
                    )}
                    {saving
                      ? savingLabel || "ĐANG LƯU..."
                      : missingAnswerIds.length > 0
                      ? `THIẾU ${missingAnswerIds.length} ĐÁP ÁN`
                      : lessonSaveMode === "split" && lessonGroups.length >= 2
                      ? `TÁCH THÀNH ${lessonGroups.length} ĐỀ`
                      : "XUẤT BẢN"}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
