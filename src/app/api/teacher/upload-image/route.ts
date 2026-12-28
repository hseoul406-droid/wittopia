import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  createSupabaseAdminClient,
  getVerifiedTeacher,
} from "@/lib/supabase/server";

export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

/**
 * POST /api/teacher/upload-image
 * Uploads question diagram/figure images (from file picker or Ctrl+V clipboard)
 * into Supabase Storage bucket `exam-images` (or data URL in local demo mode).
 */
export async function POST(request: Request) {
  const teacher = await getVerifiedTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "KHÔNG CÓ QUYỀN" }, { status: 401 });
  }

  let file: File | null = null;
  try {
    const formData = await request.formData();
    const entry = formData.get("file");
    if (entry instanceof File) file = entry;
  } catch {
    return NextResponse.json({ error: "DỮ LIỆU LỖI" }, { status: 400 });
  }

  if (!file || file.size === 0) {
    return NextResponse.json({ error: "THIẾU ẢNH" }, { status: 400 });
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "ẢNH QUÁ 5MB" }, { status: 413 });
  }

  const mime = (file.type || "image/png").toLowerCase();
  if (!ALLOWED_MIME.has(mime)) {
    return NextResponse.json({ error: "SAI ĐỊNH DẠNG ẢNH" }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const ext = mime.split("/")[1]?.replace("jpeg", "jpg") || "png";

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "THIẾU SERVICE KEY" }, { status: 500 });
    }

    const storagePath = `questions/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.${ext}`;

    const { error: uploadErr } = await admin.storage
      .from("exam-images")
      .upload(storagePath, buffer, {
        contentType: mime,
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json({ error: "LỖI STORAGE" }, { status: 500 });
    }

    const { data } = admin.storage.from("exam-images").getPublicUrl(storagePath);
    return NextResponse.json({ url: data.publicUrl });
  }

  // Demo local preview fallback: safe inline data URL
  const dataUrl = `data:${mime};base64,${buffer.toString("base64")}`;
  return NextResponse.json({ url: dataUrl });
}
