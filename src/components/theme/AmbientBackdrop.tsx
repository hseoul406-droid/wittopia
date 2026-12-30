"use client";

import React from "react";
import { useTheme } from "./ThemeProvider";
import { SunlightOverlay } from "@/components/ui/SunlightOverlay";
import { SnowOverlay } from "./SnowOverlay";

/**
 * Global fixed ambient background layer (`fixed inset-0 -z-10`):
 * - Classic Mint: preserves original subtle diagonal botanical shadows
 * - Liquid Glass (Nature Mint): lush sunlit emerald hillside backdrop (Light)
 *   or deep nocturnal emerald valley (Dark) + gentle GPU-only drifting leaves & motes
 */
export function AmbientBackdrop() {
  const { theme, mode, lite } = useTheme();

  if (theme === "classic") {
    return <SunlightOverlay />;
  }

  const isDark = mode === "dark";

  if (theme === "christmas") {
    return (
      <>
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
        >
          {/* Base Winter Frost (Light) or Cozy Pine Night (Dark) */}
          <div
            className="absolute inset-0 transition-opacity duration-500"
            style={{
              background: isDark
                ? "radial-gradient(ellipse 70% 50% at 78% 12%, rgba(251, 191, 36, 0.2) 0%, transparent 56%), radial-gradient(ellipse 68% 52% at 16% 84%, rgba(185, 28, 28, 0.22) 0%, transparent 60%), linear-gradient(170deg, #04120C 0%, #092116 44%, #103222 76%, #071911 100%)"
                : "radial-gradient(ellipse 80% 55% at 76% 12%, rgba(255, 255, 255, 0.94) 0%, rgba(226, 242, 246, 0.4) 50%, transparent 72%), radial-gradient(ellipse 75% 58% at 18% 82%, rgba(185, 28, 28, 0.1) 0%, transparent 60%), linear-gradient(172deg, #F0F7FA 0%, #DDECE9 44%, #BDD6CF 76%, #88B3A2 100%)",
            }}
          />

          {/* Soft Blurred Snowy Pine Hills & Cozy Fairy Lights */}
          <svg
            className="absolute inset-0 h-full w-full"
            viewBox="0 0 1440 900"
            preserveAspectRatio="xMidYMid slice"
            fill="none"
          >
            <defs>
              <filter id="wt-xmas-blur-far" x="-15%" y="-15%" width="130%" height="130%">
                <feGaussianBlur stdDeviation={lite ? "6" : "18"} />
              </filter>
              <filter id="wt-xmas-blur-near" x="-15%" y="-15%" width="130%" height="130%">
                <feGaussianBlur stdDeviation={lite ? "4" : "11"} />
              </filter>
              <linearGradient id="wt-xmas-ridge-1" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={isDark ? "#134329" : "#CFE3DC"} stopOpacity="0.88" />
                <stop offset="100%" stopColor={isDark ? "#082014" : "#8BB0A1"} stopOpacity="0.92" />
              </linearGradient>
              <linearGradient id="wt-xmas-ridge-2" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={isDark ? "#164A2E" : "#9AC0B1"} stopOpacity="0.86" />
                <stop offset="100%" stopColor={isDark ? "#071C12" : "#1D5E3A"} stopOpacity="0.92" />
              </linearGradient>
              <radialGradient id="wt-xmas-glow-gold" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={isDark ? "#FBBF24" : "#FFFFFF"} stopOpacity={isDark ? "0.3" : "0.85"} />
                <stop offset="60%" stopColor={isDark ? "#F59E0B" : "#E0F2FE"} stopOpacity={isDark ? "0.1" : "0.3"} />
                <stop offset="100%" stopColor="#000000" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="wt-xmas-glow-berry" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#B91C1C" stopOpacity={isDark ? "0.28" : "0.14"} />
                <stop offset="100%" stopColor="#B91C1C" stopOpacity="0" />
              </radialGradient>
            </defs>

            <circle cx="1120" cy="150" r="360" fill="url(#wt-xmas-glow-gold)" />
            <circle cx="240" cy="700" r="320" fill="url(#wt-xmas-glow-berry)" />

            <g filter="url(#wt-xmas-blur-far)">
              <path
                d="M-60 560 C 260 440, 540 500, 820 420 C 1100 340, 1290 420, 1520 370 L 1520 960 L -60 960 Z"
                fill="url(#wt-xmas-ridge-1)"
              />
            </g>
            <g filter="url(#wt-xmas-blur-near)">
              <path
                d="M-60 720 C 240 630, 560 730, 900 640 C 1180 570, 1340 640, 1520 590 L 1520 960 L -60 960 Z"
                fill="url(#wt-xmas-ridge-2)"
              />
            </g>
          </svg>

          {/* Soft Warm / Frosty Ambient Bokeh Lights (Hidden in Lite Mode) */}
          {!lite && (
            <div className="wt-ambient-motion absolute inset-0 overflow-hidden">
              <span
                className="wt-mote absolute top-[16%] left-[18%] h-3.5 w-3.5 rounded-full"
                style={{
                  background: isDark
                    ? "radial-gradient(circle, rgba(251,191,36,0.9), transparent 72%)"
                    : "radial-gradient(circle, rgba(255,255,255,0.95), transparent 72%)",
                }}
              />
              <span
                className="wt-mote absolute top-[28%] right-[20%] h-4 w-4 rounded-full"
                style={{
                  background: isDark
                    ? "radial-gradient(circle, rgba(248,113,113,0.75), transparent 72%)"
                    : "radial-gradient(circle, rgba(185,28,28,0.28), transparent 72%)",
                  animationDelay: "-4s",
                  animationDuration: "14s",
                }}
              />
              <span
                className="wt-mote absolute bottom-[24%] left-[32%] h-3 w-3 rounded-full"
                style={{
                  background: isDark
                    ? "radial-gradient(circle, rgba(254,240,138,0.85), transparent 72%)"
                    : "radial-gradient(circle, rgba(20,83,45,0.24), transparent 72%)",
                  animationDelay: "-7s",
                  animationDuration: "13s",
                }}
              />
            </div>
          )}
        </div>

        {/* Gentle Interactive-Safe Canvas Snowfall */}
        <SnowOverlay />
      </>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    >
      {/* Base Scenic Sky & Meadow Gradient */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: isDark
            ? "radial-gradient(ellipse 90% 60% at 72% 10%, rgba(45, 212, 191, 0.22) 0%, transparent 58%), radial-gradient(ellipse 80% 55% at 18% 85%, rgba(16, 185, 129, 0.2) 0%, transparent 60%), linear-gradient(170deg, #021114 0%, #052327 42%, #083935 76%, #042122 100%)"
            : "radial-gradient(ellipse 85% 55% at 78% 12%, rgba(255, 255, 255, 0.92) 0%, rgba(224, 248, 240, 0.35) 48%, transparent 72%), radial-gradient(ellipse 90% 65% at 20% 24%, rgba(186, 238, 224, 0.72) 0%, transparent 62%), linear-gradient(175deg, #D8F3EE 0%, #C2E9D8 38%, #85C392 72%, #47875B 100%)",
        }}
      />

      {/* Soft Blurred Rolling Botanical Hillsides (Nature Mint landscape depth) */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <filter id="wt-hill-blur-far" x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur stdDeviation={lite ? "6" : "18"} />
          </filter>
          <filter id="wt-hill-blur-near" x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur stdDeviation={lite ? "4" : "12"} />
          </filter>
          <linearGradient id="wt-hill-1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isDark ? "#0D4D47" : "#9BD6A0"} stopOpacity="0.88" />
            <stop offset="100%" stopColor={isDark ? "#062A2B" : "#5AA06D"} stopOpacity="0.92" />
          </linearGradient>
          <linearGradient id="wt-hill-2" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={isDark ? "#115E55" : "#78BE7E"} stopOpacity="0.85" />
            <stop offset="100%" stopColor={isDark ? "#052224" : "#38784E"} stopOpacity="0.95" />
          </linearGradient>
          <linearGradient id="wt-hill-3" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isDark ? "#0A423F" : "#4E965E"} stopOpacity="0.86" />
            <stop offset="100%" stopColor={isDark ? "#031618" : "#1F5B3D"} stopOpacity="0.94" />
          </linearGradient>
          <radialGradient id="wt-sun-flare" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={isDark ? "#5EEAD4" : "#FFFFFF"} stopOpacity={isDark ? "0.28" : "0.78"} />
            <stop offset="55%" stopColor={isDark ? "#2DD4BF" : "#DDF8EA"} stopOpacity={isDark ? "0.1" : "0.3"} />
            <stop offset="100%" stopColor={isDark ? "#042426" : "#FFFFFF"} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Soft Sunbeam / Moon Glow */}
        <circle cx="1140" cy="140" r="390" fill="url(#wt-sun-flare)" />
        <circle cx="240" cy="190" r="280" fill="url(#wt-sun-flare)" opacity="0.55" />

        {/* Distant Misty Ridges */}
        <g filter="url(#wt-hill-blur-far)">
          <path
            d="M-60 540 C 240 410, 510 470, 790 390 C 1070 310, 1280 390, 1520 340 L 1520 960 L -60 960 Z"
            fill="url(#wt-hill-1)"
          />
          <path
            d="M-80 650 C 190 520, 480 610, 820 500 C 1100 410, 1300 490, 1520 440 L 1520 960 L -80 960 Z"
            fill="url(#wt-hill-2)"
          />
        </g>

        {/* Soft Foreground Meadow Silhouette */}
        <g filter="url(#wt-hill-blur-near)">
          <path
            d="M-60 760 C 260 660, 560 770, 920 670 C 1180 598, 1340 660, 1520 620 L 1520 960 L -60 960 Z"
            fill="url(#wt-hill-3)"
          />
        </g>
      </svg>

      {/* Soft Morning Light Veils */}
      <div
        className="absolute inset-0"
        style={{
          background: isDark
            ? "linear-gradient(180deg, rgba(2,17,20,0.22) 0%, rgba(4,30,32,0.12) 55%, rgba(2,15,17,0.38) 100%)"
            : "linear-gradient(180deg, rgba(255,255,255,0.24) 0%, rgba(240,253,248,0.08) 50%, rgba(6,54,48,0.16) 100%)",
        }}
      />

      {/* Delicate GPU-Only Floating Translucent Leaves & Light Motes (Hidden in Lite Mode) */}
      {!lite && (
        <div className="wt-ambient-motion absolute inset-0 overflow-hidden">
          {/* Drifting Botanical Leaves */}
          <svg
            className="wt-leaf-a absolute top-[6%] left-[8%] h-14 w-14 opacity-40"
            style={{ animationDelay: "-4s" }}
            viewBox="0 0 64 64"
            fill="none"
          >
            <path
              d="M10 50 C 12 22, 34 10, 56 12 C 52 36, 36 52, 10 50 Z"
              fill={isDark ? "#2DD4BF" : "#5EB85B"}
              fillOpacity={isDark ? "0.28" : "0.55"}
            />
            <path
              d="M12 49 C 24 38, 38 25, 53 15"
              stroke={isDark ? "#99F6E4" : "#E6FBE0"}
              strokeOpacity="0.45"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>

          <svg
            className="wt-leaf-b absolute top-[12%] right-[10%] h-12 w-12 opacity-35"
            style={{ animationDelay: "-12s" }}
            viewBox="0 0 64 64"
            fill="none"
          >
            <path
              d="M12 48 C 14 20, 36 12, 54 14 C 50 36, 34 50, 12 48 Z"
              fill={isDark ? "#34D399" : "#7BD06C"}
              fillOpacity={isDark ? "0.24" : "0.52"}
            />
          </svg>

          <svg
            className="wt-leaf-a absolute top-[24%] left-[58%] h-10 w-10 opacity-30"
            style={{ animationDelay: "-18s", animationDuration: "30s" }}
            viewBox="0 0 64 64"
            fill="none"
          >
            <path
              d="M14 48 C 16 24, 34 14, 52 16 C 48 36, 34 48, 14 48 Z"
              fill={isDark ? "#5EEAD4" : "#84D97B"}
              fillOpacity={isDark ? "0.22" : "0.45"}
            />
          </svg>

          {/* Soft Bokeh Sunlight Motes */}
          <span
            className="wt-mote absolute top-[18%] left-[22%] h-3 w-3 rounded-full"
            style={{
              background: isDark
                ? "radial-gradient(circle, rgba(94,234,212,0.85), transparent 72%)"
                : "radial-gradient(circle, rgba(255,255,255,0.95), transparent 72%)",
              animationDelay: "0s",
            }}
          />
          <span
            className="wt-mote absolute top-[32%] right-[24%] h-4 w-4 rounded-full"
            style={{
              background: isDark
                ? "radial-gradient(circle, rgba(45,212,191,0.75), transparent 72%)"
                : "radial-gradient(circle, rgba(255,255,255,0.88), transparent 72%)",
              animationDelay: "-3.5s",
              animationDuration: "14s",
            }}
          />
          <span
            className="wt-mote absolute bottom-[26%] left-[34%] h-2.5 w-2.5 rounded-full"
            style={{
              background: isDark
                ? "radial-gradient(circle, rgba(153,246,228,0.8), transparent 72%)"
                : "radial-gradient(circle, rgba(255,255,255,0.9), transparent 72%)",
              animationDelay: "-6s",
              animationDuration: "13s",
            }}
          />
          <span
            className="wt-mote absolute bottom-[18%] right-[16%] h-3.5 w-3.5 rounded-full"
            style={{
              background: isDark
                ? "radial-gradient(circle, rgba(52,211,153,0.75), transparent 72%)"
                : "radial-gradient(circle, rgba(240,255,244,0.85), transparent 72%)",
              animationDelay: "-8s",
              animationDuration: "15s",
            }}
          />
        </div>
      )}
    </div>
  );
}
