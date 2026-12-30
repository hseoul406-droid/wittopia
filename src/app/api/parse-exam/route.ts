import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { getVerifiedTeacher } from "@/lib/supabase/server";
import { parseDocxBufferToExam } from "@/lib/docxServerParser";
import {
  detectNeedsImage,
  isQuestionStructurallyBroken,
  parseExamText,
  sanitizeCleanText,
} from "@/lib/examParser";
import { hasCompleteAnswer } from "@/lib/grading";
import { normalizeLessonLabel } from "@/lib/lessonUtils";
import type {
  OptionKey,
  ParseExamResponse,
  Question,
  QuestionType,
  TrueFalseAnswerMap,
} from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const GEMINI_BATCH_SIZE = 20; // Process long 150-200 question papers in chunks of 20
const GEMINI_CONCURRENCY = 2;

const SUBJECT_ENUM = [
  "TOÁN",
  "VẬT LÝ",
  "HÓA",
  "SINH",
  "ANH",
  "SỬ",
  "ĐỊA",
  "VĂN",
  "KHÁC",
];

const PDF_EXAM_SCHEMA = {
  type: "object",
  properties: {
    suggestedTitle: { type: "string" },
    suggestedSubject: { type: "string", enum: SUBJECT_ENUM },
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["MCQ", "TRUE_FALSE", "SHORT_ANSWER"] },
          lesson: {
            type: "string",
            description:
              "Tên bài học hoặc chủ đề ngắn gọn (VD: 'Bài 1: Liên hợp quốc', 'Bài 2: Trật tự thế giới'). Đặt tên thống nhất cho các câu cùng bài.",
          },
          text: { type: "string" },
          passage: {
            type: "string",
            description:
              "Đoạn tư liệu trích dẫn trong ngoặc kép kèm nguồn (nếu có cho câu Đúng/Sai).",
          },
          optionA: { type: "string" },
          optionB: { type: "string" },
          optionC: { type: "string" },
          optionD: { type: "string" },
          correctAnswer: { type: "string" },
          statementA: { type: "string" },
          statementB: { type: "string" },
          statementC: { type: "string" },
          statementD: { type: "string" },
          tfAnswerA: { type: "string", enum: ["true", "false", "unknown"] },
          tfAnswerB: { type: "string", enum: ["true", "false", "unknown"] },
          tfAnswerC: { type: "string", enum: ["true", "false", "unknown"] },
          tfAnswerD: { type: "string", enum: ["true", "false", "unknown"] },
          shortAnswers: { type: "array", items: { type: "string" } },
          needsImage: { type: "boolean" },
          explanation: { type: "string" },
        },
        required: ["type", "text", "needsImage"],
      },
    },
  },
  required: ["questions"],
};

const BATCH_ENRICH_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          index: { type: "integer" },
          type: { type: "string", enum: ["MCQ", "TRUE_FALSE", "SHORT_ANSWER"] },
          lesson: {
            type: "string",
            description: "Tên bài học hoặc chủ đề ngắn gọn (VD: 'Bài 1: Liên hợp quốc').",
          },
          text: { type: "string" },
          passage: { type: "string" },
          optionA: { type: "string" },
          optionB: { type: "string" },
          optionC: { type: "string" },
          optionD: { type: "string" },
          correctAnswer: { type: "string" },
          statementA: { type: "string" },
          statementB: { type: "string" },
          statementC: { type: "string" },
          statementD: { type: "string" },
          tfAnswerA: { type: "string", enum: ["true", "false", "unknown"] },
          tfAnswerB: { type: "string", enum: ["true", "false", "unknown"] },
          tfAnswerC: { type: "string", enum: ["true", "false", "unknown"] },
          tfAnswerD: { type: "string", enum: ["true", "false", "unknown"] },
          shortAnswers: { type: "array", items: { type: "string" } },
          needsImage: { type: "boolean" },
          explanation: { type: "string" },
        },
        required: ["index"],
      },
    },
  },
  required: ["items"],
};

function parseTfFlag(val?: string): boolean | null {
  if (val === "true") return true;
  if (val === "false") return false;
  return null;
}

interface RawAiQuestion {
  index?: number;
  type?: QuestionType;
  lesson?: string;
  text?: string;
  passage?: string;
  optionA?: string;
  optionB?: string;
  optionC?: string;
  optionD?: string;
  correctAnswer?: string;
  statementA?: string;
  statementB?: string;
  statementC?: string;
  statementD?: string;
  tfAnswerA?: string;
  tfAnswerB?: string;
  tfAnswerC?: string;
  tfAnswerD?: string;
  shortAnswers?: string[];
  needsImage?: boolean;
  explanation?: string;
}

function normalizeAiQuestions(rawList: RawAiQuestion[]): Question[] {
  return rawList
    .filter((item) => item && typeof item.text === "string" && item.text.trim().length > 0)
    .map((item, idx) => {
      const type: QuestionType =
        item.type === "TRUE_FALSE" || item.type === "SHORT_ANSWER" ? item.type : "MCQ";
      const text = sanitizeCleanText(item.text!);
      const lesson = item.lesson ? normalizeLessonLabel(item.lesson) : undefined;
      const passage = item.passage ? item.passage.trim() : undefined;
      const needsImage = Boolean(item.needsImage || detectNeedsImage(`${text} ${passage ?? ""}`));
      const id = `q-${Date.now()}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`;
      const explanation = item.explanation?.trim() || undefined;

      if (type === "TRUE_FALSE") {
        const tfAnswers: TrueFalseAnswerMap = {
          a: parseTfFlag(item.tfAnswerA),
          b: parseTfFlag(item.tfAnswerB),
          c: parseTfFlag(item.tfAnswerC),
          d: parseTfFlag(item.tfAnswerD),
        };
        return {
          id,
          type,
          ...(lesson ? { lesson } : {}),
          text,
          ...(passage ? { passage } : {}),
          options: { A: "", B: "", C: "", D: "" },
          statements: {
            a: sanitizeCleanText(item.statementA || ""),
            b: sanitizeCleanText(item.statementB || ""),
            c: sanitizeCleanText(item.statementC || ""),
            d: sanitizeCleanText(item.statementD || ""),
          },
          trueFalseAnswers: tfAnswers,
          needsImage,
          explanation,
        };
      }

      if (type === "SHORT_ANSWER") {
        const cleanedShort = Array.isArray(item.shortAnswers)
          ? item.shortAnswers.map((s) => sanitizeCleanText(String(s))).filter(Boolean)
          : [];
        return {
          id,
          type,
          ...(lesson ? { lesson } : {}),
          text,
          ...(passage ? { passage } : {}),
          options: { A: "", B: "", C: "", D: "" },
          shortAnswers: cleanedShort,
          needsImage,
          explanation,
        };
      }

      const rawCorrect = (item.correctAnswer || "").trim().toUpperCase();
      const correctOption: OptionKey | null = ["A", "B", "C", "D"].includes(rawCorrect)
        ? (rawCorrect as OptionKey)
        : null;

      return {
        id,
        type: "MCQ",
        ...(lesson ? { lesson } : {}),
        text,
        ...(passage ? { passage } : {}),
        options: {
          A: sanitizeCleanText(item.optionA || ""),
          B: sanitizeCleanText(item.optionB || ""),
          C: sanitizeCleanText(item.optionC || ""),
          D: sanitizeCleanText(item.optionD || ""),
        },
        correctOption,
        needsImage,
        explanation,
      };
    });
}

function buildPdfSystemInstruction(aiSolve: boolean): string {
  return [
    "Bạn là chuyên gia số hóa đề thi trắc nghiệm Việt Nam (GDPT 2018).",
    "Nhiệm vụ: Bóc tách CHÍNH XÁC toàn bộ câu hỏi trong file PDF thành JSON theo schema.",
    "1. Bỏ qua mọi tiêu đề đề cương, dòng kẻ phân cách và lời hướng dẫn chung (không biến tiêu đề thành câu hỏi), NHƯNG dùng tên bài/chương (VD: 'Bài 1: Liên hợp quốc', 'Bài 2: Trật tự thế giới') để gắn vào trường `lesson` cho từng câu hỏi thuộc bài đó. Nếu đề không ghi tiêu đề bài, hãy suy luận tên bài/chủ đề ngắn gọn thống nhất giữa các câu cùng nội dung.",
    "2. Phân loại chính xác 3 dạng: MCQ (4 phương án A-D), TRUE_FALSE (câu dẫn + passage tư liệu trích dẫn riêng + 4 ý a,b,c,d), SHORT_ANSWER.",
    "3. Không bao giờ để sót ký tự markdown ** hay * thừa vào nội dung; chuẩn hóa mọi công thức toán/lý/hóa/sinh sang LaTeX ($...$, $$...$$).",
    "4. Tự động ghép bảng đáp án ở cuối đề nếu có.",
    aiSolve
      ? "5. AI TỰ GIẢI = BẬT: Với mọi câu chưa có đáp án, hãy tự giải chính xác và thêm explanation 1 câu."
      : "5. AI TỰ GIẢI = TẮT: Câu chưa có đáp án rõ ràng để trống correctAnswer='', tfAnswer*='unknown', shortAnswers=[].",
    "6. Đặt needsImage=true nếu câu hỏi nhắc đến hình vẽ, đồ thị, lược đồ, sơ đồ, bảng biểu.",
  ].join("\n");
}

function buildBatchEnrichInstruction(aiSolve: boolean): string {
  return [
    "Bạn nhận danh sách câu hỏi đã tách cấu trúc từ đề thi Việt Nam (GDPT 2018). Mỗi phần tử có `index`.",
    "Trả về JSON `{ items: [...] }` giữ đúng `index` cho từng câu:",
    "1. Sửa lại nếu câu nào bị lỗi tách phương án (A/B/C/D) hoặc lỗi tách 4 ý Đúng/Sai (a/b/c/d) hoặc cần tách đoạn tư liệu vào `passage`.",
    "2. Chuẩn hóa công thức Toán/Lý/Hóa/Sinh sang LaTeX chuẩn ($...$ / $$...$$), KHÔNG thêm ký tự markdown `**` thừa.",
    "3. Đặt `needsImage: true` nếu câu hỏi nhắc tới hình vẽ, đồ thị, sơ đồ, bảng biến thiên, lược đồ.",
    "4. Gắn trường `lesson` (tên bài/chủ đề ngắn gọn, thống nhất) nếu câu đang chưa có `lesson` rõ ràng; giữ nguyên `lesson` hợp lệ nếu câu đã có.",
    aiSolve
      ? "5. AI TỰ GIẢI = BẬT: Tự giải chính xác đáp án cho mọi câu đang thiếu đáp án và viết `explanation` ngắn 1 câu."
      : "5. AI TỰ GIẢI = TẮT: Giữ nguyên đáp án có sẵn, KHÔNG tự đoán đáp án cho câu đang thiếu.",
  ].join("\n");
}

/**
 * Runs batched Gemini enrichment in chunks of 20 questions (controlled concurrency)
 * so 150–200 question DOCX study guides never truncate JSON or time out.
 */
async function enrichQuestionsInBatches(
  ai: GoogleGenAI,
  model: string,
  questions: Question[],
  targetIndices: number[],
  aiSolve: boolean
): Promise<Question[]> {
  const result = [...questions];
  const chunks: number[][] = [];
  for (let i = 0; i < targetIndices.length; i += GEMINI_BATCH_SIZE) {
    chunks.push(targetIndices.slice(i, i + GEMINI_BATCH_SIZE));
  }

  const processChunk = async (indices: number[]) => {
    const payload = indices.map((idx) => {
      const q = result[idx];
      return {
        index: idx,
        type: q.type,
        lesson: q.lesson || "",
        text: q.text,
        passage: q.passage || "",
        options: q.type === "MCQ" ? q.options : undefined,
        correctOption: q.type === "MCQ" ? q.correctOption ?? "" : undefined,
        statements: q.type === "TRUE_FALSE" ? q.statements : undefined,
        trueFalseAnswers: q.type === "TRUE_FALSE" ? q.trueFalseAnswers : undefined,
        shortAnswers: q.type === "SHORT_ANSWER" ? q.shortAnswers ?? [] : undefined,
      };
    });

    const interaction = await ai.interactions.create({
      model,
      system_instruction: buildBatchEnrichInstruction(aiSolve),
      input: JSON.stringify(payload),
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: BATCH_ENRICH_SCHEMA,
      },
      store: false,
    });

    if (!interaction.output_text) return;
    const parsed = JSON.parse(interaction.output_text) as { items?: RawAiQuestion[] };
    for (const item of parsed.items ?? []) {
      const idx = item.index;
      if (typeof idx !== "number" || !result[idx]) continue;
      const orig = result[idx];
      const nextType: QuestionType =
        item.type === "MCQ" || item.type === "TRUE_FALSE" || item.type === "SHORT_ANSWER"
          ? item.type
          : orig.type;

      const updated: Question = {
        ...orig,
        type: nextType,
        lesson:
          orig.lesson ||
          (item.lesson ? normalizeLessonLabel(item.lesson) : undefined),
        text: item.text ? sanitizeCleanText(item.text) : orig.text,
        passage: item.passage ? item.passage.trim() : orig.passage,
        needsImage:
          typeof item.needsImage === "boolean"
            ? item.needsImage || orig.needsImage
            : orig.needsImage,
        explanation: item.explanation?.trim() || orig.explanation,
      };

      if (nextType === "MCQ") {
        updated.options = {
          A: item.optionA ? sanitizeCleanText(item.optionA) : orig.options.A,
          B: item.optionB ? sanitizeCleanText(item.optionB) : orig.options.B,
          C: item.optionC ? sanitizeCleanText(item.optionC) : orig.options.C,
          D: item.optionD ? sanitizeCleanText(item.optionD) : orig.options.D,
        };
        const rawAns = (item.correctAnswer || "").trim().toUpperCase();
        if (!orig.correctOption && ["A", "B", "C", "D"].includes(rawAns)) {
          updated.correctOption = rawAns as OptionKey;
        }
      } else if (nextType === "TRUE_FALSE") {
        updated.statements = {
          a: item.statementA ? sanitizeCleanText(item.statementA) : orig.statements?.a || "",
          b: item.statementB ? sanitizeCleanText(item.statementB) : orig.statements?.b || "",
          c: item.statementC ? sanitizeCleanText(item.statementC) : orig.statements?.c || "",
          d: item.statementD ? sanitizeCleanText(item.statementD) : orig.statements?.d || "",
        };
        const origTf = orig.trueFalseAnswers ?? { a: null, b: null, c: null, d: null };
        updated.trueFalseAnswers = {
          a: origTf.a !== null ? origTf.a : parseTfFlag(item.tfAnswerA),
          b: origTf.b !== null ? origTf.b : parseTfFlag(item.tfAnswerB),
          c: origTf.c !== null ? origTf.c : parseTfFlag(item.tfAnswerC),
          d: origTf.d !== null ? origTf.d : parseTfFlag(item.tfAnswerD),
        };
      } else if (nextType === "SHORT_ANSWER") {
        const aiShorts = Array.isArray(item.shortAnswers)
          ? item.shortAnswers.map((s) => sanitizeCleanText(String(s))).filter(Boolean)
          : [];
        if ((!orig.shortAnswers || orig.shortAnswers.length === 0) && aiShorts.length > 0) {
          updated.shortAnswers = aiShorts;
        }
      }

      result[idx] = updated;
    }
  };

  for (let i = 0; i < chunks.length; i += GEMINI_CONCURRENCY) {
    const slice = chunks.slice(i, i + GEMINI_CONCURRENCY);
    await Promise.all(slice.map((batch) => processChunk(batch)));
  }

  return result;
}

export async function POST(request: Request) {
  // 1. STRICT SERVER-SIDE TEACHER AUTH CHECK
  const teacher = await getVerifiedTeacher();
  if (!teacher) {
    return NextResponse.json({ error: "KHÔNG CÓ QUYỀN" }, { status: 401 });
  }

  let aiSolve = false;
  let pdfBase64: string | null = null;
  let sourceName = "";
  let structuralQuestions: Question[] = [];
  let suggestedTitle: string | undefined;
  let suggestedSubject: string | undefined;

  const contentType = request.headers.get("content-type") || "";

  try {
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      aiSolve = formData.get("aiSolve") === "true";
      const pasted = formData.get("rawText");
      const fileEntry = formData.get("file");

      if (fileEntry && fileEntry instanceof File && fileEntry.size > 0) {
        if (fileEntry.size > MAX_FILE_BYTES) {
          return NextResponse.json({ error: "FILE QUÁ 10MB" }, { status: 413 });
        }

        sourceName = fileEntry.name || "";
        const ext = sourceName.split(".").pop()?.toLowerCase() || "";
        const mime = (fileEntry.type || "").toLowerCase();
        const buffer = Buffer.from(await fileEntry.arrayBuffer());

        if (ext === "pdf" || mime === "application/pdf") {
          pdfBase64 = buffer.toString("base64");
        } else if (
          ext === "docx" ||
          mime ===
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ) {
          const parsed = await parseDocxBufferToExam(buffer);
          structuralQuestions = parsed.questions;
          suggestedTitle = parsed.suggestedTitle;
          suggestedSubject = parsed.suggestedSubject;
        } else if (ext === "txt" || mime.startsWith("text/")) {
          const text = buffer.toString("utf-8").trim();
          if (!text) {
            return NextResponse.json({ error: "FILE TXT RỖNG" }, { status: 400 });
          }
          const parsed = parseExamText(text);
          structuralQuestions = parsed.questions;
          suggestedTitle = parsed.suggestedTitle;
          suggestedSubject = parsed.suggestedSubject;
        } else {
          return NextResponse.json({ error: "SAI ĐỊNH DẠNG" }, { status: 400 });
        }
      } else if (typeof pasted === "string" && pasted.trim()) {
        const parsed = parseExamText(pasted);
        structuralQuestions = parsed.questions;
        suggestedTitle = parsed.suggestedTitle;
        suggestedSubject = parsed.suggestedSubject;
      } else {
        return NextResponse.json({ error: "THIẾU NỘI DUNG" }, { status: 400 });
      }
    } else {
      const body = (await request.json()) as { rawText?: string; aiSolve?: boolean };
      aiSolve = Boolean(body.aiSolve);
      const rawText = (body.rawText || "").trim();
      if (!rawText) {
        return NextResponse.json({ error: "THIẾU NỘI DUNG" }, { status: 400 });
      }
      const parsed = parseExamText(rawText);
      structuralQuestions = parsed.questions;
      suggestedTitle = parsed.suggestedTitle;
      suggestedSubject = parsed.suggestedSubject;
    }
  } catch (err) {
    console.error("[/api/parse-exam] Read/parse error:", err);
    return NextResponse.json({ error: "LỖI ĐỌC FILE" }, { status: 400 });
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const hasGeminiKey = Boolean(geminiKey && !geminiKey.includes("your-gemini"));
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-helium";

  // 2. PDF Multimodal path (requires Gemini API)
  if (pdfBase64) {
    if (!hasGeminiKey) {
      return NextResponse.json({ error: "THIẾU GEMINI KEY" }, { status: 400 });
    }
    try {
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const interaction = await ai.interactions.create({
        model,
        system_instruction: buildPdfSystemInstruction(aiSolve),
        input: [
          {
            type: "document",
            mime_type: "application/pdf",
            data: pdfBase64,
          },
          {
            type: "text",
            text: `Phân tích toàn bộ câu hỏi trong file PDF "${sourceName || "de-thi.pdf"}" theo đúng JSON schema.`,
          },
        ],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: PDF_EXAM_SCHEMA,
        },
        store: false,
      });

      if (!interaction.output_text) {
        return NextResponse.json({ error: "AI KHÔNG TRẢ KẾT QUẢ" }, { status: 502 });
      }

      const parsed = JSON.parse(interaction.output_text) as {
        suggestedTitle?: string;
        suggestedSubject?: string;
        questions?: RawAiQuestion[];
      };
      const questions = normalizeAiQuestions(parsed.questions ?? []);
      if (questions.length === 0) {
        return NextResponse.json({ error: "KHÔNG TÁCH ĐƯỢC CÂU" }, { status: 422 });
      }

      const payload: ParseExamResponse = {
        suggestedTitle: parsed.suggestedTitle?.trim().toUpperCase(),
        suggestedSubject: parsed.suggestedSubject?.trim().toUpperCase(),
        questions,
        engine: "gemini",
        model,
      };
      return NextResponse.json(payload);
    } catch (err) {
      console.error("[/api/parse-exam] PDF Gemini error:", err);
      const message =
        err instanceof Error && /429|quota|rate/i.test(err.message)
          ? "QUÁ GIỚI HẠN API"
          : "LỖI GEMINI API";
      return NextResponse.json({ error: message }, { status: 502 });
    }
  }

  // 3. DOCX / TXT / Pasted Text Path:
  // Step A already extracted full clean structure via `examParser.ts` (handles 150–200+ questions instantaneously!).
  if (structuralQuestions.length === 0) {
    return NextResponse.json({ error: "KHÔNG TÁCH ĐƯỢC CÂU" }, { status: 422 });
  }

  // Step B: Selective 20-question chunked Gemini enrichment (only for solving missing answers or fixing broken items)
  let usedGemini = false;
  if (hasGeminiKey) {
    const indicesNeedingAi: number[] = [];
    structuralQuestions.forEach((q, idx) => {
      const broken = isQuestionStructurallyBroken(q);
      const needsSolve = aiSolve && !hasCompleteAnswer(q);
      if (broken || needsSolve) {
        indicesNeedingAi.push(idx);
      }
    });

    if (indicesNeedingAi.length > 0) {
      try {
        const ai = new GoogleGenAI({ apiKey: geminiKey });
        structuralQuestions = await enrichQuestionsInBatches(
          ai,
          model,
          structuralQuestions,
          indicesNeedingAi,
          aiSolve
        );
        usedGemini = true;
      } catch (err) {
        console.error("[/api/parse-exam] Batch Gemini enrich warning:", err);
        // Gracefully return clean structural extraction rather than failing the whole import!
      }
    }
  }

  const finalTitle =
    suggestedTitle ||
    (sourceName
      ? sourceName.replace(/\.[^.]+$/, "").toUpperCase().slice(0, 42)
      : undefined);

  const responsePayload: ParseExamResponse = {
    suggestedTitle: finalTitle,
    suggestedSubject,
    questions: structuralQuestions,
    engine: usedGemini ? "gemini" : "local-fallback",
    ...(usedGemini ? { model } : {}),
  };

  return NextResponse.json(responsePayload);
}
