"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, RotateCcw } from "lucide-react";
import type { Exam, StudentSubmission, TeacherProfile } from "@/lib/types";
import { ApiError, examService } from "@/lib/examService";
import { TeacherTopNav } from "@/components/layout/TeacherTopNav";
import { BottomPillBar } from "@/components/layout/BottomPillBar";
import { TeacherDashboard } from "./TeacherDashboard";
import { ExamCreatorModal } from "./ExamCreatorModal";

interface TeacherWorkspaceProps {
  teacher: TeacherProfile;
}

export function TeacherWorkspace({ teacher }: TeacherWorkspaceProps) {
  const router = useRouter();
  const [exams, setExams] = useState<Exam[]>([]);
  const [submissions, setSubmissions] = useState<StudentSubmission[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{
    message: string;
    detail?: string;
  } | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const [creatorOpen, setCreatorOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [autoClassifyOnOpen, setAutoClassifyOnOpen] = useState(false);

  const fetchAll = useCallback(async () => {
    try {
      const [loadedExams, loadedSubs] = await Promise.all([
        examService.getTeacherExams(),
        examService.getTeacherSubmissions(),
      ]);
      setLoadError(null);
      setExams(loadedExams);
      setSubmissions(loadedSubs);
      setSelectedExamId((prev) =>
        loadedExams.some((e) => e.id === prev) ? prev : loadedExams[0]?.id ?? ""
      );
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        router.replace("/");
        return;
      }
      // Do NOT kick teacher out on HTTP 500 / DB errors — show diagnostic banner
      console.error("[TeacherWorkspace] fetchAll failed:", err);
      const message = err instanceof Error ? err.message : "LỖI TẢI DỮ LIỆU";
      const detail =
        err instanceof ApiError
          ? [err.code, err.detail].filter(Boolean).join(" · ")
          : undefined;
      setLoadError({ message, detail });
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void fetchAll();
    const unsub = examService.subscribeTeacherRealtime(
      () => {
        void fetchAll();
      },
      (connected) => setRealtimeConnected(connected)
    );
    return unsub;
  }, [fetchAll]);

  const handleSaveExam = async (exam: Exam) => {
    const saved = await examService.saveTeacherExam(exam);
    await fetchAll();
    setSelectedExamId(saved.id);
  };

  const handleSaveSplitExams = async (splitExams: Exam[]) => {
    let firstSavedId = "";
    for (const childExam of splitExams) {
      const saved = await examService.saveTeacherExam(childExam);
      if (!firstSavedId) firstSavedId = saved.id;
    }
    await fetchAll();
    if (firstSavedId) setSelectedExamId(firstSavedId);
  };

  const handleDeleteExam = async (examId: string) => {
    await examService.deleteTeacherExam(examId);
    await fetchAll();
  };

  const handleToggleLive = async (examId: string) => {
    await examService.toggleExamLive(examId);
    await fetchAll();
  };

  const handleTogglePublicLeaderboard = async (examId: string) => {
    try {
      await examService.toggleExamPublicLeaderboard(examId);
      setLoadError(null);
      await fetchAll();
    } catch (err) {
      const message = err instanceof Error ? err.message : "LỖI BẬT/TẮT BXH";
      const detail =
        err instanceof ApiError
          ? [err.code, err.detail].filter(Boolean).join(" · ")
          : undefined;
      setLoadError({ message, detail });
    }
  };

  const handleDeleteSubmission = async (submissionId: string) => {
    await examService.deleteSubmission(submissionId);
    await fetchAll();
  };

  const handleResetDemo = async () => {
    await examService.resetDemoData();
    await fetchAll();
  };

  const handleSignOut = async () => {
    await examService.signOutTeacher();
    router.replace("/");
    router.refresh();
  };

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden">
      <TeacherTopNav
        teacher={teacher}
        realtimeConnected={realtimeConnected}
        onOpenCreateExam={() => {
          setEditingExam(null);
          setAutoClassifyOnOpen(false);
          setCreatorOpen(true);
        }}
        onSignOut={() => void handleSignOut()}
      />

      <main className="relative z-10 flex-1 pb-6">
        {loadError && (
          <div className="mx-auto mt-6 w-full max-w-6xl px-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FB7185]/40 bg-[#9F1239] px-5 py-3.5 text-[#FFE4E6] shadow-lg">
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#FDE047]" />
                <span className="text-xs font-bold uppercase tracking-[0.16em]">
                  {loadError.message}
                </span>
                {loadError.detail && (
                  <span className="truncate font-mono text-[11px] text-white/85">
                    ({loadError.detail})
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => void fetchAll()}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#9F1239] hover:bg-[#FFE4E6]"
              >
                <RotateCcw className="h-3 w-3" />
                THỬ LẠI
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="mx-auto mt-10 w-full max-w-6xl space-y-6 px-4 sm:px-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="h-72 animate-pulse rounded-[30px] bg-[#043F41]/15 lg:col-span-6" />
              <div className="h-72 animate-pulse rounded-[30px] bg-[#043F41]/15 lg:col-span-6" />
            </div>
            <div className="h-64 animate-pulse rounded-[30px] bg-[#043F41]/15" />
          </div>
        ) : (
          <TeacherDashboard
            exams={exams}
            submissions={submissions}
            selectedExamId={selectedExamId}
            isDemoMode={teacher.mode === "demo"}
            onSelectExam={setSelectedExamId}
            onOpenCreate={() => {
              setEditingExam(null);
              setAutoClassifyOnOpen(false);
              setCreatorOpen(true);
            }}
            onOpenEdit={(exam) => {
              setEditingExam(exam);
              setAutoClassifyOnOpen(false);
              setCreatorOpen(true);
            }}
            onOpenSplitByLesson={(exam) => {
              setEditingExam(exam);
              setAutoClassifyOnOpen(true);
              setCreatorOpen(true);
            }}
            onToggleLive={handleToggleLive}
            onTogglePublicLeaderboard={handleTogglePublicLeaderboard}
            onDeleteSubmission={handleDeleteSubmission}
            onResetDemo={teacher.mode === "demo" ? handleResetDemo : undefined}
          />
        )}
      </main>

      <BottomPillBar
        onGoHome={() => router.push("/")}
        leftLabel="WITTOPIA · QUẢN TRỊ"
        rightLabel={teacher.mode === "supabase" ? "SUPABASE LIVE" : "LOCAL PREVIEW"}
      />

      <ExamCreatorModal
        key={
          editingExam
            ? `${editingExam.id}-${autoClassifyOnOpen ? "split" : "edit"}`
            : creatorOpen
            ? "new-exam"
            : "closed"
        }
        open={creatorOpen}
        editingExam={editingExam}
        existingExamCodes={exams.map((e) => e.code)}
        autoClassifyOnOpen={autoClassifyOnOpen}
        onClose={() => {
          setCreatorOpen(false);
          setAutoClassifyOnOpen(false);
        }}
        onSave={handleSaveExam}
        onSaveMany={handleSaveSplitExams}
        onDelete={handleDeleteExam}
      />
    </div>
  );
}
