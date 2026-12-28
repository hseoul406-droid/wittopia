import { redirect } from "next/navigation";
import { getVerifiedTeacher } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminRedirectPage() {
  const teacher = await getVerifiedTeacher();
  if (!teacher) {
    redirect("/");
  }
  redirect("/teacher");
}
