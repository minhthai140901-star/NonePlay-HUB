import React, {
  useEffect,
  useRef,
  useState,
  useImperativeHandle,
  forwardRef,
  useCallback,
} from 'react';
import { Volume2, VolumeX, Play, Minimize2 } from 'lucide-react';
import type { FitMode, PlayerMode } from '../types/video';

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
  loadVideoById: (options: string | { videoId: string; startSeconds?: number }) => void;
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
  getPlayerState: () => number;
  destroy: () => void;
}

export interface PersistentPlayerHandle {
  loadVideoFromGesture: (videoId: string) => void;
  seekBy: (seconds: number) => void;
  togglePlayPause: () => void;
  applySpeed: (rate: number) => void;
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
  volume: number;
  userMuted: boolean;
  isMini?: boolean;
  liveZoomScale?: number | null;
  isGestureActive?: boolean;
  onPlayingChange?: (playing: boolean) => void;
  onUserMutedChange: (muted: boolean) => void;
  onVideoEnded: () => void;
  onRateCapChange: (info: { effectiveRate: number; maxNativeRate: number }) => void;
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeAPI(): Promise<void> {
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
      volume,
      userMuted,
      isMini = false,
      liveZoomScale = null,
      isGestureActive = false,
      onPlayingChange,
      onUserMutedChange,
      onVideoEnded,
      onRateCapChange,
    },
    ref
  ) => {
    const stageRef = useRef<HTMLDivElement | null>(null);
    const mountRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<YTPlayerInstance | null>(null);
    const isReadyRef = useRef(false);
    const audioUnlockedRef = useRef(false);
    const activeVideoIdRef = useRef(videoId);

    const playbackRateRef = useRef(playbackRate);
    const volumeRef = useRef(volume);
    const userMutedRef = useRef(userMuted);
    const onVideoEndedRef = useRef(onVideoEnded);
    const onRateCapChangeRef = useRef(onRateCapChange);
    const onPlayingChangeRef = useRef(onPlayingChange);

    const [playerReady, setPlayerReady] = useState(false);
    const [hasStarted, setHasStarted] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isBrowserMuted, setIsBrowserMuted] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [stageRatioScale, setStageRatioScale] = useState(1.22);

    playbackRateRef.current = playbackRate;
    volumeRef.current = volume;
    userMutedRef.current = userMuted;
    onVideoEndedRef.current = onVideoEnded;
    onRateCapChangeRef.current = onRateCapChange;
    onPlayingChangeRef.current = onPlayingChange;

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
        setStageRatioScale(Math.max(1.2, Math.min(1.45, ratioDelta * 1.18)));
      };

      computeScale();
      const observer = new ResizeObserver(computeScale);
      observer.observe(el);
      return () => observer.disconnect();
    }, [playerMode, isFullscreen, isMini]);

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

      loadYouTubeIframeAPI().then(() => {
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
            autoplay: 0,
            controls: 1,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            iv_load_policy: 3,
            fs: 1,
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

              if (!userMutedRef.current) {
                event.target.unMute();
                event.target.setVolume(volumeRef.current);
              } else {
                event.target.mute();
              }

              syncPlaybackRate(playbackRateRef.current);
            },
            onStateChange: (event: { data: number; target: YTPlayerInstance }) => {
              if (disposed || !window.YT) return;
              const state = event.data;
              const YTState = window.YT.PlayerState;

              if (state === YTState.PLAYING) {
                setHasStarted(true);
                setIsPlaying(true);
                onPlayingChangeRef.current?.(true);
                audioUnlockedRef.current = true;

                if (!userMutedRef.current && event.target.isMuted?.()) {
                  event.target.unMute();
                  event.target.setVolume(volumeRef.current);
                }
                setIsBrowserMuted(event.target.isMuted?.() ?? false);
                syncPlaybackRate(playbackRateRef.current);
              } else if (state === YTState.PAUSED) {
                setIsPlaying(false);
                onPlayingChangeRef.current?.(false);
              } else if (state === YTState.ENDED) {
                setIsPlaying(false);
                onPlayingChangeRef.current?.(false);
                onVideoEndedRef.current();
              } else if (state === YTState.CUED) {
                syncPlaybackRate(playbackRateRef.current);
              }
            },
          },
        });
      });

      return () => {
        disposed = true;
        isReadyRef.current = false;
        try {
          playerRef.current?.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      };
    }, [syncPlaybackRate]);

    useEffect(() => {
      if (activeVideoIdRef.current === videoId) return;
      activeVideoIdRef.current = videoId;

      const player = playerRef.current;
      if (!player || !isReadyRef.current) return;

      try {
        if (audioUnlockedRef.current) {
          if (!userMutedRef.current) {
            player.unMute();
            player.setVolume(volumeRef.current);
          }
          player.loadVideoById({ videoId, startSeconds: 0 });
          setHasStarted(true);
        } else {
          player.cueVideoById(videoId);
        }
        syncPlaybackRate(playbackRateRef.current);
      } catch {
        // ignore
      }
    }, [videoId, syncPlaybackRate]);

    useEffect(() => {
      syncPlaybackRate(playbackRate);
    }, [playbackRate, syncPlaybackRate]);

    useEffect(() => {
      syncUnmuteAndVolume(userMuted, volume);
    }, [userMuted, volume, syncUnmuteAndVolume]);

    const handleStartUnmuted = useCallback(() => {
      const player = playerRef.current;
      audioUnlockedRef.current = true;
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
            player.loadVideoById({ videoId: nextVideoId, startSeconds: 0 });
            player.playVideo();
            syncPlaybackRate(playbackRateRef.current);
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
      [isPlaying, syncPlaybackRate, syncUnmuteAndVolume]
    );

    const restingScale = isMini ? 1 : fitMode === 'fill' ? stageRatioScale : 1;
    const appliedScale = liveZoomScale !== null ? liveZoomScale : restingScale;

    return (
      <div
        ref={stageRef}
        className={`relative bg-black overflow-hidden select-none w-full aspect-video ${
          isFullscreen ? 'w-screen h-screen' : ''
        }`}
      >
        {/* Scaled Inner Stage: 1:1 finger tracking while dragging/pinching, lively spring bounce on release */}
        <div
          className={`absolute inset-0 w-full h-full will-change-transform ${
            isMini ? 'pointer-events-none' : ''
          }`}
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
            className="relative w-full h-full [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:w-full [&_iframe]:h-full [&_iframe]:border-0"
          />
        </div>

        {/* Clean Crisp Thumbnail Mask on Mini-Player when paused/unstarted so huge YouTube icons never clutter the tiny preview */}
        {isMini && (!hasStarted || !isPlaying) && (
          <img
            src={thumbnail}
            alt={title}
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 z-10 w-full h-full object-cover scale-[1.18]"
          />
        )}

        {/* Transparent iframe shield ONLY active while a drag/pinch gesture is underway so iframe never steals pointermove */}
        {isGestureActive && (
          <div className="absolute inset-0 z-30 bg-transparent touch-none" aria-hidden="true" />
        )}

        {/* Initial Play-with-Audio Cover */}
        {!hasStarted && !isMini && (
          <button
            type="button"
            onClick={handleStartUnmuted}
            aria-label={`Phát có tiếng: ${title}`}
            className="group absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            <img
              src={thumbnail}
              alt={title}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover scale-[1.16]"
              style={{
                transform: `scale(${appliedScale * 1.12})`,
                transition:
                  liveZoomScale !== null
                    ? 'none'
                    : 'transform 460ms cubic-bezier(0.34, 1.56, 0.64, 1)',
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/25" />

            <div className="relative z-10 flex flex-col items-center gap-3">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] border border-white/50 text-white flex items-center justify-center shadow-xl shadow-blue-950/60 group-hover:brightness-110 group-active:scale-95 transition-all">
                <Play className="w-7 h-7 fill-white translate-x-0.5" />
              </div>
              <span className="liquid-glass-hud px-3.5 py-1.5 rounded-full text-xs font-medium text-white">
                {playerReady ? 'Chạm để phát có tiếng • Vuốt lên phóng to • Giữ 2x' : 'Đang chuẩn bị trình phát...'}
              </span>
            </div>
          </button>
        )}

        {/* Compact Unmute Button only if muted */}
        {hasStarted && !isMini && (isBrowserMuted || userMuted) && (
          <button
            type="button"
            onClick={handleForceUnmute}
            className="absolute top-3 left-3 z-20 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0B1120]/85 hover:bg-[#142038] backdrop-blur-md border border-blue-400/30 text-white text-xs font-semibold flex items-center gap-2 shadow-lg transition-all active:scale-95"
          >
            <VolumeX className="w-4 h-4 text-blue-400" />
            <span>Bật tiếng ({volume}%)</span>
          </button>
        )}

        {/* Fullscreen Exit Button */}
        {isFullscreen && (
          <button
            type="button"
            onClick={() => document.exitFullscreen().catch(() => {})}
            aria-label="Thoát toàn màn hình"
            className="absolute top-4 right-4 z-20 min-w-[44px] min-h-[44px] rounded-xl bg-black/65 backdrop-blur-md text-white border border-white/15 flex items-center justify-center hover:bg-black/80"
          >
            <Minimize2 className="w-5 h-5" />
          </button>
        )}

        {/* Active Speed Indicator */}
        {hasStarted && !isMini && playbackRate !== 1 && (
          <div className="pointer-events-none absolute top-3 right-3 z-10 px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur-sm text-[11px] font-mono font-semibold tabular-nums text-blue-200 border border-white/10">
            {playbackRate.toFixed(playbackRate % 1 === 0 ? 1 : 2)}x
          </div>
        )}

        {/* Fullscreen Volume Readout */}
        {hasStarted && !isMini && !userMuted && !isBrowserMuted && isFullscreen && (
          <div className="pointer-events-none absolute bottom-16 right-4 z-10 px-2.5 py-1 rounded-lg bg-black/60 text-xs text-slate-200 flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-blue-400" />
            <span className="font-mono tabular-nums">{volume}%</span>
          </div>
        )}
      </div>
    );
  }
);

PersistentYouTubePlayer.displayName = 'PersistentYouTubePlayer';
