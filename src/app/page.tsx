"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type {
  PublicExam,
  StudentSubmission,
  SubmitExamResult,
} from "@/lib/types";
import { examService } from "@/lib/examService";
import { SunlightOverlay } from "@/components/ui/SunlightOverlay";
import { TopPillNav } from "@/components/layout/TopPillNav";
import { BottomPillBar } from "@/components/layout/BottomPillBar";
import { StudentLobby } from "@/components/student/StudentLobby";
import { ExamSession } from "@/components/student/ExamSession";
import { ExamResult } from "@/components/student/ExamResult";

type StudentScreen = "lobby" | "exam" | "result";

export default function StudentPortalPage() {
  const [exams, setExams] = useState<PublicExam[]>([]);
  const [liveStudentCount, setLiveStudentCount] = useState(0);
  const [screen, setScreen] = useState<StudentScreen>("lobby");

  const [studentName, setStudentName] = useState("");
  const [studentClass, setStudentClass] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState("");

  const [activeExam, setActiveExam] = useState<PublicExam | null>(null);
  const [activeSubmission, setActiveSubmission] = useState<StudentSubmission | null>(null);
  const [gradedResult, setGradedResult] = useState<SubmitExamResult | null>(null);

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

  const handleJoinRoom = async (params: {
    roomCode: string;
    studentName: string;
    studentClass: string;
  }) => {
    setJoining(true);
    setJoinError("");
    try {
      const { exam, submission } = await examService.joinExamRoom(params);
      setStudentName(params.studentName);
      setStudentClass(params.studentClass);
      setActiveExam(exam);
      setActiveSubmission(submission);
      setGradedResult(null);
      setScreen("exam");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : "KHÔNG THỂ VÀO PHÒNG");
    } finally {
      setJoining(false);
    }
  };

  const handleExamComplete = (result: SubmitExamResult) => {
    setGradedResult(result);
    setActiveSubmission(result.submission);
    setScreen("result");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleRetryExam = async () => {
    if (!activeExam) return;
    await handleJoinRoom({
      roomCode: activeExam.code,
      studentName: studentName || "Thí sinh",
      studentClass: studentClass || "12A",
    });
  };

  const handleGoHome = () => {
    if (screen !== "exam") {
      setScreen("lobby");
      setJoinError("");
      void loadPublicExams();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const isFocusExam = screen === "exam";

  return (
    <div className="relative flex min-h-screen flex-col">
      <SunlightOverlay />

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
                externalError={joinError}
                onJoinRoom={handleJoinRoom}
              />
            )}

            {screen === "exam" && activeExam && activeSubmission && (
              <ExamSession
                exam={activeExam}
                submission={activeSubmission}
                onComplete={handleExamComplete}
              />
            )}

            {screen === "result" && activeExam && gradedResult && (
              <ExamResult
                exam={activeExam}
                result={gradedResult}
                onBackToLobby={handleGoHome}
                onRetry={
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
