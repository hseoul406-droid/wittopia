"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  GraduationCap,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Search,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trophy,
  UserRound,
  X,
} from "lucide-react";
import type { PublicExam } from "@/lib/types";
import {
  calculateProportionalMinutes,
  GOAL_SCORE_PRESETS,
  loadGoalScore,
  saveGoalScore,
} from "@/lib/personalStore";
import { groupQuestionsByLesson } from "@/lib/lessonUtils";
import { NotchedBox } from "@/components/ui/NotchedBox";
import { RibbonTitle } from "@/components/ui/RibbonTitle";
import { NebulaExamCard } from "@/components/ui/NebulaExamCard";
import {
  QuickPracticeModal,
  type QuickPracticeStartConfig,
} from "./QuickPracticeModal";
import { PublicLeaderboardPanel } from "./PublicLeaderboardPanel";

interface StudentLobbyProps {
  exams: PublicExam[];
  liveStudentCount: number;
  initialStudentName: string;
  initialStudentClass: string;
  joining: boolean;
  startingPractice?: boolean;
  externalError?: string;
  practiceError?: string;
  onJoinRoom: (params: {
    roomCode: string;
    studentName: string;
    studentClass: string;
    goalScore: number | null;
  }) => Promise<void>;
  onStartQuickPractice: (
    config: QuickPracticeStartConfig & {
      studentName: string;
      studentClass: string;
      goalScore: number | null;
      lessonLabel?: string | null;
    }
  ) => Promise<void>;
}

export function StudentLobby({
  exams,
  liveStudentCount,
  initialStudentName,
  initialStudentClass,
  joining,
  startingPractice = false,
  externalError = "",
  practiceError = "",
  onJoinRoom,
  onStartQuickPractice,
}: StudentLobbyProps) {
  const openExams = useMemo(() => exams.filter((e) => e.isLive), [exams]);

  const [roomCode, setRoomCode] = useState(openExams[0]?.code ?? "TOAN12");
  const [studentName, setStudentName] = useState(initialStudentName);
  const [studentClass, setStudentClass] = useState(initialStudentClass);
  const [goalScore, setGoalScore] = useState<number | null>(null);
  const [selectedLesson, setSelectedLesson] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSubject, setSelectedSubject] = useState<string>("ALL");
  const [localError, setLocalError] = useState<string>("");
  const [pulseField, setPulseField] = useState<"name" | "class" | null>(null);
  const [practiceModalOpen, setPracticeModalOpen] = useState(false);
  const [leaderboardModalOpen, setLeaderboardModalOpen] = useState(false);

  const formCardRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const classInputRef = useRef<HTMLInputElement>(null);

  // Auto-select first open exam once loaded if current code isn't populated
  useEffect(() => {
    if (openExams.length > 0 && !openExams.some((e) => e.code === roomCode)) {
      if (roomCode === "TOAN12" || !roomCode.trim()) {
        setRoomCode(openExams[0].code);
      }
    }
  }, [openExams, roomCode]);

  // Load saved goal score for current (roomCode, studentName)
  useEffect(() => {
    setGoalScore(loadGoalScore(roomCode, studentName));
  }, [roomCode, studentName]);

  const matchedOpenExam = useMemo(() => {
    const clean = roomCode.trim().toUpperCase();
    return openExams.find((e) => e.code.toUpperCase() === clean) ?? null;
  }, [openExams, roomCode]);

  const lessonGroups = useMemo(
    () => (matchedOpenExam ? groupQuestionsByLesson(matchedOpenExam.questions) : []),
    [matchedOpenExam]
  );

  // Reset selected lesson scope when switching exam room
  useEffect(() => {
    setSelectedLesson("ALL");
  }, [matchedOpenExam?.id]);

  const activeLessonGroup = useMemo(() => {
    if (selectedLesson === "ALL") return null;
    return lessonGroups.find((g) => g.name === selectedLesson) ?? null;
  }, [lessonGroups, selectedLesson]);

  const activeLessonMinutes = useMemo(() => {
    if (!matchedOpenExam || !activeLessonGroup) return 0;
    return calculateProportionalMinutes(
      activeLessonGroup.count,
      matchedOpenExam.questions.length,
      matchedOpenExam.settings.durationMinutes
    );
  }, [matchedOpenExam, activeLessonGroup]);

  const subjects = useMemo(() => {
    const uniq = Array.from(new Set(openExams.map((e) => e.subject)));
    return ["ALL", ...uniq];
  }, [openExams]);

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return openExams.filter((exam) => {
      const matchSub =
        selectedSubject === "ALL" || exam.subject === selectedSubject;
      const matchQuery =
        !q ||
        exam.title.toLowerCase().includes(q) ||
        exam.code.toLowerCase().includes(q) ||
        exam.subject.toLowerCase().includes(q);
      return matchSub && matchQuery;
    });
  }, [openExams, searchQuery, selectedSubject]);

  const handleSelectGoal = (preset: number) => {
    const next = goalScore === preset ? null : preset;
    setGoalScore(next);
    saveGoalScore(roomCode, studentName, next);
  };

  const triggerJoin = async (overrideCode?: string) => {
    const resolvedCode = (overrideCode ?? roomCode).trim().toUpperCase();
    const trimmedName = studentName.trim();
    const trimmedClass = studentClass.trim().toUpperCase();

    if (!resolvedCode) {
      setLocalError("NHẬP MÃ PHÒNG");
      return;
    }

    if (!trimmedName) {
      setRoomCode(resolvedCode);
      setLocalError("NHẬP HỌ TÊN");
      setPulseField("name");
      nameInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      nameInputRef.current?.focus();
      window.setTimeout(() => setPulseField(null), 900);
      return;
    }

    if (!trimmedClass) {
      setRoomCode(resolvedCode);
      setLocalError("NHẬP LỚP");
      setPulseField("class");
      classInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      classInputRef.current?.focus();
      window.setTimeout(() => setPulseField(null), 900);
      return;
    }

    setLocalError("");
    saveGoalScore(resolvedCode, trimmedName, goalScore);
    await onJoinRoom({
      roomCode: resolvedCode,
      studentName: trimmedName,
      studentClass: trimmedClass,
      goalScore,
    });
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeLessonGroup && matchedOpenExam) {
      setLocalError("");
      saveGoalScore(matchedOpenExam.code, studentName.trim(), goalScore);
      void onStartQuickPractice({
        exam: matchedOpenExam,
        questions: activeLessonGroup.questions,
        durationMinutes: activeLessonMinutes,
        selectionMode: "random",
        studentName: studentName.trim(),
        studentClass: studentClass.trim().toUpperCase(),
        goalScore,
        lessonLabel: activeLessonGroup.name,
      });
      return;
    }
    void triggerJoin();
  };

  const handleOpenQuickPractice = () => {
    setLocalError("");
    if (!roomCode.trim()) {
      setLocalError("NHẬP MÃ PHÒNG");
      return;
    }
    if (!matchedOpenExam) {
      setLocalError("PHÒNG ĐANG KHÓA HOẶC SAI MÃ");
      return;
    }
    setPracticeModalOpen(true);
  };

  const displayError = localError || externalError;

  return (
    <div className="wt-safe-x mx-auto w-full max-w-6xl space-y-7 pt-5 sm:space-y-8 sm:pt-6">
      {/* Top Search Pill Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:max-w-md">
          <div className="wt-pill-nav relative flex min-h-[46px] flex-1 items-center rounded-full px-4 py-2 text-[#EDF4F3]">
            <Search className="mr-2.5 h-4 w-4 shrink-0 text-[#7FC4BE]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm đề / mã phòng..."
              className="w-full bg-transparent text-sm font-medium text-[#F5FAFA] placeholder:text-[#98C7C2] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              const randomExam =
                openExams[Math.floor(Math.random() * openExams.length)];
              if (randomExam) {
                setRoomCode(randomExam.code);
                setLocalError("");
              }
            }}
            title="Chọn nhanh phòng"
            aria-label="Chọn ngẫu nhiên phòng mở"
            className="wt-pill-nav flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#2DD4BF] transition-transform hover:scale-105 active:scale-95"
          >
            <Sparkles className="h-4 w-4" />
          </button>
        </div>

        <span className="hidden text-[10px] font-semibold uppercase tracking-[0.3em] opacity-75 md:inline-block">
          WITTOPIA · PHÒNG THI LIVE
        </span>
      </div>

      {/* HERO BENTO BLOCK — 1 Focused Main Frame */}
      <NotchedBox
        notch="bottom-left"
        radius={30}
        notchRadius={20}
        notchSize={{ w: 184, h: 52 }}
        strokeColor="var(--wt-surface-border)"
        dropShadow="drop-shadow(0 24px 40px rgba(4, 52, 48, 0.24))"
        className="w-full"
        innerClassName="wt-surface-deep p-5 pb-20 sm:p-8 sm:pb-20 lg:p-10 lg:pb-12"
        notchOverlay={
          <div className="wt-card-elevated absolute bottom-0 left-0 z-20 flex h-[44px] w-[174px] items-center justify-center gap-2 rounded-full px-4 shadow-[0_8px_20px_rgba(4,63,65,0.16)]">
            <span className="h-2 w-2 rounded-full bg-[#10B981] animate-pulse" />
            <span className="font-display text-sm font-bold tracking-[0.14em]">
              {liveStudentCount} ĐANG THI
            </span>
          </div>
        }
      >
        <div className="pointer-events-none absolute inset-4 rounded-[22px] border border-white/18" />

        <div className="relative z-10 grid grid-cols-1 items-center gap-7 lg:grid-cols-12 lg:gap-8">
          {/* Left Column */}
          <div className="flex flex-col items-start justify-between space-y-5 pb-2 lg:col-span-5 lg:space-y-6 lg:pb-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-white/10 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[0.26em] text-[#E8F6F4]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2DD4BF]" />
              SẢNH VÀO THI
            </div>

            <div className="py-1 sm:py-2">
              <RibbonTitle title="WITTOPIA" ribbon="TRẮC NGHIỆM" size="hero" />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-xs font-semibold text-[#EAF5F3]">
                <Layers className="h-3.5 w-3.5 text-[#2DD4BF]" />
                {openExams.length} ĐỀ MỞ
              </span>
            </div>
          </div>

          {/* Right Column: Clean Elevated Join Card with Goal Score + 2 Distinct Actions */}
          <div ref={formCardRef} className="lg:col-span-7">
            <form onSubmit={handleSubmitForm}>
              <div className="wt-card-elevated rounded-[28px] p-5 shadow-[0_20px_38px_rgba(2,26,28,0.3)] sm:p-7">
                {/* Header Row */}
                <div className="mb-4 flex items-center justify-between gap-2">
                  <span className="wt-card-muted text-[10px] font-bold uppercase tracking-[0.24em]">
                    THÔNG TIN PHÒNG THI
                  </span>
                  {matchedOpenExam && (
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-[#043F41] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#2DD4BF]">
                        {matchedOpenExam.questionCount} CÂU ·{" "}
                        {matchedOpenExam.settings.durationMinutes}P
                      </span>
                      <button
                        type="button"
                        onClick={() => setLeaderboardModalOpen(true)}
                        title="Xem bảng xếp hạng phòng thi"
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] transition-transform active:scale-95 ${
                          matchedOpenExam.settings.publicLeaderboard
                            ? "bg-[#2DD4BF] text-[#043F41] shadow-xs"
                            : "wt-chip-soft opacity-80"
                        }`}
                      >
                        {matchedOpenExam.settings.publicLeaderboard ? (
                          <Trophy className="h-3 w-3" />
                        ) : (
                          <Lock className="h-3 w-3" />
                        )}
                        BXH
                      </button>
                    </div>
                  )}
                </div>

                {/* Pill Inputs */}
                <div className="space-y-3">
                  <div className="wt-input-pill relative flex min-h-[48px] items-center rounded-full px-4 py-2.5 shadow-sm transition-all focus-within:ring-2 focus-within:ring-[#2DD4BF]/50">
                    <KeyRound className="mr-3 h-4 w-4 shrink-0 text-[#0D9488]" />
                    <input
                      type="text"
                      value={roomCode}
                      onChange={(e) => {
                        setRoomCode(e.target.value.toUpperCase());
                        setLocalError("");
                      }}
                      placeholder="MÃ PHÒNG"
                      maxLength={12}
                      className="w-full bg-transparent font-display text-lg font-bold uppercase tracking-[0.14em] placeholder:font-sans placeholder:text-xs placeholder:font-medium placeholder:tracking-[0.2em] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <motion.div
                      animate={
                        pulseField === "name" ? { x: [0, -6, 6, -4, 4, 0] } : {}
                      }
                      transition={{ duration: 0.4 }}
                      className={`wt-input-pill relative flex min-h-[48px] items-center rounded-full px-4 py-2.5 shadow-sm transition-all focus-within:ring-2 focus-within:ring-[#2DD4BF]/50 sm:col-span-8 ${
                        pulseField === "name"
                          ? "!border-[#E11D48] ring-2 ring-[#E11D48]/30"
                          : ""
                      }`}
                    >
                      <UserRound className="mr-2.5 h-4 w-4 shrink-0 text-[#0D9488]" />
                      <input
                        ref={nameInputRef}
                        type="text"
                        value={studentName}
                        onChange={(e) => {
                          setStudentName(e.target.value);
                          setLocalError("");
                        }}
                        placeholder="HỌ TÊN"
                        maxLength={40}
                        className="w-full bg-transparent text-[15px] font-semibold placeholder:text-xs placeholder:font-medium placeholder:tracking-[0.18em] focus:outline-none"
                      />
                    </motion.div>

                    <motion.div
                      animate={
                        pulseField === "class" ? { x: [0, -6, 6, -4, 4, 0] } : {}
                      }
                      transition={{ duration: 0.4 }}
                      className={`wt-input-pill relative flex min-h-[48px] items-center rounded-full px-3.5 py-2.5 shadow-sm transition-all focus-within:ring-2 focus-within:ring-[#2DD4BF]/50 sm:col-span-4 ${
                        pulseField === "class"
                          ? "!border-[#E11D48] ring-2 ring-[#E11D48]/30"
                          : ""
                      }`}
                    >
                      <GraduationCap className="mr-2 h-4 w-4 shrink-0 text-[#0D9488]" />
                      <input
                        ref={classInputRef}
                        type="text"
                        value={studentClass}
                        onChange={(e) => {
                          setStudentClass(e.target.value.toUpperCase());
                          setLocalError("");
                        }}
                        placeholder="LỚP"
                        maxLength={12}
                        className="w-full bg-transparent text-[15px] font-bold uppercase placeholder:text-xs placeholder:font-medium placeholder:tracking-[0.18em] focus:outline-none"
                      />
                    </motion.div>
                  </div>
                </div>

                {/* Quick Room Pills */}
                {openExams.length > 0 && (
                  <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                    {openExams.slice(0, 4).map((exam) => {
                      const isPicked =
                        roomCode.toUpperCase() === exam.code.toUpperCase();
                      return (
                        <button
                          key={exam.id}
                          type="button"
                          onClick={() => {
                            setRoomCode(exam.code);
                            setLocalError("");
                          }}
                          className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] transition-all ${
                            isPicked
                              ? "bg-[#043F41] text-[#2DD4BF] shadow-sm"
                              : "wt-chip-soft hover:opacity-90"
                          }`}
                        >
                          {exam.code}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Lesson Scope Selector (shown automatically when exam has >= 2 lessons) */}
                {matchedOpenExam && lessonGroups.length >= 2 && (
                  <div className="mt-4 space-y-2 border-t border-current/10 pt-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="wt-card-muted inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em]">
                        <BookOpen className="h-3.5 w-3.5 text-[#0D9488]" />
                        Chọn phạm vi học
                      </span>
                      {activeLessonGroup && (
                        <span className="rounded-full bg-[#043F41] px-2.5 py-0.5 text-[10px] font-bold tracking-[0.06em] text-[#2DD4BF]">
                          Luyện theo bài • Không tính BXH · ~{activeLessonMinutes}p
                        </span>
                      )}
                    </div>

                    {lessonGroups.length <= 5 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedLesson("ALL")}
                          className={`min-h-[34px] rounded-full px-3 text-[11px] font-bold transition-all ${
                            selectedLesson === "ALL"
                              ? "bg-[#043F41] text-[#2DD4BF] shadow-sm"
                              : "wt-chip-soft opacity-85 hover:opacity-100"
                          }`}
                        >
                          Toàn bộ đề ({matchedOpenExam.questionCount})
                        </button>
                        {lessonGroups.map((group) => {
                          const isPicked = selectedLesson === group.name;
                          return (
                            <button
                              key={group.name}
                              type="button"
                              onClick={() => setSelectedLesson(group.name)}
                              className={`min-h-[34px] max-w-full rounded-full px-3 text-[11px] font-semibold transition-all ${
                                isPicked
                                  ? "bg-[#043F41] text-[#2DD4BF] shadow-sm"
                                  : "wt-chip-soft opacity-85 hover:opacity-100"
                              }`}
                            >
                              <span className="truncate">
                                {group.name} ({group.count})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <select
                        value={selectedLesson}
                        onChange={(e) => setSelectedLesson(e.target.value)}
                        aria-label="Chọn phạm vi học theo bài"
                        className="wt-input-pill min-h-[44px] w-full rounded-2xl px-3.5 text-xs font-bold focus:ring-2 focus:ring-[#2DD4BF]/50 focus:outline-none"
                      >
                        <option value="ALL">
                          Toàn bộ đề ({matchedOpenExam.questionCount} câu ·{" "}
                          {matchedOpenExam.settings.durationMinutes} phút — Thi chính thức)
                        </option>
                        {lessonGroups.map((group) => {
                          const mins = calculateProportionalMinutes(
                            group.count,
                            matchedOpenExam.questions.length,
                            matchedOpenExam.settings.durationMinutes
                          );
                          return (
                            <option key={group.name} value={group.name}>
                              {group.name} ({group.count} câu · ~{mins}p — Luyện theo bài)
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>
                )}

                {/* Goal Score Strip ("Điểm mục tiêu" — optional, localStorage only) */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-current/10 pt-3.5">
                  <span className="wt-card-muted inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em]">
                    <Target className="h-3.5 w-3.5 text-[#0D9488]" />
                    Mục tiêu
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {GOAL_SCORE_PRESETS.map((preset) => {
                      const active = goalScore === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleSelectGoal(preset)}
                          className={`min-h-[32px] rounded-full px-3 font-display text-xs font-bold tracking-[0.06em] transition-all ${
                            active
                              ? "bg-[#043F41] text-[#2DD4BF] shadow-sm scale-[1.04]"
                              : "wt-chip-soft opacity-80 hover:opacity-100"
                          }`}
                        >
                          {preset.toFixed(1)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {displayError && (
                  <div className="mt-3 rounded-2xl bg-[#FB7185]/15 px-3.5 py-2 text-center text-[11px] font-bold uppercase tracking-[0.16em] text-[#E11D48]">
                    {displayError}
                  </div>
                )}

                {/* 2 Clear Hierarchy Actions: Primary Official / Lesson Study + Secondary Quick Practice */}
                <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
                  <motion.button
                    type="submit"
                    disabled={joining || startingPractice}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-[#2DD4BF] px-5 text-xs font-bold uppercase tracking-[0.15em] text-[#043F41] shadow-[0_12px_26px_rgba(45,212,191,0.34)] transition-colors hover:bg-[#5EEAD4] disabled:opacity-60"
                  >
                    {joining || startingPractice ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : activeLessonGroup ? (
                      <>
                        Luyện bài này ({activeLessonGroup.count} câu · {activeLessonMinutes}p)
                        <ArrowRight className="h-4 w-4 stroke-[2.5]" />
                      </>
                    ) : (
                      <>
                        Bắt đầu thi chính thức
                        <ArrowRight className="h-4 w-4 stroke-[2.5]" />
                      </>
                    )}
                  </motion.button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={handleOpenQuickPractice}
                    className="wt-chip-soft inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full border border-current/12 px-5 text-xs font-bold uppercase tracking-[0.14em] transition-opacity hover:opacity-90"
                  >
                    <SlidersHorizontal className="h-4 w-4 text-[#0D9488]" />
                    Ôn nhanh
                  </motion.button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </NotchedBox>

      {/* OPEN EXAMS BENTO SHOWCASE */}
      <section className="wt-surface-frame relative rounded-[30px] p-5 sm:p-7">
        <div className="pointer-events-none absolute inset-3.5 rounded-[22px] border border-white/22" />

        <div className="relative z-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2.5">
              <span className="rounded-full bg-[#EDF4F3] px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#043F41]">
                ĐỀ THI MỞ
              </span>
              <span className="font-display text-sm font-semibold tracking-[0.14em] text-[#B8E3DD]">
                {String(filteredExams.length).padStart(2, "0")}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {subjects.map((sub) => {
                const active = selectedSubject === sub;
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setSelectedSubject(sub)}
                    className={`rounded-full px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] transition-all ${
                      active
                        ? "bg-[#2DD4BF] text-[#043F41]"
                        : "border border-white/30 bg-white/8 text-[#E4F4F1] hover:border-white/70"
                    }`}
                  >
                    {sub === "ALL" ? "TẤT CẢ" : sub}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredExams.length === 0 ? (
            <div className="flex h-40 items-center justify-center rounded-2xl border border-dashed border-white/25 text-xs font-semibold uppercase tracking-[0.24em] text-[#B8E3DD]">
              KHÔNG CÓ ĐỀ MỞ
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredExams.map((exam, idx) => (
                <NebulaExamCard
                  key={exam.id}
                  exam={exam}
                  index={idx}
                  active={roomCode.toUpperCase() === exam.code.toUpperCase()}
                  onSelect={(picked) => {
                    setRoomCode(picked.code);
                    setLocalError("");
                    if (studentName.trim() && studentClass.trim()) {
                      void triggerJoin(picked.code);
                    } else {
                      formCardRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "center",
                      });
                    }
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Quick Practice Bottom Sheet / Modal */}
      <QuickPracticeModal
        open={practiceModalOpen}
        exam={matchedOpenExam}
        loading={startingPractice}
        error={practiceError}
        onClose={() => setPracticeModalOpen(false)}
        onStart={async (cfg) => {
          saveGoalScore(cfg.exam.code, studentName.trim(), goalScore);
          await onStartQuickPractice({
            ...cfg,
            studentName: studentName.trim(),
            studentClass: studentClass.trim().toUpperCase(),
            goalScore,
          });
          setPracticeModalOpen(false);
        }}
      />

      {/* Room Detail Public Leaderboard Modal / Bottom Sheet */}
      <AnimatePresence>
        {leaderboardModalOpen && matchedOpenExam && (
          <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLeaderboardModalOpen(false)}
              className="fixed inset-0 bg-[#021C1E]/68 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, y: 32, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              className="wt-surface-frame wt-safe-bottom relative z-10 flex max-h-[86dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[30px] p-5 text-[#EDF4F3] shadow-2xl sm:rounded-[30px] sm:p-6"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2DD4BF] px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#043F41]">
                    <Trophy className="h-3 w-3" />
                    Bảng xếp hạng · {matchedOpenExam.code}
                  </span>
                  <h3 className="mt-1 truncate font-display text-xl font-bold uppercase tracking-[0.04em] text-[#F5FAFA]">
                    {matchedOpenExam.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setLeaderboardModalOpen(false)}
                  aria-label="Đóng bảng xếp hạng"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto pr-1">
                <PublicLeaderboardPanel
                  examId={matchedOpenExam.id}
                  enabledHint={matchedOpenExam.settings.publicLeaderboard}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
