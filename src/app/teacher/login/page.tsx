"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { examService } from "@/lib/examService";
import { SunlightOverlay } from "@/components/ui/SunlightOverlay";
import { NotchedBox } from "@/components/ui/NotchedBox";
import { RibbonTitle } from "@/components/ui/RibbonTitle";

function TeacherLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [mode, setMode] = useState<"supabase" | "demo">("supabase");
  const [errorTag, setErrorTag] = useState("");

  useEffect(() => {
    const errParam = searchParams.get("err");
    if (errParam === "unauthorized") setErrorTag("KHÔNG CÓ QUYỀN");
    else if (errParam === "oauth") setErrorTag("LỖI GOOGLE");

    void examService
      .getTeacherSession()
      .then((res) => {
        setMode(res.mode);
        if (res.authenticated) {
          router.replace("/teacher");
        }
      })
      .catch(() => {});
  }, [router, searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setErrorTag("NHẬP ĐỦ THÔNG TIN");
      return;
    }

    setLoading(true);
    setErrorTag("");
    try {
      await examService.signInTeacherEmail(email.trim(), password);
      router.replace("/teacher");
      router.refresh();
    } catch (err) {
      setErrorTag(err instanceof Error ? err.message : "SAI TÀI KHOẢN");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    setErrorTag("");
    try {
      await examService.signInTeacherGoogle();
    } catch (err) {
      setErrorTag(err instanceof Error ? err.message : "LỖI GOOGLE");
      setGoogleLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <SunlightOverlay />

      <div className="relative z-10 w-full max-w-md space-y-5">
        {/* Top Minimal Pill Bar */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#043F41] px-4 py-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#EDF4F3] shadow-lg transition-colors hover:bg-[#064C4F]"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#2DD4BF]" />
            SẢNH THI
          </Link>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#043F41]/15 bg-[#F2F8F7] px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-[#043F41]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#064C4F]" />
            {mode === "supabase" ? "ADMIN AUTH" : "DEMO AUTH"}
          </span>
        </div>

        {/* Main Cutout Dark Teal Frame */}
        <NotchedBox
          notch="top-left"
          radius={30}
          notchRadius={18}
          notchSize={{ w: 68, h: 68 }}
          strokeColor="rgba(255, 255, 255, 0.28)"
          dropShadow="drop-shadow(0 26px 46px rgba(4, 63, 65, 0.28))"
          innerClassName="bg-gradient-to-br from-[#043F41] via-[#054649] to-[#033133] p-5 pt-16 sm:p-6 sm:pt-16"
          notchOverlay={
            <div className="absolute top-0 left-0 z-20 flex h-[56px] w-[56px] items-center justify-center rounded-[18px] border border-[#043F41]/15 bg-[#F5FAFA] text-[#043F41] shadow-lg">
              <Lock className="h-5 w-5" />
            </div>
          }
        >
          <div className="pointer-events-none absolute inset-3.5 rounded-[22px] border border-white/18" />

          <div className="relative z-10 space-y-6">
            <div className="flex justify-center pt-1">
              <RibbonTitle title="WITTOPIA" ribbon="GIÁO VIÊN" size="room" />
            </div>

            {/* Elevated Mint Cutout Login Card */}
            <form onSubmit={handleSubmit}>
              <NotchedBox
                notch="bottom-right"
                radius={26}
                notchRadius={16}
                notchSize={{ w: 72, h: 72 }}
                dropShadow="drop-shadow(0 18px 34px rgba(2, 26, 28, 0.4))"
                innerClassName="bg-gradient-to-br from-[#F5FAFA] to-[#E8F3F1] p-6"
                notchOverlay={
                  <motion.button
                    type="submit"
                    disabled={loading}
                    aria-label="Đăng nhập"
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.94 }}
                    className="absolute right-0 bottom-0 z-20 flex h-[60px] w-[60px] items-center justify-center rounded-[20px] border border-white/40 bg-[#2DD4BF] text-[#043F41] shadow-[0_12px_24px_rgba(45,212,191,0.38)] transition-colors hover:bg-[#5EEAD4] disabled:opacity-60"
                  >
                    {loading ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <ArrowRight className="h-6 w-6 stroke-[2.5]" />
                    )}
                  </motion.button>
                }
              >
                <div className="mb-5 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-[0.26em] text-[#043F41]/60">
                    QUẢN TRỊ
                  </span>
                  <span className="rounded-full bg-[#043F41] px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#F5FAFA]">
                    ĐĂNG NHẬP
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center rounded-full border border-[#043F41]/15 bg-white px-4 py-3 shadow-sm focus-within:border-[#043F41]">
                    <Mail className="mr-3 h-4 w-4 shrink-0 text-[#064C4F]" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setErrorTag("");
                      }}
                      placeholder="EMAIL"
                      autoComplete="email"
                      className="w-full bg-transparent text-sm font-semibold text-[#043F41] placeholder:text-xs placeholder:font-medium placeholder:tracking-[0.2em] placeholder:text-[#043F41]/40 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center rounded-full border border-[#043F41]/15 bg-white px-4 py-3 shadow-sm focus-within:border-[#043F41]">
                    <KeyRound className="mr-3 h-4 w-4 shrink-0 text-[#064C4F]" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setErrorTag("");
                      }}
                      placeholder="MẬT KHẨU"
                      autoComplete="current-password"
                      className="w-full bg-transparent text-sm font-semibold text-[#043F41] placeholder:text-xs placeholder:font-medium placeholder:tracking-[0.2em] placeholder:text-[#043F41]/40 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Bottom row (clear of bottom-right notch) */}
                <div className="mt-5 flex min-h-[38px] flex-wrap items-center gap-2 pr-20">
                  {mode === "supabase" ? (
                    <button
                      type="button"
                      disabled={googleLoading}
                      onClick={() => void handleGoogleLogin()}
                      className="inline-flex items-center gap-2 rounded-full border border-[#043F41]/20 bg-white px-4 py-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#043F41] shadow-sm transition-colors hover:bg-[#043F41] hover:text-[#F5FAFA]"
                    >
                      {googleLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <span className="font-display text-xs font-bold">G</span>
                      )}
                      GOOGLE
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEmail("teacher@quzia.edu.vn");
                        setPassword("quzia2026");
                        setErrorTag("");
                      }}
                      className="rounded-full border border-[#043F41]/20 bg-white px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#043F41] hover:bg-[#043F41] hover:text-[#2DD4BF] transition-colors"
                    >
                      ĐIỀN DEMO
                    </button>
                  )}

                  {errorTag && (
                    <span className="rounded-full bg-[#FFE4E6] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#BE123C]">
                      {errorTag}
                    </span>
                  )}
                </div>
              </NotchedBox>
            </form>
          </div>
        </NotchedBox>
      </div>
    </div>
  );
}

export default function TeacherLoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#E3EEEC]" />}>
      <TeacherLoginForm />
    </Suspense>
  );
}
