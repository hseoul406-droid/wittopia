import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { getVerifiedTeacher } from "@/lib/supabase/server";
import { normalizeLessonLabel } from "@/lib/lessonUtils";
import type { ClassifyLessonsResponse } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const ASSIGN_BATCH_SIZE = 35;
const ASSIGN_CONCURRENCY = 3;

interface IncomingQuestionSnippet {
  index: number;
  text: string;
  passage?: string;
  currentLesson?: string;
}

const OUTLINE_SCHEMA = {
  type: "object",
  properties: {
    lessons: {
      type: "array",
      items: { type: "string" },
      description:
        "Danh sách từ 2 đến 12 tên Bài / Chủ đề ngắn gọn theo chương trình học Việt Nam (VD: 'Bài 1: Liên hợp quốc', 'Bài 2: Trật tự thế giới trong Chiến tranh lạnh').",
    },
  },
  required: ["lessons"],
};

const ASSIGN_BATCH_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          index: { type: "integer" },
          lesson: { type: "string" },
        },
        required: ["index", "lesson"],
      },
    },
  },
  required: ["items"],
};

/**
 * Deterministic topic-clustering fallback when Gemini API key is absent or rate-limited.
 * Uses Vietnamese textbook topic hints & balanced sequential grouping so long exams always split cleanly.
 */
function fallbackClassifyLessons(
  questions: IncomingQuestionSnippet[],
  subject?: string
): { lessons: string[]; assignments: { index: number; lesson: string }[] } {
  // 1. Check if questions already carry >= 2 distinct lessons
  const existingSet = new Set(
    questions.map((q) => q.currentLesson?.trim()).filter(Boolean) as string[]
  );
  if (existingSet.size >= 2) {
    const firstValid = Array.from(existingSet)[0];
    const assignments = questions.map((q) => ({
      index: q.index,
      lesson: q.currentLesson?.trim() || firstValid,
    }));
    const lessons = Array.from(new Set(assignments.map((a) => a.lesson)));
    return { lessons, assignments };
  }

  // 2. Subject-aware keyword buckets (especially helpful for Vietnamese History / Math / Physics / English study guides)
  const rulesBySubject: { label: string; regex: RegExp }[] =
    subject === "SỬ"
      ? [
          { label: "Bài 1: Liên hợp quốc", regex: /liên\s*hợp\s*quốc|hội\s*đồng\s*bảo\s*an|hiến\s*chương/i },
          { label: "Bài 2: Trật tự hai cực I-an-ta", regex: /i-an-ta|yanta|chiến\s*tranh\s*lạnh|hai\s*cực|mĩ\s*và\s*liên\s*xô/i },
          { label: "Bài 3: Trật tự thế giới đa cực", regex: /đa\s*cực|sau\s*chiến\s*tranh\s*lạnh|toàn\s*cầu\s*hóa/i },
          { label: "Bài 4: ASEAN & Cộng đồng ASEAN", regex: /asean|đông\s*nam\s*á|băng\s*cốc|ba-li|hiến\s*chương\s*asean/i },
          { label: "Bài 5: Cách mạng tháng Tám 1945", regex: /tháng\s*tám|việt\s*minh|tổng\s*khởi\s*nghĩa|tuyên\s*ngôn\s*độc\s*lập/i },
          { label: "Bài 6: Kháng chiến chống Pháp", regex: /chống\s*pháp|điện\s*biên\s*phủ|việt\s*bắc|biên\s*giới|giơ-ne-vơ/i },
          { label: "Bài 7: Kháng chiến chống Mĩ", regex: /chống\s*mĩ|đồng\s*khởi|mậu\s*thân|pa-ri|hồ\s*chí\s*minh\s*1975|giải\s*phóng\s*miền\s*nam/i },
          { label: "Bài 8: Công cuộc Đổi mới", regex: /đổi\s*mới|đại\s*hội\s*vi|hội\s*nhập\s*quốc\s*tế|bảo\s*vệ\s*tổ\s*quốc/i },
        ]
      : subject === "TOÁN"
      ? [
          { label: "Bài 1: Đơn điệu & Cực trị", regex: /đồng\s*biến|nghịch\s*biến|cực\s*(?:đại|tiểu|trị)/i },
          { label: "Bài 2: Tiệm cận & GTLN-GTNN", regex: /tiệm\s*cận|lớn\s*nhất|nhỏ\s*nhất|đồ\s*thị/i },
          { label: "Bài 3: Mũ & Logarit", regex: /log|\\log|mũ|2\^x|e\^x/i },
          { label: "Bài 4: Nguyên hàm & Tích phân", regex: /nguyên\s*hàm|tích\s*phân|\\int/i },
          { label: "Bài 5: Hình học không gian & Oxyz", regex: /oxyz|vectơ|mặt\s*phẳng|hình\s*chóp|thể\s*tích/i },
        ]
      : [];

  if (rulesBySubject.length > 0) {
    const matchedBuckets = new Set<string>();
    const rawAssignments = questions.map((q) => {
      const hay = `${q.text} ${q.passage || ""}`;
      const hit = rulesBySubject.find((r) => r.regex.test(hay));
      if (hit) matchedBuckets.add(hit.label);
      return { index: q.index, lesson: hit ? hit.label : "Chủ đề tổng hợp" };
    });
    if (matchedBuckets.size >= 2) {
      const orderedLessons = Array.from(new Set(rawAssignments.map((a) => a.lesson)));
      return { lessons: orderedLessons, assignments: rawAssignments };
    }
  }

  // 3. Balanced sequential grouping (3 to 6 parts depending on exam length)
  const n = questions.length;
  const partCount = n <= 12 ? 2 : n <= 30 ? 3 : n <= 80 ? 4 : n <= 140 ? 5 : 6;
  const chunkSize = Math.ceil(n / partCount);
  const assignments = questions.map((q, pos) => {
    const partIdx = Math.min(partCount, Math.floor(pos / chunkSize) + 1);
    return {
      index: q.index,
      lesson: `Bài ${partIdx}: Chủ đề ${partIdx}`,
    };
  });
  const lessons = Array.from(new Set(assignments.map((a) => a.lesson)));
  return { lessons, assignments };
}

/**
 * POST /api/teacher/classify-lessons
 *
 * Protected Admin endpoint that analyzes an existing exam (including 150-250+ question
 * study guides) using a 2-phase chunked Gemini pipeline:
 *  - Phase 1: Discover canonical lesson outline (2-12 consistent lesson names)
 *  - Phase 2: Assign every question to a canonical lesson in parallel batches of 35
 */
export async function POST(request: Request) {
  const teacher = await getVerifiedTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "KHÔNG CÓ QUYỀN" }, { status: 401 });
  }

  let body: {
    examTitle?: string;
    subject?: string;
    questions?: IncomingQuestionSnippet[];
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "DỮ LIỆU LỖI" }, { status: 400 });
  }

  const rawList = Array.isArray(body.questions) ? body.questions : [];
  const questions: IncomingQuestionSnippet[] = rawList
    .filter((q) => q && typeof q.index === "number" && typeof q.text === "string" && q.text.trim())
    .map((q) => ({
      index: q.index,
      text: q.text.trim().slice(0, 240),
      passage: q.passage ? q.passage.trim().slice(0, 140) : undefined,
      currentLesson: q.currentLesson?.trim() || undefined,
    }));

  if (questions.length < 2) {
    return NextResponse.json({ error: "CẦN ÍT NHẤT 2 CÂU" }, { status: 400 });
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const hasGeminiKey = Boolean(geminiKey && !geminiKey.includes("your-gemini"));
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-helium";

  if (!hasGeminiKey) {
    const fb = fallbackClassifyLessons(questions, body.subject);
    const payload: ClassifyLessonsResponse = {
      lessons: fb.lessons,
      assignments: fb.assignments,
      engine: "local-fallback",
    };
    return NextResponse.json(payload);
  }

  try {
    const ai = new GoogleGenAI({ apiKey: geminiKey });

    // PHASE 1: Sample up to ~60 representative snippets across the entire exam to discover canonical lessons
    const sampleStep = Math.max(1, Math.floor(questions.length / 60));
    const sampled = questions
      .filter((_q, i) => i % sampleStep === 0)
      .slice(0, 65)
      .map((q) => ({
        index: q.index,
        text: q.text.slice(0, 160),
        ...(q.currentLesson ? { hint: q.currentLesson } : {}),
      }));

    const outlineInstruction = [
      "Bạn là giáo viên biên soạn đề thi chương trình GDPT 2018 Việt Nam.",
      "Dựa vào tên đề, môn học và các câu hỏi mẫu rải đều từ đầu đến cuối đề, hãy xác định danh sách các Bài / Chủ đề chính có trong đề.",
      "Yêu cầu:",
      "- Trả về từ 2 đến 12 tên bài ngắn gọn, rõ ràng theo đúng thứ tự xuất hiện (VD: 'Bài 1: Liên hợp quốc', 'Bài 2: Trật tự thế giới trong Chiến tranh lạnh').",
      "- Không tạo quá nhiều bài vụn vặt; mỗi bài nên gom nhóm kiến thức tự nhiên theo sách giáo khoa.",
      "- Viết tiếng Việt chuẩn, ngắn gọn (dưới 55 ký tự mỗi tên bài).",
    ].join("\n");

    const outlineInteraction = await ai.interactions.create({
      model,
      system_instruction: outlineInstruction,
      input: JSON.stringify({
        examTitle: body.examTitle || "",
        subject: body.subject || "",
        totalQuestions: questions.length,
        sampleQuestions: sampled,
      }),
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: OUTLINE_SCHEMA,
      },
      store: false,
    });

    const outlineParsed = outlineInteraction.output_text
      ? (JSON.parse(outlineInteraction.output_text) as { lessons?: string[] })
      : { lessons: [] };

    const canonicalLessons = Array.from(
      new Set(
        (outlineParsed.lessons ?? [])
          .map((l) => normalizeLessonLabel(String(l)))
          .filter(Boolean)
      )
    ).slice(0, 14);

    if (canonicalLessons.length === 0) {
      throw new Error("Empty lesson outline");
    }

    // PHASE 2: Assign every question to one of the canonical lessons in parallel chunks of 35
    const chunks: IncomingQuestionSnippet[][] = [];
    for (let i = 0; i < questions.length; i += ASSIGN_BATCH_SIZE) {
      chunks.push(questions.slice(i, i + ASSIGN_BATCH_SIZE));
    }

    const assignMap = new Map<number, string>();
    const assignInstruction = [
      "Bạn là giáo viên phân loại câu hỏi theo Bài / Chủ đề.",
      "BẮT BUỘC chọn chính xác 1 tên bài từ danh sách `canonicalLessons` cho từng câu hỏi và trả về `{ items: [{ index, lesson }] }` giữ đúng `index`.",
      "Không tự bịa tên bài khác ngoài danh sách trừ khi câu hỏi hoàn toàn không thuộc bài nào.",
    ].join("\n");

    const runBatch = async (batch: IncomingQuestionSnippet[]) => {
      const interaction = await ai.interactions.create({
        model,
        system_instruction: assignInstruction,
        input: JSON.stringify({
          examTitle: body.examTitle || "",
          subject: body.subject || "",
          canonicalLessons,
          questions: batch.map((q) => ({
            index: q.index,
            text: q.text,
            ...(q.passage ? { passage: q.passage } : {}),
          })),
        }),
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: ASSIGN_BATCH_SCHEMA,
        },
        store: false,
      });

      if (!interaction.output_text) return;
      const parsed = JSON.parse(interaction.output_text) as {
        items?: { index?: number; lesson?: string }[];
      };
      for (const item of parsed.items ?? []) {
        if (typeof item.index === "number" && typeof item.lesson === "string") {
          const clean = normalizeLessonLabel(item.lesson);
          if (clean) assignMap.set(item.index, clean);
        }
      }
    };

    for (let i = 0; i < chunks.length; i += ASSIGN_CONCURRENCY) {
      const group = chunks.slice(i, i + ASSIGN_CONCURRENCY);
      await Promise.all(group.map((b) => runBatch(b)));
    }

    // Fill any missed indices cleanly using neighbor lesson or first canonical lesson
    const assignments = questions.map((q, pos) => {
      const assigned =
        assignMap.get(q.index) ||
        (pos > 0 ? assignMap.get(questions[pos - 1].index) : undefined) ||
        canonicalLessons[0];
      return { index: q.index, lesson: assigned };
    });

    const usedLessons = Array.from(new Set(assignments.map((a) => a.lesson)));
    // Keep canonical outline ordering first
    const orderedLessons = [
      ...canonicalLessons.filter((l) => usedLessons.includes(l)),
      ...usedLessons.filter((l) => !canonicalLessons.includes(l)),
    ];

    const payload: ClassifyLessonsResponse = {
      lessons: orderedLessons,
      assignments,
      engine: "gemini",
      model,
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error("[/api/teacher/classify-lessons] Gemini error, falling back:", err);
    const fb = fallbackClassifyLessons(questions, body.subject);
    const payload: ClassifyLessonsResponse = {
      lessons: fb.lessons,
      assignments: fb.assignments,
      engine: "local-fallback",
    };
    return NextResponse.json(payload);
  }
}
