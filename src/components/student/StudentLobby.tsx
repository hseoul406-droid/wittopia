"use client";

import React, { useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  GraduationCap,
  KeyRound,
  Layers,
  Loader2,
  Search,
  Sparkles,
  UserRound,
} from "lucide-react";
import type { PublicExam } from "@/lib/types";
import { NotchedBox } from "@/components/ui/NotchedBox";
import { RibbonTitle } from "@/components/ui/RibbonTitle";
import { NebulaExamCard } from "@/components/ui/NebulaExamCard";

interface StudentLobbyProps {
  exams: PublicExam[];
  liveStudentCount: number;
  initialStudentName: string;
  initialStudentClass: string;
  joining: boolean;
  externalError?: string;
  onJoinRoom: (params: {
    roomCode: string;
    studentName: string;
    studentClass: string;
  }) => Promise<void>;
}

export function StudentLobby({
  exams,
  liveStudentCount,
  initialStudentName,
  initialStudentClass,
  joining,
  externalError = "",
  onJoinRoom,
}: StudentLobbyProps) {
  const [roomCode, setRoomCode] = useState(exams[0]?.code ?? "TOAN12");
  const [studentName, setStudentName] = useState(initialStudentName);
  const [studentClass, setStudentClass] = useState(initialStudentClass);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSubject, setSelectedSubject] = useState<string>("ALL");
  const [localError, setLocalError] = useState<string>("");
  const [pulseField, setPulseField] = useState<"name" | "class" | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const classInputRef = useRef<HTMLInputElement>(null);

  const openExams = useMemo(() => exams.filter((e) => e.isLive), [exams]);

  const subjects = useMemo(() => {
    const uniq = Array.from(new Set(openExams.map((e) => e.subject)));
    return ["ALL", ...uniq];
  }, [openExams]);

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return openExams.filter((exam) => {
      const matchSub = selectedSubject === "ALL" || exam.subject === selectedSubject;
      const matchQuery =
        !q ||
        exam.title.toLowerCase().includes(q) ||
        exam.code.toLowerCase().includes(q) ||
        exam.subject.toLowerCase().includes(q);
      return matchSub && matchQuery;
    });
  }, [openExams, searchQuery, selectedSubject]);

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
    await onJoinRoom({
      roomCode: resolvedCode,
      studentName: trimmedName,
      studentClass: trimmedClass,
    });
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    void triggerJoin();
  };

  const displayError = localError || externalError;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-4 pt-6 sm:px-6">
      {/* Top Search Pill Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 items-center gap-3 min-w-[260px] max-w-md">
          <div className="relative flex flex-1 items-center rounded-full border border-white/25 bg-[#043F41] px-4 py-2.5 text-[#EDF4F3] shadow-[0_10px_26px_rgba(4,63,65,0.18)]">
            <Search className="mr-2.5 h-4 w-4 text-[#7FC4BE]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm đề / mã phòng..."
              className="w-full bg-transparent text-xs font-medium text-[#F5FAFA] placeholder:text-[#98C7C2] focus:outline-none sm:text-[13px]"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              const randomExam = openExams[Math.floor(Math.random() * openExams.length)];
              if (randomExam) setRoomCode(randomExam.code);
            }}
            title="Chọn nhanh phòng"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/30 bg-[#043F41] text-[#2DD4BF] shadow-[0_10px_22px_rgba(4,63,65,0.2)] transition-transform hover:scale-105 active:scale-95"
          >
            <Sparkles className="h-4 w-4" />
          </button>
        </div>

        <span className="hidden text-[10px] font-semibold uppercase tracking-[0.3em] text-[#043F41]/70 md:inline-block">
          WITTOPIA · PHÒNG THI LIVE
        </span>
      </div>

      {/* HERO BENTO BLOCK */}
      <NotchedBox
        notch="bottom-left"
        radius={30}
        notchRadius={20}
        notchSize={{ w: 184, h: 52 }}
        strokeColor="rgba(255, 255, 255, 0.25)"
        dropShadow="drop-shadow(0 24px 40px rgba(4, 63, 65, 0.22))"
        className="w-full"
        innerClassName="bg-gradient-to-br from-[#043F41] via-[#054649] to-[#033234] p-6 pb-20 sm:p-8 sm:pb-20 lg:p-10 lg:pb-12"
        notchOverlay={
          <div className="absolute bottom-0 left-0 z-20 flex h-[44px] w-[174px] items-center justify-center gap-2 rounded-full border border-[#043F41]/15 bg-[#EDF4F3] px-4 text-[#043F41] shadow-[0_8px_20px_rgba(4,63,65,0.14)]">
            <span className="h-2 w-2 rounded-full bg-[#10B981] animate-pulse" />
            <span className="font-display text-sm font-bold tracking-[0.14em]">
              {liveStudentCount} ĐANG THI
            </span>
          </div>
        }
      >
        <div className="pointer-events-none absolute inset-4 rounded-[22px] border border-white/15" />

        <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          {/* Left Column */}
          <div className="flex flex-col items-start justify-between space-y-6 pb-2 lg:col-span-6 lg:pb-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/30 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[0.26em] text-[#D7EAE7]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2DD4BF]" />
              SẢNH VÀO THI
            </div>

            <div className="py-2">
              <RibbonTitle title="WITTOPIA" ribbon="TRẮC NGHIỆM" size="hero" />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#064C4F]/80 px-4 py-2 text-xs font-semibold text-[#EAF5F3]">
                <Layers className="h-3.5 w-3.5 text-[#2DD4BF]" />
                {openExams.length} ĐỀ MỞ
              </span>
            </div>
          </div>

          {/* Right Column: Elevated Mint Cutout Join Card */}
          <div className="lg:col-span-6">
            <form onSubmit={handleSubmitForm}>
              <NotchedBox
                notch="bottom-right"
                radius={28}
                notchRadius={18}
                notchSize={{ w: 74, h: 74 }}
                strokeColor="rgba(4, 63, 65, 0.08)"
                dropShadow="drop-shadow(0 20px 36px rgba(2, 26, 28, 0.42))"
                className="w-full"
                innerClassName="bg-gradient-to-br from-[#F5FAFA] to-[#E9F3F1] p-6 sm:p-7"
                notchOverlay={
                  <motion.button
                    type="submit"
                    disabled={joining}
                    aria-label="Vào thi ngay"
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.94 }}
                    className="absolute right-0 bottom-0 z-20 flex h-[62px] w-[62px] items-center justify-center rounded-[20px] border border-white/40 bg-[#2DD4BF] text-[#043F41] shadow-[0_12px_26px_rgba(45,212,191,0.38)] transition-colors hover:bg-[#5EEAD4] disabled:opacity-60"
                  >
                    {joining ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : (
                      <ArrowRight className="h-6 w-6 stroke-[2.5]" />
                    )}
                  </motion.button>
                }
              >
                <div className="mb-5 flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-[0.26em] text-[#043F41]/65">
                    THÔNG TIN PHÒNG
                  </span>
                  <span className="rounded-full bg-[#043F41] px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#F5FAFA]">
                    VÀO THI
                  </span>
                </div>

                {/* Pill Inputs: Mã phòng + Họ tên + Lớp */}
                <div className="space-y-3 pr-1">
                  <div className="relative flex items-center rounded-full border border-[#043F41]/15 bg-white px-4 py-2.5 shadow-sm transition-all focus-within:border-[#043F41] focus-within:ring-2 focus-within:ring-[#043F41]/12">
                    <KeyRound className="mr-3 h-4 w-4 shrink-0 text-[#064C4F]" />
                    <input
                      type="text"
                      value={roomCode}
                      onChange={(e) => {
                        setRoomCode(e.target.value.toUpperCase());
                        setLocalError("");
                      }}
                      placeholder="MÃ PHÒNG"
                      maxLength={12}
                      className="w-full bg-transparent font-display text-lg font-bold uppercase tracking-[0.14em] text-[#043F41] placeholder:font-sans placeholder:text-xs placeholder:font-medium placeholder:tracking-[0.2em] placeholder:text-[#043F41]/40 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <motion.div
                      animate={pulseField === "name" ? { x: [0, -6, 6, -4, 4, 0] } : {}}
                      transition={{ duration: 0.4 }}
                      className={`sm:col-span-8 relative flex items-center rounded-full border bg-white px-4 py-2.5 shadow-sm transition-all focus-within:border-[#043F41] focus-within:ring-2 focus-within:ring-[#043F41]/12 ${
                        pulseField === "name"
                          ? "border-[#E11D48] ring-2 ring-[#E11D48]/25"
                          : "border-[#043F41]/15"
                      }`}
                    >
                      <UserRound className="mr-2.5 h-4 w-4 shrink-0 text-[#064C4F]" />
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
                        className="w-full bg-transparent text-sm font-semibold text-[#043F41] placeholder:text-xs placeholder:font-medium placeholder:tracking-[0.18em] placeholder:text-[#043F41]/40 focus:outline-none"
                      />
                    </motion.div>

                    <motion.div
                      animate={pulseField === "class" ? { x: [0, -6, 6, -4, 4, 0] } : {}}
                      transition={{ duration: 0.4 }}
                      className={`sm:col-span-4 relative flex items-center rounded-full border bg-white px-3.5 py-2.5 shadow-sm transition-all focus-within:border-[#043F41] focus-within:ring-2 focus-within:ring-[#043F41]/12 ${
                        pulseField === "class"
                          ? "border-[#E11D48] ring-2 ring-[#E11D48]/25"
                          : "border-[#043F41]/15"
                      }`}
                    >
                      <GraduationCap className="mr-2 h-4 w-4 shrink-0 text-[#064C4F]" />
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
                        className="w-full bg-transparent text-sm font-bold uppercase text-[#043F41] placeholder:text-xs placeholder:font-medium placeholder:tracking-[0.18em] placeholder:text-[#043F41]/40 focus:outline-none"
                      />
                    </motion.div>
                  </div>
                </div>

                {/* Quick Room Code Pills & Error Tag */}
                <div className="mt-5 flex min-h-[34px] flex-wrap items-center gap-2 pr-20">
                  {openExams.slice(0, 4).map((exam) => {
                    const isPicked = roomCode.toUpperCase() === exam.code.toUpperCase();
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
                            : "border border-[#043F41]/20 bg-white/75 text-[#043F41]/75 hover:border-[#043F41]"
                        }`}
                      >
                        {exam.code}
                      </button>
                    );
                  })}

                  {displayError && (
                    <span className="rounded-full bg-[#FFE4E6] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#BE123C]">
                      {displayError}
                    </span>
                  )}
                </div>
              </NotchedBox>
            </form>
          </div>
        </div>
      </NotchedBox>

      {/* OPEN EXAMS BENTO SHOWCASE */}
      <section className="relative rounded-[30px] border border-white/25 bg-[#043F41] p-5 shadow-[0_22px_38px_rgba(4,63,65,0.2)] sm:p-7">
        <div className="pointer-events-none absolute inset-3.5 rounded-[22px] border border-white/25" />

        <div className="relative z-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2.5">
              <span className="rounded-full bg-[#EDF4F3] px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#043F41]">
                ĐỀ THI MỞ
              </span>
              <span className="font-display text-sm font-semibold tracking-[0.14em] text-[#9ED1CC]">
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
                    className={`rounded-full px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] transition-all ${
                      active
                        ? "bg-[#2DD4BF] text-[#043F41]"
                        : "border border-white/30 text-[#D7ECE9] hover:border-white/70"
                    }`}
                  >
                    {sub === "ALL" ? "TẤT CẢ" : sub}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredExams.length === 0 ? (
            <div className="flex h-40 items-center justify-center rounded-2xl border border-dashed border-white/25 text-xs font-semibold uppercase tracking-[0.24em] text-[#A4CFCB]">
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
                    void triggerJoin(picked.code);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
