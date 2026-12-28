import { NextResponse } from "next/server";
import {
  DEMO_TEACHER_COOKIE,
  getTeacherAllowlist,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { signDemoTeacherToken } from "@/lib/supabase/demoSession";
import {
  createSupabaseServerClient,
  getVerifiedTeacher,
  isSupabaseUserTeacher,
} from "@/lib/supabase/server";

export async function GET() {
  const teacher = await getVerifiedTeacher();
  return NextResponse.json({
    authenticated: Boolean(teacher),
    teacher,
    mode: isSupabaseConfigured() ? "supabase" : "demo",
  });
}

export async function POST(request: Request) {
  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "DỮ LIỆU LỖI" }, { status: 400 });
  }

  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";

  if (!email || !password) {
    return NextResponse.json({ error: "THIẾU THÔNG TIN" }, { status: 400 });
  }

  // PRODUCTION MODE: Supabase Auth + Teacher Role / Allowlist Verification
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "CHƯA CẤU HÌNH" }, { status: 500 });
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      return NextResponse.json({ error: "SAI TÀI KHOẢN" }, { status: 401 });
    }

    const allowed = await isSupabaseUserTeacher(supabase, data.user);
    if (!allowed) {
      await supabase.auth.signOut();
      return NextResponse.json({ error: "KHÔNG CÓ QUYỀN" }, { status: 403 });
    }

    return NextResponse.json({
      ok: true,
      teacher: {
        id: data.user.id,
        email: data.user.email ?? email,
        mode: "supabase",
      },
    });
  }

  // DEMO MODE (before Supabase keys are pasted into .env.local)
  const allowlist = getTeacherAllowlist();
  const validEmails = allowlist.length > 0 ? allowlist : ["teacher@quzia.edu.vn"];
  const isAllowedEmail = validEmails.includes(email);
  const isValidPassword = password === "quzia2026" || (allowlist.length > 0 && password.length >= 6);

  if (!isAllowedEmail || !isValidPassword) {
    return NextResponse.json({ error: "SAI TÀI KHOẢN" }, { status: 401 });
  }

  const token = await signDemoTeacherToken(email);
  const res = NextResponse.json({
    ok: true,
    teacher: {
      id: "demo-teacher",
      email,
      mode: "demo",
    },
  });

  res.cookies.set(DEMO_TEACHER_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });

  return res;
}

export async function DELETE() {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(DEMO_TEACHER_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
