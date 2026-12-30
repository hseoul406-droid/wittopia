import type { Exam, PublicQuestion, Question } from "./types";
import { calculateProportionalMinutes } from "./personalStore";
import { generateRoomCode } from "./examService";

export interface LessonGroup<Q extends PublicQuestion = PublicQuestion> {
  name: string;
  questions: Q[];
  count: number;
}

export const UNASSIGNED_LESSON_LABEL = "Chưa phân bài";

/**
 * Formats an uppercase Vietnamese lesson header like `BÀI 1: LIÊN HỢP QUỐC`
 * into clean title-sentence form `Bài 1: Liên hợp quốc` (capped at 64 chars).
 */
export function normalizeLessonLabel(raw: string): string {
  const clean = raw
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–—•*:]+|[\s\-–—•*:]+$/g, "")
    .trim();
  if (!clean) return "";

  const lettersOnly = clean.replace(/[^A-Za-zÀ-ỹ]/g, "");
  const isAllUpper =
    lettersOnly.length >= 4 && lettersOnly === lettersOnly.toUpperCase();

  let formatted = clean;
  if (isAllUpper) {
    const lower = clean.toLowerCase();
    // Capitalize first letter of string and first letter after `: ` or `. `
    formatted = lower
      .replace(/^([a-zà-ỹ])/, (m) => m.toUpperCase())
      .replace(/([:.]\s+)([a-zà-ỹ])/g, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
  }

  return formatted.length > 64 ? `${formatted.slice(0, 61).trim()}...` : formatted;
}

/**
 * Groups questions by their `lesson` label while preserving first-appearance order.
 */
export function groupQuestionsByLesson<Q extends PublicQuestion>(
  questions: Q[],
  includeUnassigned = false
): LessonGroup<Q>[] {
  const map = new Map<string, Q[]>();

  for (const q of questions) {
    const name = q.lesson?.trim() || (includeUnassigned ? UNASSIGNED_LESSON_LABEL : "");
    if (!name) continue;
    const list = map.get(name) ?? [];
    list.push(q);
    map.set(name, list);
  }

  return Array.from(map.entries()).map(([name, qs]) => ({
    name,
    questions: qs,
    count: qs.length,
  }));
}

/**
 * Renames a lesson label across all matching questions atomically.
 */
export function renameLessonInQuestions(
  questions: Question[],
  oldName: string,
  newName: string
): Question[] {
  const target = newName.trim();
  if (!target || oldName === target) return questions;
  return questions.map((q) => {
    const cur = q.lesson?.trim() || UNASSIGNED_LESSON_LABEL;
    if (cur === oldName) {
      return { ...q, lesson: target };
    }
    return q;
  });
}

/**
 * Merges all questions from `sourceLesson` into `targetLesson`.
 */
export function mergeLessonsInQuestions(
  questions: Question[],
  sourceLesson: string,
  targetLesson: string
): Question[] {
  if (!sourceLesson || !targetLesson || sourceLesson === targetLesson) {
    return questions;
  }
  return renameLessonInQuestions(questions, sourceLesson, targetLesson);
}

/**
 * Builds N independent child Exams from a multi-lesson parent Exam:
 * - Title: `[Parent Title] - [Lesson Name]`
 * - Unique room codes derived from base code (<= 12 chars, collision-free)
 * - Fresh unique question IDs so Supabase `questions.id` primary keys never collide
 * - Proportional duration rounded cleanly to whole minutes
 */
export function buildSplitExamsByLesson(
  parentExam: Exam,
  existingCodes: string[] = []
): Exam[] {
  const groups = groupQuestionsByLesson(parentExam.questions, true);
  if (groups.length <= 1) return [parentExam];

  const usedCodes = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
  const baseCode = parentExam.code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
  const totalQ = Math.max(1, parentExam.questions.length);
  const nowTs = Date.now();

  return groups.map((group, idx) => {
    const suffix = `B${idx + 1}`;
    let candidateCode = `${baseCode || "WT"}${suffix}`.slice(0, 12);
    while (usedCodes.has(candidateCode)) {
      candidateCode = generateRoomCode(baseCode.slice(0, 2) || "WT");
    }
    usedCodes.add(candidateCode);

    const childDuration = calculateProportionalMinutes(
      group.count,
      totalQ,
      parentExam.settings.durationMinutes
    );

    const childExamId = `exam-${nowTs}-${idx + 1}-${Math.random()
      .toString(36)
      .slice(2, 5)}`;

    const clonedQuestions: Question[] = group.questions.map((q, qIdx) => ({
      ...q,
      id: `q-${nowTs}-${idx + 1}-${qIdx + 1}-${Math.random()
        .toString(36)
        .slice(2, 5)}`,
      lesson: group.name === UNASSIGNED_LESSON_LABEL ? null : group.name,
    }));

    const combinedTitle = `${parentExam.title.trim()} - ${group.name}`.toUpperCase();

    return {
      ...parentExam,
      id: childExamId,
      code: candidateCode,
      title: combinedTitle.slice(0, 84),
      createdAt: new Date(nowTs + idx * 1000).toISOString(),
      questionCount: clonedQuestions.length,
      settings: {
        ...parentExam.settings,
        durationMinutes: childDuration,
      },
      questions: clonedQuestions,
    };
  });
}
