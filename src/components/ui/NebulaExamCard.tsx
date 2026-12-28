"use client";

import React from "react";
import { motion } from "framer-motion";
import { ArrowRight, Clock, Layers } from "lucide-react";
import type { PublicExam } from "@/lib/types";
import { NotchedBox } from "./NotchedBox";

interface NebulaExamCardProps {
  exam: PublicExam;
  onSelect: (exam: PublicExam) => void;
  active?: boolean;
  index?: number;
}

const THEME_CLASS: Record<PublicExam["theme"], string> = {
  abyss: "nebula-abyss",
  storm: "nebula-storm",
  aurora: "nebula-aurora",
  cosmos: "nebula-cosmos",
};

/**
 * Signature visual exam card with teal aurora/nebula atmosphere,
 * thin 1px white rim, and concave bottom-right cutout cradling the → action button.
 */
export function NebulaExamCard({
  exam,
  onSelect,
  active = false,
  index = 0,
}: NebulaExamCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: index * 0.06 }}
      whileHover={{ y: -4 }}
      className="group relative cursor-pointer"
      onClick={() => onSelect(exam)}
    >
      <NotchedBox
        notch="bottom-right"
        radius={26}
        notchRadius={16}
        notchSize={{ w: 62, h: 62 }}
        strokeColor={active ? "rgba(45, 212, 191, 0.9)" : "rgba(255, 255, 255, 0.42)"}
        dropShadow="drop-shadow(0 18px 26px rgba(4, 63, 65, 0.24))"
        className="h-[196px] w-full"
        innerClassName={`${THEME_CLASS[exam.theme]} overflow-hidden`}
        notchOverlay={
          <motion.button
            type="button"
            aria-label={`Vào thi ${exam.title}`}
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.94 }}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(exam);
            }}
            className="absolute right-0 bottom-0 z-20 flex h-[52px] w-[52px] items-center justify-center rounded-[16px] border border-white/60 bg-[#F2F8F7] text-[#043F41] shadow-[0_10px_22px_rgba(4,63,65,0.22)] transition-colors group-hover:bg-[#2DD4BF] group-hover:text-[#043F41]"
          >
            <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-0.5" />
          </motion.button>
        }
      >
        <div className="nebula-stars pointer-events-none absolute inset-0 opacity-85" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#021C1E]/85 via-[#021C1E]/25 to-transparent" />

        <div className="relative z-10 flex h-full flex-col justify-between p-5 pr-6">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-[#043F41]/65 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#EDF4F3] backdrop-blur-md">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  exam.isLive ? "bg-[#2DD4BF] animate-pulse" : "bg-white/40"
                }`}
              />
              {exam.code}
            </span>
            <span className="rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.2em] text-[#DCECE9] backdrop-blur-sm">
              {exam.subject}
            </span>
          </div>

          <div className="pr-14">
            <h3 className="font-display text-2xl font-bold uppercase tracking-[0.03em] text-[#F5FAFA] leading-tight line-clamp-1">
              {exam.title}
            </h3>
            <div className="mt-2.5 flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/14 px-2.5 py-1 text-[11px] font-semibold text-[#EAF5F3] backdrop-blur-sm">
                <Clock className="h-3.5 w-3.5 text-[#5EEAD4]" />
                {exam.settings.durationMinutes}p
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/14 px-2.5 py-1 text-[11px] font-semibold text-[#EAF5F3] backdrop-blur-sm">
                <Layers className="h-3.5 w-3.5 text-[#5EEAD4]" />
                {exam.questionCount} CÂU
              </span>
            </div>
          </div>
        </div>
      </NotchedBox>
    </motion.div>
  );
}
