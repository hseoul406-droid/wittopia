"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type {
  ExamRunMode,
  ExamSessionMeta,
  PublicExam,
  StudentSubmission,
  SubmitExamResult,
} from "@/lib/types";
import { examService } from "@/lib/examService";
import { TopPillNav } from "@/components/layout/TopPillNav";
import { BottomPillBar } from "@/components/layout/BottomPillBar";
import { StudentLobby } from "@/components/student/StudentLobby";
import { ExamSession } from "@/components/student/ExamSession";
import { ExamResult } from "@/components/student/ExamResult";
import type { QuickPracticeStartConfig } from "@/components/student/QuickPracticeModal";

type StudentScreen = "lobby" | "exam" | "result";

export default function StudentPortalPage() {
  const [exams, setExams] = useState<PublicExam[]>([]);
  const [liveStudentCount, setLiveStudentCount] = useState(0);
  const [screen, setScreen] = useState<StudentScreen>("lobby");

  const [studentName, setStudentName] = useState("");
  const [studentClass, setStudentClass] = useState("");
  const [goalScore, setGoalScore] = useState<number | null>(null);
  const [joining, setJoining] = useState(false);
  const [startingPractice, setStartingPractice] = useState(false);
  const [joinError, setJoinError] = useState("");
  const [practiceError, setPracticeError] = useState("");

  const [runMode, setRunMode] = useState<ExamRunMode>("official");
  const [activeLessonLabel, setActiveLessonLabel] = useState<string | null>(null);
  const [activeExam, setActiveExam] = useState<PublicExam | null>(null);
  const [activeSubmission, setActiveSubmission] =
    useState<StudentSubmission | null>(null);
  const [gradedResult, setGradedResult] = useState<SubmitExamResult | null>(
    null
  );
  const [sessionMeta, setSessionMeta] = useState<ExamSessionMeta | undefined>(
    undefined
  );

  const loadPublicExams = useCallback(async () => {
    try {
      const data = await examService.getPublicLiveExams();
      setExams(data.exams);
      setLiveStudentCount(data.liveStudentCount);
    } catch {
      // Keep current list on transient network error
    }
  }, []);

  useEffect(() => {
    void loadPublicExams();
    const unsub = examService.subscribePublicExams(() => {
      void loadPublicExams();
    });
    return unsub;
  }, [loadPublicExams]);

  // Official ranked exam entry (Supabase / Demo API)
  const handleJoinRoom = async (params: {
    roomCode: string;
    studentName: string;
    studentClass: string;
    goalScore: number | null;
  }) => {
    setJoining(true);
    setJoinError("");
    setPracticeError("");
    try {
      const { exam, submission } = await examService.joinExamRoom({
        roomCode: params.roomCode,
        studentName: params.studentName,
        studentClass: params.studentClass,
      });
      setStudentName(params.studentName);
      setStudentClass(params.studentClass);
      setGoalScore(params.goalScore);
      setRunMode("official");
      setActiveLessonLabel(null);
      setActiveExam(exam);
      setActiveSubmission(submission);
      setGradedResult(null);
      setSessionMeta(undefined);
      setScreen("exam");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : "KHÔNG THỂ VÀO PHÒNG");
    } finally {
      setJoining(false);
    }
  };

  // Quick Practice / Lesson Study entry: strictly honors Admin lock, writes ZERO rows to Supabase
  const handleStartQuickPractice = async (
    config: QuickPracticeStartConfig & {
      studentName: string;
      studentClass: string;
      goalScore: number | null;
      lessonLabel?: string | null;
    }
  ) => {
    setStartingPractice(true);
    setPracticeError("");
    setJoinError("");
    try {
      // Re-verify live Admin status before opening Quick Practice
      const freshExam = await examService.getPublicExamByCode(config.exam.code);
      if (!freshExam || !freshExam.isLive) {
        setPracticeError("PHÒNG ĐANG KHÓA BỞI ADMIN");
        return;
      }
      const now = Date.now();
      if (freshExam.settings.openAt && now < Date.parse(freshExam.settings.openAt)) {
        setPracticeError("CHƯA ĐẾN GIỜ MỞ PHÒNG");
        return;
      }
      if (freshExam.settings.closeAt && now > Date.parse(freshExam.settings.closeAt)) {
        setPracticeError("PHÒNG ĐÃ HẾT GIỜ");
        return;
      }

      const freshQuestionMap = new Map(freshExam.questions.map((q) => [q.id, q]));
      const safeQuestions = config.questions
        .map((q) => freshQuestionMap.get(q.id))
        .filter((q): q is PublicExam["questions"][number] => Boolean(q));

      if (safeQuestions.length === 0) {
        setPracticeError("ĐỀ KHÔNG CÓ CÂU HỎI");
        return;
      }

      const slicedExam: PublicExam = {
        ...freshExam,
        questionCount: safeQuestions.length,
        questions: safeQuestions,
        settings: {
          ...freshExam.settings,
          durationMinutes: config.durationMinutes,
          shuffleQuestions: false,
        },
      };

      const syntheticSubmission: StudentSubmission = {
        id: `practice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        examId: freshExam.id,
        examCode: freshExam.code,
        studentUid: "local-practice",
        studentName:
          config.studentName ||
          (config.lessonLabel ? "Luyện theo bài" : "Ôn nhanh"),
        studentClass: config.studentClass || "",
        status: "in_progress",
        answers: {},
        flaggedIds: [],
        correctCount: 0,
        totalQuestions: safeQuestions.length,
        score: 0,
        durationSeconds: 0,
        tabLeaves: 0,
        startedAt: new Date().toISOString(),
      };

      if (config.studentName) setStudentName(config.studentName);
      if (config.studentClass) setStudentClass(config.studentClass);
      setGoalScore(config.goalScore);
      setRunMode("quick_practice");
      setActiveLessonLabel(config.lessonLabel ?? null);
      setActiveExam(slicedExam);
      setActiveSubmission(syntheticSubmission);
      setGradedResult(null);
      setSessionMeta(undefined);
      setScreen("exam");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setPracticeError(
        err instanceof Error ? err.message : "KHÔNG THỂ MỞ ÔN NHANH"
      );
    } finally {
      setStartingPractice(false);
    }
  };

  const handleExamComplete = (
    result: SubmitExamResult,
    meta: ExamSessionMeta
  ) => {
    setGradedResult(result);
    setSessionMeta(meta);
    setActiveSubmission(result.submission);
    setScreen("result");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleRetryExam = async () => {
    if (!activeExam) return;
    if (runMode === "quick_practice") {
      await handleStartQuickPractice({
        exam: activeExam,
        questions: activeExam.questions,
        durationMinutes: activeExam.settings.durationMinutes,
        selectionMode: "random",
        studentName:
          studentName || (activeLessonLabel ? "Luyện theo bài" : "Ôn nhanh"),
        studentClass,
        goalScore,
        lessonLabel: activeLessonLabel,
      });
      return;
    }

    await handleJoinRoom({
      roomCode: activeExam.code,
      studentName: studentName || "Thí sinh",
      studentClass: studentClass || "12A",
      goalScore,
    });
  };

  const handleGoHome = () => {
    setScreen("lobby");
    setJoinError("");
    setPracticeError("");
    void loadPublicExams();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const isFocusExam = screen === "exam";

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden">
      {!isFocusExam && (
        <TopPillNav
          onGoHome={handleGoHome}
          activeStudentLabel={studentName}
          activeStudentClass={studentClass}
        />
      )}

      <main className="relative z-10 flex-1 pb-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={`student-${screen}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22 }}
          >
            {screen === "lobby" && (
              <StudentLobby
                exams={exams}
                liveStudentCount={liveStudentCount}
                initialStudentName={studentName}
                initialStudentClass={studentClass}
                joining={joining}
                startingPractice={startingPractice}
                externalError={joinError}
                practiceError={practiceError}
                onJoinRoom={handleJoinRoom}
                onStartQuickPractice={handleStartQuickPractice}
              />
            )}

            {screen === "exam" && activeExam && activeSubmission && (
              <ExamSession
                exam={activeExam}
                submission={activeSubmission}
                mode={runMode}
                lessonLabel={activeLessonLabel}
                goalScore={goalScore}
                onComplete={handleExamComplete}
                onExitPractice={
                  runMode === "quick_practice" ? handleGoHome : undefined
                }
              />
            )}

            {screen === "result" && activeExam && gradedResult && (
              <ExamResult
                exam={activeExam}
                result={gradedResult}
                sessionMeta={sessionMeta}
                onBackToLobby={handleGoHome}
                onRetry={
                  runMode === "quick_practice" ||
                  activeExam.settings.maxAttempts !== 1
                    ? () => void handleRetryExam()
                    : undefined
                }
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {!isFocusExam && (
        <BottomPillBar
          onGoHome={handleGoHome}
          leftLabel="WITTOPIA · PHÒNG THI"
          rightLabel="ANTI-CHEAT"
        />
      )}
    </div>
  );
}
