"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  loadSfxPreference,
  playCorrectTing,
  saveSfxPreference,
} from "@/lib/soundEffects";
import {
  bgmEngine,
  DEFAULT_BGM_PREFS,
  loadBgmPreferences,
  saveBgmPreferences,
  type BgmMode,
  type BgmPreferences,
} from "@/lib/bgmEngine";

interface AudioSettingsContextValue {
  sfxEnabled: boolean;
  toggleSfx: () => void;
  setSfxEnabled: (enabled: boolean) => void;

  bgmPlaying: boolean;
  bgmMode: BgmMode;
  bgmVolume: number;
  bgmCustomUrl: string;
  bgmCustomFileName: string;
  bgmError: string;
  hasLocalFileLoaded: boolean;

  toggleBgmPlay: () => Promise<void>;
  setBgmMode: (mode: BgmMode) => void;
  setBgmVolume: (vol: number) => void;
  setBgmCustomUrl: (url: string) => void;
  uploadBgmFile: (file: File) => Promise<void>;
  clearBgmError: () => void;
}

const AudioSettingsContext = createContext<AudioSettingsContextValue>({
  sfxEnabled: true,
  toggleSfx: () => {},
  setSfxEnabled: () => {},
  bgmPlaying: false,
  bgmMode: "ambient",
  bgmVolume: 0.35,
  bgmCustomUrl: "",
  bgmCustomFileName: "",
  bgmError: "",
  hasLocalFileLoaded: false,
  toggleBgmPlay: async () => {},
  setBgmMode: () => {},
  setBgmVolume: () => {},
  setBgmCustomUrl: () => {},
  uploadBgmFile: async () => {},
  clearBgmError: () => {},
});

export function AudioSettingsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [sfxEnabled, setSfxState] = useState(true);
  const [bgmPrefs, setBgmPrefs] = useState<BgmPreferences>(DEFAULT_BGM_PREFS);
  const [bgmPlaying, setBgmPlaying] = useState(false);
  const [bgmError, setBgmError] = useState("");
  const [hasLocalFileLoaded, setHasLocalFileLoaded] = useState(false);

  useEffect(() => {
    setSfxState(loadSfxPreference());
    const loaded = loadBgmPreferences();
    setBgmPrefs(loaded);
    if (loaded.customUrl) {
      bgmEngine.setCustomUrl(loaded.customUrl);
    }
  }, []);

  const setSfxEnabled = useCallback((enabled: boolean) => {
    setSfxState(enabled);
    saveSfxPreference(enabled);
    if (enabled) {
      playCorrectTing(1, true);
    }
  }, []);

  const toggleSfx = useCallback(() => {
    setSfxState((prev) => {
      const next = !prev;
      saveSfxPreference(next);
      if (next) playCorrectTing(1, true);
      return next;
    });
  }, []);

  const updateBgmPrefs = useCallback(
    (updater: (prev: BgmPreferences) => BgmPreferences) => {
      setBgmPrefs((prev) => {
        const next = updater(prev);
        saveBgmPreferences(next);
        return next;
      });
    },
    []
  );

  const toggleBgmPlay = useCallback(async () => {
    setBgmError("");
    if (bgmPlaying) {
      bgmEngine.pause();
      setBgmPlaying(false);
      return;
    }
    const res = await bgmEngine.play(
      bgmPrefs.mode,
      bgmPrefs.volume,
      bgmPrefs.customUrl
    );
    if (res.ok) {
      setBgmPlaying(true);
    } else {
      setBgmPlaying(false);
      setBgmError(res.error || "Không phát được nhạc");
    }
  }, [bgmPlaying, bgmPrefs.customUrl, bgmPrefs.mode, bgmPrefs.volume]);

  const setBgmMode = useCallback(
    (mode: BgmMode) => {
      setBgmError("");
      updateBgmPrefs((p) => ({ ...p, mode }));
      if (bgmPlaying) {
        void bgmEngine.play(mode, bgmPrefs.volume, bgmPrefs.customUrl).then((res) => {
          if (!res.ok) {
            setBgmPlaying(false);
            setBgmError(res.error || "Không phát được nhạc");
          }
        });
      }
    },
    [bgmPlaying, bgmPrefs.customUrl, bgmPrefs.volume, updateBgmPrefs]
  );

  const setBgmVolume = useCallback(
    (volume: number) => {
      const clamped = Math.max(0, Math.min(1, volume));
      bgmEngine.setVolume(clamped);
      updateBgmPrefs((p) => ({ ...p, volume: clamped }));
    },
    [updateBgmPrefs]
  );

  const setBgmCustomUrl = useCallback(
    (url: string) => {
      setBgmError("");
      setHasLocalFileLoaded(false);
      bgmEngine.setCustomUrl(url);
      updateBgmPrefs((p) => ({
        ...p,
        mode: "custom",
        customUrl: url,
        customFileName: url.trim() ? "" : p.customFileName,
      }));
    },
    [updateBgmPrefs]
  );

  const uploadBgmFile = useCallback(
    async (file: File) => {
      setBgmError("");
      bgmEngine.setCustomFile(file);
      setHasLocalFileLoaded(true);
      updateBgmPrefs((p) => ({
        ...p,
        mode: "custom",
        customFileName: file.name,
        customUrl: "",
      }));
      const res = await bgmEngine.play("custom", bgmPrefs.volume);
      if (res.ok) {
        setBgmPlaying(true);
      } else {
        setBgmPlaying(false);
        setBgmError(res.error || "Không phát được file nhạc");
      }
    },
    [bgmPrefs.volume, updateBgmPrefs]
  );

  const clearBgmError = useCallback(() => setBgmError(""), []);

  return (
    <AudioSettingsContext.Provider
      value={{
        sfxEnabled,
        toggleSfx,
        setSfxEnabled,
        bgmPlaying,
        bgmMode: bgmPrefs.mode,
        bgmVolume: bgmPrefs.volume,
        bgmCustomUrl: bgmPrefs.customUrl,
        bgmCustomFileName: bgmPrefs.customFileName,
        bgmError,
        hasLocalFileLoaded,
        toggleBgmPlay,
        setBgmMode,
        setBgmVolume,
        setBgmCustomUrl,
        uploadBgmFile,
        clearBgmError,
      }}
    >
      {children}
    </AudioSettingsContext.Provider>
  );
}

export function useAudioSettings() {
  return useContext(AudioSettingsContext);
}
