import type {
  OptionKey,
  Question,
  QuestionType,
  StatementKey,
  TrueFalseAnswerMap,
} from "./types";
import { normalizeLessonLabel } from "./lessonUtils";

/**
 * Private Unicode sentinel tokens injected ONLY during HTML preprocessing
 * to track Word formatting (underline/red/highlight vs bold) before stripping
 * ALL HTML tags and markdown symbols. Never leaked into final output.
 */
const STRONG_MARK = "\uE001"; // Underline, Red text, Highlight, or explicit *
const BOLD_MARK = "\uE002"; // Bold-only (disambiguated: only accepted when unique among A-D)

const IMAGE_SIGNAL_REGEX =
  /(?:như\s*hình\s*vẽ|hình\s*bên|hình\s*sau|hình\s*\d+|đồ\s*thị\s*(?:bên|sau|dưới|trên|hình)|bảng\s*biến\s*thiên|sơ\s*đồ\s*(?:bên|sau|mạch)|biểu\s*đồ\s*(?:bên|sau|dưới)|quan\s*sát\s*hình|theo\s*hình|atlat|lược\s*đồ)/i;

export const QUICK_PASTE_SAMPLE = `ĐỀ CƯƠNG ÔN TẬP MÔN LỊCH SỬ 12
---***---
BÀI 1: LIÊN HỢP QUỐC
I. TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN
Câu 1. Tổ chức nào sau đây được thành lập năm 1945 nhằm duy trì hòa bình và an ninh thế giới?A. Liên minh châu Phi.    B. Liên hợp quốc.
C. Hội Quốc liên.    D. Hiệp hội các quốc gia Đông Nam Á.

Câu 2. Quan sát sơ đồ tổ chức Liên hợp quốc như hình vẽ bên dưới. Cơ quan nào giữ vai trò trọng yếu nhất trong việc duy trì hòa bình?
A. Ban Thư ký. | B. Tòa án Quốc tế.
C. Hội đồng Bảo an. | D. Đại hội đồng.

II. TRẮC NGHIỆM LỰA CHỌN ĐÚNG - SAI
Câu 1. Đọc đoạn tư liệu sau đây:
“Liên hợp quốc được thành lập nhằm duy trì hòa bình và an ninh thế giới, phát triển mối quan hệ hữu nghị giữa các dân tộc trên cơ sở tôn trọng nguyên tắc bình đẳng và quyền tự quyết của các dân tộc.”
(Nguyễn Anh Thái, Lịch sử thế giới hiện đại, NXB Giáo dục, tr. 224)
a) Đoạn tư liệu đề cập đến mục tiêu hoạt động của tổ chức Liên hợp quốc. (Đ)
b) Duy trì hòa bình và an ninh thế giới là mục tiêu hàng đầu của Liên hợp quốc. (Đ)
c) Liên hợp quốc được thành lập sau khi Chiến tranh lạnh kết thúc. (S)
d) Nguyên tắc hoạt động của tổ chức là tôn trọng quyền bình đẳng giữa các dân tộc. (Đ)

BÀI 2: TRẬT TỰ THẾ GIỚI TRONG CHIẾN TRANH LẠNH
III. TRẢ LỜI NGẮN
Câu 1. Hội nghị I-an-ta diễn ra vào năm nào?
Đáp án: 1945

BẢNG ĐÁP ÁN PHẦN I:
1B 2C`;

export function detectNeedsImage(text: string): boolean {
  return IMAGE_SIGNAL_REGEX.test(text);
}

/**
 * Decodes common HTML entities including Vietnamese typographic quotes.
 */
function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&ldquo;/gi, "“")
    .replace(/&rdquo;/gi, "”")
    .replace(/&lsquo;/gi, "‘")
    .replace(/&rsquo;/gi, "’")
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—")
    .replace(/&hellip;/gi, "...")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

/**
 * Final text sanitizer: strips ALL internal sentinels, HTML tags, stray markdown
 * (`**`, leading/trailing `*`, `__`, stray `|`), tabs, and collapses whitespace.
 */
export function sanitizeCleanText(raw: string): string {
  return raw
    .replace(/[\uE001\uE002]/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\*\*/g, "")
    .replace(/__/g, "")
    .replace(/(?:^|\s)\*(?=\S)/g, " ")
    .replace(/(?<=\S)\*(?=\s|$)/g, "")
    .replace(/\s*\|\s*/g, " ")
    .replace(/\t+/g, " ")
    .replace(/[ \u00A0]{2,}/g, " ")
    .trim();
}

function sanitizePreservingNewlines(raw: string): string {
  return raw
    .split("\n")
    .map((line) => sanitizeCleanText(line))
    .filter(Boolean)
    .join("\n")
    .trim();
}

/**
 * Inspects a single HTML block (paragraph/table row) BEFORE stripping HTML tags
 * and injects internal sentinel markers ONLY when formatting (`<u>`, `<mark>`,
 * red color, or `<strong>`/`<b>`) wraps an option label (e.g. `<u>A.</u>`)
 * or wraps the entire option text — avoiding false positives on random bold words.
 */
function annotateFormattedOptionMarks(htmlBlock: string): string {
  // Merge fragmented Word runs of the same formatting tag (e.g. `</strong><strong>`, `</u><u>`)
  let out = htmlBlock
    .replace(/<\/(strong|b|u|mark)>([ \t]*)<\1\b[^>]*>/gi, "$2")
    .replace(/<\/(strong|b|u|mark)>([ \t]*)<\1\b[^>]*>/gi, "$2");

  // 1. Strong answer indicators: <u>, <mark>, or red-colored <span>
  // Case 1a: Wraps option label directly (e.g. <u>A.</u>, <u>A. Nội dung...</u>, <mark>B.</mark>)
  out = out.replace(
    /<(u|mark)\b[^>]*>\s*(?:<(?:strong|b|em|span)\b[^>]*>\s*)*([A-D])\s*([.)])([\s\S]*?)<\/\1>/gi,
    (_m, _tag, letter: string, punct: string, rest: string) =>
      `${STRONG_MARK}${letter}${punct}${rest}`
  );

  // Case 1b: Red inline style on span wrapping option label
  out = out.replace(
    /<span\b[^>]*color\s*:\s*(?:red|#[a-f0-9]{3,6}|rgb\([^)]+\))[^>]*>\s*([A-D])\s*([.)])([\s\S]*?)<\/span>/gi,
    (full, letter: string, punct: string, rest: string) => {
      if (isRedStyleString(full)) {
        return `${STRONG_MARK}${letter}${punct}${rest}`;
      }
      return full;
    }
  );

  // Case 1c: Option label outside (even if wrapped in <strong>A.</strong>), followed by <u>/<mark> covering entire option body
  out = out.replace(
    /(?:<(?:strong|b)\b[^>]*>)?\s*([A-D][.)])(?:\s*<\/(?:strong|b|em|span)>)*\s*<(u|mark)\b[^>]*>([^<]{2,})<\/\2>(?=\s*(?:$|<\/(?:p|td|li|div|tr)|[\t|]|(?:<(?:strong|b|u|mark)\b[^>]*>)?\s*[A-D][.)]))/gi,
    (_m, label: string, _tag, inner: string) => `${STRONG_MARK}${label} ${inner}`
  );

  // 2. Bold answer indicators: <strong> / <b>
  // Case 2a: Wraps option label (`<strong>A.</strong>` or `<b>A. Liên hợp quốc.</b>`)
  out = out.replace(
    /<(strong|b)\b[^>]*>\s*([A-D])\s*([.)])([\s\S]*?)<\/\1>/gi,
    (_m, _tag, letter: string, punct: string, rest: string) =>
      `${BOLD_MARK}${letter}${punct}${rest}`
  );

  // Case 2b: Option label outside (`A. `), followed immediately by <strong> covering the ENTIRE option text
  out = out.replace(
    /([A-D][.)])\s*<(strong|b)\b[^>]*>([^<]{2,})<\/\2>(?=\s*(?:$|<\/(?:p|td|li|div|tr)|[\t|]|(?:<(?:strong|b|u|mark)\b[^>]*>)?\s*[A-D][.)]))/gi,
    (_m, label: string, _tag, inner: string) => `${BOLD_MARK}${label} ${inner}`
  );

  return out;
}

function isRedStyleString(tagSnippet: string): boolean {
  if (/color\s*:\s*red\b/i.test(tagSnippet)) return true;
  const hexMatch = tagSnippet.match(/color\s*:\s*#([0-9a-f]{6})/i);
  if (hexMatch) {
    const hex = hexMatch[1];
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return r >= 150 && g <= 85 && b <= 85;
  }
  const rgbMatch = tagSnippet.match(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/i);
  if (rgbMatch) {
    return (
      Number(rgbMatch[1]) >= 150 &&
      Number(rgbMatch[2]) <= 85 &&
      Number(rgbMatch[3]) <= 85
    );
  }
  return false;
}

/**
 * Converts HTML from `mammoth.convertToHtml()` into clean text lines while
 * preserving tabular option boundaries (`\t`) and internal option-answer sentinels.
 */
export function htmlToMarkedLines(html: string): string[] {
  const withFormatMarks = annotateFormattedOptionMarks(html);

  const flattened = withFormatMarks
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:td|th)>/gi, "\t")
    .replace(/<\/(?:p|div|li|tr|h[1-6]|blockquote)>/gi, "\n")
    .replace(/<sup\b[^>]*>([\s\S]*?)<\/sup>/gi, "^{$1}")
    .replace(/<sub\b[^>]*>([\s\S]*?)<\/sub>/gi, "_{$1}")
    .replace(/<[^>]+>/g, "");

  return decodeHtmlEntities(flattened)
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) =>
      line
        .replace(/\u00A0/g, " ")
        .replace(/[ ]{2,}/g, "    ") // keep wide multi-space option gap as 4 spaces temporarily
        .trim()
    )
    .filter((line) => line.replace(/[\uE001\uE002\s]/g, "").length > 0);
}

/**
 * Detects if a line switches the current question-format section (`I.`, `II.`, `III.`).
 */
function detectSectionSwitch(cleanLine: string): QuestionType | null {
  const normalized = cleanLine.toUpperCase();

  // Require section-like context (Roman numeral, PHẦN, or explicit trắc nghiệm / trả lời ngắn heading)
  const looksLikeHeading =
    /^(?:PHẦN|PART|[IVX]{1,4}\.|[A-C]\.)\s*/.test(normalized) ||
    /^(?:TRẮC\s*NGHIỆM|CÂU\s*TRẮC\s*NGHIỆM|CÂU\s*HỎI\s*TRẢ\s*LỜI\s*NGẮN|TRẢ\s*LỜI\s*NGẮN)/.test(
      normalized
    );

  if (!looksLikeHeading) return null;

  if (
    /ĐÚNG\s*[-–—/&\s]*SAI/.test(normalized) ||
    /TRUE\s*[-–—/&\s]*FALSE/.test(normalized)
  ) {
    return "TRUE_FALSE";
  }
  if (/TRẢ\s*LỜI\s*NGẮN|ĐIỀN\s*KHUYẾT|SHORT\s*ANSWER/.test(normalized)) {
    return "SHORT_ANSWER";
  }
  if (
    /NHIỀU\s*(?:PHƯƠNG\s*ÁN|LỰA\s*CHỌN)|TRẮC\s*NGHIỆM\s*KHÁCH\s*QUAN|PHẦN\s*I\b|^I\.\s*TRẮC\s*NGHIỆM/.test(
      normalized
    )
  ) {
    return "MCQ";
  }
  return null;
}

/**
 * Detects layout junk, document titles, lesson/chapter headers, boilerplate
 * instructions, and visual separators that must NEVER become questions.
 */
function isIgnoredHeaderOrDivider(cleanLine: string): boolean {
  if (!cleanLine) return true;

  // 1. Visual divider lines: ---***---, ===, ___, ***, ---
  if (/^[\s\-_=*~•·|─━═.]+$/.test(cleanLine)) return true;

  // 2. Lesson / Chapter / Unit / Part titles: BÀI 1:, Bài 6., CHƯƠNG 1..., PHẦN I...
  if (
    /^(?:bài|chương|chủ\s*đề|chuyên\s*đề|phần|tiết|tuần|unit|lesson|module)\s*(?:số\s*)?(?:\d+|[ivxlcdm]+)(?:\s*[\.:\-–—]|\s|$)/i.test(
      cleanLine
    ) &&
    !/^(?:bài\s*tập)\s*\d+/i.test(cleanLine)
  ) {
    return true;
  }

  // 3. Explicit document metadata & exam title prefixes
  if (
    /^(?:đề\s*cương|đề\s*ôn|ôn\s*tập|kiểm\s*tra|đề\s*thi|đề\s*kiểm\s*tra|đề\s*tham\s*khảo|đề\s*minh\s*họa|trường\s*thpt|trường\s*thcs|sở\s*giáo\s*dục|sở\s*gd|bộ\s*giáo\s*dục|bộ\s*gd|năm\s*học|học\s*k[ìỳ]|môn\s*(?:thi|học)?\s*[:\-]|thời\s*gian\s*làm\s*bài|họ\s*(?:và\s*)?tên|số\s*báo\s*danh|mã\s*đề|tổ\s*(?:bộ\s*môn|chuyên\s*môn)|(?:[-–—*=\s]*hết[-–—*=\s]*\.?))$/i.test(
      cleanLine
    ) ||
    /^(?:đề\s*cương|kiểm\s*tra\s*(?:giữa|cuối|học|định)|đề\s*(?:thi|ôn|kiểm\s*tra|tham\s*khảo)|trường\s*(?:thpt|thcs)|sở\s*gd|bộ\s*gd|năm\s*học\s*\d|thời\s*gian\s*làm\s*bài|họ\s*và\s*tên\s*[:.]|mã\s*đề\s*[:\s])/i.test(
      cleanLine
    )
  ) {
    return true;
  }

  // 4. GDPT 2018 boilerplate section instructions
  if (
    /^(?:thí\s*sinh\s*trả\s*lời|mỗi\s*câu\s*hỏi\s*thí\s*sinh|trong\s*mỗi\s*ý\s*a\)|học\s*sinh\s*chọn|chọn\s*một\s*phương\s*án|hãy\s*chọn\s*phương\s*án\s*đúng\s*nhất\s*cho\s*các\s*câu)/i.test(
      cleanLine
    )
  ) {
    return true;
  }

  // 5. Standalone ALL-CAPS heading line (not a question, no ?, no options A., no a))
  const lettersOnly = cleanLine.replace(/[^A-Za-zÀ-ỹ]/g, "");
  const isAllCaps =
    lettersOnly.length >= 6 &&
    lettersOnly === lettersOnly.toUpperCase() &&
    !/^(?:CÂU|BÀI\s*TẬP)\s*\d+/i.test(cleanLine) &&
    !/[?]/.test(cleanLine) &&
    !/(?:^|\s)[A-D]\.\s/.test(cleanLine);

  if (isAllCaps && cleanLine.length <= 140) {
    return true;
  }

  return false;
}

function isAnswerTableHeading(cleanLine: string): boolean {
  return /^(?:bảng\s*đáp\s*án|đáp\s*án\s*(?:phần|tham\s*khảo|chi\s*tiết|trắc\s*nghiệm|đề)?)\s*[:\-–—]?\s*$/i.test(
    cleanLine
  );
}

/**
 * Matches the start of a numbered question (`Câu 1.`, `Câu 1:`, `Câu 1)`, `Câu 1 ...`).
 */
function matchQuestionStart(
  rawLine: string,
  allowBareNumber = false
): { num: number; rest: string } | null {
  const strippedLead = rawLine.replace(/^[\uE001\uE002*\s]+/, "");
  const m = strippedLead.match(
    /^(?:câu|question)\s*(?:số\s*)?(\d{1,3})\s*(?:[\.\:\)\-]\s*|\s+)(.*)$/i
  );
  if (m) {
    return { num: Number(m[1]), rest: m[2] ?? "" };
  }
  if (allowBareNumber) {
    const bare = strippedLead.match(/^(\d{1,3})\s*[\.\)]\s+(.+)$/);
    if (bare) {
      return { num: Number(bare[1]), rest: bare[2] ?? "" };
    }
  }
  return null;
}

/**
 * Detects subject automatically from document header text (including SỬ, ĐỊA, VĂN).
 */
export function detectSubjectFromText(text: string): string | undefined {
  const sample = text.slice(0, 1200).toUpperCase();
  if (/LỊCH\s*SỬ|MÔN\s*SỬ|LIÊN\s*HỢP\s*QUỐC|CHIẾN\s*TRANH\s*LẠNH/.test(sample)) return "SỬ";
  if (/ĐỊA\s*L[ÍÝ]|MÔN\s*ĐỊA|ATLAT/.test(sample)) return "ĐỊA";
  if (/NGỮ\s*VĂN|MÔN\s*VĂN|TÁC\s*PHẨM\s*VĂN\s*HỌC/.test(sample)) return "VĂN";
  if (/VẬT\s*L[ÍÝ]|DAO\s*ĐỘNG\s*ĐIỀU\s*HÒA|SÓNG\s*CƠ/.test(sample)) return "VẬT LÝ";
  if (/HÓA\s*HỌC|HOÁ\s*HỌC|ESTER|HIDROCACBON/.test(sample)) return "HÓA";
  if (/SINH\s*HỌC|DI\s*TRUYỀN|ADN|ARN/.test(sample)) return "SINH";
  if (/TIẾNG\s*ANH|ENGLISH|IELTS|CHOOSE\s*THE\s*CORRECT/.test(sample)) return "ANH";
  if (/TOÁN\s*HỌC|MÔN\s*TOÁN|TÍCH\s*PHÂN|HÀM\s*SỐ|NGUYÊN\s*HÀM/.test(sample)) return "TOÁN";
  return undefined;
}

/**
 * Splits MCQ block cleanly even when:
 * - Multiple options appear on the SAME line separated by tabs, spaces, or `|`
 * - `A.` is glued directly after `?` or `:` (e.g. `...nào sau đây?A. Duy trì...`)
 * - Option letters are wrapped in Word formatting sentinels
 */
function extractMcqFromBlock(rawBlock: string): {
  stem: string;
  options: Record<OptionKey, string>;
  correctOption: OptionKey | null;
  explanation?: string;
} {
  let text = rawBlock;
  let explicitAnswer: OptionKey | null = null;
  let explanation: string | undefined;

  // Extract trailing explicit "Đáp án: B" / "Lời giải: ..." lines
  const lines = text.split("\n");
  const keptLines: string[] = [];
  for (const l of lines) {
    const cleanL = sanitizeCleanText(l);
    const ansM = cleanL.match(/^(?:đáp\s*án|ans|answer|key|chọn)\s*[:\-]?\s*([A-D])\b/i);
    if (ansM) {
      explicitAnswer = ansM[1].toUpperCase() as OptionKey;
      continue;
    }
    const expM = cleanL.match(/^(?:lời\s*giải|giải\s*thích|hướng\s*dẫn)\s*[:\-]\s*(.+)$/i);
    if (expM) {
      explanation = expM[1].trim();
      continue;
    }
    keptLines.push(l);
  }
  text = keptLines.join("\n");

  // Locate sequential anchors A -> B -> C -> D respecting boundaries
  // Supports both `A.` (preferred) and `A)` fallback, including glued `?A.`, `.B.`, `| C.`, `\tD.`
  const findAnchor = (
    letter: OptionKey,
    fromIndex: number,
    punctMode: "dot" | "paren"
  ): { start: number; contentStart: number; leadMarks: string } | null => {
    const slice = text.slice(fromIndex);
    const punct = punctMode === "dot" ? "\\." : "\\)";
    // Look for boundary before optional sentinels/asterisk + Letter + punct
    const re = new RegExp(
      `(?:^|[\\s|?:;\\)\\t]|(?:(?<=[a-zà-ỹ0-9”"»])|(?<=[A-ZÀ-Ỹ]{2}))\\.)([\\uE001\\uE002*]*)\\s*${letter}${punct}\\s*`,
      "g"
    );
    const m = re.exec(slice);
    if (!m) return null;

    // Match start includes the boundary character (if not start-of-string), so advance past separator
    const fullMatch = m[0];
    const letterOffset = fullMatch.search(
      new RegExp(`[\\uE001\\uE002*]*\\s*${letter}${punct}`)
    );
    const absStart = fromIndex + m.index + Math.max(0, letterOffset);
    const absContentStart = fromIndex + m.index + fullMatch.length;
    return {
      start: absStart,
      contentStart: absContentStart,
      leadMarks: m[1] || "",
    };
  };

  let mode: "dot" | "paren" = "dot";
  let aPos = findAnchor("A", 0, "dot");
  if (!aPos) {
    aPos = findAnchor("A", 0, "paren");
    if (aPos) mode = "paren";
  }

  if (!aPos) {
    return {
      stem: sanitizePreservingNewlines(text),
      options: { A: "", B: "", C: "", D: "" },
      correctOption: explicitAnswer,
      explanation,
    };
  }

  const bPos = findAnchor("B", aPos.contentStart, mode);
  const cPos = bPos ? findAnchor("C", bPos.contentStart, mode) : findAnchor("C", aPos.contentStart, mode);
  const dPos = cPos ? findAnchor("D", cPos.contentStart, mode) : bPos ? findAnchor("D", bPos.contentStart, mode) : null;

  const anchors: { key: OptionKey; start: number; contentStart: number; leadMarks: string }[] = [
    { key: "A", ...aPos },
  ];
  if (bPos) anchors.push({ key: "B", ...bPos });
  if (cPos) anchors.push({ key: "C", ...cPos });
  if (dPos) anchors.push({ key: "D", ...dPos });

  const stemRaw = text.slice(0, anchors[0].start);
  const rawOptions: Record<OptionKey, string> = { A: "", B: "", C: "", D: "" };
  const strongMarked: OptionKey[] = [];
  const boldMarked: OptionKey[] = [];

  for (let i = 0; i < anchors.length; i++) {
    const cur = anchors[i];
    const nextStart = i + 1 < anchors.length ? anchors[i + 1].start : text.length;
    const rawSegment = text.slice(cur.contentStart, nextStart);
    const combinedMarks = cur.leadMarks + rawSegment.slice(0, 3);

    if (
      combinedMarks.includes(STRONG_MARK) ||
      cur.leadMarks.includes("*") ||
      /\*\s*$/.test(rawSegment.trim())
    ) {
      strongMarked.push(cur.key);
    } else if (combinedMarks.includes(BOLD_MARK)) {
      boldMarked.push(cur.key);
    }

    rawOptions[cur.key] = sanitizeCleanText(rawSegment);
  }

  // Unique-marker disambiguation:
  // 1) Explicit "Đáp án: X" wins
  // 2) Unique underline / red / highlight / asterisk wins
  // 3) Unique bold wins (if all 4 A/B/C/D are bolded, boldMarked.length === 4 -> ignored!)
  let correctOption: OptionKey | null = explicitAnswer;
  if (!correctOption && strongMarked.length === 1) {
    correctOption = strongMarked[0];
  } else if (!correctOption && boldMarked.length === 1) {
    correctOption = boldMarked[0];
  }

  return {
    stem: sanitizePreservingNewlines(stemRaw),
    options: rawOptions,
    correctOption,
    explanation,
  };
}

/**
 * Separates lead-in question (e.g. "Đọc đoạn tư liệu sau đây:") from
 * quoted source passage `“...”` + parenthetical citation `(Tác giả, sách, tr...)`.
 */
function splitLeadInAndPassage(headerRaw: string): {
  question: string;
  passage?: string;
} {
  const cleaned = sanitizePreservingNewlines(headerRaw);
  if (!cleaned) return { question: "" };

  // Pattern 1: Quoted passage `“...”` or `"..."` or `«...»` with optional citation `(...)`
  const quoteIdx = cleaned.search(/[“"«]/);
  if (quoteIdx >= 0) {
    const beforeQuote = cleaned.slice(0, quoteIdx).trim();
    const fromQuote = cleaned.slice(quoteIdx).trim();
    if (fromQuote.length >= 20) {
      // Ensure citation in parentheses at the end starts on its own clean line
      const formattedPassage = fromQuote.replace(
        /([”"»])\s*(\([^)]+\)\s*\.?)$/,
        "$1\n$2"
      );
      return {
        question: beforeQuote || "Đọc đoạn tư liệu sau đây:",
        passage: formattedPassage,
      };
    }
  }

  // Pattern 2: Multi-line lead-in where first line ends with `:` followed by source/table lines
  const lines = cleaned.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 2 && /:\s*$/.test(lines[0])) {
    return {
      question: lines[0],
      passage: lines.slice(1).join("\n"),
    };
  }

  return { question: cleaned };
}

/**
 * Splits a GDPT 2018 TRUE_FALSE block into:
 * - question (lead-in)
 * - passage (quoted source document + citation)
 * - statements { a, b, c, d }
 * - trueFalseAnswers { a, b, c, d }
 */
function extractTrueFalseFromBlock(rawBlock: string): {
  question: string;
  passage?: string;
  statements: Record<StatementKey, string>;
  trueFalseAnswers: TrueFalseAnswerMap;
  explanation?: string;
} {
  let text = rawBlock;
  let explanation: string | undefined;
  const tfAnswers: TrueFalseAnswerMap = { a: null, b: null, c: null, d: null };

  // Extract trailing summary answer line (e.g. "Đáp án: Đ - S - Đ - Đ" or "Đáp án: a) Đ, b) S, c) Đ, d) S")
  const keptLines: string[] = [];
  for (const line of text.split("\n")) {
    const cleanL = sanitizeCleanText(line);
    const expM = cleanL.match(/^(?:lời\s*giải|giải\s*thích|hướng\s*dẫn)\s*[:\-]\s*(.+)$/i);
    if (expM) {
      explanation = expM[1].trim();
      continue;
    }
    const ansM = cleanL.match(/^(?:đáp\s*án|ans|key)\s*[:\-]\s*(.+)$/i);
    if (ansM) {
      const tokens = ansM[1].match(/\b(?:đúng|sai|true|false|đ|s|t|f)\b/gi);
      if (tokens && tokens.length === 4) {
        const keys: StatementKey[] = ["a", "b", "c", "d"];
        keys.forEach((k, idx) => {
          tfAnswers[k] = /^(?:đ|đúng|t|true)$/i.test(tokens[idx]);
        });
      }
      continue;
    }
    keptLines.push(line);
  }
  text = keptLines.join("\n");

  const findSubAnchor = (
    letter: StatementKey,
    fromIndex: number
  ): { start: number; contentStart: number } | null => {
    const slice = text.slice(fromIndex);
    // Match `a)` or `a.` preceded by start-of-string, newline, tab, or >=2 spaces (avoiding mid-word matches)
    const re = new RegExp(
      `(?:^|[\\n\\t|]| {2,})([\\uE001\\uE002*]*)\\s*${letter}[.)]\\s+`,
      "g"
    );
    const m = re.exec(slice);
    if (!m) {
      // Relaxed single-space match after punctuation (e.g. `...nước. b) ...`)
      const relaxed = new RegExp(
        `(?:^|[\\s.;:?\\)])([\\uE001\\uE002*]*)\\s*${letter}\\)\\s+`,
        "g"
      );
      const rm = relaxed.exec(slice);
      if (!rm) return null;
      const offset = rm[0].search(new RegExp(`[\\uE001\\uE002*]*\\s*${letter}\\)`));
      return {
        start: fromIndex + rm.index + Math.max(0, offset),
        contentStart: fromIndex + rm.index + rm[0].length,
      };
    }
    const offset = m[0].search(new RegExp(`[\\uE001\\uE002*]*\\s*${letter}[.)]`));
    return {
      start: fromIndex + m.index + Math.max(0, offset),
      contentStart: fromIndex + m.index + m[0].length,
    };
  };

  const aPos = findSubAnchor("a", 0);
  const bPos = aPos ? findSubAnchor("b", aPos.contentStart) : null;
  const cPos = bPos ? findSubAnchor("c", bPos.contentStart) : null;
  const dPos = cPos ? findSubAnchor("d", cPos.contentStart) : null;

  const headerRaw = aPos ? text.slice(0, aPos.start) : text;
  const { question, passage } = splitLeadInAndPassage(headerRaw);

  const statements: Record<StatementKey, string> = { a: "", b: "", c: "", d: "" };
  const anchors: { key: StatementKey; start: number; contentStart: number }[] = [];
  if (aPos) anchors.push({ key: "a", ...aPos });
  if (bPos) anchors.push({ key: "b", ...bPos });
  if (cPos) anchors.push({ key: "c", ...cPos });
  if (dPos) anchors.push({ key: "d", ...dPos });

  for (let i = 0; i < anchors.length; i++) {
    const cur = anchors[i];
    const nextStart = i + 1 < anchors.length ? anchors[i + 1].start : text.length;
    let rawStmt = text.slice(cur.contentStart, nextStart);
    let cleanStmt = sanitizeCleanText(rawStmt);

    // Check inline trailing truth marker: (Đ), (Đúng), (S), (Sai), (True), (False)
    if (/\(\s*(?:đ|đúng|true|t)\s*\)\s*\.?$/i.test(cleanStmt)) {
      tfAnswers[cur.key] = true;
      cleanStmt = cleanStmt.replace(/\(\s*(?:đ|đúng|true|t)\s*\)\s*\.?$/i, "").trim();
    } else if (/\(\s*(?:s|sai|false|f)\s*\)\s*\.?$/i.test(cleanStmt)) {
      tfAnswers[cur.key] = false;
      cleanStmt = cleanStmt.replace(/\(\s*(?:s|sai|false|f)\s*\)\s*\.?$/i, "").trim();
    } else if (/\s*[-–—:]\s*(?:đúng|sai)\s*\.?$/i.test(cleanStmt)) {
      tfAnswers[cur.key] = /đúng\s*\.?$/i.test(cleanStmt);
      cleanStmt = cleanStmt.replace(/\s*[-–—:]\s*(?:đúng|sai)\s*\.?$/i, "").trim();
    }

    statements[cur.key] = cleanStmt;
  }

  return {
    question,
    passage,
    statements,
    trueFalseAnswers: tfAnswers,
    explanation,
  };
}

/**
 * Extracts a SHORT_ANSWER block.
 */
function extractShortAnswerFromBlock(rawBlock: string): {
  text: string;
  shortAnswers: string[];
  explanation?: string;
} {
  const promptLines: string[] = [];
  const shortAnswers: string[] = [];
  let explanation: string | undefined;

  for (const line of rawBlock.split("\n")) {
    const cleanL = sanitizeCleanText(line);
    if (!cleanL) continue;
    const ansM = cleanL.match(/^(?:đáp\s*án|ans|answer|key|kq|kết\s*quả)\s*[:\-]\s*(.+)$/i);
    if (ansM) {
      const parts = ansM[1]
        .split(/[;|]/)
        .map((s) => sanitizeCleanText(s))
        .filter(Boolean);
      shortAnswers.push(...parts);
      continue;
    }
    const expM = cleanL.match(/^(?:lời\s*giải|giải\s*thích|hướng\s*dẫn)\s*[:\-]\s*(.+)$/i);
    if (expM) {
      explanation = expM[1].trim();
      continue;
    }
    promptLines.push(cleanL);
  }

  return {
    text: promptLines.join("\n").trim(),
    shortAnswers,
    explanation,
  };
}

interface RawQuestionBlock {
  rawNumber: number;
  sectionHint: QuestionType;
  lessonIndex: number;
  lessonLabel?: string;
  lines: string[];
}

export interface StructuralParseResult {
  questions: Question[];
  suggestedTitle?: string;
  suggestedSubject?: string;
}

/**
 * Core deterministic GDPT 2018 Vietnamese Exam Parser.
 * Works on both `htmlToMarkedLines()` output (from `.docx`) and plain text lines (`.txt` / pasted text).
 */
export function parseMarkedLinesToExam(
  rawLines: string[],
  allowBareNumber = false
): StructuralParseResult {
  const fullCleanText = rawLines.map((l) => sanitizeCleanText(l)).join("\n");
  const suggestedSubject = detectSubjectFromText(fullCleanText);
  let suggestedTitle: string | undefined;

  let currentSection: QuestionType = "MCQ";
  let lessonIndex = 0;
  let currentLessonLabel: string | undefined;
  let inAnswerTable = false;

  const blocks: RawQuestionBlock[] = [];
  let activeBlock: RawQuestionBlock | null = null;

  // Map answer tables scoped per lesson/global: Map<lessonIndex, Map<qNum, OptionKey>>
  const scopedAnswerTables = new Map<number, Map<number, OptionKey>>();
  const globalAnswerTable = new Map<number, OptionKey>();

  const flushActiveBlock = () => {
    if (activeBlock && activeBlock.lines.some((l) => sanitizeCleanText(l).length > 0)) {
      blocks.push(activeBlock);
    }
    activeBlock = null;
  };

  for (const rawLine of rawLines) {
    const cleanLine = sanitizeCleanText(rawLine);
    if (!cleanLine) continue;

    // Capture top document title once if it's a clean exam title line
    if (
      !suggestedTitle &&
      blocks.length === 0 &&
      !activeBlock &&
      /^(?:đề\s*cương|đề\s*(?:thi|ôn|kiểm\s*tra)|kiểm\s*tra)/i.test(cleanLine)
    ) {
      suggestedTitle = cleanLine.toUpperCase().slice(0, 48);
    }

    // 1. Answer table header?
    if (isAnswerTableHeading(cleanLine)) {
      flushActiveBlock();
      inAnswerTable = true;
      continue;
    }

    // 2. Section switch (I. TRẮC NGHIỆM... / II. ĐÚNG - SAI / III. TRẢ LỜI NGẮN)?
    const nextSection = detectSectionSwitch(cleanLine);
    if (nextSection) {
      flushActiveBlock();
      inAnswerTable = false;
      currentSection = nextSection;
      continue;
    }

    // 3. Lesson/Chapter header (`BÀI 1:`, `Bài 6.`, `CHƯƠNG ...`) -> capture clean lesson title!
    if (
      /^(?:bài|chương|chủ\s*đề|chuyên\s*đề|unit|lesson)\s*(?:số\s*)?(?:\d+|[ivxlcdm]+)\b/i.test(
        cleanLine
      ) &&
      !/^bài\s*tập\s*\d+/i.test(cleanLine)
    ) {
      flushActiveBlock();
      inAnswerTable = false;
      lessonIndex += 1;
      currentLessonLabel = normalizeLessonLabel(cleanLine) || undefined;
      continue;
    }

    // 4. Inside trailing answer table -> extract `1B 2C ...` pairs without making questions!
    if (inAnswerTable) {
      const qStartCheck = matchQuestionStart(rawLine);
      if (!qStartCheck) {
        const pairRegex = /\b(\d{1,3})\s*[\.\:\-\)]?\s*([A-D])\b/g;
        let m: RegExpExecArray | null;
        let matchedAny = false;
        while ((m = pairRegex.exec(cleanLine)) !== null) {
          matchedAny = true;
          const qNum = Number(m[1]);
          const ans = m[2] as OptionKey;
          globalAnswerTable.set(qNum, ans);
          const lessonMap = scopedAnswerTables.get(lessonIndex) ?? new Map<number, OptionKey>();
          lessonMap.set(qNum, ans);
          scopedAnswerTables.set(lessonIndex, lessonMap);
        }
        if (matchedAny || isIgnoredHeaderOrDivider(cleanLine)) {
          continue;
        }
      } else {
        inAnswerTable = false;
      }
    }

    // 5. Divider / Header / Boilerplate junk?
    if (isIgnoredHeaderOrDivider(cleanLine)) {
      // Flush if a divider/header appears cleanly after a completed question
      if (activeBlock) {
        const blockStr = activeBlock.lines.join("\n");
        const looksComplete =
          /(?:^|[\s|.?])D[.)]\s*/.test(blockStr) ||
          /(?:^|[\s\n])d[.)]\s+/.test(blockStr) ||
          activeBlock.sectionHint === "SHORT_ANSWER";
        if (looksComplete) {
          flushActiveBlock();
        }
      }
      continue;
    }

    // 6. Start of a new `Câu N.` question?
    const qStart = matchQuestionStart(rawLine, allowBareNumber);
    if (qStart) {
      flushActiveBlock();
      activeBlock = {
        rawNumber: qStart.num,
        sectionHint: currentSection,
        lessonIndex,
        lessonLabel: currentLessonLabel,
        lines: qStart.rest ? [qStart.rest] : [],
      };
      continue;
    }

    // 7. Append continuation line to current active question
    if (activeBlock) {
      activeBlock.lines.push(rawLine);
    }
  }

  flushActiveBlock();

  // Check if MCQ numbering resets across lessons (multiple Câu 1s -> only apply global answer table if unique numbering)
  const mcqBlocks = blocks.filter((b) => b.sectionHint === "MCQ");
  const mcqNumbers = new Set(mcqBlocks.map((b) => b.rawNumber));
  const hasUniqueMcqNumbers = mcqNumbers.size === mcqBlocks.length;

  const questions: Question[] = [];

  for (let idx = 0; idx < blocks.length; idx++) {
    const block = blocks[idx];
    const joined = block.lines.join("\n").trim();
    if (!joined) continue;

    // Detect explicit sub-question markers a) b) c) d) -> ALWAYS TRUE_FALSE
    const hasLowerSubQuestions =
      /(?:^|[\n\t\s])a[.)]\s+/m.test(joined) &&
      /(?:^|[\n\t\s])b[.)]\s+/m.test(joined) &&
      (/(?:^|[\n\t\s])c[.)]\s+/m.test(joined) ||
        /(?:^|[\n\t\s])d[.)]\s+/m.test(joined));

    // Detect MCQ option markers A. and B. (including glued `?A.` and same-line `A. ... B. ...`)
    const hasMcqOptions =
      /(?:^|[\s|?:.\uE001\uE002])[\uE001\uE002*]*A[.)]\s*/.test(joined) &&
      /(?:^|[\s|?:.\uE001\uE002])[\uE001\uE002*]*B[.)]\s*/.test(joined);

    let resolvedType: QuestionType;
    if (hasLowerSubQuestions) {
      resolvedType = "TRUE_FALSE";
    } else if (hasMcqOptions) {
      resolvedType = "MCQ";
    } else {
      resolvedType = block.sectionHint;
    }

    const id = `q-${Date.now()}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`;

    if (resolvedType === "TRUE_FALSE") {
      const tf = extractTrueFalseFromBlock(joined);
      if (!tf.question && !tf.statements.a) continue;
      questions.push({
        id,
        type: "TRUE_FALSE",
        ...(block.lessonLabel ? { lesson: block.lessonLabel } : {}),
        text: tf.question,
        ...(tf.passage ? { passage: tf.passage } : {}),
        options: { A: "", B: "", C: "", D: "" },
        statements: tf.statements,
        trueFalseAnswers: tf.trueFalseAnswers,
        needsImage: detectNeedsImage(`${tf.question} ${tf.passage ?? ""}`),
        ...(tf.explanation ? { explanation: tf.explanation } : {}),
      });
      continue;
    }

    if (resolvedType === "MCQ") {
      const mcq = extractMcqFromBlock(joined);
      if (!mcq.stem) continue;

      let matchedAnswer = mcq.correctOption;
      if (!matchedAnswer) {
        const lessonMap = scopedAnswerTables.get(block.lessonIndex);
        if (lessonMap?.has(block.rawNumber)) {
          matchedAnswer = lessonMap.get(block.rawNumber) ?? null;
        } else if (hasUniqueMcqNumbers && globalAnswerTable.has(block.rawNumber)) {
          matchedAnswer = globalAnswerTable.get(block.rawNumber) ?? null;
        }
      }

      questions.push({
        id,
        type: "MCQ",
        ...(block.lessonLabel ? { lesson: block.lessonLabel } : {}),
        text: mcq.stem,
        options: mcq.options,
        correctOption: matchedAnswer,
        needsImage: detectNeedsImage(mcq.stem),
        ...(mcq.explanation ? { explanation: mcq.explanation } : {}),
      });
      continue;
    }

    // SHORT_ANSWER
    const sa = extractShortAnswerFromBlock(joined);
    if (!sa.text) continue;
    questions.push({
      id,
      type: "SHORT_ANSWER",
      ...(block.lessonLabel ? { lesson: block.lessonLabel } : {}),
      text: sa.text,
      options: { A: "", B: "", C: "", D: "" },
      shortAnswers: sa.shortAnswers,
      needsImage: detectNeedsImage(sa.text),
      ...(sa.explanation ? { explanation: sa.explanation } : {}),
    });
  }

  if (questions.length === 0 && !allowBareNumber) {
    return parseMarkedLinesToExam(rawLines, true);
  }

  return {
    questions,
    suggestedTitle,
    suggestedSubject,
  };
}

/**
 * Convenience helper for plain text / `.txt` / pasted text parsing.
 */
export function parseExamText(rawText: string): StructuralParseResult {
  const lines = rawText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  return parseMarkedLinesToExam(lines);
}

/**
 * Checks whether a structurally parsed question has formatting/structural damage
 * that would benefit from a targeted Gemini repair pass.
 */
export function isQuestionStructurallyBroken(q: Question): boolean {
  if (!q.text.trim()) return true;
  if (q.type === "MCQ") {
    return (
      !q.options.A.trim() ||
      !q.options.B.trim() ||
      !q.options.C.trim() ||
      !q.options.D.trim()
    );
  }
  if (q.type === "TRUE_FALSE") {
    const s = q.statements;
    if (!s) return true;
    return !s.a.trim() || !s.b.trim() || !s.c.trim() || !s.d.trim();
  }
  return false;
}
