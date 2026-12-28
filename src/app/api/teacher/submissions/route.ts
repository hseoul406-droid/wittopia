import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getDemoStore, resetDemoStore } from "@/lib/supabase/demoStore";
import { DbSubmissionRow, mapDbSubmission } from "@/lib/supabase/mappers";
import {
  createSupabaseAdminClient,
  getVerifiedTeacher,
} from "@/lib/supabase/server";

export async function GET(request: Request) {
  const teacher = await getVerifiedTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "KHÔNG CÓ QUYỀN" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const examId = searchParams.get("examId");

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "THIẾU SERVICE KEY" }, { status: 500 });
    }

    let query = admin
      .from("submissions")
      .select("*")
      .order("started_at", { ascending: false });

    if (examId) {
      query = query.eq("exam_id", examId);
    }

    const { data, error } = await query;
    if (error) {
      console.error("[/api/teacher/submissions] GET error:", error);
      return NextResponse.json(
        {
          error: "LỖI TẢI BÀI LÀM",
          code: error.code,
          detail: error.message,
          hint: error.hint,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      submissions: ((data as DbSubmissionRow[] | null) ?? []).map(mapDbSubmission),
    });
  }

  const store = getDemoStore();
  const submissions = examId
    ? store.submissions.filter((s) => s.examId === examId)
    : store.submissions;

  return NextResponse.json({ submissions });
}

export async function DELETE(request: Request) {
  const teacher = await getVerifiedTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "KHÔNG CÓ QUYỀN" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "THIẾU ID" }, { status: 400 });
  }

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "THIẾU SERVICE KEY" }, { status: 500 });
    }
    const { error } = await admin.from("submissions").delete().eq("id", id);
    if (error) {
      console.error("[/api/teacher/submissions] DELETE error:", error);
      return NextResponse.json(
        {
          error: "LỖI XÓA BÀI",
          code: error.code,
          detail: error.message,
        },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: true });
  }

  const store = getDemoStore();
  store.submissions = store.submissions.filter((s) => s.id !== id);
  return NextResponse.json({ ok: true });
}

export async function POST(request: Request) {
  const teacher = await getVerifiedTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "KHÔNG CÓ QUYỀN" }, { status: 401 });
  }

  let body: { action?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "DỮ LIỆU LỖI" }, { status: 400 });
  }

  if (body.action === "reset_demo" && !isSupabaseConfigured()) {
    resetDemoStore();
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "KHÔNG HỖ TRỢ" }, { status: 400 });
}
