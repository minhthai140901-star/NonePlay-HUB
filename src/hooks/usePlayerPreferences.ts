import { useState, useEffect, useCallback } from 'react';
import type {
  FitMode,
  PlayerMode,
  PlayerPreferences,
  VideoQualityPreference,
} from '../types/video';

const STORAGE_KEY = 'tubeflow_player_prefs_v1';

const ALLOWED_QUALITIES = new Set<VideoQualityPreference>([
  'max',
  'highres',
  'hd2160',
  'hd1440',
  'hd1080',
  'hd720',
  'large',
  'medium',
  'auto',
]);

const DEFAULT_PREFS: PlayerPreferences = {
  playbackRate: 1,
  volume: 100,
  userMuted: false,
  fitMode: 'fit',
  playerMode: 'full',
  autoplayNext: true,
  videoQuality: 'max',
};

function loadPreferences(): PlayerPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<PlayerPreferences>;
    return {
      playbackRate:
        typeof parsed.playbackRate === 'number' &&
        parsed.playbackRate >= 0.25 &&
        parsed.playbackRate <= 3
          ? Math.round(parsed.playbackRate * 100) / 100
          : DEFAULT_PREFS.playbackRate,
      volume:
        typeof parsed.volume === 'number' && parsed.volume >= 0 && parsed.volume <= 100
          ? Math.round(parsed.volume)
          : DEFAULT_PREFS.volume,
      userMuted: typeof parsed.userMuted === 'boolean' ? parsed.userMuted : DEFAULT_PREFS.userMuted,
      fitMode: parsed.fitMode === 'fill' ? 'fill' : 'fit',
      playerMode: parsed.playerMode === 'standard' ? 'standard' : 'full',
      autoplayNext:
        typeof parsed.autoplayNext === 'boolean' ? parsed.autoplayNext : DEFAULT_PREFS.autoplayNext,
      videoQuality:
        typeof parsed.videoQuality === 'string' &&
        ALLOWED_QUALITIES.has(parsed.videoQuality as VideoQualityPreference)
          ? (parsed.videoQuality as VideoQualityPreference)
          : DEFAULT_PREFS.videoQuality,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function usePlayerPreferences() {
  const [prefs, setPrefs] = useState<PlayerPreferences>(() => loadPreferences());

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [prefs]);

  const setPlaybackRate = useCallback((rate: number) => {
    const clamped = Math.min(3, Math.max(0.25, Math.round(rate * 100) / 100));
    setPrefs((prev) => ({ ...prev, playbackRate: clamped }));
  }, []);

  const setVolume = useCallback((volume: number) => {
    const clamped = Math.min(100, Math.max(0, Math.round(volume)));
    setPrefs((prev) => ({
      ...prev,
      volume: clamped,
      userMuted: clamped === 0 ? true : false,
    }));
  }, []);

  const setUserMuted = useCallback((userMuted: boolean) => {
    setPrefs((prev) => ({ ...prev, userMuted }));
  }, []);

  const setFitMode = useCallback((fitMode: FitMode) => {
    setPrefs((prev) => ({ ...prev, fitMode }));
  }, []);

  const toggleFitMode = useCallback(() => {
    setPrefs((prev) => ({ ...prev, fitMode: prev.fitMode === 'fit' ? 'fill' : 'fit' }));
  }, []);

  const setPlayerMode = useCallback((playerMode: PlayerMode) => {
    setPrefs((prev) => ({ ...prev, playerMode }));
  }, []);

  const setAutoplayNext = useCallback((autoplayNext: boolean) => {
    setPrefs((prev) => ({ ...prev, autoplayNext }));
  }, []);

  const setVideoQuality = useCallback((videoQuality: VideoQualityPreference) => {
    if (!ALLOWED_QUALITIES.has(videoQuality)) return;
    setPrefs((prev) => ({ ...prev, videoQuality }));
  }, []);

  return {
    prefs,
    setPlaybackRate,
    setVolume,
    setUserMuted,
    setFitMode,
    toggleFitMode,
    setPlayerMode,
    setAutoplayNext,
    setVideoQuality,
  };
}
