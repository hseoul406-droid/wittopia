import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import {
  DEMO_TEACHER_COOKIE,
  isAllowlistedTeacherEmail,
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "./config";
import { verifyDemoTeacherToken } from "./demoSession";
import type { TeacherProfile } from "@/lib/types";

/**
 * Cookie-scoped Supabase SSR client for Server Components & API Routes.
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured()) return null;
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Safe to ignore when called inside a read-only Server Component render
          }
        },
      },
    }
  );
}

/**
 * Privileged server-only Supabase Admin client (bypasses RLS).
 * ONLY used inside server-side API routes (`/api/submit-exam`, `/api/teacher/*`).
 */
export function createSupabaseAdminClient(): SupabaseClient | null {
  if (!isServiceRoleConfigured()) return null;
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}

export async function isSupabaseUserTeacher(
  supabase: SupabaseClient,
  user: User | null
): Promise<boolean> {
  if (!user || user.is_anonymous || !user.email) return false;

  // 1. Check .env.local TEACHER_EMAILS allowlist
  if (isAllowlistedTeacherEmail(user.email)) return true;

  // 2. Check JWT app_metadata.role
  if (user.app_metadata?.role === "teacher") return true;

  // 3. Check public.profiles.role = 'teacher'
  const admin = createSupabaseAdminClient() ?? supabase;
  const { data } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  return data?.role === "teacher";
}

/**
 * Returns verified TeacherProfile or null if unauthenticated / student.
 */
export async function getVerifiedTeacher(): Promise<TeacherProfile | null> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return null;

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return null;
    const allowed = await isSupabaseUserTeacher(supabase, user);
    if (!allowed) return null;

    return {
      id: user.id,
      email: user.email ?? "teacher@quzia",
      mode: "supabase",
    };
  }

  // Fallback local demo teacher cookie verification
  const cookieStore = await cookies();
  const token = cookieStore.get(DEMO_TEACHER_COOKIE)?.value;
  const verified = await verifyDemoTeacherToken(token);
  if (!verified) return null;

  return {
    id: "demo-teacher",
    email: verified.email,
    mode: "demo",
  };
}
