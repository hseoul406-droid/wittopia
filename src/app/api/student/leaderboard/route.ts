import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getDemoStore } from "@/lib/supabase/demoStore";
import {
  DbExamRow,
  DbSubmissionRow,
  resolveStudentUid,
} from "@/lib/supabase/mappers";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type {
  PublicLeaderboardEntry,
  PublicLeaderboardResponse,
} from "@/lib/types";

interface RankableAttempt {
  id: string;
  studentUid: string;
  displayName: string;
  studentClass: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  durationSeconds: number;
  maxStreak: number;
  timestampMs: number;
}

/**
 * Anti-farming deduplication:
 * Keeps ONLY each student's FIRST official submitted attempt (earliest timestamp)
 * so retaking cannot inflate leaderboard ranks. Quick Practice never writes to `submissions`.
 */
function buildFirstAttemptLeaderboard(
  rows: RankableAttempt[],
  currentUid: string | null,
  currentSubmissionId: string | null
): {
  totalRanked: number;
  entries: PublicLeaderboardEntry[];
  currentUserEntry: PublicLeaderboardEntry | null;
} {
  const firstByStudent = new Map<string, RankableAttempt>();

  for (const row of rows) {
    const key = row.studentUid || row.id;
    const existing = firstByStudent.get(key);
    if (!existing || row.timestampMs < existing.timestampMs) {
      firstByStudent.set(key, row);
    }
  }

  const sorted = Array.from(firstByStudent.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.durationSeconds !== b.durationSeconds) {
      return a.durationSeconds - b.durationSeconds;
    }
    return a.timestampMs - b.timestampMs;
  });

  let currentUserEntry: PublicLeaderboardEntry | null = null;
  const allEntries: PublicLeaderboardEntry[] = sorted.map((item, idx) => {
    const isMe = Boolean(
      (currentUid && item.studentUid === currentUid) ||
        (currentSubmissionId && item.id === currentSubmissionId)
    );
    const entry: PublicLeaderboardEntry = {
      rank: idx + 1,
      displayName: item.displayName,
      ...(item.studentClass ? { studentClass: item.studentClass } : {}),
      score: item.score,
      correctCount: item.correctCount,
      totalQuestions: item.totalQuestions,
      durationSeconds: item.durationSeconds,
      maxStreak: item.maxStreak,
      isCurrentUser: isMe,
    };
    if (isMe) currentUserEntry = entry;
    return entry;
  });

  return {
    totalRanked: allEntries.length,
    entries: allEntries.slice(0, 50),
    currentUserEntry,
  };
}

/**
 * GET /api/student/leaderboard?examId=...&submissionId=...
 *
 * Security & Privacy:
 * - Checks `exam.public_leaderboard === true` on the server before querying peer scores.
 * - If OFF, returns `{ enabled: false, entries: [] }` with zero peer data leaked.
 * - If ON, returns ONLY sanitized display names, class, score, duration, and maxStreak
 *   (zero emails, zero UIDs, zero answers, zero proctoring logs).
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const examId = searchParams.get("examId")?.trim() ?? "";
  const submissionId = searchParams.get("submissionId")?.trim() || null;

  if (!examId) {
    return NextResponse.json({ error: "THIẾU MÃ ĐỀ" }, { status: 400 });
  }

  const { uid } = await resolveStudentUid(false);

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "THIẾU SERVICE KEY" }, { status: 500 });
    }

    const { data: examRow, error: examErr } = await admin
      .from("exams")
      .select("id, code, title, is_live, public_leaderboard")
      .eq("id", examId)
      .maybeSingle();

    if (examErr) {
      // If `public_leaderboard` column has not been migrated yet, treat safely as disabled
      if (examErr.code === "42703") {
        const disabledPayload: PublicLeaderboardResponse = {
          enabled: false,
          examCode: "",
          examTitle: "",
          totalRanked: 0,
          entries: [],
          currentUserEntry: null,
        };
        return NextResponse.json(disabledPayload);
      }
      return NextResponse.json({ error: "LỖI TẢI BXH" }, { status: 500 });
    }

    if (!examRow) {
      return NextResponse.json({ error: "KHÔNG TÌM THẤY ĐỀ" }, { status: 404 });
    }

    const typedExam = examRow as Pick<
      DbExamRow,
      "id" | "code" | "title" | "is_live" | "public_leaderboard"
    >;

    if (!typedExam.public_leaderboard) {
      const hiddenPayload: PublicLeaderboardResponse = {
        enabled: false,
        examCode: typedExam.code,
        examTitle: typedExam.title,
        totalRanked: 0,
        entries: [],
        currentUserEntry: null,
      };
      return NextResponse.json(hiddenPayload);
    }

    // Query only official submitted rows (Quick Practice never writes to `submissions`)
    let subRows: Partial<DbSubmissionRow>[] = [];
    const primaryRes = await admin
      .from("submissions")
      .select(
        "id, student_uid, student_name, student_class, score, correct_count, total_questions, duration_seconds, max_streak, started_at, submitted_at"
      )
      .eq("exam_id", examId)
      .eq("status", "submitted");

    if (primaryRes.error?.code === "42703") {
      // Graceful fallback if `max_streak` column hasn't been added yet
      const fallbackRes = await admin
        .from("submissions")
        .select(
          "id, student_uid, student_name, student_class, score, correct_count, total_questions, duration_seconds, started_at, submitted_at"
        )
        .eq("exam_id", examId)
        .eq("status", "submitted");
      if (fallbackRes.error) {
        return NextResponse.json({ error: "LỖI TẢI BXH" }, { status: 500 });
      }
      subRows = (fallbackRes.data as Partial<DbSubmissionRow>[] | null) ?? [];
    } else if (primaryRes.error) {
      return NextResponse.json({ error: "LỖI TẢI BXH" }, { status: 500 });
    } else {
      subRows = (primaryRes.data as Partial<DbSubmissionRow>[] | null) ?? [];
    }

    const rankable: RankableAttempt[] = subRows.map((r) => ({
      id: r.id ?? "",
      studentUid: r.student_uid ?? "",
      displayName: r.student_name ?? "Thí sinh",
      studentClass: r.student_class ?? "",
      score: Number(r.score ?? 0),
      correctCount: Number(r.correct_count ?? 0),
      totalQuestions: Number(r.total_questions ?? 0),
      durationSeconds: Number(r.duration_seconds ?? 0),
      maxStreak: Number(r.max_streak ?? 0),
      timestampMs: Date.parse(r.submitted_at || r.started_at || "") || 0,
    }));

    const { totalRanked, entries, currentUserEntry } = buildFirstAttemptLeaderboard(
      rankable,
      uid,
      submissionId
    );

    const payload: PublicLeaderboardResponse = {
      enabled: true,
      examCode: typedExam.code,
      examTitle: typedExam.title,
      totalRanked,
      entries,
      currentUserEntry,
    };

    return NextResponse.json(payload);
  }

  // DEMO MODE
  const store = getDemoStore();
  const exam = store.exams.find((e) => e.id === examId);
  if (!exam) {
    return NextResponse.json({ error: "KHÔNG TÌM THẤY ĐỀ" }, { status: 404 });
  }

  if (!exam.settings.publicLeaderboard) {
    const hiddenPayload: PublicLeaderboardResponse = {
      enabled: false,
      examCode: exam.code,
      examTitle: exam.title,
      totalRanked: 0,
      entries: [],
      currentUserEntry: null,
    };
    return NextResponse.json(hiddenPayload);
  }

  const submitted = store.submissions.filter(
    (s) => s.examId === examId && s.status === "submitted"
  );

  const rankable: RankableAttempt[] = submitted.map((s) => ({
    id: s.id,
    studentUid: s.studentUid,
    displayName: s.studentName,
    studentClass: s.studentClass,
    score: s.score,
    correctCount: s.correctCount,
    totalQuestions: s.totalQuestions,
    durationSeconds: s.durationSeconds,
    maxStreak: s.maxStreak ?? 0,
    timestampMs: Date.parse(s.submittedAt || s.startedAt) || 0,
  }));

  const { totalRanked, entries, currentUserEntry } = buildFirstAttemptLeaderboard(
    rankable,
    uid,
    submissionId
  );

  const payload: PublicLeaderboardResponse = {
    enabled: true,
    examCode: exam.code,
    examTitle: exam.title,
    totalRanked,
    entries,
    currentUserEntry,
  };

  return NextResponse.json(payload);
}
