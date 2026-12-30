"use client";

import React from "react";
import { SettingsPopover } from "./SettingsPopover";

interface ThemeControlsProps {
  compact?: boolean;
  className?: string;
}

/**
 * Unified top-corner Settings button (⚙️) replacing scattered theme/mode/lite controls.
 * Houses Theme (Kính/Mint), Light/Dark, Lite Effects, SFX, and independent BGM inside one popover.
 */
export function ThemeControls({ compact = false, className = "" }: ThemeControlsProps) {
  return <SettingsPopover compact={compact} className={className} />;
}
