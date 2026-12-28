"use client";

import React, { useMemo } from "react";
import katex from "katex";

interface MathTextProps {
  text: string;
  className?: string;
}

type Segment =
  | { kind: "text"; content: string }
  | { kind: "inline"; content: string }
  | { kind: "block"; content: string };

/**
 * Splits mixed Vietnamese prose + LaTeX math ($...$, $$...$$, \(...\), \[...\])
 * into safe typed segments. Plain text is rendered as React text nodes (zero XSS).
 */
function tokenizeMath(input: string): Segment[] {
  if (!input) return [];
  const regex =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)(?:\\.|[^$\\])+?(?<!\s)\$)/g;

  const segments: Segment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: "text", content: input.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith("$$") && token.endsWith("$$")) {
      segments.push({ kind: "block", content: token.slice(2, -2).trim() });
    } else if (token.startsWith("\\[") && token.endsWith("\\]")) {
      segments.push({ kind: "block", content: token.slice(2, -2).trim() });
    } else if (token.startsWith("\\(") && token.endsWith("\\)")) {
      segments.push({ kind: "inline", content: token.slice(2, -2).trim() });
    } else {
      segments.push({ kind: "inline", content: token.slice(1, -1).trim() });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({ kind: "text", content: input.slice(lastIndex) });
  }

  return segments;
}

/**
 * Renders text with inline & display KaTeX math cleanly.
 */
export function MathText({ text, className = "" }: MathTextProps) {
  const rendered = useMemo(() => {
    const segments = tokenizeMath(text);
    return segments.map((seg, idx) => {
      if (seg.kind === "text") {
        return <React.Fragment key={idx}>{seg.content}</React.Fragment>;
      }
      const html = katex.renderToString(seg.content, {
        displayMode: seg.kind === "block",
        throwOnError: false,
        strict: false,
      });
      if (seg.kind === "block") {
        return (
          <span
            key={idx}
            className="my-2 block overflow-x-auto py-1"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      }
      return (
        <span
          key={idx}
          className="inline-block align-baseline"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    });
  }, [text]);

  return <span className={className}>{rendered}</span>;
}
