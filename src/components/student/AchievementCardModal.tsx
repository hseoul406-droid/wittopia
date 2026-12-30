"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, Moon, Share2, Sparkles, Sun, X } from "lucide-react";
import { formatScore, formatSeconds } from "@/lib/examService";
import type { ExamRunMode } from "@/lib/types";
import { useTheme } from "@/components/theme/ThemeProvider";

export interface AchievementCardData {
  examTitle: string;
  examCode: string;
  subject: string;
  studentName: string;
  studentClass?: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  durationSeconds: number;
  maxStreak: number;
  goalScore: number | null;
  rank: number;
  hideRank?: boolean;
  mode: ExamRunMode;
  lessonLabel?: string | null;
  dateLabel: string;
}

interface AchievementCardModalProps {
  open: boolean;
  data: AchievementCardData;
  onClose: () => void;
}

const CANVAS_W = 1080;
const CANVAS_H = 1920;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) lines.push(current);

  if (lines.length > maxLines) {
    lines.length = maxLines;
  }
  // Ellipsis on last line if overflowing
  const lastIdx = lines.length - 1;
  if (lastIdx >= 0 && ctx.measureText(lines[lastIdx]).width > maxWidth) {
    let trimmed = lines[lastIdx];
    while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    lines[lastIdx] = `${trimmed}…`;
  }
  return lines;
}

function formatGoalBadgeText(
  score: number,
  goalScore: number | null,
  totalQuestions: number
): { label: string; achieved: boolean } | null {
  if (goalScore === null) return null;
  const diff = Math.round((score - goalScore) * 100) / 100;
  if (diff > 0) {
    return { label: `VƯỢT MỤC TIÊU +${diff}Đ`, achieved: true };
  }
  if (diff === 0) {
    return { label: `ĐẠT ĐÚNG MỤC TIÊU ${goalScore.toFixed(1)}Đ`, achieved: true };
  }
  const gapQuestions = Math.max(
    1,
    Math.ceil(((goalScore - score) / 10) * Math.max(1, totalQuestions))
  );
  return {
    label: `CÁCH MỤC TIÊU ${gapQuestions} CÂU`,
    achieved: false,
  };
}

/**
 * Draws a crisp 1080x1920 Story 9:16 Glass Achievement Card using pure HTML5 Canvas.
 * Zero DOM-to-image hacks (avoids Safari/iOS backdrop-filter capture bugs) and strictly
 * excludes all question text or answer keys.
 */
function renderStoryCanvas(
  canvas: HTMLCanvasElement,
  data: AchievementCardData,
  variant: "light" | "dark",
  isChristmas = false
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;

  const isDark = variant === "dark";

  // 1. Atmospheric Background Gradient (Nature Mint or Seasonal Christmas)
  const bgGrad = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
  if (isChristmas && isDark) {
    bgGrad.addColorStop(0, "#05150E");
    bgGrad.addColorStop(0.48, "#0B291B");
    bgGrad.addColorStop(1, "#3B1018");
  } else if (isChristmas && !isDark) {
    bgGrad.addColorStop(0, "#EFF7FA");
    bgGrad.addColorStop(0.5, "#D4E8E2");
    bgGrad.addColorStop(1, "#8CB4A2");
  } else if (isDark) {
    bgGrad.addColorStop(0, "#021618");
    bgGrad.addColorStop(0.45, "#053033");
    bgGrad.addColorStop(1, "#0B4D46");
  } else {
    bgGrad.addColorStop(0, "#D4EFE7");
    bgGrad.addColorStop(0.48, "#AEDEC8");
    bgGrad.addColorStop(1, "#55A68E");
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // 2. Soft Organic Bokeh / Aurora Light Orbs
  const orbs = isChristmas
    ? isDark
      ? [
          { x: 200, y: 260, r: 420, color: "rgba(251, 191, 36, 0.22)" },
          { x: 920, y: 640, r: 440, color: "rgba(185, 28, 28, 0.22)" },
          { x: 260, y: 1580, r: 460, color: "rgba(34, 197, 94, 0.16)" },
        ]
      : [
          { x: 190, y: 250, r: 430, color: "rgba(255, 255, 255, 0.72)" },
          { x: 920, y: 600, r: 450, color: "rgba(185, 28, 28, 0.14)" },
          { x: 260, y: 1580, r: 480, color: "rgba(20, 83, 45, 0.2)" },
        ]
    : isDark
    ? [
        { x: 180, y: 260, r: 420, color: "rgba(45, 212, 191, 0.22)" },
        { x: 920, y: 640, r: 460, color: "rgba(16, 185, 129, 0.18)" },
        { x: 240, y: 1580, r: 480, color: "rgba(94, 234, 212, 0.16)" },
      ]
    : [
        { x: 190, y: 250, r: 430, color: "rgba(255, 255, 255, 0.62)" },
        { x: 920, y: 600, r: 460, color: "rgba(45, 212, 191, 0.32)" },
        { x: 260, y: 1580, r: 480, color: "rgba(4, 63, 65, 0.22)" },
      ];

  for (const orb of orbs) {
    const g = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.r);
    g.addColorStop(0, orb.color);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle decorative snowflakes on Christmas canvas
  if (isChristmas) {
    for (let i = 0; i < 36; i++) {
      const sx = ((i * 197) % (CANVAS_W - 80)) + 40;
      const sy = ((i * 293) % (CANVAS_H - 80)) + 40;
      const sr = 2.5 + (i % 5) * 1.4;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fillStyle = isDark
        ? `rgba(254, 249, 195, ${(0.18 + (i % 4) * 0.1).toFixed(2)})`
        : `rgba(255, 255, 255, ${(0.45 + (i % 4) * 0.12).toFixed(2)})`;
      ctx.fill();
    }
  }

  // Subtle decorative diagonal sunlight beams
  ctx.save();
  ctx.translate(CANVAS_W / 2, CANVAS_H / 2);
  ctx.rotate(-0.32);
  const beamGrad = ctx.createLinearGradient(-600, 0, 600, 0);
  beamGrad.addColorStop(0, "rgba(255,255,255,0)");
  beamGrad.addColorStop(
    0.5,
    isDark ? "rgba(153,246,228,0.06)" : "rgba(255,255,255,0.22)"
  );
  beamGrad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = beamGrad;
  ctx.fillRect(-900, -440, 1800, 220);
  ctx.fillRect(-900, 180, 1800, 160);
  ctx.restore();

  // 3. Main Liquid Glass Center Card
  const cardX = 88;
  const cardY = 200;
  const cardW = CANVAS_W - 176;
  const cardH = 1480;
  const cardR = 68;

  ctx.save();
  ctx.shadowColor = isDark ? "rgba(0, 0, 0, 0.45)" : "rgba(4, 63, 65, 0.22)";
  ctx.shadowBlur = 64;
  ctx.shadowOffsetY = 28;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardR);
  const cardFill = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  if (isDark) {
    cardFill.addColorStop(0, "rgba(10, 44, 46, 0.86)");
    cardFill.addColorStop(1, "rgba(5, 25, 28, 0.92)");
  } else {
    cardFill.addColorStop(0, "rgba(252, 255, 254, 0.88)");
    cardFill.addColorStop(1, "rgba(233, 246, 242, 0.82)");
  }
  ctx.fillStyle = cardFill;
  ctx.fill();
  ctx.restore();

  // Specular outer rim
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardR);
  ctx.lineWidth = 3;
  ctx.strokeStyle = isDark
    ? "rgba(153, 246, 228, 0.35)"
    : "rgba(255, 255, 255, 0.88)";
  ctx.stroke();

  // Inner technical frame hairline
  drawRoundedRect(ctx, cardX + 26, cardY + 26, cardW - 52, cardH - 52, 46);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = isDark
    ? "rgba(153, 246, 228, 0.14)"
    : "rgba(4, 63, 65, 0.1)";
  ctx.stroke();

  const inkPrimary = isDark ? "#EFFAF8" : "#043F41";
  const inkMuted = isDark ? "rgba(196, 232, 227, 0.72)" : "rgba(4, 63, 65, 0.62)";
  const accentTeal = "#2DD4BF";

  // 4. Brand Header Pill ("WITTOPIA") + Mode / Subject Tag
  drawRoundedRect(ctx, cardX + 66, cardY + 76, 290, 68, 34);
  ctx.fillStyle = isDark ? "rgba(45, 212, 191, 0.18)" : "#043F41";
  ctx.fill();
  ctx.font = '700 32px "Oswald", sans-serif';
  ctx.fillStyle = isDark ? "#5EEAD4" : "#F5FAFA";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("✦  WITTOPIA", cardX + 66 + 145, cardY + 76 + 35);

  const rightBadgeLabel = data.lessonLabel
    ? "LUYỆN THEO BÀI"
    : data.mode === "quick_practice"
    ? "LUYỆN NHANH"
    : (data.subject || data.examCode).toUpperCase();
  ctx.font = '700 24px "Be Vietnam Pro", sans-serif';
  const badgeW = Math.min(340, Math.max(180, ctx.measureText(rightBadgeLabel).width + 64));
  drawRoundedRect(ctx, cardX + cardW - 66 - badgeW, cardY + 76, badgeW, 68, 34);
  ctx.fillStyle = isDark ? "rgba(255, 255, 255, 0.1)" : "rgba(4, 63, 65, 0.08)";
  ctx.fill();
  ctx.fillStyle = inkPrimary;
  ctx.fillText(rightBadgeLabel, cardX + cardW - 66 - badgeW / 2, cardY + 76 + 35);

  // 5. Exam Title (wrapped cleanly, no question text ever)
  ctx.font = '700 44px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = inkPrimary;
  ctx.textAlign = "center";
  const displayHeadline = data.lessonLabel
    ? `${data.examTitle} · ${data.lessonLabel}`
    : data.examTitle;
  const titleLines = wrapTextLines(ctx, displayHeadline, cardW - 140, 2);
  const titleStartY = cardY + 230;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, CANVAS_W / 2, titleStartY + idx * 58);
  });

  // 6. Monumental Score Ring + Score Typography
  const centerX = CANVAS_W / 2;
  const ringCenterY = cardY + 590;
  const ringR = 230;
  const accuracy = Math.max(0, Math.min(1, data.score / 10));

  // Ring soft glow
  const ringGlow = ctx.createRadialGradient(
    centerX,
    ringCenterY,
    ringR - 60,
    centerX,
    ringCenterY,
    ringR + 70
  );
  ringGlow.addColorStop(
    0,
    isDark ? "rgba(45, 212, 191, 0.16)" : "rgba(45, 212, 191, 0.22)"
  );
  ringGlow.addColorStop(1, "rgba(45, 212, 191, 0)");
  ctx.fillStyle = ringGlow;
  ctx.beginPath();
  ctx.arc(centerX, ringCenterY, ringR + 70, 0, Math.PI * 2);
  ctx.fill();

  // Ring track
  ctx.beginPath();
  ctx.arc(centerX, ringCenterY, ringR, 0, Math.PI * 2);
  ctx.lineWidth = 26;
  ctx.strokeStyle = isDark
    ? "rgba(255, 255, 255, 0.12)"
    : "rgba(4, 63, 65, 0.12)";
  ctx.stroke();

  // Ring progress arc
  const arcGrad = ctx.createLinearGradient(
    centerX - ringR,
    ringCenterY - ringR,
    centerX + ringR,
    ringCenterY + ringR
  );
  arcGrad.addColorStop(0, "#2DD4BF");
  arcGrad.addColorStop(1, isDark ? "#5EEAD4" : "#043F41");

  ctx.beginPath();
  ctx.arc(
    centerX,
    ringCenterY,
    ringR,
    -Math.PI / 2,
    -Math.PI / 2 + Math.PI * 2 * accuracy
  );
  ctx.lineCap = "round";
  ctx.lineWidth = 26;
  ctx.strokeStyle = arcGrad;
  ctx.stroke();

  // Giant score number
  ctx.font = '700 206px "Oswald", sans-serif';
  ctx.fillStyle = inkPrimary;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(formatScore(data.score), centerX, ringCenterY - 12);

  // Sub-label ("ĐIỂM · 18/20 CÂU")
  ctx.font = '600 26px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = inkMuted;
  ctx.fillText(
    `${data.correctCount}/${data.totalQuestions} CÂU ĐÚNG`,
    centerX,
    ringCenterY + 115
  );

  // 7. Goal Score Comparison Pill (if set)
  const goalInfo = formatGoalBadgeText(
    data.score,
    data.goalScore,
    data.totalQuestions
  );
  const goalY = cardY + 890;
  if (goalInfo) {
    ctx.font = '700 28px "Be Vietnam Pro", sans-serif';
    const gText = goalInfo.achieved
      ? `★  ${goalInfo.label}`
      : `◎  ${goalInfo.label}`;
    const pillW = Math.min(cardW - 140, ctx.measureText(gText).width + 88);
    drawRoundedRect(ctx, centerX - pillW / 2, goalY, pillW, 74, 37);
    ctx.fillStyle = goalInfo.achieved
      ? accentTeal
      : isDark
      ? "rgba(245, 158, 11, 0.22)"
      : "rgba(245, 158, 11, 0.16)";
    ctx.fill();
    ctx.fillStyle = goalInfo.achieved
      ? "#043F41"
      : isDark
      ? "#FDE68A"
      : "#B45309";
    ctx.fillText(gText, centerX, goalY + 38);
  } else {
    // Subtle performance ribbon if no goal set
    const ribbon =
      data.score >= 9
        ? "XUẤT SẮC"
        : data.score >= 8
        ? "RẤT TỐT"
        : data.score >= 6.5
        ? "TIẾN BỘ"
        : "ĐANG BỨT PHÁ";
    const pillW = 300;
    drawRoundedRect(ctx, centerX - pillW / 2, goalY, pillW, 70, 35);
    ctx.fillStyle = isDark ? "rgba(45, 212, 191, 0.18)" : "#043F41";
    ctx.fill();
    ctx.font = '700 28px "Oswald", sans-serif';
    ctx.fillStyle = accentTeal;
    ctx.fillText(ribbon, centerX, goalY + 36);
  }

  // 8. 2x2 Frosted Stat Grid (Time, Max Streak, Date, Rank/Accuracy)
  const showRankTile = !data.hideRank && data.mode === "official" && data.rank > 0;
  const rankDisplay =
    data.rank <= 3
      ? `TOP ${data.rank}`
      : `#${String(data.rank).padStart(2, "0")}`;
  const stats = [
    { label: "THỜI GIAN", value: formatSeconds(data.durationSeconds) },
    { label: "MAX STREAK", value: `x${data.maxStreak}` },
    { label: "NGÀY THI", value: data.dateLabel },
    showRankTile
      ? { label: "THỨ HẠNG", value: rankDisplay }
      : { label: "ĐỘ CHÍNH XÁC", value: `${Math.round(accuracy * 100)}%` },
  ];

  const gridTop = cardY + 1020;
  const gap = 26;
  const tileW = (cardW - 132 - gap) / 2;
  const tileH = 148;

  stats.forEach((stat, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const tx = cardX + 66 + col * (tileW + gap);
    const ty = gridTop + row * (tileH + gap);

    drawRoundedRect(ctx, tx, ty, tileW, tileH, 32);
    ctx.fillStyle = isDark
      ? "rgba(255, 255, 255, 0.06)"
      : "rgba(4, 63, 65, 0.06)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isDark
      ? "rgba(153, 246, 228, 0.18)"
      : "rgba(4, 63, 65, 0.1)";
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.font = '700 21px "Be Vietnam Pro", sans-serif';
    ctx.fillStyle = inkMuted;
    ctx.fillText(stat.label, tx + tileW / 2, ty + 46);

    ctx.font = '700 50px "Oswald", sans-serif';
    ctx.fillStyle = idx === 1 ? "#0D9488" : inkPrimary;
    if (isDark && idx === 1) ctx.fillStyle = "#5EEAD4";
    ctx.fillText(stat.value, tx + tileW / 2, ty + 104);
  });

  // 9. Clean Footer Signature
  const footerY = cardY + cardH - 70;
  ctx.font = '600 24px "Be Vietnam Pro", sans-serif';
  ctx.fillStyle = inkMuted;
  ctx.textAlign = "center";
  const studentTag = data.studentName
    ? `${data.studentName}${data.studentClass ? ` · ${data.studentClass}` : ""}`
    : data.examCode;
  ctx.fillText(studentTag, centerX, footerY);

  // Outer bottom caption
  ctx.font = '700 24px "Oswald", sans-serif';
  ctx.fillStyle = isDark
    ? "rgba(236, 248, 246, 0.65)"
    : "rgba(4, 63, 65, 0.72)";
  ctx.fillText("WITTOPIA  ·  STUDY GLASS STUDIO", centerX, CANVAS_H - 110);
}

export function AchievementCardModal({
  open,
  data,
  onClose,
}: AchievementCardModalProps) {
  const { theme, mode } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cardVariant, setCardVariant] = useState<"light" | "dark">(mode);
  const [statusMsg, setStatusMsg] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (open) {
      setCardVariant(mode);
      setStatusMsg("");
    }
  }, [open, mode]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const paint = async () => {
      if (typeof document !== "undefined" && document.fonts?.ready) {
        try {
          await document.fonts.ready;
        } catch {
          // Proceed even if fonts readiness rejects
        }
      }
      if (!cancelled && canvasRef.current) {
        renderStoryCanvas(
          canvasRef.current,
          data,
          cardVariant,
          theme === "christmas"
        );
      }
    };

    void paint();
    return () => {
      cancelled = true;
    };
  }, [open, data, cardVariant, theme]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const toPngBlob = useCallback((): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        resolve(null);
        return;
      }
      canvas.toBlob((blob) => resolve(blob), "image/png", 1.0);
    });
  }, []);

  const fileName = `WITTOPIA_${data.examCode}_${formatScore(data.score)}.png`;

  const handleDownload = async () => {
    setExporting(true);
    setStatusMsg("");
    try {
      const blob = await toPngBlob();
      if (!blob) throw new Error("Canvas empty");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMsg("Đã tải ảnh Story PNG!");
    } catch {
      setStatusMsg("Không thể xuất ảnh, hãy thử lại.");
    } finally {
      setExporting(false);
    }
  };

  const handleShare = async () => {
    setExporting(true);
    setStatusMsg("");
    try {
      const blob = await toPngBlob();
      if (!blob) throw new Error("Canvas empty");
      const file = new File([blob], fileName, { type: "image/png" });
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        navigator.canShare?.({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `Thành tích Wittopia · ${formatScore(data.score)} điểm`,
          text: `${data.examTitle} — ${formatScore(data.score)} điểm trên Wittopia!`,
        });
        setStatusMsg("Đã chia sẻ thành công!");
      } else {
        await handleDownload();
        setStatusMsg("Trình duyệt không hỗ trợ Share trực tiếp — đã tải PNG!");
      }
    } catch (err) {
      // User cancelled native share sheet -> stay quiet
      if (err instanceof Error && err.name === "AbortError") {
        setStatusMsg("");
      } else {
        setStatusMsg("Không thể chia sẻ, hãy bấm Tải ảnh PNG.");
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#021C1E]/75 backdrop-blur-md"
          />

          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="wt-card-elevated wt-safe-bottom relative z-10 flex max-h-[92dvh] w-full max-w-md flex-col items-center rounded-t-[30px] p-5 shadow-2xl sm:rounded-[30px] sm:p-6"
          >
            {/* Header */}
            <div className="mb-3 flex w-full items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#043F41] px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#2DD4BF]">
                <Sparkles className="h-3.5 w-3.5" />
                Story 9:16 Glass Card
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setCardVariant((v) => (v === "light" ? "dark" : "light"))
                  }
                  className="wt-chip-soft inline-flex h-9 items-center gap-1 rounded-full px-3 text-[10px] font-bold uppercase tracking-[0.14em]"
                >
                  {cardVariant === "light" ? (
                    <>
                      <Sun className="h-3.5 w-3.5 text-[#D97706]" />
                      Sáng
                    </>
                  ) : (
                    <>
                      <Moon className="h-3.5 w-3.5 text-[#0D9488]" />
                      Đêm
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Đóng"
                  className="wt-chip-soft flex h-9 w-9 items-center justify-center rounded-full"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Crisp Canvas Story Preview */}
            <div className="flex w-full flex-1 items-center justify-center overflow-hidden py-1">
              <canvas
                ref={canvasRef}
                className="aspect-[9/16] max-h-[56dvh] w-auto rounded-[24px] shadow-[0_18px_40px_rgba(2,28,30,0.34)] ring-1 ring-white/30"
              />
            </div>

            {statusMsg && (
              <p className="mt-2 text-center text-xs font-bold text-[#0D9488]">
                {statusMsg}
              </p>
            )}

            {/* Download PNG & Native Share Buttons */}
            <div className="mt-4 grid w-full grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleDownload()}
                className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full bg-[#2DD4BF] px-4 text-xs font-bold uppercase tracking-[0.15em] text-[#043F41] shadow-md transition-transform active:scale-95 disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                Tải ảnh PNG
              </button>

              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleShare()}
                className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full bg-[#043F41] px-4 text-xs font-bold uppercase tracking-[0.15em] text-[#F5FAFA] shadow-md transition-transform active:scale-95 disabled:opacity-60"
              >
                <Share2 className="h-4 w-4 text-[#2DD4BF]" />
                Chia sẻ
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
