"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export type UiTheme = "liquid" | "classic" | "christmas";
export type ColorMode = "light" | "dark";

export interface UiPreferences {
  theme: UiTheme;
  mode: ColorMode;
  lite: boolean;
}

interface ThemeContextValue extends UiPreferences {
  mounted: boolean;
  toggleTheme: () => void;
  toggleMode: () => void;
  toggleLite: () => void;
  setTheme: (theme: UiTheme) => void;
  setMode: (mode: ColorMode) => void;
  setLite: (lite: boolean) => void;
}

export const UI_PREFS_STORAGE_KEY = "wittopia_ui_prefs_v1";

const DEFAULT_PREFS: UiPreferences = {
  theme: "liquid",
  mode: "light",
  lite: false,
};

const ThemeContext = createContext<ThemeContextValue>({
  ...DEFAULT_PREFS,
  mounted: false,
  toggleTheme: () => {},
  toggleMode: () => {},
  toggleLite: () => {},
  setTheme: () => {},
  setMode: () => {},
  setLite: () => {},
});

function applyAttributes(prefs: UiPreferences): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = prefs.theme;
  root.dataset.mode = prefs.mode;
  root.dataset.lite = String(prefs.lite);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<UiPreferences>(DEFAULT_PREFS);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(UI_PREFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UiPreferences>;
        const next: UiPreferences = {
          theme:
            parsed.theme === "classic"
              ? "classic"
              : parsed.theme === "christmas"
              ? "christmas"
              : "liquid",
          mode: parsed.mode === "dark" ? "dark" : "light",
          lite: Boolean(parsed.lite),
        };
        setPrefs(next);
        applyAttributes(next);
      } else {
        applyAttributes(DEFAULT_PREFS);
      }
    } catch {
      applyAttributes(DEFAULT_PREFS);
    } finally {
      setMounted(true);
    }
  }, []);

  const updatePrefs = useCallback((updater: (prev: UiPreferences) => UiPreferences) => {
    setPrefs((prev) => {
      const next = updater(prev);
      applyAttributes(next);
      try {
        window.localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    updatePrefs((p) => ({
      ...p,
      theme:
        p.theme === "liquid"
          ? "classic"
          : p.theme === "classic"
          ? "christmas"
          : "liquid",
    }));
  }, [updatePrefs]);

  const toggleMode = useCallback(() => {
    updatePrefs((p) => ({ ...p, mode: p.mode === "light" ? "dark" : "light" }));
  }, [updatePrefs]);

  const toggleLite = useCallback(() => {
    updatePrefs((p) => ({ ...p, lite: !p.lite }));
  }, [updatePrefs]);

  const setTheme = useCallback(
    (theme: UiTheme) => updatePrefs((p) => ({ ...p, theme })),
    [updatePrefs]
  );

  const setMode = useCallback(
    (mode: ColorMode) => updatePrefs((p) => ({ ...p, mode })),
    [updatePrefs]
  );

  const setLite = useCallback(
    (lite: boolean) => updatePrefs((p) => ({ ...p, lite })),
    [updatePrefs]
  );

  return (
    <ThemeContext.Provider
      value={{
        ...prefs,
        mounted,
        toggleTheme,
        toggleMode,
        toggleLite,
        setTheme,
        setMode,
        setLite,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
