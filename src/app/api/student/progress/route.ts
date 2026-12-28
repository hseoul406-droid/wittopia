import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getDemoStore } from "@/lib/supabase/demoStore";
import { resolveStudentUid } from "@/lib/supabase/mappers";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { StudentAnswersMap } from "@/lib/types";

export async function PATCH(request: Request) {
  let body: {
    submissionId?: string;
    answers?: StudentAnswersMap;
    flaggedIds?: string[];
    tabLeaves?: number;
    durationSeconds?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "DỮ LIỆU LỖI" }, { status: 400 });
  }

  if (!body.submissionId) {
    return NextResponse.json({ error: "THIẾU MÃ BÀI" }, { status: 400 });
  }

  const { uid } = await resolveStudentUid(false);
  if (!uid) {
    return NextResponse.json({ error: "CHƯA XÁC THỰC" }, { status: 401 });
  }

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "THIẾU SERVICE KEY" }, { status: 500 });
    }

    const { data: existing } = await admin
      .from("submissions")
      .select("id, student_uid, status, tab_leaves")
      .eq("id", body.submissionId)
      .maybeSingle();

    if (!existing || existing.student_uid !== uid) {
      return NextResponse.json({ error: "KHÔNG HỢP LỆ" }, { status: 403 });
    }
    if (existing.status !== "in_progress") {
      return NextResponse.json({ error: "ĐÃ NỘP BÀI" }, { status: 409 });
    }

    const patch: Record<string, unknown> = {};
    if (body.answers && typeof body.answers === "object") {
      patch.answers = body.answers;
    }
    if (Array.isArray(body.flaggedIds)) {
      patch.flagged_ids = body.flaggedIds;
    }
    if (typeof body.tabLeaves === "number") {
      patch.tab_leaves = Math.max(existing.tab_leaves ?? 0, Math.floor(body.tabLeaves));
    }
    if (typeof body.durationSeconds === "number") {
      patch.duration_seconds = Math.max(0, Math.floor(body.durationSeconds));
    }

    const { error } = await admin
      .from("submissions")
      .update(patch)
      .eq("id", body.submissionId);

    if (error) {
      return NextResponse.json({ error: "LỖI LƯU TIẾN ĐỘ" }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  }

  const store = getDemoStore();
  const target = store.submissions.find((s) => s.id === body.submissionId);
  if (!target || target.studentUid !== uid || target.status !== "in_progress") {
    return NextResponse.json({ error: "KHÔNG HỢP LỆ" }, { status: 403 });
  }

  if (body.answers) target.answers = body.answers;
  if (Array.isArray(body.flaggedIds)) target.flaggedIds = body.flaggedIds;
  if (typeof body.tabLeaves === "number") {
    target.tabLeaves = Math.max(target.tabLeaves, Math.floor(body.tabLeaves));
  }
  if (typeof body.durationSeconds === "number") {
    target.durationSeconds = Math.max(0, Math.floor(body.durationSeconds));
  }

  return NextResponse.json({ ok: true });
}
