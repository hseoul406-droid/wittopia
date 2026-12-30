export type NebulaTheme = "abyss" | "storm" | "aurora" | "cosmos";

export type QuestionType = "MCQ" | "TRUE_FALSE" | "SHORT_ANSWER";

export type OptionKey = "A" | "B" | "C" | "D";

export type StatementKey = "a" | "b" | "c" | "d";

export type TrueFalseAnswerMap = Record<StatementKey, boolean | null>;

/**
 * Student answer payload stored per question ID inside `submissions.answers`:
 * - MCQ -> "A" | "B" | "C" | "D"
 * - TRUE_FALSE -> Partial<Record<"a" | "b" | "c" | "d", boolean>>
 * - SHORT_ANSWER -> string
 */
export type StudentAnswerValue =
  | OptionKey
  | Partial<Record<StatementKey, boolean>>
  | string;

export type StudentAnswersMap = Record<string, StudentAnswerValue>;

/**
 * Public question shipped to Students — strictly omits all answer keys
 * (`correctOption`, `trueFalseAnswers`, `shortAnswers`, `explanation`).
 */
export interface PublicQuestion {
  id: string;
  type: QuestionType;
  text: string;
  /** Optional lesson / topic label (e.g. "Bài 1: Liên hợp quốc") */
  lesson?: string | null;
  /** Optional source passage / quote + citation for TRUE_FALSE or reading questions */
  passage?: string | null;
  options: Record<OptionKey, string>;
  statements?: Record<StatementKey, string>;
  imageUrl?: string | null;
  needsImage?: boolean;
}

/**
 * Full question accessible ONLY to authenticated Teachers & Server Grading API.
 */
export interface Question extends PublicQuestion {
  correctOption?: OptionKey | null;
  trueFalseAnswers?: TrueFalseAnswerMap;
  shortAnswers?: string[];
  explanation?: string;
}

export interface ExamSettings {
  durationMinutes: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showAnswersAfterSubmit: boolean;
  /** Admin toggle: allow students to view public leaderboard for this room */
  publicLeaderboard?: boolean;
  /** 0 = unlimited, 1 = single attempt (default), 2 = max 2 attempts */
  maxAttempts: number;
  openAt?: string | null;
  closeAt?: string | null;
}

export interface PublicExam {
  id: string;
  code: string;
  title: string;
  subject: string;
  theme: NebulaTheme;
  isLive: boolean;
  createdAt: string;
  settings: ExamSettings;
  questionCount: number;
  questions: PublicQuestion[];
}

export interface Exam extends Omit<PublicExam, "questions"> {
  questions: Question[];
}

export type SubmissionStatus = "in_progress" | "submitted";

export interface StudentSubmission {
  id: string;
  examId: string;
  examCode: string;
  studentUid: string;
  studentName: string;
  studentClass: string;
  status: SubmissionStatus;
  answers: StudentAnswersMap;
  flaggedIds: string[];
  correctCount: number;
  totalQuestions: number;
  score: number; // 0..10 rounded to 2 decimals
  durationSeconds: number;
  tabLeaves: number;
  maxStreak?: number;
  startedAt: string;
  submittedAt?: string;
}

export interface GradedQuestionReview {
  questionId: string;
  type: QuestionType;
  studentAnswer?: StudentAnswerValue;
  isCorrect: boolean;
  /** Earned credit fraction in [0, 1] (supports progressive TRUE_FALSE: 0, 0.1, 0.25, 0.5, 1.0) */
  earnedCredit: number;
  /** Present ONLY when exam.settings.showAnswersAfterSubmit === true */
  correctOption?: OptionKey | null;
  trueFalseAnswers?: TrueFalseAnswerMap;
  shortAnswers?: string[];
  explanation?: string;
}

export interface SubmitExamResult {
  submission: StudentSubmission;
  rank: number;
  showAnswers: boolean;
  review: GradedQuestionReview[];
}

export interface ParseExamResponse {
  suggestedTitle?: string;
  suggestedSubject?: string;
  questions: Question[];
  engine: "gemini" | "local-fallback";
  model?: string;
}

export interface ScoreBucket {
  range: string;
  count: number;
  min: number;
  max: number;
}

export interface RoomStats {
  activeCount: number;
  submittedCount: number;
  averageScore: number;
  highestScore: number;
  totalTabLeaves: number;
  distribution: ScoreBucket[];
}

export type LeaderboardSort = "score" | "fastest" | "tabLeaves";

export interface TeacherProfile {
  id: string;
  email: string;
  mode: "supabase" | "demo";
}

export type ConfidenceLevel = "sure" | "unsure";

export type ExamRunMode = "official" | "quick_practice";

export interface InstantCheckResult {
  revealAllowed: boolean;
  isCorrect?: boolean;
  earnedCredit?: number;
  correctOption?: OptionKey | null;
  trueFalseAnswers?: TrueFalseAnswerMap;
  shortAnswers?: string[];
  explanation?: string;
}

export interface ExamSessionMeta {
  mode: ExamRunMode;
  maxStreak: number;
  confidenceMap: Record<string, ConfidenceLevel>;
  goalScore: number | null;
  /** Present when student practices a specific lesson slice (never ranked on public leaderboard) */
  lessonLabel?: string | null;
  /** Hide leaderboard rank on result & story card (always true in quick practice / lesson practice) */
  hideRank?: boolean;
}

export interface ClassifyLessonsResponse {
  lessons: string[];
  assignments: { index: number; lesson: string }[];
  engine: "gemini" | "local-fallback";
  model?: string;
}

export interface PublicLeaderboardEntry {
  rank: number;
  displayName: string;
  studentClass?: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  durationSeconds: number;
  maxStreak: number;
  isCurrentUser: boolean;
}

export interface PublicLeaderboardResponse {
  enabled: boolean;
  examCode: string;
  examTitle: string;
  totalRanked: number;
  entries: PublicLeaderboardEntry[];
  currentUserEntry: PublicLeaderboardEntry | null;
}
