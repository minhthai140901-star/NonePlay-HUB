import React, {
  useEffect,
  useRef,
  useState,
  useImperativeHandle,
  forwardRef,
  useCallback,
} from 'react';
import { VolumeX, Play, Loader2 } from 'lucide-react';
import type { FitMode, PlayerMode, VideoQualityPreference } from '../types/video';

export const YOUTUBE_QUALITY_PRIORITY = [
  'highres',
  'hd2160',
  'hd1440',
  'hd1080',
  'hd720',
  'large',
  'medium',
  'small',
  'tiny',
] as const;

export function formatYouTubeQualityBadge(level: string | null | undefined): string {
  switch (level) {
    case 'highres':
      return '8K';
    case 'hd2160':
      return '4K';
    case 'hd1440':
      return '2K';
    case 'hd1080':
      return '1080p';
    case 'hd720':
      return '720p';
    case 'large':
      return '480p';
    case 'medium':
      return '360p';
    case 'small':
      return '240p';
    case 'tiny':
      return '144p';
    case 'max':
      return 'MAX';
    default:
      return 'HD';
  }
}

declare global {
  interface Window {
    YT?: {
      Player: new (element: HTMLElement | string, config: Record<string, unknown>) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  loadVideoById: (
    options: string | { videoId: string; startSeconds?: number; suggestedQuality?: string }
  ) => void;
  cueVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  setPlaybackRate: (rate: number) => void;
  getPlaybackRate: () => number;
  getAvailablePlaybackRates: () => number[];
  setPlaybackQuality?: (suggestedQuality: string) => void;
  setPlaybackQualityRange?: (minQuality: string, maxQuality?: string) => void;
  getPlaybackQuality?: () => string;
  getAvailableQualityLevels?: () => string[];
  getPlayerState: () => number;
  destroy: () => void;
}

export interface PersistentPlayerHandle {
  loadVideoFromGesture: (videoId: string) => void;
  seekBy: (seconds: number) => void;
  seekTo: (seconds: number) => void;
  togglePlayPause: () => void;
  applySpeed: (rate: number) => void;
  applyQuality: (quality: VideoQualityPreference) => void;
  applyAudioState: (muted: boolean, volume: number) => void;
  toggleFullscreen: () => void;
}

interface PersistentYouTubePlayerProps {
  videoId: string;
  title: string;
  thumbnail: string;
  fitMode: FitMode;
  playerMode: PlayerMode;
  playbackRate: number;
  preferredQuality: VideoQualityPreference;
  progressPollMs?: number;
  volume: number;
  userMuted: boolean;
  isMini?: boolean;
  isLandscapeFullscreen?: boolean;
  liveZoomScale?: number | null;
  isGestureActive?: boolean;
  onPlayingChange?: (playing: boolean) => void;
  onProgressChange?: (currentTime: number, duration: number) => void;
  onUserMutedChange: (muted: boolean) => void;
  onVideoEnded: () => void;
  onRateCapChange: (info: { effectiveRate: number; maxNativeRate: number }) => void;
  onQualityStateChange?: (info: { activeQuality: string; availableQualities: string[] }) => void;
}

let ytApiPromise: Promise<void> | null = null;

export function preloadYouTubeIframeAPI(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const existing = document.getElementById('yt-iframe-api-script');
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevCallback) prevCallback();
      resolve();
    };

    if (!existing) {
      const script = document.createElement('script');
      script.id = 'yt-iframe-api-script';
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

export const PersistentYouTubePlayer = forwardRef<PersistentPlayerHandle, PersistentYouTubePlayerProps>(
  (
    {
      videoId,
      title,
      thumbnail,
      fitMode,
      playerMode,
      playbackRate,
      preferredQuality,
      progressPollMs = 250,
      volume,
      userMuted,
      isMini = false,
      isLandscapeFullscreen = false,
      liveZoomScale = null,
      isGestureActive = false,
      onPlayingChange,
      onProgressChange,
      onUserMutedChange,
      onVideoEnded,
      onRateCapChange,
      onQualityStateChange,
    },
    ref
  ) => {
    const stageRef = useRef<HTMLDivElement | null>(null);
    const mountRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<YTPlayerInstance | null>(null);
    const isReadyRef = useRef(false);
    const audioUnlockedRef = useRef(false);
    const forcedMutedByPolicyRef = useRef(false);
    const autoplayTimerRef = useRef<number | null>(null);
    const autoplayBlockedTimerRef = useRef<number | null>(null);
    const activeVideoIdRef = useRef(videoId);

    const playbackRateRef = useRef(playbackRate);
    const preferredQualityRef = useRef(preferredQuality);
    const volumeRef = useRef(volume);
    const userMutedRef = useRef(userMuted);
    const onVideoEndedRef = useRef(onVideoEnded);
    const onRateCapChangeRef = useRef(onRateCapChange);
    const onQualityStateChangeRef = useRef(onQualityStateChange);
    const onPlayingChangeRef = useRef(onPlayingChange);
    const onProgressChangeRef = useRef(onProgressChange);

    const [playerReady, setPlayerReady] = useState(false);
    const [hasStarted, setHasStarted] = useState(false);
    const [autoplayBlocked, setAutoplayBlocked] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isBrowserMuted, setIsBrowserMuted] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [stageRatioScale, setStageRatioScale] = useState(1.22);

    playbackRateRef.current = playbackRate;
    preferredQualityRef.current = preferredQuality;
    volumeRef.current = volume;
    userMutedRef.current = userMuted;
    onVideoEndedRef.current = onVideoEnded;
    onRateCapChangeRef.current = onRateCapChange;
    onQualityStateChangeRef.current = onQualityStateChange;
    onPlayingChangeRef.current = onPlayingChange;
    onProgressChangeRef.current = onProgressChange;

    const resolveSuggestedQuality = useCallback(
      (desired: VideoQualityPreference, availableLevels: string[]): string => {
        if (desired === 'auto') return 'default';
        const filtered = availableLevels.filter((q) => q && q !== 'auto' && q !== 'default');
        if (desired === 'max') {
          for (const tier of YOUTUBE_QUALITY_PRIORITY) {
            if (filtered.includes(tier)) return tier;
          }
          return 'highres';
        }
        if (filtered.length === 0 || filtered.includes(desired)) {
          return desired;
        }
        const desiredIdx = YOUTUBE_QUALITY_PRIORITY.indexOf(
          desired as (typeof YOUTUBE_QUALITY_PRIORITY)[number]
        );
        if (desiredIdx >= 0) {
          for (let i = desiredIdx; i < YOUTUBE_QUALITY_PRIORITY.length; i += 1) {
            if (filtered.includes(YOUTUBE_QUALITY_PRIORITY[i])) {
              return YOUTUBE_QUALITY_PRIORITY[i];
            }
          }
          for (let i = desiredIdx - 1; i >= 0; i -= 1) {
            if (filtered.includes(YOUTUBE_QUALITY_PRIORITY[i])) {
              return YOUTUBE_QUALITY_PRIORITY[i];
            }
          }
        }
        return filtered[0] || 'hd1080';
      },
      []
    );

    const syncPlaybackQuality = useCallback(
      (desired: VideoQualityPreference) => {
        const player = playerRef.current;
        if (!player || !isReadyRef.current) return;
        try {
          const available = (player.getAvailableQualityLevels?.() || []).filter(
            (q) => q && q !== 'auto' && q !== 'default'
          );
          const target = resolveSuggestedQuality(desired, available);

          if (desired === 'auto') {
            player.setPlaybackQualityRange?.('tiny', 'highres');
            player.setPlaybackQuality?.('default');
          } else {
            player.setPlaybackQualityRange?.(target, target);
            player.setPlaybackQuality?.(target);
          }

          const current = player.getPlaybackQuality?.() || (target === 'default' ? 'hd1080' : target);
          onQualityStateChangeRef.current?.({
            activeQuality: current,
            availableQualities: available,
          });
        } catch {
          // ignore player API race
        }
      },
      [resolveSuggestedQuality]
    );

    const reportProgress = useCallback(() => {
      const player = playerRef.current;
      if (!player || !isReadyRef.current) return;
      try {
        const current = player.getCurrentTime?.() || 0;
        const duration = player.getDuration?.() || 0;
        if (Number.isFinite(current) && Number.isFinite(duration)) {
          onProgressChangeRef.current?.(Math.max(0, current), Math.max(0, duration));
        }
      } catch {
        // ignore player API race
      }
    }, []);

    const syncPlaybackRate = useCallback((desiredRate: number) => {
      const player = playerRef.current;
      if (!player || !isReadyRef.current) return;

      try {
        const available = player.getAvailablePlaybackRates?.() || [0.25, 0.5, 1, 1.25, 1.5, 1.75, 2];
        const maxNativeRate = available.length > 0 ? Math.max(...available) : 2;
        const rateToApply = Math.min(desiredRate, maxNativeRate);
        player.setPlaybackRate(rateToApply);

        window.setTimeout(() => {
          try {
            const actual = player.getPlaybackRate?.() || rateToApply;
            onRateCapChangeRef.current({ effectiveRate: actual, maxNativeRate });
          } catch {
            onRateCapChangeRef.current({ effectiveRate: rateToApply, maxNativeRate });
          }
        }, 120);
      } catch {
        // ignore player API race
      }
    }, []);

    const syncUnmuteAndVolume = useCallback((muted: boolean, vol: number) => {
      const player = playerRef.current;
      if (!player || !isReadyRef.current) return;
      try {
        if (muted) {
          player.mute();
          setIsBrowserMuted(true);
        } else {
          player.unMute();
          player.setVolume(Math.max(1, vol));
          setIsBrowserMuted(player.isMuted?.() ?? false);
        }
      } catch {
        // ignore
      }
    }, []);

    useEffect(() => {
      const el = stageRef.current;
      if (!el) return;

      const computeScale = () => {
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const currentRatio = rect.width / rect.height;
        const targetRatio = 16 / 9;
        const ratioDelta = Math.max(currentRatio / targetRatio, targetRatio / currentRatio);
        // Exact aspect-ratio fill without distorting or aggressively chopping 16:9 controls
        setStageRatioScale(
          ratioDelta > 1.04 ? Math.min(1.42, ratioDelta) : 1.12
        );
      };

      computeScale();
      const observer = new ResizeObserver(computeScale);
      observer.observe(el);
      return () => observer.disconnect();
    }, [playerMode, isFullscreen, isLandscapeFullscreen, isMini]);

    useEffect(() => {
      const onFsChange = () => {
        setIsFullscreen(Boolean(document.fullscreenElement));
      };
      document.addEventListener('fullscreenchange', onFsChange);
      return () => document.removeEventListener('fullscreenchange', onFsChange);
    }, []);

    // Mount ONE persistent YouTube player instance (NEVER recreated on video change or minimize!)
    useEffect(() => {
      let disposed = false;

      const clearAutoplayTimers = () => {
        if (autoplayTimerRef.current !== null) {
          window.clearTimeout(autoplayTimerRef.current);
          autoplayTimerRef.current = null;
        }
        if (autoplayBlockedTimerRef.current !== null) {
          window.clearTimeout(autoplayBlockedTimerRef.current);
          autoplayBlockedTimerRef.current = null;
        }
      };

      preloadYouTubeIframeAPI().then(() => {
        if (disposed || !mountRef.current || !window.YT?.Player) return;

        mountRef.current.replaceChildren();
        const hostDiv = document.createElement('div');
        hostDiv.className = 'w-full h-full';
        mountRef.current.appendChild(hostDiv);

        playerRef.current = new window.YT.Player(hostDiv, {
          width: '100%',
          height: '100%',
          videoId: activeVideoIdRef.current,
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            iv_load_policy: 3,
            cc_load_policy: 0,
            fs: 0,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (event: { target: YTPlayerInstance }) => {
              if (disposed) return;
              isReadyRef.current = true;
              setPlayerReady(true);

              const iframe = mountRef.current?.querySelector('iframe');
              if (iframe) {
                iframe.style.width = '100%';
                iframe.style.height = '100%';
                iframe.style.position = 'absolute';
                iframe.style.inset = '0';
                iframe.style.border = '0';
                iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
              }

              forcedMutedByPolicyRef.current = false;
              if (!userMutedRef.current) {
                event.target.unMute();
                event.target.setVolume(volumeRef.current);
              } else {
                event.target.mute();
              }

              syncPlaybackRate(playbackRateRef.current);
              syncPlaybackQuality(preferredQualityRef.current);
              reportProgress();

              // Immediately start playback when entering a video
              try {
                event.target.playVideo();
              } catch {
                // ignore
              }

              // Graceful fallback if strict browser autoplay policy blocks unmuted start
              clearAutoplayTimers();
              autoplayTimerRef.current = window.setTimeout(() => {
                if (disposed || !window.YT) return;
                try {
                  const st = event.target.getPlayerState?.();
                  if (st !== window.YT.PlayerState.PLAYING && st !== window.YT.PlayerState.BUFFERING) {
                    forcedMutedByPolicyRef.current = true;
                    event.target.mute();
                    setIsBrowserMuted(true);
                    event.target.playVideo();
                  }
                } catch {
                  // ignore
                }
              }, 850);

              autoplayBlockedTimerRef.current = window.setTimeout(() => {
                if (disposed || !window.YT) return;
                try {
                  const st = event.target.getPlayerState?.();
                  if (st !== window.YT.PlayerState.PLAYING && st !== window.YT.PlayerState.BUFFERING) {
                    setAutoplayBlocked(true);
                  }
                } catch {
                  setAutoplayBlocked(true);
                }
              }, 2400);
            },
            onPlaybackQualityChange: (event: { data: string; target: YTPlayerInstance }) => {
              if (disposed) return;
              try {
                const available = (event.target.getAvailableQualityLevels?.() || []).filter(
                  (q) => q && q !== 'auto' && q !== 'default'
                );
                onQualityStateChangeRef.current?.({
                  activeQuality: event.data || event.target.getPlaybackQuality?.() || 'hd1080',
                  availableQualities: available,
                });
              } catch {
                // ignore
              }
            },
            onStateChange: (event: { data: number; target: YTPlayerInstance }) => {
              if (disposed || !window.YT) return;
              const state = event.data;
              const YTState = window.YT.PlayerState;

              if (state === YTState.PLAYING) {
                clearAutoplayTimers();
                setHasStarted(true);
                setAutoplayBlocked(false);
                setIsPlaying(true);
                onPlayingChangeRef.current?.(true);
                audioUnlockedRef.current = true;

                if (!userMutedRef.current && !forcedMutedByPolicyRef.current && event.target.isMuted?.()) {
                  event.target.unMute();
                  event.target.setVolume(volumeRef.current);
                }
                setIsBrowserMuted(event.target.isMuted?.() ?? false);
                syncPlaybackRate(playbackRateRef.current);
                syncPlaybackQuality(preferredQualityRef.current);
                reportProgress();
              } else if (state === YTState.BUFFERING) {
                syncPlaybackQuality(preferredQualityRef.current);
              } else if (state === YTState.PAUSED) {
                setIsPlaying(false);
                onPlayingChangeRef.current?.(false);
                reportProgress();
              } else if (state === YTState.ENDED) {
                setIsPlaying(false);
                onPlayingChangeRef.current?.(false);
                reportProgress();
                onVideoEndedRef.current();
              } else if (state === YTState.CUED) {
                syncPlaybackRate(playbackRateRef.current);
                syncPlaybackQuality(preferredQualityRef.current);
                reportProgress();
                try {
                  event.target.playVideo();
                } catch {
                  // ignore
                }
              }
            },
          },
        });
      });

      return () => {
        disposed = true;
        clearAutoplayTimers();
        isReadyRef.current = false;
        try {
          playerRef.current?.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      };
    }, [syncPlaybackRate, syncPlaybackQuality, reportProgress]);

    // Tell the Android shell what is playing (floating window, lock-screen controls) and obey its buttons.
    // Nothing listens to these events in a normal browser.
    useEffect(() => {
      window.dispatchEvent(
        new CustomEvent('noneplay:player', { detail: { state: isPlaying ? 'playing' : 'paused', title } })
      );
    }, [isPlaying, title]);

    useEffect(() => {
      const onControl = (e: Event) => {
        const wanted = (e as CustomEvent<string>).detail;
        try {
          if (wanted === 'play') playerRef.current?.playVideo();
          else playerRef.current?.pauseVideo();
        } catch {
          // player not ready yet
        }
      };
      window.addEventListener('noneplay:control', onControl);
      return () => {
        window.removeEventListener('noneplay:control', onControl);
        window.dispatchEvent(new CustomEvent('noneplay:player', { detail: { state: 'none', title: '' } }));
      };
    }, []);

    useEffect(() => {
      if (activeVideoIdRef.current === videoId) return;
      activeVideoIdRef.current = videoId;

      const player = playerRef.current;
      if (!player || !isReadyRef.current) return;

      try {
        setAutoplayBlocked(false);
        if (!userMutedRef.current && !forcedMutedByPolicyRef.current) {
          player.unMute();
          player.setVolume(volumeRef.current);
        }
        const suggestedQuality =
          preferredQualityRef.current === 'max'
            ? 'highres'
            : preferredQualityRef.current === 'auto'
              ? 'default'
              : preferredQualityRef.current;
        player.loadVideoById({ videoId, startSeconds: 0, suggestedQuality });
        player.playVideo();
        setHasStarted(true);
        syncPlaybackRate(playbackRateRef.current);
        syncPlaybackQuality(preferredQualityRef.current);
      } catch {
        // ignore
      }
    }, [videoId, syncPlaybackRate, syncPlaybackQuality]);

    useEffect(() => {
      syncPlaybackRate(playbackRate);
    }, [playbackRate, syncPlaybackRate]);

    useEffect(() => {
      syncPlaybackQuality(preferredQuality);
    }, [preferredQuality, syncPlaybackQuality]);

    useEffect(() => {
      syncUnmuteAndVolume(userMuted, volume);
    }, [userMuted, volume, syncUnmuteAndVolume]);

    // Adaptive timeline sync matched to display refresh rate (60Hz -> 350ms, 90Hz -> 220ms, 120-144Hz -> 150ms)
    useEffect(() => {
      if (!playerReady) return;
      reportProgress();
      if (!isPlaying) return;
      const timer = window.setInterval(reportProgress, Math.max(120, progressPollMs));
      return () => window.clearInterval(timer);
    }, [playerReady, isPlaying, videoId, progressPollMs, reportProgress]);

    const handleStartUnmuted = useCallback(() => {
      const player = playerRef.current;
      audioUnlockedRef.current = true;
      forcedMutedByPolicyRef.current = false;
      setAutoplayBlocked(false);
      setHasStarted(true);

      if (!player || !isReadyRef.current) return;
      try {
        if (!userMutedRef.current) {
          player.unMute();
          player.setVolume(Math.max(1, volumeRef.current));
        }
        player.playVideo();
        syncPlaybackRate(playbackRateRef.current);
        setIsBrowserMuted(player.isMuted?.() ?? false);
      } catch {
        // ignore
      }
    }, [syncPlaybackRate]);

    const handleForceUnmute = useCallback(() => {
      audioUnlockedRef.current = true;
      forcedMutedByPolicyRef.current = false;
      onUserMutedChange(false);
      syncUnmuteAndVolume(false, Math.max(10, volumeRef.current));
    }, [onUserMutedChange, syncUnmuteAndVolume]);

    useImperativeHandle(
      ref,
      () => ({
        loadVideoFromGesture: (nextVideoId: string) => {
          audioUnlockedRef.current = true;
          activeVideoIdRef.current = nextVideoId;
          setHasStarted(true);
          const player = playerRef.current;
          if (!player || !isReadyRef.current) return;
          try {
            if (!userMutedRef.current) {
              player.unMute();
              player.setVolume(Math.max(1, volumeRef.current));
            }
            const suggestedQuality =
              preferredQualityRef.current === 'max'
                ? 'highres'
                : preferredQualityRef.current === 'auto'
                  ? 'default'
                  : preferredQualityRef.current;
            player.loadVideoById({ videoId: nextVideoId, startSeconds: 0, suggestedQuality });
            player.playVideo();
            syncPlaybackRate(playbackRateRef.current);
            syncPlaybackQuality(preferredQualityRef.current);
            setIsBrowserMuted(player.isMuted?.() ?? false);
          } catch {
            // ignore
          }
        },
        seekBy: (seconds: number) => {
          const player = playerRef.current;
          if (!player || !isReadyRef.current) return;
          try {
            const current = player.getCurrentTime?.() || 0;
            const duration = player.getDuration?.() || Number.MAX_SAFE_INTEGER;
            const next = Math.max(0, Math.min(duration, current + seconds));
            player.seekTo(next, true);
            onProgressChangeRef.current?.(next, Number.isFinite(duration) ? duration : 0);
          } catch {
            // ignore
          }
        },
        seekTo: (seconds: number) => {
          const player = playerRef.current;
          if (!player || !isReadyRef.current) return;
          try {
            const duration = player.getDuration?.() || Number.MAX_SAFE_INTEGER;
            const next = Math.max(0, Math.min(duration, seconds));
            player.seekTo(next, true);
            onProgressChangeRef.current?.(next, Number.isFinite(duration) ? duration : 0);
          } catch {
            // ignore
          }
        },
        togglePlayPause: () => {
          const player = playerRef.current;
          if (!player || !isReadyRef.current) return;
          audioUnlockedRef.current = true;
          try {
            if (isPlaying) {
              player.pauseVideo();
            } else {
              setHasStarted(true);
              if (!userMutedRef.current) {
                player.unMute();
                player.setVolume(Math.max(1, volumeRef.current));
              }
              player.playVideo();
            }
          } catch {
            // ignore
          }
        },
        applySpeed: (rate: number) => {
          syncPlaybackRate(rate);
        },
        applyQuality: (quality: VideoQualityPreference) => {
          preferredQualityRef.current = quality;
          syncPlaybackQuality(quality);
        },
        applyAudioState: (muted: boolean, vol: number) => {
          audioUnlockedRef.current = true;
          syncUnmuteAndVolume(muted, vol);
        },
        toggleFullscreen: () => {
          const stage = stageRef.current;
          if (!stage) return;
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          } else {
            stage.requestFullscreen?.().catch(() => {});
          }
        },
      }),
      [isPlaying, syncPlaybackRate, syncPlaybackQuality, syncUnmuteAndVolume]
    );

    const restingScale = isMini ? 1 : fitMode === 'fill' ? stageRatioScale : 1;
    const appliedScale = liveZoomScale !== null ? liveZoomScale : restingScale;

    return (
      <div
        ref={stageRef}
        data-np-stage=""
        className={`relative bg-black overflow-hidden select-none ${
          isFullscreen
            ? 'w-[100dvw] h-[100dvh]'
            : isLandscapeFullscreen
              ? 'w-full h-full flex items-center justify-center'
              : 'w-full aspect-video'
        }`}
      >
        {/* Scaled Inner Stage: iframe is pointer-events-none so YouTube hover/pause chrome NEVER clutters the video */}
        <div
          className="absolute inset-0 w-full h-full will-change-transform pointer-events-none"
          style={{
            transform: `scale(${appliedScale})`,
            transformOrigin: 'center center',
            transition:
              liveZoomScale !== null
                ? 'none'
                : 'transform 460ms cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
        >
          <div
            ref={mountRef}
            className="relative w-full h-full pointer-events-none [&_iframe]:pointer-events-none [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:w-full [&_iframe]:h-full [&_iframe]:border-0"
          />
        </div>

        {/* Clean Crisp Thumbnail Mask on Mini-Player only before initial start */}
        {isMini && !hasStarted && (
          <img
            src={thumbnail}
            alt={title}
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 z-10 w-full h-full object-cover"
          />
        )}

        {/* Transparent iframe shield ONLY active while a drag/pinch gesture is underway so iframe never steals pointermove */}
        {isGestureActive && (
          <div className="absolute inset-0 z-30 bg-transparent touch-none" aria-hidden="true" />
        )}

        {/* Subtle Auto-Starting Cover (only shows spinner while buffering initial frame, or Play button if browser strictly blocked autoplay) */}
        {!hasStarted && !isMini && (
          <button
            type="button"
            onClick={handleStartUnmuted}
            aria-label={`Phát có tiếng: ${title}`}
            className="group absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/35 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            <img
              src={thumbnail}
              alt={title}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
              style={{
                transform: `scale(${appliedScale})`,
                transition:
                  liveZoomScale !== null
                    ? 'none'
                    : 'transform 460ms cubic-bezier(0.34, 1.56, 0.64, 1)',
              }}
            />
            <div className="absolute inset-0 bg-black/45" />

            <div className="relative z-10 flex flex-col items-center gap-2.5">
              {autoplayBlocked ? (
                <>
                  <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] border border-white/50 text-white flex items-center justify-center shadow-xl shadow-blue-950/60 group-hover:brightness-110 group-active:scale-95 transition-all">
                    <Play className="w-6 h-6 fill-white translate-x-0.5" />
                  </div>
                  <span className="liquid-glass-hud px-3 py-1 rounded-full text-xs font-medium text-white">
                    Chạm để phát
                  </span>
                </>
              ) : (
                <div className="liquid-glass-hud w-11 h-11 rounded-full text-[#38D4FF] flex items-center justify-center">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
              )}
            </div>
          </button>
        )}

        {/* Compact Unmute Fallback ONLY if browser forced mute */}
        {hasStarted && !isMini && (isBrowserMuted || userMuted) && (
          <button
            type="button"
            onClick={handleForceUnmute}
            className="liquid-glass-hud absolute top-3 left-3 z-30 min-h-[38px] px-3.5 py-1.5 rounded-full text-white text-xs font-semibold flex items-center gap-2 transition-all active:scale-95"
          >
            <VolumeX className="w-4 h-4 text-[#38D4FF]" />
            <span>Bật tiếng ({volume}%)</span>
          </button>
        )}
      </div>
    );
  }
);

PersistentYouTubePlayer.displayName = 'PersistentYouTubePlayer';
