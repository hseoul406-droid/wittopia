import { NextResponse } from "next/server";
import {
  createSupabaseServerClient,
  isSupabaseUserTeacher,
} from "@/lib/supabase/server";

/**
 * OAuth callback for Google Teacher Login (Supabase PKCE).
 * Verifies teacher role/allowlist before granting access to `/teacher`.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(`${origin}/teacher/login?err=oauth`);
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(`${origin}/teacher/login?err=config`);
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.redirect(`${origin}/teacher/login?err=oauth`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const allowed = await isSupabaseUserTeacher(supabase, user);
  if (!allowed) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/teacher/login?err=unauthorized`);
  }

  return NextResponse.redirect(`${origin}/teacher`);
}
