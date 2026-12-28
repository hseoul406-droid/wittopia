import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getDemoStore, stripExamAnswers } from "@/lib/supabase/demoStore";
import {
  DbExamRow,
  DbQuestionRow,
  mapDbExamToPublic,
} from "@/lib/supabase/mappers";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code")?.trim().toUpperCase();

  if (isSupabaseConfigured()) {
    const client = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
    if (!client) {
      return NextResponse.json({ exams: [], liveStudentCount: 0 });
    }

    let examQuery = client
      .from("exams")
      .select("*")
      .eq("is_live", true)
      .order("created_at", { ascending: false });

    if (code) {
      examQuery = examQuery.eq("code", code);
    }

    const { data: examRows, error } = await examQuery;
    if (error || !examRows) {
      console.error("[/api/student/exams] GET exams error:", error);
      return NextResponse.json(
        {
          error: "LỖI TẢI ĐỀ",
          code: error?.code,
          detail: error?.message,
          hint: error?.hint,
        },
        { status: 500 }
      );
    }

    const examIds = examRows.map((e) => e.id);
    let questionRows: DbQuestionRow[] = [];
    if (examIds.length > 0) {
      // `questions` table physically contains NO answer columns (answers live in `question_answers`)
      const { data: qData, error: qError } = await client
        .from("questions")
        .select("*")
        .in("exam_id", examIds)
        .order("order_index", { ascending: true });
      if (qError) {
        console.error("[/api/student/exams] GET questions error:", qError);
      }
      questionRows = (qData as DbQuestionRow[] | null) ?? [];
    }

    const questionsByExam = new Map<string, DbQuestionRow[]>();
    for (const q of questionRows) {
      const list = questionsByExam.get(q.exam_id) ?? [];
      list.push(q);
      questionsByExam.set(q.exam_id, list);
    }

    const exams = (examRows as DbExamRow[]).map((row) =>
      mapDbExamToPublic(row, questionsByExam.get(row.id) ?? [])
    );

    const { count: liveStudentCount, error: subCountError } = await client
      .from("submissions")
      .select("id", { count: "exact", head: true })
      .eq("status", "in_progress");
    if (subCountError) {
      console.error("[/api/student/exams] GET live count error:", subCountError);
    }

    return NextResponse.json({
      exams,
      liveStudentCount: liveStudentCount ?? 0,
    });
  }

  const store = getDemoStore();
  const liveExams = store.exams
    .filter((e) => e.isLive && (!code || e.code.toUpperCase() === code))
    .map(stripExamAnswers);

  const liveStudentCount = store.submissions.filter(
    (s) => s.status === "in_progress"
  ).length;

  return NextResponse.json({
    exams: liveExams,
    liveStudentCount,
  });
}
