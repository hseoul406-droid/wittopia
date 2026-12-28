import type {
  OptionKey,
  Question,
  StatementKey,
  StudentAnswerValue,
  TrueFalseAnswerMap,
} from "./types";

export const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];
export const STATEMENT_KEYS: StatementKey[] = ["a", "b", "c", "d"];

/**
 * Progressive scoring ladder for Vietnamese THPT TRUE_FALSE questions:
 * 0 right -> 0 | 1 right -> 0.1 | 2 right -> 0.25 | 3 right -> 0.5 | 4 right -> 1.0
 */
export const TRUE_FALSE_LADDER: Record<number, number> = {
  0: 0,
  1: 0.1,
  2: 0.25,
  3: 0.5,
  4: 1.0,
};

/**
 * Normalizes short answers for tolerant comparison:
 * - trims and collapses whitespace
 * - normalizes Vietnamese decimal comma to dot (e.g. "2,5" === "2.5" === "2.50")
 * - handles numeric equality cleanly while preserving exact string match for text/fractions
 */
export function normalizeShortAnswer(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, " ")
    .replace(/−/g, "-")
    .toLowerCase();
}

export function shortAnswersMatch(studentRaw: string, acceptedRaw: string): boolean {
  const s = normalizeShortAnswer(studentRaw);
  const a = normalizeShortAnswer(acceptedRaw);
  if (!s || !a) return false;
  if (s === a) return true;

  // Normalize decimal separator comma <-> dot & strip spaces around signs
  const sCompact = s.replace(/\s+/g, "").replace(/,/g, ".");
  const aCompact = a.replace(/\s+/g, "").replace(/,/g, ".");
  if (sCompact === aCompact) return true;

  // Numeric equality (e.g., "2,50" == "2.5", "-0.5" == "-0,5")
  const numericPattern = /^[+-]?\d+(\.\d+)?$/;
  if (numericPattern.test(sCompact) && numericPattern.test(aCompact)) {
    const sNum = Number(sCompact);
    const aNum = Number(aCompact);
    if (Number.isFinite(sNum) && Number.isFinite(aNum)) {
      return Math.abs(sNum - aNum) < 1e-9;
    }
  }

  return false;
}

/**
 * Checks whether a teacher question has complete authoritative answer key(s).
 */
export function hasCompleteAnswer(q: Question): boolean {
  const type = q.type || "MCQ";
  if (type === "MCQ") {
    return Boolean(q.correctOption && OPTION_KEYS.includes(q.correctOption));
  }
  if (type === "TRUE_FALSE") {
    const tf = q.trueFalseAnswers;
    if (!tf) return false;
    return STATEMENT_KEYS.every((k) => typeof tf[k] === "boolean");
  }
  if (type === "SHORT_ANSWER") {
    return Boolean(
      q.shortAnswers && q.shortAnswers.some((ans) => ans.trim().length > 0)
    );
  }
  return false;
}

/**
 * Checks whether a student has entered an answer for a question (for progress bar & matrix).
 */
export function isQuestionAnswered(
  type: Question["type"],
  value: StudentAnswerValue | undefined
): boolean {
  if (value === undefined || value === null) return false;
  if (type === "MCQ") {
    return typeof value === "string" && OPTION_KEYS.includes(value as OptionKey);
  }
  if (type === "TRUE_FALSE") {
    if (typeof value !== "object") return false;
    return STATEMENT_KEYS.some((k) => typeof value[k] === "boolean");
  }
  if (type === "SHORT_ANSWER") {
    return typeof value === "string" && value.trim().length > 0;
  }
  return false;
}

/**
 * Grades a single question authoritatively on the server.
 * Returns `{ isCorrect, earnedCredit }` where `earnedCredit` is in [0, 1].
 */
export function gradeSingleQuestion(
  type: Question["type"],
  studentAnswer: StudentAnswerValue | undefined,
  answerKey: {
    correctOption?: OptionKey | null;
    trueFalseAnswers?: TrueFalseAnswerMap | null;
    shortAnswers?: string[] | null;
  }
): { isCorrect: boolean; earnedCredit: number } {
  if (type === "MCQ") {
    const correct = answerKey.correctOption;
    const isCorrect =
      Boolean(correct) && typeof studentAnswer === "string" && studentAnswer === correct;
    return { isCorrect, earnedCredit: isCorrect ? 1 : 0 };
  }

  if (type === "TRUE_FALSE") {
    const keyMap = answerKey.trueFalseAnswers;
    if (!keyMap || !studentAnswer || typeof studentAnswer !== "object") {
      return { isCorrect: false, earnedCredit: 0 };
    }
    let matched = 0;
    for (const k of STATEMENT_KEYS) {
      if (typeof keyMap[k] === "boolean" && studentAnswer[k] === keyMap[k]) {
        matched += 1;
      }
    }
    const earnedCredit = TRUE_FALSE_LADDER[matched] ?? 0;
    return { isCorrect: matched === 4, earnedCredit };
  }

  if (type === "SHORT_ANSWER") {
    const accepted = answerKey.shortAnswers ?? [];
    if (typeof studentAnswer !== "string" || !studentAnswer.trim()) {
      return { isCorrect: false, earnedCredit: 0 };
    }
    const isCorrect = accepted.some((acc) => shortAnswersMatch(studentAnswer, acc));
    return { isCorrect, earnedCredit: isCorrect ? 1 : 0 };
  }

  return { isCorrect: false, earnedCredit: 0 };
}
