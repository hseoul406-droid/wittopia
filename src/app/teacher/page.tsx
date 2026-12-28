import { redirect } from "next/navigation";
import { getVerifiedTeacher } from "@/lib/supabase/server";
import { TeacherWorkspace } from "@/components/teacher/TeacherWorkspace";

export const dynamic = "force-dynamic";

export default async function TeacherPage() {
  const teacher = await getVerifiedTeacher();
  if (!teacher) {
    redirect("/");
  }

  return <TeacherWorkspace teacher={teacher} />;
}
