import { getSupabaseBrowserClient } from "./supabase/client";
import { isSupabaseConfigured } from "./supabase/config";
import type {
  ClassifyLessonsResponse,
  Exam,
  InstantCheckResult,
  ParseExamResponse,
  PublicExam,
  PublicLeaderboardResponse,
  RoomStats,
  ScoreBucket,
  StudentAnswersMap,
  StudentAnswerValue,
  StudentSubmission,
  SubmitExamResult,
  TeacherProfile,
} from "./types";

const SYNC_CHANNEL = "quzia_realtime_sync";

function broadcastLocalSync(): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  try {
    const ch = new BroadcastChannel(SYNC_CHANNEL);
    ch.postMessage({ ts: Date.now() });
    ch.close();
  } catch {
    // Ignore unsupported environments
  }
}

export class ApiError extends Error {
  status: number;
  code?: string;
  detail?: string;

  constructor(message: string, status: number, code?: string, detail?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
    detail?: string;
  };
  if (!res.ok) {
    const msg = typeof data.error === "string" ? data.error : "LỖI KẾT NỐI";
    throw new ApiError(msg, res.status, data.code, data.detail);
  }
  return data as T;
}

class QuziaExamService {
  /**
   * Ensures every Student has a Supabase Anonymous Auth session
   * before entering a room (prevents spam & enforces attempt limits).
   */
  async ensureAnonymousStudentSession(): Promise<void> {
    if (!isSupabaseConfigured()) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      const { error } = await supabase.auth.signInAnonymously();
      if (error) {
        throw new Error("BẬT ANONYMOUS AUTH");
      }
    }
  }

  // ==========================================
  // STUDENT PUBLIC API (ZERO `correctOption`)
  // ==========================================

  async getPublicLiveExams(): Promise<{
    exams: PublicExam[];
    liveStudentCount: number;
  }> {
    const res = await fetch("/api/student/exams", { cache: "no-store" });
    return parseJson<{ exams: PublicExam[]; liveStudentCount: number }>(res);
  }

  async getPublicExamByCode(code: string): Promise<PublicExam | null> {
    const clean = code.trim().toUpperCase();
    if (!clean) return null;
    const res = await fetch(
      `/api/student/exams?code=${encodeURIComponent(clean)}`,
      { cache: "no-store" }
    );
    const data = await parseJson<{ exams: PublicExam[]; liveStudentCount: number }>(res);
    return data.exams[0] ?? null;
  }

  /**
   * Read-only single-question grading for instant feedback & Combo Streak.
   * Respects Admin room lock & answer lock (`showAnswersAfterSubmit`).
   */
  async checkSingleAnswer(params: {
    examId: string;
    questionId: string;
    studentAnswer: StudentAnswerValue;
  }): Promise<InstantCheckResult> {
    const res = await fetch("/api/student/check-answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "check_one",
        examId: params.examId,
        questionId: params.questionId,
        studentAnswer: params.studentAnswer,
      }),
    });
    return parseJson<InstantCheckResult>(res);
  }

  /**
   * Read-only Quick Practice final grading (writes NOTHING to Supabase `submissions`).
   */
  async gradeQuickPractice(params: {
    examId: string;
    questionIds: string[];
    answers: StudentAnswersMap;
    durationSeconds: number;
    studentName?: string;
    studentClass?: string;
  }): Promise<SubmitExamResult> {
    const res = await fetch("/api/student/check-answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "grade_practice",
        ...params,
      }),
    });
    return parseJson<SubmitExamResult>(res);
  }

  async joinExamRoom(params: {
    roomCode: string;
    studentName: string;
    studentClass: string;
  }): Promise<{ exam: PublicExam; submission: StudentSubmission }> {
    await this.ensureAnonymousStudentSession();

    const res = await fetch("/api/student/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });

    const payload = await parseJson<{
      exam: PublicExam;
      submission: StudentSubmission;
    }>(res);
    broadcastLocalSync();
    return payload;
  }

  async syncStudentProgress(params: {
    submissionId: string;
    answers?: StudentAnswersMap;
    flaggedIds?: string[];
    tabLeaves?: number;
    durationSeconds?: number;
  }): Promise<void> {
    const res = await fetch("/api/student/progress", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    if (res.ok) {
      broadcastLocalSync();
    }
  }

  /**
   * Submits student answers to `/api/submit-exam` for authoritative
   * server-side grading against protected `question_answers`.
   */
  async submitExam(params: {
    submissionId: string;
    examId: string;
    answers: StudentAnswersMap;
    flaggedIds: string[];
    durationSeconds: number;
    tabLeaves: number;
    maxStreak?: number;
  }): Promise<SubmitExamResult> {
    const res = await fetch("/api/submit-exam", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });

    const result = await parseJson<SubmitExamResult>(res);
    broadcastLocalSync();
    return result;
  }

  /**
   * Fetches sanitized Public Leaderboard for a room (returns `{ enabled: false }` if Admin turned it off).
   */
  async getPublicLeaderboard(
    examId: string,
    submissionId?: string
  ): Promise<PublicLeaderboardResponse> {
    const qs = new URLSearchParams({ examId });
    if (submissionId) qs.set("submissionId", submissionId);
    const res = await fetch(`/api/student/leaderboard?${qs.toString()}`, {
      cache: "no-store",
    });
    return parseJson<PublicLeaderboardResponse>(res);
  }

  // ==========================================
  // TEACHER AUTH & ADMIN API (PROTECTED)
  // ==========================================

  async getTeacherSession(): Promise<{
    authenticated: boolean;
    teacher: TeacherProfile | null;
    mode: "supabase" | "demo";
  }> {
    const res = await fetch("/api/auth/teacher", { cache: "no-store" });
    return parseJson(res);
  }

  async signInTeacherEmail(
    email: string,
    password: string
  ): Promise<{ ok: boolean; teacher: TeacherProfile }> {
    const res = await fetch("/api/auth/teacher", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    return parseJson(res);
  }

  async signInTeacherGoogle(): Promise<void> {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      throw new Error("CHƯA GẮN SUPABASE");
    }
    const redirectTo = `${window.location.origin}/auth/callback`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    if (error) {
      throw new Error("LỖI GOOGLE AUTH");
    }
  }

  async signOutTeacher(): Promise<void> {
    await fetch("/api/auth/teacher", { method: "DELETE" });
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
  }

  async getTeacherExams(): Promise<Exam[]> {
    const res = await fetch("/api/teacher/exams", { cache: "no-store" });
    const data = await parseJson<{ exams: Exam[] }>(res);
    return data.exams;
  }

  async saveTeacherExam(exam: Exam): Promise<Exam> {
    const res = await fetch("/api/teacher/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(exam),
    });
    const data = await parseJson<{ exam: Exam }>(res);
    broadcastLocalSync();
    return data.exam;
  }

  async toggleExamLive(id: string): Promise<boolean> {
    const res = await fetch("/api/teacher/exams", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "toggle_live" }),
    });
    const data = await parseJson<{ isLive: boolean }>(res);
    broadcastLocalSync();
    return data.isLive;
  }

  async toggleExamPublicLeaderboard(id: string): Promise<boolean> {
    const res = await fetch("/api/teacher/exams", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "toggle_public_leaderboard" }),
    });
    const data = await parseJson<{ publicLeaderboard: boolean }>(res);
    broadcastLocalSync();
    return data.publicLeaderboard;
  }

  async deleteTeacherExam(id: string): Promise<void> {
    const res = await fetch(`/api/teacher/exams?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await parseJson(res);
    broadcastLocalSync();
  }

  async getTeacherSubmissions(examId?: string): Promise<StudentSubmission[]> {
    const url = examId
      ? `/api/teacher/submissions?examId=${encodeURIComponent(examId)}`
      : "/api/teacher/submissions";
    const res = await fetch(url, { cache: "no-store" });
    const data = await parseJson<{ submissions: StudentSubmission[] }>(res);
    return data.submissions;
  }

  async deleteSubmission(submissionId: string): Promise<void> {
    const res = await fetch(
      `/api/teacher/submissions?id=${encodeURIComponent(submissionId)}`,
      { method: "DELETE" }
    );
    await parseJson(res);
    broadcastLocalSync();
  }

  async resetDemoData(): Promise<void> {
    const res = await fetch("/api/teacher/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset_demo" }),
    });
    await parseJson(res);
    broadcastLocalSync();
  }

  /**
   * Sends PDF / DOCX / TXT file or pasted text to protected `/api/parse-exam`
   * (Gemini Structured Output + mammoth).
   */
  async parseExamWithAI(params: {
    file?: File | null;
    rawText?: string;
    aiSolve: boolean;
  }): Promise<ParseExamResponse> {
    const formData = new FormData();
    formData.set("aiSolve", String(params.aiSolve));
    if (params.file) {
      formData.set("file", params.file);
    } else if (params.rawText) {
      formData.set("rawText", params.rawText);
    }

    const res = await fetch("/api/parse-exam", {
      method: "POST",
      body: formData,
    });
    return parseJson<ParseExamResponse>(res);
  }

  /**
   * Calls protected `/api/teacher/classify-lessons` to analyze and tag every question
   * in a new or existing long exam (150-200+ questions) with consistent `lesson` labels.
   */
  async classifyExamLessons(params: {
    examTitle?: string;
    subject?: string;
    questions: {
      index: number;
      text: string;
      passage?: string | null;
      currentLesson?: string | null;
    }[];
  }): Promise<ClassifyLessonsResponse> {
    const res = await fetch("/api/teacher/classify-lessons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        examTitle: params.examTitle,
        subject: params.subject,
        questions: params.questions.map((q) => ({
          index: q.index,
          text: q.text,
          ...(q.passage ? { passage: q.passage } : {}),
          ...(q.currentLesson ? { currentLesson: q.currentLesson } : {}),
        })),
      }),
    });
    return parseJson<ClassifyLessonsResponse>(res);
  }

  /**
   * Uploads a question diagram/image (file picker or Ctrl+V clipboard paste)
   * to Supabase Storage (`exam-images`) via `/api/teacher/upload-image`.
   */
  async uploadQuestionImage(file: File): Promise<string> {
    const formData = new FormData();
    formData.set("file", file);
    const res = await fetch("/api/teacher/upload-image", {
      method: "POST",
      body: formData,
    });
    const data = await parseJson<{ url: string }>(res);
    return data.url;
  }

  /**
   * Real-time subscription for Teacher Dashboard:
   * - Supabase mode: subscribes to Postgres Realtime (`submissions` + `exams`)
   * - Demo mode: BroadcastChannel + gentle background sync
   */
  subscribeTeacherRealtime(
    onUpdate: () => void,
    onStatusChange?: (connected: boolean) => void
  ): () => void {
    const supabase = getSupabaseBrowserClient();

    if (supabase) {
      const channel = supabase
        .channel("quzia-teacher-realtime")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "submissions" },
          () => onUpdate()
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "exams" },
          () => onUpdate()
        )
        .subscribe((status) => {
          onStatusChange?.(status === "SUBSCRIBED");
        });

      return () => {
        void supabase.removeChannel(channel);
      };
    }

    // Local multi-tab live sync fallback when Supabase isn't configured yet
    onStatusChange?.(true);
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      bc = new BroadcastChannel(SYNC_CHANNEL);
      bc.onmessage = () => onUpdate();
    }
    const timer = window.setInterval(() => onUpdate(), 3000);

    return () => {
      window.clearInterval(timer);
      bc?.close();
    };
  }

  /**
   * Real-time live exam list listener for Student Lobby.
   */
  subscribePublicExams(onUpdate: () => void): () => void {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const channel = supabase
        .channel("quzia-public-exams")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "exams" },
          () => onUpdate()
        )
        .subscribe();

      return () => {
        void supabase.removeChannel(channel);
      };
    }

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      bc = new BroadcastChannel(SYNC_CHANNEL);
      bc.onmessage = () => onUpdate();
    }
    return () => bc?.close();
  }
}

export const examService = new QuziaExamService();

/**
 * Computes room-level analytics & Recharts score distribution buckets.
 */
export function computeRoomStats(submissions: StudentSubmission[]): RoomStats {
  const activeCount = submissions.filter((s) => s.status === "in_progress").length;
  const submitted = submissions.filter((s) => s.status === "submitted");
  const submittedCount = submitted.length;
  const totalTabLeaves = submissions.reduce((acc, s) => acc + s.tabLeaves, 0);

  const scores = submitted.map((s) => s.score);
  const averageScore =
    scores.length > 0
      ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
      : 0;
  const highestScore = scores.length > 0 ? Math.max(...scores) : 0;

  const distribution: ScoreBucket[] = [
    { range: "0–2", count: 0, min: 0, max: 2 },
    { range: "2–4", count: 0, min: 2, max: 4 },
    { range: "4–6", count: 0, min: 4, max: 6 },
    { range: "6–8", count: 0, min: 6, max: 8 },
    { range: "8–10", count: 0, min: 8, max: 10.01 },
  ];

  for (const s of submitted) {
    const bucket = distribution.find((b) => s.score >= b.min && s.score < b.max);
    if (bucket) bucket.count += 1;
  }

  return {
    activeCount,
    submittedCount,
    averageScore,
    highestScore,
    totalTabLeaves,
    distribution,
  };
}

export function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatScore(score: number): string {
  return Number.isInteger(score) ? `${score}.0` : String(Math.round(score * 100) / 100);
}

export function generateRoomCode(prefix = "QZ"): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix.slice(0, 2).toUpperCase()}${suffix}`;
}

/**
 * Exports leaderboard to UTF-8 BOM CSV for seamless Excel compatibility with Vietnamese.
 */
export function exportSubmissionsToCSV(
  exam: Exam,
  submissions: StudentSubmission[]
): void {
  if (typeof window === "undefined") return;

  const sorted = [...submissions].sort((a, b) => {
    if (a.status !== b.status) return a.status === "submitted" ? -1 : 1;
    if (b.score !== a.score) return b.score - a.score;
    return a.durationSeconds - b.durationSeconds;
  });

  const header = [
    "Hạng",
    "Họ tên",
    "Lớp",
    "Trạng thái",
    "Điểm",
    "Đúng",
    "Tổng câu",
    "Thời gian",
    "Rời tab",
  ];
  const rows = sorted.map((s, idx) => [
    s.status === "submitted" ? `#${idx + 1}` : "LIVE",
    `"${s.studentName.replace(/"/g, '""')}"`,
    `"${(s.studentClass || "").replace(/"/g, '""')}"`,
    s.status === "submitted" ? "Đã nộp" : "Đang làm",
    s.status === "submitted" ? formatScore(s.score) : "--",
    String(s.correctCount),
    String(s.totalQuestions),
    formatSeconds(s.durationSeconds),
    String(s.tabLeaves),
  ]);

  const csvContent =
    "\uFEFF" + [header.join(","), ...rows.map((r) => r.join(","))].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `WITTOPIA_${exam.code}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
