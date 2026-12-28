"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RoomStats } from "@/lib/types";
import { formatScore } from "@/lib/examService";
import { NotchedBox } from "@/components/ui/NotchedBox";

interface ScoreChartCardProps {
  stats: RoomStats;
}

const BAR_COLORS = ["#0B5D60", "#085255", "#043F41", "#0D8A85", "#2DD4BF"];

export function ScoreChartCard({ stats }: ScoreChartCardProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div className="relative h-full rounded-[30px] border border-white/25 bg-[#043F41] p-4 shadow-[0_24px_40px_rgba(4,63,65,0.22)] sm:p-5">
      <div className="pointer-events-none absolute inset-3 rounded-[22px] border border-white/18" />

      <NotchedBox
        notch="top-right"
        radius={24}
        notchRadius={16}
        notchSize={{ w: 122, h: 52 }}
        dropShadow="drop-shadow(0 16px 28px rgba(2, 26, 28, 0.32))"
        className="h-full"
        innerClassName="flex h-full flex-col justify-between bg-gradient-to-br from-[#F5FAFA] to-[#E9F3F1] p-5 sm:p-6"
        notchOverlay={
          <div className="absolute top-0 right-0 z-20 flex h-[44px] w-[112px] items-center justify-center gap-1.5 rounded-full border border-white/30 bg-[#2DD4BF] text-[#043F41] shadow-md">
            <span className="text-[10px] font-bold uppercase tracking-[0.18em]">TB</span>
            <span className="font-display text-2xl font-bold leading-none">
              {formatScore(stats.averageScore)}
            </span>
          </div>
        }
      >
        {/* Top Labels (clear of top-right notch) */}
        <div className="mb-3 flex items-center justify-between pr-32">
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-[0.26em] text-[#043F41]/60">
              PHỔ ĐIỂM
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-2xl font-bold text-[#043F41]">
                MAX {formatScore(stats.highestScore)}
              </span>
              <span className="rounded-full bg-[#043F41]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#043F41]">
                {stats.submittedCount} BÀI
              </span>
            </div>
          </div>
        </div>

        {/* Minimal Recharts Column Chart */}
        <div className="h-[200px] w-full">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.distribution}
                margin={{ top: 14, right: 8, left: -12, bottom: 0 }}
                barCategoryGap="24%"
              >
                <XAxis
                  dataKey="range"
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: "#043F41",
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                />
                <YAxis
                  width={28}
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: "rgba(4, 63, 65, 0.45)",
                    fontSize: 10,
                    fontWeight: 600,
                  }}
                />
                <Tooltip
                  cursor={{ fill: "rgba(4, 63, 65, 0.06)", radius: 12 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0];
                    return (
                      <div className="rounded-full border border-white/25 bg-[#043F41] px-3.5 py-1.5 text-xs font-bold text-[#F5FAFA] shadow-lg">
                        <span className="text-[#2DD4BF]">{item.payload.range}</span>
                        <span className="mx-1.5 opacity-40">·</span>
                        <span>{item.value} HS</span>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="count" radius={[12, 12, 4, 4]} maxBarSize={44}>
                  {stats.distribution.map((entry, idx) => (
                    <Cell
                      key={entry.range}
                      fill={BAR_COLORS[idx % BAR_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full w-full animate-pulse rounded-2xl bg-[#043F41]/5" />
          )}
        </div>
      </NotchedBox>
    </div>
  );
}
