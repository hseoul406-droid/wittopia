import { SEED_EXAMS, SEED_SUBMISSIONS } from "@/lib/seedData";
import type { Exam, PublicExam, StudentSubmission } from "@/lib/types";

interface DemoGlobalStore {
  exams: Exam[];
  submissions: StudentSubmission[];
}

const globalForQuzia = globalThis as unknown as {
  __quziaDemoStore?: DemoGlobalStore;
};

export function getDemoStore(): DemoGlobalStore {
  if (!globalForQuzia.__quziaDemoStore) {
    globalForQuzia.__quziaDemoStore = {
      exams: structuredClone(SEED_EXAMS),
      submissions: structuredClone(SEED_SUBMISSIONS),
    };
  }
  return globalForQuzia.__quziaDemoStore;
}

export function resetDemoStore(): void {
  globalForQuzia.__quziaDemoStore = {
    exams: structuredClone(SEED_EXAMS),
    submissions: structuredClone(SEED_SUBMISSIONS),
  };
}

/**
 * Strips ALL authoritative answer fields (`correctOption`, `trueFalseAnswers`,
 * `shortAnswers`, `explanation`) before sending exam payload to Students.
 */
export function stripExamAnswers(exam: Exam): PublicExam {
  return {
    id: exam.id,
    code: exam.code,
    title: exam.title,
    subject: exam.subject,
    theme: exam.theme,
    isLive: exam.isLive,
    createdAt: exam.createdAt,
    settings: exam.settings,
    questionCount: exam.questions.length,
    questions: exam.questions.map((q) => ({
      id: q.id,
      type: q.type || "MCQ",
      text: q.text,
      ...(q.lesson ? { lesson: q.lesson } : {}),
      ...(q.passage ? { passage: q.passage } : {}),
      options: q.options ?? { A: "", B: "", C: "", D: "" },
      ...(q.statements ? { statements: q.statements } : {}),
      ...(q.imageUrl ? { imageUrl: q.imageUrl } : {}),
      ...(q.needsImage ? { needsImage: q.needsImage } : {}),
    })),
  };
}
