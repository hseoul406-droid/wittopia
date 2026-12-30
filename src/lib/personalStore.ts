import type { ConfidenceLevel, ExamRunMode, OptionKey } from "./types";

/**
 * Local-only personalization store for Wittopia (`localStorage`).
 * Keeps all personal student state (goal scores, confidence labels, memory notes,
 * wrong-question history, mini progress history, strikethroughs) strictly client-side
 * without modifying Supabase schemas or polluting official leaderboards.
 */

const GOALS_KEY = "wittopia_goal_scores_v1";
const NOTES_KEY = "wittopia_memory_notes_v1";
const WRONG_HISTORY_KEY = "wittopia_wrong_history_v1";
const ATTEMPT_HISTORY_KEY = "wittopia_attempt_history_v1";
const CONFIDENCE_KEY_PREFIX = "wittopia_confidence_";
const STRIKE_KEY_PREFIX = "wittopia_strike_";

export const GOAL_SCORE_PRESETS = [7.0, 8.0, 8.5, 9.0, 9.5] as const;

export interface AttemptHistoryEntry {
  id: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  maxStreak: number;
  durationSeconds: number;
  mode: ExamRunMode;
  timestamp: string;
}

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors cleanly
  }
}

function normalizeIdentity(studentName?: string): string {
  const cleaned = (studentName || "guest").trim().toLowerCase().replace(/\s+/g, "_");
  return cleaned || "guest";
}

function buildGoalBucketKey(examCode: string, studentName?: string): string {
  return `${examCode.trim().toUpperCase()}::${normalizeIdentity(studentName)}`;
}

// ---------------------------------------------------------------------------
// 1. Goal Score ("Điểm mục tiêu")
// ---------------------------------------------------------------------------

export function loadGoalScore(examCode: string, studentName?: string): number | null {
  if (!examCode.trim()) return null;
  const map = safeReadJson<Record<string, number>>(GOALS_KEY, {});
  const exact = map[buildGoalBucketKey(examCode, studentName)];
  if (typeof exact === "number" && Number.isFinite(exact)) return exact;
  // Fallback to exam-level guest key so setting goal before typing name still persists
  const fallback = map[buildGoalBucketKey(examCode, "guest")];
  return typeof fallback === "number" && Number.isFinite(fallback) ? fallback : null;
}

export function saveGoalScore(
  examCode: string,
  studentName: string | undefined,
  score: number | null
): void {
  if (!examCode.trim()) return;
  const map = safeReadJson<Record<string, number>>(GOALS_KEY, {});
  const key = buildGoalBucketKey(examCode, studentName);
  const guestKey = buildGoalBucketKey(examCode, "guest");
  if (score === null) {
    delete map[key];
    delete map[guestKey];
  } else {
    map[key] = score;
    map[guestKey] = score;
  }
  safeWriteJson(GOALS_KEY, map);
}

// ---------------------------------------------------------------------------
// 2. Memory Charm Notes ("Bùa nhớ") per Question ID
// ---------------------------------------------------------------------------

export function loadAllMemoryNotes(): Record<string, string> {
  return safeReadJson<Record<string, string>>(NOTES_KEY, {});
}

export function loadMemoryNote(questionId: string): string {
  const map = loadAllMemoryNotes();
  return typeof map[questionId] === "string" ? map[questionId] : "";
}

export function saveMemoryNote(questionId: string, note: string): void {
  const map = loadAllMemoryNotes();
  const trimmed = note.trim();
  if (!trimmed) {
    delete map[questionId];
  } else {
    map[questionId] = note;
  }
  safeWriteJson(NOTES_KEY, map);
}

// ---------------------------------------------------------------------------
// 3. Wrong-Question History per Exam (for Quick Practice "Ưu tiên câu từng sai")
// ---------------------------------------------------------------------------

export function loadWrongQuestionIds(examId: string): string[] {
  if (!examId) return [];
  const map = safeReadJson<Record<string, string[]>>(WRONG_HISTORY_KEY, {});
  const list = map[examId];
  return Array.isArray(list) ? list : [];
}

export function addWrongQuestionId(examId: string, questionId: string): void {
  if (!examId || !questionId) return;
  const map = safeReadJson<Record<string, string[]>>(WRONG_HISTORY_KEY, {});
  const existing = new Set<string>(Array.isArray(map[examId]) ? map[examId] : []);
  existing.add(questionId);
  map[examId] = Array.from(existing);
  safeWriteJson(WRONG_HISTORY_KEY, map);
}

export function syncWrongQuestionHistory(
  examId: string,
  wrongIds: string[],
  correctIds: string[] = []
): void {
  if (!examId) return;
  const map = safeReadJson<Record<string, string[]>>(WRONG_HISTORY_KEY, {});
  const set = new Set<string>(Array.isArray(map[examId]) ? map[examId] : []);
  for (const id of correctIds) set.delete(id);
  for (const id of wrongIds) set.add(id);
  map[examId] = Array.from(set);
  safeWriteJson(WRONG_HISTORY_KEY, map);
}

// ---------------------------------------------------------------------------
// 4. Mini Progress History per Exam + Student
// ---------------------------------------------------------------------------

function buildHistoryKey(examId: string, studentName?: string): string {
  return `${examId}::${normalizeIdentity(studentName)}`;
}

export function loadAttemptHistory(
  examId: string,
  studentName?: string
): AttemptHistoryEntry[] {
  if (!examId) return [];
  const map = safeReadJson<Record<string, AttemptHistoryEntry[]>>(
    ATTEMPT_HISTORY_KEY,
    {}
  );
  const list = map[buildHistoryKey(examId, studentName)];
  return Array.isArray(list) ? list : [];
}

export function appendAttemptHistory(
  examId: string,
  studentName: string | undefined,
  entry: AttemptHistoryEntry
): AttemptHistoryEntry[] {
  if (!examId) return [entry];
  const map = safeReadJson<Record<string, AttemptHistoryEntry[]>>(
    ATTEMPT_HISTORY_KEY,
    {}
  );
  const key = buildHistoryKey(examId, studentName);
  const prev = Array.isArray(map[key]) ? map[key] : [];
  // Avoid duplicating the exact same submission ID
  const deduped = prev.filter((item) => item.id !== entry.id);
  const next = [...deduped, entry].slice(-8);
  map[key] = next;
  safeWriteJson(ATTEMPT_HISTORY_KEY, map);
  return next;
}

// ---------------------------------------------------------------------------
// 5. Session Confidence & Strikethrough Persistence
// ---------------------------------------------------------------------------

export function loadConfidenceMap(sessionKey: string): Record<string, ConfidenceLevel> {
  return safeReadJson<Record<string, ConfidenceLevel>>(
    `${CONFIDENCE_KEY_PREFIX}${sessionKey}`,
    {}
  );
}

export function saveConfidenceMap(
  sessionKey: string,
  map: Record<string, ConfidenceLevel>
): void {
  safeWriteJson(`${CONFIDENCE_KEY_PREFIX}${sessionKey}`, map);
}

export function loadStruckOptions(sessionKey: string): Record<string, OptionKey[]> {
  return safeReadJson<Record<string, OptionKey[]>>(
    `${STRIKE_KEY_PREFIX}${sessionKey}`,
    {}
  );
}

export function saveStruckOptions(
  sessionKey: string,
  map: Record<string, OptionKey[]>
): void {
  safeWriteJson(`${STRIKE_KEY_PREFIX}${sessionKey}`, map);
}

// ---------------------------------------------------------------------------
// 6. Quick Practice Duration Calculator
// ---------------------------------------------------------------------------

/**
 * Computes proportional duration in minutes for a Quick Practice slice,
 * rounded cleanly to whole minutes with a 1-2 minute floor.
 */
export function calculateProportionalMinutes(
  selectedCount: number,
  totalQuestions: number,
  originalDurationMinutes: number
): number {
  const safeTotal = Math.max(1, totalQuestions);
  const safeSelected = Math.max(1, Math.min(selectedCount, safeTotal));
  const raw = (safeSelected / safeTotal) * Math.max(1, originalDurationMinutes);
  const floorMin = safeSelected <= 2 ? 1 : 2;
  return Math.max(floorMin, Math.round(raw));
}
