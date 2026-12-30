import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getDemoStore } from "@/lib/supabase/demoStore";
import {
  DbAnswerRow,
  DbExamRow,
  DbQuestionRow,
} from "@/lib/supabase/mappers";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { gradeSingleQuestion } from "@/lib/grading";
import type {
  GradedQuestionReview,
  InstantCheckResult,
  QuestionType,
  StudentAnswersMap,
  StudentAnswerValue,
  StudentSubmission,
  SubmitExamResult,
} from "@/lib/types";

function checkScheduleWindow(
  openAt?: string | null,
  closeAt?: string | null
): string | null {
  const now = Date.now();
  if (openAt) {
    const t = Date.parse(openAt);
    if (Number.isFinite(t) && now < t) return "CHƯA ĐẾN GIỜ";
  }
  if (closeAt) {
    const t = Date.parse(closeAt);
    if (Number.isFinite(t) && now > t) return "ĐÃ HẾT GIỜ";
  }
  return null;
}

/**
 * POST /api/student/check-answer
 *
 * Strictly READ-ONLY grading helper (never mutates Supabase `submissions` or rankings).
 * Enforces Admin room lock (`is_live`, `open_at`, `close_at`) and Admin answer lock
 * (`show_answers_after_submit`):
 *
 * 1) action = "check_one":
 *    Checks a single locked question immediately so Combo Streak & instant feedback work
 *    without exposing the rest of the exam's answer keys. If Admin locked answers
 *    (`show_answers_after_submit === false`), returns `{ revealAllowed: false }`.
 *
 * 2) action = "grade_practice":
 *    Grades a Quick Practice subset in-memory on the server and returns a SubmitExamResult
 *    with `rank: 0` without inserting anything into Supabase.
 */
export async function POST(request: Request) {
  let body: {
    action?: "check_one" | "grade_practice";
    examId?: string;
    questionId?: string;
    studentAnswer?: StudentAnswerValue;
    questionIds?: string[];
    answers?: StudentAnswersMap;
    durationSeconds?: number;
    studentName?: string;
    studentClass?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "DỮ LIỆU LỖI" }, { status: 400 });
  }

  const action = body.action === "grade_practice" ? "grade_practice" : "check_one";
  const examId = (body.examId ?? "").trim();
  if (!examId) {
    return NextResponse.json({ error: "THIẾU MÃ ĐỀ" }, { status: 400 });
  }

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "THIẾU SERVICE KEY" }, { status: 500 });
    }

    const { data: examRow, error: examErr } = await admin
      .from("exams")
      .select("*")
      .eq("id", examId)
      .maybeSingle();

    if (examErr) {
      return NextResponse.json({ error: "LỖI TẢI ĐỀ" }, { status: 500 });
    }
    if (!examRow) {
      return NextResponse.json({ error: "KHÔNG TÌM THẤY ĐỀ" }, { status: 404 });
    }

    const typedExam = examRow as DbExamRow;
    if (!typedExam.is_live) {
      return NextResponse.json({ error: "PHÒNG ĐÃ ĐÓNG" }, { status: 403 });
    }
    const scheduleErr = checkScheduleWindow(typedExam.open_at, typedExam.close_at);
    if (scheduleErr) {
      return NextResponse.json({ error: scheduleErr }, { status: 403 });
    }

    // --- ACTION 1: CHECK SINGLE QUESTION ---
    if (action === "check_one") {
      const questionId = (body.questionId ?? "").trim();
      if (!questionId) {
        return NextResponse.json({ error: "THIẾU CÂU HỎI" }, { status: 400 });
      }

      if (!typedExam.show_answers_after_submit) {
        const lockedPayload: InstantCheckResult = { revealAllowed: false };
        return NextResponse.json(lockedPayload);
      }

      const [{ data: qRow }, { data: ansRow }] = await Promise.all([
        admin
          .from("questions")
          .select("id, question_type")
          .eq("id", questionId)
          .eq("exam_id", examId)
          .maybeSingle(),
        admin
          .from("question_answers")
          .select("*")
          .eq("question_id", questionId)
          .eq("exam_id", examId)
          .maybeSingle(),
      ]);

      if (!qRow) {
        return NextResponse.json({ error: "KHÔNG TÌM THẤY CÂU HỎI" }, { status: 404 });
      }

      const qType: QuestionType =
        ((qRow as Pick<DbQuestionRow, "question_type">).question_type || "MCQ");
      const secret = (ansRow as DbAnswerRow | null) ?? null;

      const { isCorrect, earnedCredit } = gradeSingleQuestion(
        qType,
        body.studentAnswer,
        {
          correctOption: secret?.correct_option ?? null,
          trueFalseAnswers: secret?.true_false_answers ?? null,
          shortAnswers: secret?.short_answers ?? null,
        }
      );

      const payload: InstantCheckResult = {
        revealAllowed: true,
        isCorrect,
        earnedCredit,
        correctOption: secret?.correct_option ?? null,
        ...(secret?.true_false_answers
          ? { trueFalseAnswers: secret.true_false_answers }
          : {}),
        ...(secret?.short_answers ? { shortAnswers: secret.short_answers } : {}),
        ...(secret?.explanation ? { explanation: secret.explanation } : {}),
      };

      return NextResponse.json(payload);
    }

    // --- ACTION 2: READ-ONLY QUICK PRACTICE GRADING (NO DB WRITE) ---
    const requestedIds = Array.isArray(body.questionIds) ? body.questionIds : [];
    const answers: StudentAnswersMap =
      body.answers && typeof body.answers === "object" ? body.answers : {};
    const safeDuration = Math.max(1, Math.floor(Number(body.durationSeconds ?? 1)));

    const [{ data: qRows }, { data: ansRows }] = await Promise.all([
      admin
        .from("questions")
        .select("id, question_type")
        .eq("exam_id", examId)
        .order("order_index", { ascending: true }),
      admin.from("question_answers").select("*").eq("exam_id", examId),
    ]);

    const allQuestions = (qRows as Pick<DbQuestionRow, "id" | "question_type">[] | null) ?? [];
    const qMap = new Map(allQuestions.map((q) => [q.id, q]));
    const targetQuestions =
      requestedIds.length > 0
        ? requestedIds
            .map((id) => qMap.get(id))
            .filter((q): q is Pick<DbQuestionRow, "id" | "question_type"> => Boolean(q))
        : allQuestions;

    const secretMap = new Map<string, DbAnswerRow>();
    for (const row of (ansRows as DbAnswerRow[] | null) ?? []) {
      secretMap.set(row.question_id, row);
    }

    let fullCorrectCount = 0;
    let totalEarnedCredit = 0;

    const review: GradedQuestionReview[] = targetQuestions.map((q) => {
      const qType: QuestionType = q.question_type || "MCQ";
      const secret = secretMap.get(q.id);
      const studentAnswer = answers[q.id];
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
    });

    const totalQuestions = targetQuestions.length || 1;
    const score = Math.round((totalEarnedCredit / totalQuestions) * 1000) / 100;
    const nowIso = new Date().toISOString();

    const syntheticSubmission: StudentSubmission = {
      id: `practice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      examId: typedExam.id,
      examCode: typedExam.code,
      studentUid: "local-practice",
      studentName: (body.studentName || "Ôn nhanh").trim(),
      studentClass: (body.studentClass || "").trim().toUpperCase(),
      status: "submitted",
      answers,
      flaggedIds: [],
      correctCount: fullCorrectCount,
      totalQuestions: targetQuestions.length,
      score,
      durationSeconds: safeDuration,
      tabLeaves: 0,
      startedAt: nowIso,
      submittedAt: nowIso,
    };

    const result: SubmitExamResult = {
      submission: syntheticSubmission,
      rank: 0,
      showAnswers: typedExam.show_answers_after_submit,
      review,
    };

    return NextResponse.json(result);
  }

  // DEMO MODE FALLBACK
  const store = getDemoStore();
  const exam = store.exams.find((e) => e.id === examId);
  if (!exam) {
    return NextResponse.json({ error: "KHÔNG TÌM THẤY ĐỀ" }, { status: 404 });
  }
  if (!exam.isLive) {
    return NextResponse.json({ error: "PHÒNG ĐÃ ĐÓNG" }, { status: 403 });
  }
  const scheduleErr = checkScheduleWindow(exam.settings.openAt, exam.settings.closeAt);
  if (scheduleErr) {
    return NextResponse.json({ error: scheduleErr }, { status: 403 });
  }

  if (action === "check_one") {
    const questionId = (body.questionId ?? "").trim();
    const q = exam.questions.find((item) => item.id === questionId);
    if (!q) {
      return NextResponse.json({ error: "KHÔNG TÌM THẤY CÂU HỎI" }, { status: 404 });
    }
    if (!exam.settings.showAnswersAfterSubmit) {
      const lockedPayload: InstantCheckResult = { revealAllowed: false };
      return NextResponse.json(lockedPayload);
    }

    const qType: QuestionType = q.type || "MCQ";
    const { isCorrect, earnedCredit } = gradeSingleQuestion(qType, body.studentAnswer, {
      correctOption: q.correctOption ?? null,
      trueFalseAnswers: q.trueFalseAnswers ?? null,
      shortAnswers: q.shortAnswers ?? null,
    });

    const payload: InstantCheckResult = {
      revealAllowed: true,
      isCorrect,
      earnedCredit,
      correctOption: q.correctOption ?? null,
      ...(q.trueFalseAnswers ? { trueFalseAnswers: q.trueFalseAnswers } : {}),
      ...(q.shortAnswers ? { shortAnswers: q.shortAnswers } : {}),
      ...(q.explanation ? { explanation: q.explanation } : {}),
    };
    return NextResponse.json(payload);
  }

  // Demo quick practice grading
  const requestedIds = Array.isArray(body.questionIds) ? body.questionIds : [];
  const answers: StudentAnswersMap =
    body.answers && typeof body.answers === "object" ? body.answers : {};
  const safeDuration = Math.max(1, Math.floor(Number(body.durationSeconds ?? 1)));

  const qMap = new Map(exam.questions.map((q) => [q.id, q]));
  const targetQuestions =
    requestedIds.length > 0
      ? requestedIds
          .map((id) => qMap.get(id))
          .filter((q): q is (typeof exam.questions)[number] => Boolean(q))
      : exam.questions;

  let fullCorrectCount = 0;
  let totalEarnedCredit = 0;

  const review: GradedQuestionReview[] = targetQuestions.map((q) => {
    const qType = q.type || "MCQ";
    const studentAnswer = answers[q.id];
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

  const total = targetQuestions.length || 1;
  const score = Math.round((totalEarnedCredit / total) * 1000) / 100;
  const nowIso = new Date().toISOString();

  const syntheticSubmission: StudentSubmission = {
    id: `practice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    examId: exam.id,
    examCode: exam.code,
    studentUid: "local-practice",
    studentName: (body.studentName || "Ôn nhanh").trim(),
    studentClass: (body.studentClass || "").trim().toUpperCase(),
    status: "submitted",
    answers,
    flaggedIds: [],
    correctCount: fullCorrectCount,
    totalQuestions: targetQuestions.length,
    score,
    durationSeconds: safeDuration,
    tabLeaves: 0,
    startedAt: nowIso,
    submittedAt: nowIso,
  };

  const result: SubmitExamResult = {
    submission: syntheticSubmission,
    rank: 0,
    showAnswers: exam.settings.showAnswersAfterSubmit,
    review,
  };

  return NextResponse.json(result);
}
