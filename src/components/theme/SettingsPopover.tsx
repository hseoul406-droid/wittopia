"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Feather,
  Layers,
  Link2,
  Moon,
  Music2,
  Pause,
  Play,
  Settings,
  Snowflake,
  Sparkles,
  Sun,
  Upload,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useTheme } from "./ThemeProvider";
import { useAudioSettings } from "./AudioSettingsProvider";

interface SettingsPopoverProps {
  /** Compact circular style for tight sticky exam header */
  compact?: boolean;
  className?: string;
}

/**
 * Single unified Settings button (⚙️) that opens a clean Popover (desktop) /
 * Bottom Sheet (mobile) containing:
 * - Theme (Kính / Mint)
 * - Light / Dark mode
 * - Hiệu ứng nhẹ (Lite mode)
 * - SFX toggle (independent of BGM)
 * - BGM player (Play/Pause, Volume, Web Audio Ambient or Custom File/URL)
 */
export function SettingsPopover({
  compact = false,
  className = "",
}: SettingsPopoverProps) {
  const { theme, mode, lite, setTheme, setMode, toggleLite } = useTheme();
  const {
    sfxEnabled,
    toggleSfx,
    bgmPlaying,
    bgmMode,
    bgmVolume,
    bgmCustomUrl,
    bgmCustomFileName,
    bgmError,
    hasLocalFileLoaded,
    toggleBgmPlay,
    setBgmMode,
    setBgmVolume,
    setBgmCustomUrl,
    uploadBgmFile,
  } = useAudioSettings();

  const [open, setOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState(bgmCustomUrl);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setUrlDraft(bgmCustomUrl);
  }, [bgmCustomUrl]);

  // Close popover on outside click / Escape
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadBgmFile(file);
    e.target.value = "";
  };

  const applyCustomUrl = () => {
    setBgmCustomUrl(urlDraft.trim());
  };

  return (
    <div ref={containerRef} className={`relative shrink-0 ${className}`}>
      {/* Single Minimalist Settings Trigger */}
      <motion.button
        type="button"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.94 }}
        onClick={() => setOpen((v) => !v)}
        aria-label="Cài đặt giao diện & âm thanh"
        title="Cài đặt"
        className={`wt-pill-nav relative flex items-center justify-center rounded-full text-[#EDF4F3] transition-colors hover:text-[#2DD4BF] ${
          compact ? "h-9 w-9" : "h-10 w-10 sm:h-11 sm:w-11"
        }`}
      >
        <Settings
          className={`transition-transform duration-300 ${
            open ? "rotate-90 text-[#2DD4BF]" : ""
          } ${compact ? "h-4 w-4" : "h-4 w-4 sm:h-[18px] sm:w-[18px]"}`}
        />
        {bgmPlaying && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#2DD4BF] ring-2 ring-[#043F41] animate-pulse"
          />
        )}
      </motion.button>

      {/* Popover (Desktop) / Bottom Sheet (Mobile) */}
      <AnimatePresence>
        {open && (
          <>
            {/* Mobile backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-40 bg-[#021B1D]/55 backdrop-blur-xs sm:hidden"
            />

            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.18 }}
              className="wt-card-elevated wt-safe-bottom fixed inset-x-3 bottom-3 z-50 max-h-[82dvh] overflow-y-auto rounded-[26px] p-5 shadow-[0_24px_60px_rgba(2,28,30,0.42)] sm:absolute sm:inset-auto sm:top-full sm:right-0 sm:mt-2.5 sm:w-[330px] sm:pb-5"
            >
              {/* Header */}
              <div className="mb-4 flex items-center justify-between">
                <span className="wt-card-text font-display text-base font-bold uppercase tracking-[0.12em]">
                  CÀI ĐẶT
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Đóng cài đặt"
                  className="wt-chip-soft flex h-8 w-8 items-center justify-center rounded-full"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4">
                {/* 1. Theme (Kính / Mint / Noel) */}
                <div className="space-y-1.5">
                  <span className="wt-card-muted text-[10px] font-bold uppercase tracking-[0.2em]">
                    GIAO DIỆN
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTheme("liquid")}
                      className={`flex min-h-[42px] items-center justify-center gap-1 rounded-2xl px-2 text-[11px] font-bold transition-all ${
                        theme === "liquid"
                          ? "bg-[#043F41] text-[#2DD4BF] shadow-sm"
                          : "wt-chip-soft opacity-80 hover:opacity-100"
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      Kính
                    </button>
                    <button
                      type="button"
                      onClick={() => setTheme("classic")}
                      className={`flex min-h-[42px] items-center justify-center gap-1 rounded-2xl px-2 text-[11px] font-bold transition-all ${
                        theme === "classic"
                          ? "bg-[#043F41] text-[#2DD4BF] shadow-sm"
                          : "wt-chip-soft opacity-80 hover:opacity-100"
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5 shrink-0" />
                      Mint
                    </button>
                    <button
                      type="button"
                      onClick={() => setTheme("christmas")}
                      className={`flex min-h-[42px] items-center justify-center gap-1 rounded-2xl px-2 text-[11px] font-bold transition-all ${
                        theme === "christmas"
                          ? mode === "dark"
                            ? "bg-[#14532D] text-[#FBBF24] ring-1 ring-[#FBBF24]/50 shadow-sm"
                            : "bg-[#B91C1C] text-white shadow-sm"
                          : "wt-chip-soft opacity-80 hover:opacity-100"
                      }`}
                    >
                      <Snowflake className="h-3.5 w-3.5 shrink-0" />
                      Noel
                    </button>
                  </div>
                </div>

                {/* 2. Light / Dark Mode */}
                <div className="space-y-1.5">
                  <span className="wt-card-muted text-[10px] font-bold uppercase tracking-[0.2em]">
                    CHẾ ĐỘ MÀU
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMode("light")}
                      className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl text-xs font-bold transition-all ${
                        mode === "light"
                          ? "bg-[#043F41] text-[#2DD4BF] shadow-sm"
                          : "wt-chip-soft opacity-80 hover:opacity-100"
                      }`}
                    >
                      <Sun className="h-3.5 w-3.5" />
                      Sáng
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode("dark")}
                      className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl text-xs font-bold transition-all ${
                        mode === "dark"
                          ? "bg-[#043F41] text-[#2DD4BF] shadow-sm"
                          : "wt-chip-soft opacity-80 hover:opacity-100"
                      }`}
                    >
                      <Moon className="h-3.5 w-3.5" />
                      Tối
                    </button>
                  </div>
                </div>

                {/* 3. Compact Switches: Lite Mode & SFX */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={toggleLite}
                    className={`flex min-h-[44px] items-center justify-between rounded-2xl px-3 text-xs font-bold transition-all ${
                      lite
                        ? "bg-[#043F41] text-[#2DD4BF]"
                        : "wt-chip-soft"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Feather className="h-3.5 w-3.5" />
                      Hiệu ứng nhẹ
                    </span>
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        lite ? "bg-[#2DD4BF]" : "bg-current opacity-30"
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={toggleSfx}
                    className={`flex min-h-[44px] items-center justify-between rounded-2xl px-3 text-xs font-bold transition-all ${
                      sfxEnabled
                        ? "bg-[#043F41] text-[#2DD4BF]"
                        : "wt-chip-soft"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {sfxEnabled ? (
                        <Volume2 className="h-3.5 w-3.5" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" />
                      )}
                      SFX Streak
                    </span>
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        sfxEnabled ? "bg-[#2DD4BF]" : "bg-current opacity-30"
                      }`}
                    />
                  </button>
                </div>

                {/* 4. Independent Background Music (BGM) */}
                <div className="wt-passage-box space-y-3 rounded-2xl !border-l-0 border border-current/10 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="wt-card-text inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em]">
                      <Music2 className="h-4 w-4 text-[#0D9488]" />
                      Nhạc nền (BGM)
                    </span>
                    <button
                      type="button"
                      onClick={() => void toggleBgmPlay()}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 text-[11px] font-bold uppercase tracking-[0.14em] transition-transform active:scale-95 ${
                        bgmPlaying
                          ? "bg-[#2DD4BF] text-[#043F41]"
                          : "bg-[#043F41] text-[#F5FAFA]"
                      }`}
                    >
                      {bgmPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          TẠM DỪNG
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          PHÁT
                        </>
                      )}
                    </button>
                  </div>

                  {/* Volume Slider */}
                  <div className="flex items-center gap-2.5">
                    <Volume2 className="wt-card-muted h-3.5 w-3.5 shrink-0" />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(bgmVolume * 100)}
                      onChange={(e) => setBgmVolume(Number(e.target.value) / 100)}
                      aria-label="Âm lượng nhạc nền"
                      className="h-1.5 flex-1 cursor-pointer accent-[#0D9488]"
                    />
                    <span className="wt-card-muted w-8 text-right font-display text-xs font-bold">
                      {Math.round(bgmVolume * 100)}%
                    </span>
                  </div>

                  {/* Mode Switcher: Ambient vs Custom */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBgmMode("ambient")}
                      className={`min-h-[36px] rounded-xl text-[11px] font-bold transition-colors ${
                        bgmMode === "ambient"
                          ? "bg-[#043F41] text-[#2DD4BF]"
                          : "wt-chip-soft opacity-80"
                      }`}
                    >
                      Nhạc êm mặc định
                    </button>
                    <button
                      type="button"
                      onClick={() => setBgmMode("custom")}
                      className={`min-h-[36px] rounded-xl text-[11px] font-bold transition-colors ${
                        bgmMode === "custom"
                          ? "bg-[#043F41] text-[#2DD4BF]"
                          : "wt-chip-soft opacity-80"
                      }`}
                    >
                      Nhạc cá nhân
                    </button>
                  </div>

                  {/* Custom Audio File / Direct URL */}
                  {bgmMode === "custom" && (
                    <div className="space-y-2 pt-0.5">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="audio/*"
                        onChange={(e) => void handleFileChange(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="wt-chip-soft flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-[11px] font-bold hover:opacity-90"
                      >
                        <Upload className="h-3.5 w-3.5 text-[#0D9488]" />
                        {bgmCustomFileName
                          ? `${bgmCustomFileName}${hasLocalFileLoaded ? "" : " (chọn lại)"}`
                          : "Tải file nhạc từ máy"}
                      </button>

                      <div className="flex items-center gap-1.5">
                        <div className="wt-input-pill flex min-h-[38px] flex-1 items-center rounded-xl px-2.5">
                          <Link2 className="mr-1.5 h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
                          <input
                            type="url"
                            value={urlDraft}
                            onChange={(e) => setUrlDraft(e.target.value)}
                            onBlur={applyCustomUrl}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") applyCustomUrl();
                            }}
                            placeholder="Hoặc dán link .mp3..."
                            className="w-full bg-transparent text-xs font-medium focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {bgmError && (
                    <p className="rounded-lg bg-[#FB7185]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#E11D48]">
                      {bgmError}
                    </p>
                  )}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
