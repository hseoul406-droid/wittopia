import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  DEMO_TEACHER_COOKIE,
  isAllowlistedTeacherEmail,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { verifyDemoTeacherToken } from "@/lib/supabase/demoSession";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isLoginRoute = pathname === "/teacher/login";
  const isProtectedAdminRoute =
    (pathname.startsWith("/teacher") && !isLoginRoute) ||
    pathname.startsWith("/admin");

  let response = NextResponse.next({ request });

  if (!isProtectedAdminRoute && !isLoginRoute) {
    return response;
  }

  let isTeacher = false;

  if (isSupabaseConfigured()) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) =>
              request.cookies.set(name, value)
            );
            response = NextResponse.next({ request });
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options)
            );
          },
        },
      }
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user && !user.is_anonymous && user.email) {
      if (
        isAllowlistedTeacherEmail(user.email) ||
        user.app_metadata?.role === "teacher"
      ) {
        isTeacher = true;
      } else {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();
        isTeacher = profile?.role === "teacher";
      }
    }
  } else {
    const token = request.cookies.get(DEMO_TEACHER_COOKIE)?.value;
    const verified = await verifyDemoTeacherToken(token);
    isTeacher = Boolean(verified);
  }

  // Students or unauthenticated users trying to visit /teacher or /admin directly
  // are redirected strictly back to the Student Lobby (/).
  if (isProtectedAdminRoute && !isTeacher) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  // Canonicalize /admin -> /teacher for verified teachers
  if (pathname.startsWith("/admin") && isTeacher) {
    return NextResponse.redirect(new URL("/teacher", request.url));
  }

  // Already signed-in teachers visiting /teacher/login go straight to /teacher
  if (isLoginRoute && isTeacher) {
    return NextResponse.redirect(new URL("/teacher", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/teacher/:path*", "/admin/:path*"],
};
