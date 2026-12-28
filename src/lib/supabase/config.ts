export const DEMO_TEACHER_COOKIE = "quzia_teacher_session";
export const DEMO_STUDENT_COOKIE = "quzia_student_uid";

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anon) return false;
  if (url.includes("your-project-id") || anon.includes("your-supabase")) return false;
  return url.startsWith("http");
}

export function isServiceRoleConfigured(): boolean {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key || key.includes("your-supabase")) return false;
  return isSupabaseConfigured();
}

export function getTeacherAllowlist(): string[] {
  const raw = process.env.TEACHER_EMAILS || "";
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAllowlistedTeacherEmail(email?: string | null): boolean {
  if (!email) return false;
  const allowlist = getTeacherAllowlist();
  if (allowlist.length === 0) return false;
  return allowlist.includes(email.trim().toLowerCase());
}
