import { cookies } from "next/headers";
import type {
  Exam,
  NebulaTheme,
  OptionKey,
  PublicExam,
  PublicQuestion,
  Question,
  QuestionType,
  StatementKey,
  StudentAnswersMap,
  StudentSubmission,
  TrueFalseAnswerMap,
} from "@/lib/types";
import { DEMO_STUDENT_COOKIE, isSupabaseConfigured } from "./config";
import { createSupabaseServerClient } from "./server";

export interface DbExamRow {
  id: string;
  code: string;
  title: string;
  subject: string;
  theme: NebulaTheme;
  is_live: boolean;
  duration_minutes: number;
  shuffle_questions: boolean;
  shuffle_options?: boolean | null;
  show_answers_after_submit: boolean;
  public_leaderboard?: boolean | null;
  max_attempts: number;
  open_at?: string | null;
  close_at?: string | null;
  created_at: string;
}

export type DbStatementsJson = Partial<Record<StatementKey, string>> & {
  __lesson?: string | null;
  lesson?: string | null;
  topic?: string | null;
};

export interface DbQuestionRow {
  id: string;
  exam_id: string;
  order_index: number;
  question_type?: QuestionType | null;
  text: string;
  passage?: string | null;
  option_a?: string | null;
  option_b?: string | null;
  option_c?: string | null;
  option_d?: string | null;
  statements?: DbStatementsJson | null;
  image_url?: string | null;
  needs_image?: boolean | null;
}

export interface DbAnswerRow {
  question_id: string;
  exam_id: string;
  correct_option?: OptionKey | null;
  true_false_answers?: TrueFalseAnswerMap | null;
  short_answers?: string[] | null;
  explanation?: string | null;
}

export interface DbSubmissionRow {
  id: string;
  exam_id: string;
  exam_code: string;
  student_uid: string;
  student_name: string;
  student_class: string;
  status: "in_progress" | "submitted";
  answers: StudentAnswersMap | null;
  flagged_ids: string[] | null;
  correct_count: number;
  total_questions: number;
  score: number | string;
  duration_seconds: number;
  tab_leaves: number;
  max_streak?: number | null;
  started_at: string;
  submitted_at: string | null;
}

export function mapDbQuestionToPublic(row: DbQuestionRow): PublicQuestion {
  const type: QuestionType = row.question_type || "MCQ";
  const rawMeta =
    row.statements && typeof row.statements === "object" ? row.statements : null;

  const rawLesson =
    (typeof rawMeta?.__lesson === "string" && rawMeta.__lesson.trim()) ||
    (typeof rawMeta?.lesson === "string" && rawMeta.lesson.trim()) ||
    (typeof rawMeta?.topic === "string" && rawMeta.topic.trim()) ||
    "";

  const cleanStatements: Record<StatementKey, string> | undefined =
    type === "TRUE_FALSE" && rawMeta
      ? {
          a: typeof rawMeta.a === "string" ? rawMeta.a : "",
          b: typeof rawMeta.b === "string" ? rawMeta.b : "",
          c: typeof rawMeta.c === "string" ? rawMeta.c : "",
          d: typeof rawMeta.d === "string" ? rawMeta.d : "",
        }
      : undefined;

  return {
    id: row.id,
    type,
    text: row.text,
    ...(rawLesson ? { lesson: rawLesson } : {}),
    ...(row.passage ? { passage: row.passage } : {}),
    options: {
      A: row.option_a ?? "",
      B: row.option_b ?? "",
      C: row.option_c ?? "",
      D: row.option_d ?? "",
    },
    ...(cleanStatements ? { statements: cleanStatements } : {}),
    ...(row.image_url ? { imageUrl: row.image_url } : {}),
    ...(row.needs_image ? { needsImage: row.needs_image } : {}),
  };
}

export function mapDbExamToPublic(
  row: DbExamRow,
  questions: DbQuestionRow[]
): PublicExam {
  const sorted = [...questions].sort((a, b) => a.order_index - b.order_index);
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    subject: row.subject,
    theme: row.theme,
    isLive: row.is_live,
    createdAt: row.created_at,
    settings: {
      durationMinutes: row.duration_minutes,
      shuffleQuestions: row.shuffle_questions,
      shuffleOptions: Boolean(row.shuffle_options),
      showAnswersAfterSubmit: row.show_answers_after_submit,
      publicLeaderboard: Boolean(row.public_leaderboard),
      maxAttempts: row.max_attempts ?? 1,
      openAt: row.open_at ?? null,
      closeAt: row.close_at ?? null,
    },
    questionCount: sorted.length,
    questions: sorted.map(mapDbQuestionToPublic),
  };
}

export function mapDbExamToTeacher(
  row: DbExamRow,
  questions: DbQuestionRow[],
  answers: DbAnswerRow[]
): Exam {
  const answerMap = new Map<string, DbAnswerRow>();
  for (const a of answers) {
    answerMap.set(a.question_id, a);
  }
  const sorted = [...questions].sort((a, b) => a.order_index - b.order_index);
  const fullQuestions: Question[] = sorted.map((q) => {
    const ans = answerMap.get(q.id);
    const pub = mapDbQuestionToPublic(q);
    return {
      ...pub,
      correctOption: ans?.correct_option ?? null,
      ...(ans?.true_false_answers ? { trueFalseAnswers: ans.true_false_answers } : {}),
      ...(ans?.short_answers ? { shortAnswers: ans.short_answers } : {}),
      ...(ans?.explanation ? { explanation: ans.explanation } : {}),
    };
  });

  return {
    id: row.id,
    code: row.code,
    title: row.title,
    subject: row.subject,
    theme: row.theme,
    isLive: row.is_live,
    createdAt: row.created_at,
    settings: {
      durationMinutes: row.duration_minutes,
      shuffleQuestions: row.shuffle_questions,
      shuffleOptions: Boolean(row.shuffle_options),
      showAnswersAfterSubmit: row.show_answers_after_submit,
      publicLeaderboard: Boolean(row.public_leaderboard),
      maxAttempts: row.max_attempts ?? 1,
      openAt: row.open_at ?? null,
      closeAt: row.close_at ?? null,
    },
    questionCount: fullQuestions.length,
    questions: fullQuestions,
  };
}

export function mapDbSubmission(row: DbSubmissionRow): StudentSubmission {
  return {
    id: row.id,
    examId: row.exam_id,
    examCode: row.exam_code,
    studentUid: row.student_uid,
    studentName: row.student_name,
    studentClass: row.student_class || "",
    status: row.status,
    answers: row.answers ?? {},
    flaggedIds: row.flagged_ids ?? [],
    correctCount: Number(row.correct_count ?? 0),
    totalQuestions: Number(row.total_questions ?? 0),
    score: Number(row.score ?? 0),
    durationSeconds: Number(row.duration_seconds ?? 0),
    tabLeaves: Number(row.tab_leaves ?? 0),
    maxStreak: Number(row.max_streak ?? 0),
    startedAt: row.started_at,
    submittedAt: row.submitted_at ?? undefined,
  };
}

export async function resolveStudentUid(
  createIfDemoMissing = false
): Promise<{ uid: string | null; newDemoCookieUid?: string }> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return { uid: null };
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return { uid: user?.id ?? null };
  }

  const cookieStore = await cookies();
  const existing = cookieStore.get(DEMO_STUDENT_COOKIE)?.value;
  if (existing) return { uid: existing };

  if (createIfDemoMissing) {
    const generated = crypto.randomUUID();
    return { uid: generated, newDemoCookieUid: generated };
  }
  return { uid: null };
}
