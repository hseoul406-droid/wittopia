import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getDemoStore } from "@/lib/supabase/demoStore";
import {
  DbAnswerRow,
  DbExamRow,
  DbQuestionRow,
  DbSubmissionRow,
  mapDbSubmission,
  resolveStudentUid,
} from "@/lib/supabase/mappers";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { gradeSingleQuestion } from "@/lib/grading";
import type {
  GradedQuestionReview,
  QuestionType,
  StudentAnswersMap,
  SubmitExamResult,
} from "@/lib/types";

/**
 * POST /api/submit-exam
 * Authoritative Server-Side Grading for all 3 formats:
 * - MCQ (exact match)
 * - TRUE_FALSE (progressive 0.1 / 0.25 / 0.5 / 1.0 ladder)
 * - SHORT_ANSWER (whitespace + comma/dot decimal tolerant match)
 */
export async function POST(request: Request) {
  let body: {
    submissionId?: string;
    examId?: string;
    answers?: StudentAnswersMap;
    flaggedIds?: string[];
    durationSeconds?: number;
    tabLeaves?: number;
    maxStreak?: number;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "DỮ LIỆU LỖI" }, { status: 400 });
  }

  const { submissionId, examId } = body;
  if (!submissionId || !examId) {
    return NextResponse.json({ error: "THIẾU THÔNG TIN" }, { status: 400 });
  }

  const { uid } = await resolveStudentUid(false);
  if (!uid) {
    return NextResponse.json({ error: "CHƯA XÁC THỰC" }, { status: 401 });
  }

  const submittedAnswers: StudentAnswersMap =
    body.answers && typeof body.answers === "object" ? body.answers : {};
  const flaggedIds = Array.isArray(body.flaggedIds) ? body.flaggedIds : [];
  const safeDuration = Math.max(1, Math.floor(Number(body.durationSeconds ?? 1)));
  const incomingTabLeaves = Math.max(0, Math.floor(Number(body.tabLeaves ?? 0)));
  const incomingMaxStreak = Math.max(0, Math.floor(Number(body.maxStreak ?? 0)));

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "THIẾU SERVICE KEY" }, { status: 500 });
    }

    const { data: subRow } = await admin
      .from("submissions")
      .select("*")
      .eq("id", submissionId)
      .maybeSingle();

    if (!subRow) {
      return NextResponse.json({ error: "KHÔNG TÌM THẤY BÀI" }, { status: 404 });
    }

    const existingSub = subRow as DbSubmissionRow;
    if (existingSub.student_uid !== uid || existingSub.exam_id !== examId) {
      return NextResponse.json({ error: "KHÔNG CÓ QUYỀN" }, { status: 403 });
    }

    const [
      { data: examRow, error: examErr },
      { data: questionRows, error: qErr },
      { data: answerRows, error: aErr },
    ] = await Promise.all([
      admin.from("exams").select("*").eq("id", examId).single(),
      admin
        .from("questions")
        .select("*")
        .eq("exam_id", examId)
        .order("order_index", { ascending: true }),
      admin.from("question_answers").select("*").eq("exam_id", examId),
    ]);

    if (examErr || qErr || aErr || !examRow || !questionRows) {
      console.error("[/api/submit-exam] query error:", { examErr, qErr, aErr });
      return NextResponse.json(
        {
          error: "KHÔNG TÌM THẤY ĐỀ",
          code: (examErr || qErr || aErr)?.code,
          detail: (examErr || qErr || aErr)?.message,
        },
        { status: examErr || qErr || aErr ? 500 : 404 }
      );
    }

    const typedExam = examRow as DbExamRow;
    const secretMap = new Map<string, DbAnswerRow>();
    for (const row of (answerRows as DbAnswerRow[] | null) ?? []) {
      secretMap.set(row.question_id, row);
    }

    const effectiveAnswers: StudentAnswersMap =
      existingSub.status === "submitted"
        ? existingSub.answers ?? {}
        : submittedAnswers;

    let fullCorrectCount = 0;
    let totalEarnedCredit = 0;

    const review: GradedQuestionReview[] = (questionRows as Pick<DbQuestionRow, "id" | "question_type">[]).map(
      (q) => {
        const qType: QuestionType = q.question_type || "MCQ";
        const secret = secretMap.get(q.id);
        const studentAnswer = effectiveAnswers[q.id];
        const { isCorrect, earnedCredit } = gradeSingleQuestion(qType, studentAnswer, {
          correctOption: secret?.correct_option ?? null,
          trueFalseAnswers: secret?.true_false_answers ?? null,
          shortAnswers: secret?.short_answers ?? null,
        });

        if (isCorrect) fullCorrectCount += 1;
        totalEarnedCredit += earnedCredit;

        return {
          questionId: q.id,
          type: qType,
          studentAnswer,
          isCorrect,
          earnedCredit,
          ...(typedExam.show_answers_after_submit && secret
            ? {
                correctOption: secret.correct_option ?? null,
                ...(secret.true_false_answers
                  ? { trueFalseAnswers: secret.true_false_answers }
                  : {}),
                ...(secret.short_answers ? { shortAnswers: secret.short_answers } : {}),
                ...(secret.explanation ? { explanation: secret.explanation } : {}),
              }
            : {}),
        };
      }
    );

    const totalQuestions = questionRows.length || 1;
    const score = Math.round((totalEarnedCredit / totalQuestions) * 1000) / 100;
    const finalTabLeaves = Math.max(existingSub.tab_leaves ?? 0, incomingTabLeaves);

    let finalSubmissionRow = existingSub;

    if (existingSub.status === "in_progress") {
      const baseUpdate = {
        status: "submitted",
        answers: effectiveAnswers,
        flagged_ids: flaggedIds,
        correct_count: fullCorrectCount,
        total_questions: questionRows.length,
        score,
        duration_seconds: safeDuration,
        tab_leaves: finalTabLeaves,
        submitted_at: new Date().toISOString(),
      };

      let { data: updated, error: updateErr } = await admin
        .from("submissions")
        .update({ ...baseUpdate, max_streak: incomingMaxStreak })
        .eq("id", submissionId)
        .select("*")
        .single();

      // Graceful fallback if `max_streak` column hasn't been added yet
      if (updateErr?.code === "42703") {
        const retry = await admin
          .from("submissions")
          .update(baseUpdate)
          .eq("id", submissionId)
          .select("*")
          .single();
        updated = retry.data;
        updateErr = retry.error;
      }

      if (updateErr || !updated) {
        return NextResponse.json({ error: "LỖI CHẤM ĐIỂM" }, { status: 500 });
      }
      finalSubmissionRow = updated as DbSubmissionRow;
    }

    let rank = 0;
    if (typedExam.public_leaderboard) {
      const { data: peerRows } = await admin
        .from("submissions")
        .select("id, student_uid, score, duration_seconds, started_at, submitted_at")
        .eq("exam_id", examId)
        .eq("status", "submitted");

      // Anti-farming: rank only each student's FIRST official submitted attempt
      const firstByStudent = new Map<
        string,
        { id: string; score: number; durationSeconds: number; ts: number }
      >();
      for (const p of peerRows ?? []) {
        const ts = Date.parse(p.submitted_at || p.started_at || "") || 0;
        const key = p.student_uid || p.id;
        const existing = firstByStudent.get(key);
        if (!existing || ts < existing.ts) {
          firstByStudent.set(key, {
            id: p.id,
            score: Number(p.score),
            durationSeconds: Number(p.duration_seconds),
            ts,
          });
        }
      }

      const sortedPeers = Array.from(firstByStudent.values()).sort((a, b) => {
        const diff = b.score - a.score;
        if (diff !== 0) return diff;
        if (a.durationSeconds !== b.durationSeconds) {
          return a.durationSeconds - b.durationSeconds;
        }
        return a.ts - b.ts;
      });
      const myFirst = firstByStudent.get(finalSubmissionRow.student_uid);
      const rankIdx = sortedPeers.findIndex(
        (p) => p.id === (myFirst?.id ?? finalSubmissionRow.id)
      );
      rank = rankIdx >= 0 ? rankIdx + 1 : 0;
    }

    const payload: SubmitExamResult = {
      submission: mapDbSubmission(finalSubmissionRow),
      rank,
      showAnswers: typedExam.show_answers_after_submit,
      review,
    };

    return NextResponse.json(payload);
  }

  // DEMO MODE SERVER-SIDE GRADING
  const store = getDemoStore();
  const exam = store.exams.find((e) => e.id === examId);
  const sub = store.submissions.find((s) => s.id === submissionId);

  if (!exam || !sub) {
    return NextResponse.json({ error: "KHÔNG TÌM THẤY BÀI" }, { status: 404 });
  }
  if (sub.studentUid !== uid) {
    return NextResponse.json({ error: "KHÔNG CÓ QUYỀN" }, { status: 403 });
  }

  const effectiveAnswers =
    sub.status === "submitted" ? sub.answers : submittedAnswers;

  let fullCorrectCount = 0;
  let totalEarnedCredit = 0;

  const review: GradedQuestionReview[] = exam.questions.map((q) => {
    const qType = q.type || "MCQ";
    const studentAnswer = effectiveAnswers[q.id];
    const { isCorrect, earnedCredit } = gradeSingleQuestion(qType, studentAnswer, {
      correctOption: q.correctOption ?? null,
      trueFalseAnswers: q.trueFalseAnswers ?? null,
      shortAnswers: q.shortAnswers ?? null,
    });

    if (isCorrect) fullCorrectCount += 1;
    totalEarnedCredit += earnedCredit;

    return {
      questionId: q.id,
      type: qType,
      studentAnswer,
      isCorrect,
      earnedCredit,
      ...(exam.settings.showAnswersAfterSubmit
        ? {
            correctOption: q.correctOption ?? null,
            ...(q.trueFalseAnswers ? { trueFalseAnswers: q.trueFalseAnswers } : {}),
            ...(q.shortAnswers ? { shortAnswers: q.shortAnswers } : {}),
            ...(q.explanation ? { explanation: q.explanation } : {}),
          }
        : {}),
    };
  });

  if (sub.status === "in_progress") {
    const total = exam.questions.length || 1;
    sub.status = "submitted";
    sub.answers = effectiveAnswers;
    sub.flaggedIds = flaggedIds;
    sub.correctCount = fullCorrectCount;
    sub.totalQuestions = exam.questions.length;
    sub.score = Math.round((totalEarnedCredit / total) * 1000) / 100;
    sub.durationSeconds = safeDuration;
    sub.tabLeaves = Math.max(sub.tabLeaves, incomingTabLeaves);
    sub.maxStreak = Math.max(sub.maxStreak ?? 0, incomingMaxStreak);
    sub.submittedAt = new Date().toISOString();
  }

  let rank = 0;
  if (exam.settings.publicLeaderboard) {
    const firstByStudent = new Map<string, (typeof store.submissions)[number]>();
    for (const s of store.submissions) {
      if (s.examId !== examId || s.status !== "submitted") continue;
      const existing = firstByStudent.get(s.studentUid);
      const sTs = Date.parse(s.submittedAt || s.startedAt) || 0;
      const eTs = existing
        ? Date.parse(existing.submittedAt || existing.startedAt) || 0
        : Infinity;
      if (!existing || sTs < eTs) {
        firstByStudent.set(s.studentUid, s);
      }
    }
    const peers = Array.from(firstByStudent.values()).sort((a, b) =>
      b.score !== a.score ? b.score - a.score : a.durationSeconds - b.durationSeconds
    );
    const myFirst = firstByStudent.get(sub.studentUid);
    const rankIdx = peers.findIndex((p) => p.id === (myFirst?.id ?? sub.id));
    rank = rankIdx >= 0 ? rankIdx + 1 : 0;
  }

  const payload: SubmitExamResult = {
    submission: sub,
    rank,
    showAnswers: exam.settings.showAnswersAfterSubmit,
    review,
  };

  return NextResponse.json(payload);
}
