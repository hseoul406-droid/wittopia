import JSZip from "jszip";
import mammoth from "mammoth";
import {
  htmlToMarkedLines,
  parseMarkedLinesToExam,
  type StructuralParseResult,
} from "./examParser";

function isRedHex(hex: string): boolean {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return r >= 150 && g <= 85 && b <= 85;
}

/**
 * Pre-pass on `.docx` XML (`word/document.xml`):
 * Since `mammoth` does not forward `<w:color>` into HTML, we detect runs styled
 * in red font color (`#FF0000`, `#C00000`, etc.) and annotate them with
 * `<w:highlight w:val="red"/>` on an in-memory copy before `mammoth.convertToHtml`.
 */
async function annotateRedRunsInDocx(buffer: Buffer): Promise<Buffer> {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const docFile = zip.file("word/document.xml");
    if (!docFile) return buffer;

    const xml = await docFile.async("string");
    let modified = false;

    const updatedXml = xml.replace(/<w:rPr>([\s\S]*?)<\/w:rPr>/g, (full, inner: string) => {
      if (/<w:highlight\b/.test(inner)) return full;
      const colorMatch = inner.match(/<w:color\b[^>]*w:val="([0-9a-fA-F]{6})"/);
      if (colorMatch && isRedHex(colorMatch[1])) {
        modified = true;
        return `<w:rPr>${inner}<w:highlight w:val="red"/></w:rPr>`;
      }
      return full;
    });

    if (!modified) return buffer;
    zip.file("word/document.xml", updatedXml);
    const out = await zip.generateAsync({ type: "nodebuffer" });
    return out;
  } catch {
    return buffer;
  }
}

/**
 * Converts a `.docx` Buffer into structured HTML via `mammoth.convertToHtml`
 * preserving bold (`<strong>`), underline (`<u>`), highlight & red text (`<mark>`),
 * then extracts clean GDPT 2018 questions with zero stray HTML or markdown tokens.
 */
export async function parseDocxBufferToExam(
  buffer: Buffer
): Promise<StructuralParseResult> {
  const preparedBuffer = await annotateRedRunsInDocx(buffer);
  const result = await mammoth.convertToHtml(
    { buffer: preparedBuffer },
    {
      styleMap: ["u => u", "b => strong", "highlight => mark"],
    }
  );
  const lines = htmlToMarkedLines(result.value || "");
  return parseMarkedLinesToExam(lines);
}
