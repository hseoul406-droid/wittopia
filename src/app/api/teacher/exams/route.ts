import { NextResponse } from "next/server";
import { hasCompleteAnswer } from "@/lib/grading";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getDemoStore } from "@/lib/supabase/demoStore";
import {
  DbAnswerRow,
  DbExamRow,
  DbQuestionRow,
  mapDbExamToTeacher,
} from "@/lib/supabase/mappers";
import {
  createSupabaseAdminClient,
  getVerifiedTeacher,
} from "@/lib/supabase/server";
import type { Exam } from "@/lib/types";

export async function GET() {
  const teacher = await getVerifiedTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "KHÔNG CÓ QUYỀN" }, { status: 401 });
  }

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "THIẾU SERVICE KEY" }, { status: 500 });
    }

    const [
      { data: examRows, error: examErr },
      { data: qRows, error: qErr },
      { data: aRows, error: aErr },
    ] = await Promise.all([
      admin.from("exams").select("*").order("created_at", { ascending: false }),
      admin.from("questions").select("*").order("order_index", { ascending: true }),
      admin.from("question_answers").select("*"),
    ]);

    const firstErr = examErr || qErr || aErr;
    if (firstErr) {
      console.error("[/api/teacher/exams] GET error:", { examErr, qErr, aErr });
      return NextResponse.json(
        {
          error: "LỖI TẢI ĐỀ",
          code: firstErr.code,
          detail: firstErr.message,
          hint: firstErr.hint,
        },
        { status: 500 }
      );
    }

    const qByExam = new Map<string, DbQuestionRow[]>();
    for (const q of (qRows as DbQuestionRow[] | null) ?? []) {
      const list = qByExam.get(q.exam_id) ?? [];
      list.push(q);
      qByExam.set(q.exam_id, list);
    }

    const aByExam = new Map<string, DbAnswerRow[]>();
    for (const a of (aRows as DbAnswerRow[] | null) ?? []) {
      const list = aByExam.get(a.exam_id) ?? [];
      list.push(a);
      aByExam.set(a.exam_id, list);
    }

    const exams = ((examRows as DbExamRow[] | null) ?? []).map((e) =>
      mapDbExamToTeacher(e, qByExam.get(e.id) ?? [], aByExam.get(e.id) ?? [])
    );

    return NextResponse.json({ exams });
  }

  const store = getDemoStore();
  return NextResponse.json({ exams: store.exams });
}

export async function POST(request: Request) {
  const teacher = await getVerifiedTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "KHÔNG CÓ QUYỀN" }, { status: 401 });
  }

  let exam: Exam;
  try {
    exam = (await request.json()) as Exam;
  } catch {
    return NextResponse.json({ error: "DỮ LIỆU LỖI" }, { status: 400 });
  }

  // Server-side guard: block publishing if any question is missing its answer key
  if (!Array.isArray(exam.questions) || exam.questions.length === 0) {
    return NextResponse.json({ error: "CẦN ÍT NHẤT 1 CÂU" }, { status: 400 });
  }
  const missingIdx = exam.questions.findIndex((q) => !hasCompleteAnswer(q));
  if (missingIdx >= 0) {
    return NextResponse.json(
      { error: `THIẾU ĐÁP ÁN CÂU ${missingIdx + 1}` },
      { status: 400 }
    );
  }

  const normalized: Exam = {
    ...exam,
    id: exam.id || `exam-${Date.now()}`,
    code: exam.code.trim().toUpperCase(),
    title: exam.title.trim().toUpperCase(),
    questionCount: exam.questions.length,
    settings: {
      durationMinutes: Math.max(1, Number(exam.settings.durationMinutes || 15)),
      shuffleQuestions: Boolean(exam.settings.shuffleQuestions),
      shuffleOptions: Boolean(exam.settings.shuffleOptions),
      showAnswersAfterSubmit: Boolean(exam.settings.showAnswersAfterSubmit),
      publicLeaderboard: Boolean(exam.settings.publicLeaderboard),
      maxAttempts: Math.max(0, Number(exam.settings.maxAttempts ?? 1)),
      openAt: exam.settings.openAt || null,
      closeAt: exam.settings.closeAt || null,
    },
    questions: exam.questions.map((q) => ({
      ...q,
      type: q.type || "MCQ",
      options: q.options ?? { A: "", B: "", C: "", D: "" },
    })),
  };

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "THIẾU SERVICE KEY" }, { status: 500 });
    }

    const baseUpsert = {
      id: normalized.id,
      code: normalized.code,
      title: normalized.title,
      subject: normalized.subject,
      theme: normalized.theme,
      is_live: normalized.isLive,
      duration_minutes: normalized.settings.durationMinutes,
      shuffle_questions: normalized.settings.shuffleQuestions,
      shuffle_options: normalized.settings.shuffleOptions,
      show_answers_after_submit: normalized.settings.showAnswersAfterSubmit,
      max_attempts: normalized.settings.maxAttempts,
      open_at: normalized.settings.openAt,
      close_at: normalized.settings.closeAt,
      created_by: teacher.mode === "supabase" ? teacher.id : null,
      created_at: normalized.createdAt || new Date().toISOString(),
    };

    let { error: upsertExamErr } = await admin.from("exams").upsert({
      ...baseUpsert,
      public_leaderboard: Boolean(normalized.settings.publicLeaderboard),
    });

    // Backward-compatible fallback if user hasn't run SQL migration for `public_leaderboard` yet
    if (upsertExamErr?.code === "42703") {
      const retry = await admin.from("exams").upsert(baseUpsert);
      upsertExamErr = retry.error;
    }

    if (upsertExamErr) {
      console.error("[/api/teacher/exams] UPSERT exam error:", upsertExamErr);
      return NextResponse.json(
        {
          error: upsertExamErr.code === "23505" ? "TRÙNG MÃ PHÒNG" : "LỖI LƯU ĐỀ",
          code: upsertExamErr.code,
          detail: upsertExamErr.message,
        },
        { status: upsertExamErr.code === "23505" ? 400 : 500 }
      );
    }

    await admin.from("questions").delete().eq("exam_id", normalized.id);

    if (normalized.questions.length > 0) {
      const qPayload = normalized.questions.map((q, idx) => {
        const cleanLesson = q.lesson?.trim() || "";
        const packedStatements =
          q.type === "TRUE_FALSE"
            ? {
                ...(q.statements ?? { a: "", b: "", c: "", d: "" }),
                ...(cleanLesson ? { __lesson: cleanLesson } : {}),
              }
            : cleanLesson
            ? { __lesson: cleanLesson }
            : null;

        return {
          id: q.id,
          exam_id: normalized.id,
          order_index: idx,
          question_type: q.type,
          text: q.text,
          passage: q.passage ?? null,
          option_a: q.options?.A ?? "",
          option_b: q.options?.B ?? "",
          option_c: q.options?.C ?? "",
          option_d: q.options?.D ?? "",
          statements: packedStatements,
          image_url: q.imageUrl ?? null,
          needs_image: Boolean(q.needsImage && !q.imageUrl),
        };
      });

      const { error: qErr } = await admin.from("questions").insert(qPayload);
      if (qErr) {
        console.error("[/api/teacher/exams] INSERT questions error:", qErr);
        return NextResponse.json(
          { error: "LỖI LƯU CÂU HỎI", code: qErr.code, detail: qErr.message },
          { status: 500 }
        );
      }

      const aPayload = normalized.questions.map((q) => ({
        question_id: q.id,
        exam_id: normalized.id,
        correct_option: q.type === "MCQ" ? q.correctOption ?? null : null,
        true_false_answers:
          q.type === "TRUE_FALSE" ? q.trueFalseAnswers ?? null : null,
        short_answers:
          q.type === "SHORT_ANSWER" ? q.shortAnswers ?? [] : null,
        explanation: q.explanation?.trim() || null,
      }));

      const { error: aErr } = await admin.from("question_answers").insert(aPayload);
      if (aErr) {
        console.error("[/api/teacher/exams] INSERT answers error:", aErr);
        return NextResponse.json(
          { error: "LỖI LƯU ĐÁP ÁN", code: aErr.code, detail: aErr.message },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ exam: normalized });
  }

  const store = getDemoStore();
  const duplicate = store.exams.find(
    (e) => e.code.toUpperCase() === normalized.code && e.id !== normalized.id
  );
  if (duplicate) {
    return NextResponse.json({ error: "TRÙNG MÃ PHÒNG" }, { status: 400 });
  }

  const idx = store.exams.findIndex((e) => e.id === normalized.id);
  if (idx >= 0) {
    store.exams[idx] = normalized;
  } else {
    store.exams.unshift(normalized);
  }

  return NextResponse.json({ exam: normalized });
}

export async function PATCH(request: Request) {
  const teacher = await getVerifiedTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "KHÔNG CÓ QUYỀN" }, { status: 401 });
  }

  let body: {
    id?: string;
    action?: "toggle_live" | "toggle_public_leaderboard";
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "DỮ LIỆU LỖI" }, { status: 400 });
  }

  if (!body.id) return NextResponse.json({ error: "THIẾU ID" }, { status: 400 });
  const patchAction = body.action ?? "toggle_live";

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) return NextResponse.json({ error: "THIẾU SERVICE KEY" }, { status: 500 });

    if (patchAction === "toggle_public_leaderboard") {
      const { data: current, error: readErr } = await admin
        .from("exams")
        .select("public_leaderboard")
        .eq("id", body.id)
        .maybeSingle();

      if (readErr?.code === "42703") {
        return NextResponse.json(
          {
            error: "CẦN CHẠY SQL MIGRATION",
            code: "42703",
            detail: "Thiếu cột public_leaderboard trên bảng exams",
          },
          { status: 400 }
        );
      }
      if (!current) return NextResponse.json({ error: "KHÔNG TÌM THẤY" }, { status: 404 });

      const nextPublic = !Boolean(current.public_leaderboard);
      const { error: updErr } = await admin
        .from("exams")
        .update({ public_leaderboard: nextPublic })
        .eq("id", body.id);
      if (updErr) {
        return NextResponse.json({ error: "LỖI CẬP NHẬT BXH" }, { status: 500 });
      }
      return NextResponse.json({ ok: true, publicLeaderboard: nextPublic });
    }

    const { data: current } = await admin
      .from("exams")
      .select("is_live")
      .eq("id", body.id)
      .maybeSingle();

    if (!current) return NextResponse.json({ error: "KHÔNG TÌM THẤY" }, { status: 404 });

    const nextLive = !current.is_live;
    await admin.from("exams").update({ is_live: nextLive }).eq("id", body.id);
    return NextResponse.json({ ok: true, isLive: nextLive });
  }

  const store = getDemoStore();
  const target = store.exams.find((e) => e.id === body.id);
  if (!target) return NextResponse.json({ error: "KHÔNG TÌM THẤY" }, { status: 404 });

  if (patchAction === "toggle_public_leaderboard") {
    const nextPublic = !Boolean(target.settings.publicLeaderboard);
    target.settings.publicLeaderboard = nextPublic;
    return NextResponse.json({ ok: true, publicLeaderboard: nextPublic });
  }

  target.isLive = !target.isLive;
  return NextResponse.json({ ok: true, isLive: target.isLive });
}

export async function DELETE(request: Request) {
  const teacher = await getVerifiedTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "KHÔNG CÓ QUYỀN" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "THIẾU ID" }, { status: 400 });

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) return NextResponse.json({ error: "THIẾU SERVICE KEY" }, { status: 500 });
    await admin.from("exams").delete().eq("id", id);
    return NextResponse.json({ ok: true });
  }

  const store = getDemoStore();
  store.exams = store.exams.filter((e) => e.id !== id);
  store.submissions = store.submissions.filter((s) => s.examId !== id);
  return NextResponse.json({ ok: true });
}
