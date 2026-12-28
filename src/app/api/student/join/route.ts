import { NextResponse } from "next/server";
import { DEMO_STUDENT_COOKIE, isSupabaseConfigured } from "@/lib/supabase/config";
import { getDemoStore, stripExamAnswers } from "@/lib/supabase/demoStore";
import {
  DbExamRow,
  DbQuestionRow,
  DbSubmissionRow,
  mapDbExamToPublic,
  mapDbSubmission,
  resolveStudentUid,
} from "@/lib/supabase/mappers";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { StudentSubmission } from "@/lib/types";

function checkScheduleWindow(openAt?: string | null, closeAt?: string | null): string | null {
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

export async function POST(request: Request) {
  let body: { roomCode?: string; studentName?: string; studentClass?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "DỮ LIỆU LỖI" }, { status: 400 });
  }

  const roomCode = (body.roomCode ?? "").trim().toUpperCase();
  const studentName = (body.studentName ?? "").trim();
  const studentClass = (body.studentClass ?? "").trim().toUpperCase();

  if (!roomCode) return NextResponse.json({ error: "NHẬP MÃ PHÒNG" }, { status: 400 });
  if (!studentName) return NextResponse.json({ error: "NHẬP HỌ TÊN" }, { status: 400 });
  if (!studentClass) return NextResponse.json({ error: "NHẬP LỚP" }, { status: 400 });

  const { uid, newDemoCookieUid } = await resolveStudentUid(true);
  if (!uid) {
    return NextResponse.json({ error: "LỖI PHIÊN THI" }, { status: 401 });
  }

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "THIẾU SERVICE KEY" }, { status: 500 });
    }

    const { data: examRow, error: examErr } = await admin
      .from("exams")
      .select("*")
      .eq("code", roomCode)
      .maybeSingle();

    if (examErr) {
      console.error("[/api/student/join] GET exam error:", examErr);
      return NextResponse.json(
        { error: "LỖI TẢI PHÒNG", code: examErr.code, detail: examErr.message },
        { status: 500 }
      );
    }

    if (!examRow) {
      return NextResponse.json({ error: "SAI MÃ PHÒNG" }, { status: 404 });
    }

    const typedExam = examRow as DbExamRow;
    if (!typedExam.is_live) {
      return NextResponse.json({ error: "PHÒNG ĐÃ ĐÓNG" }, { status: 403 });
    }

    const scheduleErr = checkScheduleWindow(typedExam.open_at, typedExam.close_at);
    if (scheduleErr) {
      return NextResponse.json({ error: scheduleErr }, { status: 403 });
    }

    if (typedExam.max_attempts > 0) {
      const { count } = await admin
        .from("submissions")
        .select("id", { count: "exact", head: true })
        .eq("exam_id", typedExam.id)
        .eq("student_uid", uid)
        .eq("status", "submitted");

      if ((count ?? 0) >= typedExam.max_attempts) {
        return NextResponse.json({ error: "ĐÃ HẾT LƯỢT" }, { status: 409 });
      }
    }

    const { data: qRows, error: qErr } = await admin
      .from("questions")
      .select("*")
      .eq("exam_id", typedExam.id)
      .order("order_index", { ascending: true });
    if (qErr) {
      console.error("[/api/student/join] GET questions error:", qErr);
    }

    const questions = (qRows as DbQuestionRow[] | null) ?? [];
    const publicExam = mapDbExamToPublic(typedExam, questions);

    const { data: existingInProgress } = await admin
      .from("submissions")
      .select("*")
      .eq("exam_id", typedExam.id)
      .eq("student_uid", uid)
      .eq("status", "in_progress")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingInProgress) {
      const { data: refreshed } = await admin
        .from("submissions")
        .update({
          student_name: studentName,
          student_class: studentClass,
        })
        .eq("id", existingInProgress.id)
        .select("*")
        .single();

      return NextResponse.json({
        exam: publicExam,
        submission: mapDbSubmission((refreshed ?? existingInProgress) as DbSubmissionRow),
      });
    }

    const submissionId = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const { data: created, error: insertError } = await admin
      .from("submissions")
      .insert({
        id: submissionId,
        exam_id: typedExam.id,
        exam_code: typedExam.code,
        student_uid: uid,
        student_name: studentName,
        student_class: studentClass,
        status: "in_progress",
        answers: {},
        flagged_ids: [],
        correct_count: 0,
        total_questions: publicExam.questionCount,
        score: 0,
        duration_seconds: 0,
        tab_leaves: 0,
      })
      .select("*")
      .single();

    if (insertError || !created) {
      return NextResponse.json({ error: "KHÔNG THỂ VÀO PHÒNG" }, { status: 500 });
    }

    return NextResponse.json({
      exam: publicExam,
      submission: mapDbSubmission(created as DbSubmissionRow),
    });
  }

  // DEMO MODE fallback
  const store = getDemoStore();
  const exam = store.exams.find((e) => e.code.toUpperCase() === roomCode);
  if (!exam) return NextResponse.json({ error: "SAI MÃ PHÒNG" }, { status: 404 });
  if (!exam.isLive) return NextResponse.json({ error: "PHÒNG ĐÃ ĐÓNG" }, { status: 403 });

  const scheduleErr = checkScheduleWindow(exam.settings.openAt, exam.settings.closeAt);
  if (scheduleErr) return NextResponse.json({ error: scheduleErr }, { status: 403 });

  if (exam.settings.maxAttempts > 0) {
    const priorSubmitted = store.submissions.filter(
      (s) => s.examId === exam.id && s.studentUid === uid && s.status === "submitted"
    ).length;
    if (priorSubmitted >= exam.settings.maxAttempts) {
      return NextResponse.json({ error: "ĐÃ HẾT LƯỢT" }, { status: 409 });
    }
  }

  const submission: StudentSubmission = {
    id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    examId: exam.id,
    examCode: exam.code,
    studentUid: uid,
    studentName,
    studentClass,
    status: "in_progress",
    answers: {},
    flaggedIds: [],
    correctCount: 0,
    totalQuestions: exam.questions.length,
    score: 0,
    durationSeconds: 0,
    tabLeaves: 0,
    startedAt: new Date().toISOString(),
  };

  store.submissions.unshift(submission);

  const res = NextResponse.json({
    exam: stripExamAnswers(exam),
    submission,
  });

  if (newDemoCookieUid) {
    res.cookies.set(DEMO_STUDENT_COOKIE, newDemoCookieUid, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  }

  return res;
}
