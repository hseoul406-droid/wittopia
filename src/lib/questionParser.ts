export {
  QUICK_PASTE_SAMPLE,
  detectNeedsImage,
  sanitizeCleanText,
  parseExamText,
  parseMarkedLinesToExam,
  htmlToMarkedLines,
  isQuestionStructurallyBroken,
} from "./examParser";

import { parseExamText } from "./examParser";
import type { Question } from "./types";

export function parseQuickPasteQuestions(raw: string): Question[] {
  return parseExamText(raw).questions;
}
