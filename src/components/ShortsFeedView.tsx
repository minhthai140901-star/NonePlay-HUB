import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Share2,
  Bookmark,
  BookmarkCheck,
  Volume1,
  Volume2,
  VolumeX,
  Play,
  Pause,
  ChevronUp,
  ChevronDown,
  Maximize2,
  RefreshCw,
  Loader2,
  X,
  Send,
  Heart,
  FastForward,
  Check,
  Disc3,
} from 'lucide-react';
import type { VideoComment, VideoItem } from '../types/video';
import type { ChannelTarget } from './ChannelProfileView';
import { ChannelAvatar } from './ChannelAvatar';
import { GlassIconButton } from './BrandMark';
import { HorizontalDragStrip } from './VideoFeedView';

export type ShortsTopic = 'trending' | 'music' | 'gaming' | 'tech' | 'comedy' | 'travel';

export interface ShortsLaunchPayload {
  topic: ShortsTopic;
  shortId?: string;
  shorts?: VideoItem[];
  launchKey: number;
}

const SHORTS_TOPICS: { id: ShortsTopic; label: string }[] = [
  { id: 'trending', label: 'Thịnh hành' },
  { id: 'music', label: 'Âm nhạc' },
  { id: 'gaming', label: 'Gaming' },
  { id: 'tech', label: 'Công nghệ' },
  { id: 'comedy', label: 'Giải trí' },
  { id: 'travel', label: 'Khám phá' },
];

interface ShortsFeedViewProps {
  initialLaunch?: ShortsLaunchPayload | null;
  refreshSignal?: number;
  savedIds: string[];
  volume?: number;
  muted?: boolean;
  onVolumeChange?: (volume: number) => void;
  onMutedChange?: (muted: boolean) => void;
  isChannelSubscribed: (channelName: string) => boolean;
  onToggleSubscribe: (channel: ChannelTarget) => void;
  onToggleSave: (videoId: string) => void;
  onOpenChannel: (channel: ChannelTarget) => void;
  onOpenFullPlayer: (video: VideoItem) => void;
  onShareShort: (video: VideoItem) => void;
  onRecordHistory: (video: VideoItem) => void;
  onToast: (message: string) => void;
  suspended?: boolean;
}

export const ShortsFeedView: React.FC<ShortsFeedViewProps> = ({
  initialLaunch = null,
  refreshSignal = 0,
  savedIds,
  volume: externalVolume,
  muted: externalMuted,
  onVolumeChange,
  onMutedChange,
  isChannelSubscribed,
  onToggleSubscribe,
  onToggleSave,
  onOpenChannel,
  onOpenFullPlayer,
  onShareShort,
  onRecordHistory,
  onToast,
  suspended = false,
}) => {
  const [topic, setTopic] = useState<ShortsTopic>(() => initialLaunch?.topic ?? 'trending');
  const [shorts, setShorts] = useState<VideoItem[]>(() =>
    initialLaunch?.shorts && initialLaunch.shorts.length > 0 ? initialLaunch.shorts : []
  );
  const [loading, setLoading] = useState<boolean>(
    () => !(initialLaunch?.shorts && initialLaunch.shorts.length > 0)
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState<number>(() => {
    if (initialLaunch?.shorts && initialLaunch.shortId) {
      const idx = initialLaunch.shorts.findIndex((s) => s.id === initialLaunch.shortId);
      if (idx >= 0) return idx;
    }
    return 0;
  });
  const skipInitialTopicFetchRef = useRef<boolean>(
    Boolean(initialLaunch?.shorts && initialLaunch.shorts.length > 0)
  );
  const [localVolume, setLocalVolume] = useState(externalVolume ?? 85);
  const [localMuted, setLocalMuted] = useState(externalMuted ?? false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [iframeLoadedId, setIframeLoadedId] = useState<string | null>(null);
  const [shortTime, setShortTime] = useState(0);
  const [shortDuration, setShortDuration] = useState(0);
  const [isScrubbingShort, setIsScrubbingShort] = useState(false);
  const [scrubPreviewSec, setScrubPreviewSec] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [hold2x, setHold2x] = useState(false);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [dislikedIds, setDislikedIds] = useState<Record<string, boolean>>({});
  const [expandedCaptionId, setExpandedCaptionId] = useState<string | null>(null);

  const volume = externalVolume ?? localVolume;
  const muted = externalMuted ?? localMuted;

  const setVolume = useCallback(
    (nextVol: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(nextVol)));
      setLocalVolume(clamped);
      onVolumeChange?.(clamped);
    },
    [onVolumeChange]
  );

  const setMuted = useCallback(
    (nextMuted: boolean | ((prev: boolean) => boolean)) => {
      const resolved = typeof nextMuted === 'function' ? nextMuted(muted) : nextMuted;
      setLocalMuted(resolved);
      onMutedChange?.(resolved);
    },
    [muted, onMutedChange]
  );

  // Visual tap feedback (center play/pause pulse & double-tap heart burst)
  const [tapPulse, setTapPulse] = useState<'play' | 'pause' | null>(null);
  const [heartBurst, setHeartBurst] = useState<{ id: number; x: number; y: number } | null>(null);

  // Slide-up Comments Drawer state
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [shortComments, setShortComments] = useState<Record<string, VideoComment[]>>({});

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<number, HTMLElement>>(new Map());
  const stageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const veilRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const hudRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const heartTimerRef = useRef<number | null>(null);
  const volumeHandshakeTimerRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const snapAnimRafRef = useRef<number | null>(null);
  const lastTapAtRef = useRef(0);
  const didHoldRef = useRef(false);
  const recordedShortIdsRef = useRef<Set<string>>(new Set());
  const hydratedShortIdsRef = useRef<Set<string>>(new Set());
  const [loadingShortAvatars, setLoadingShortAvatars] = useState<Record<string, boolean>>({});
  const scrubTrackRef = useRef<HTMLDivElement | null>(null);
  const initialMuteRef = useRef(muted);
  const wheelLockUntilRef = useRef(0);
  const gestureRef = useRef({
    active: false,
    pointerId: -1,
    pointerType: '',
    startX: 0,
    startY: 0,
    startTime: 0,
    startScrollTop: 0,
    isSwiping: false,
  });

  const lastHandledRefreshSignalRef = useRef(refreshSignal);

  const fetchTopicShorts = useCallback(
    async (selectedTopic: ShortsTopic, signal?: AbortSignal, forceRefresh = false) => {
      setLoading(true);
      setLoadError(null);
      try {
        const refreshParam = forceRefresh ? '&refresh=1' : '';
        const resp = await fetch(
          `/api/youtube/shorts?topic=${encodeURIComponent(selectedTopic)}${refreshParam}`,
          {
            signal,
          }
        );
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
        const data = await resp.json();
        const list: VideoItem[] = Array.isArray(data?.shorts) ? data.shorts : [];
        if (list.length > 0) {
          setShorts(list);
          setActiveIndex(0);
          setPaused(false);
          scrollerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
          if (forceRefresh) {
            onToast('Đã làm mới video Shorts');
          }
          return;
        }
        setShorts([]);
        setLoadError('Chưa tải được danh sách Shorts thực tế từ YouTube. Vui lòng thử lại.');
      } catch {
        if (signal?.aborted) return;
        setShorts([]);
        setLoadError('Không thể kết nối máy chủ YouTube Shorts lúc này.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [onToast]
  );

  useEffect(() => {
    if (skipInitialTopicFetchRef.current && topic === (initialLaunch?.topic ?? 'trending')) {
      return;
    }
    skipInitialTopicFetchRef.current = false;
    const controller = new AbortController();
    void fetchTopicShorts(topic, controller.signal, false);
    return () => controller.abort();
  }, [topic, fetchTopicShorts, initialLaunch?.topic]);

  // Trigger fresh live reload whenever user double-taps the Shorts nav tab
  useEffect(() => {
    if (refreshSignal === 0 || refreshSignal === lastHandledRefreshSignalRef.current) return;
    lastHandledRefreshSignalRef.current = refreshSignal;
    skipInitialTopicFetchRef.current = false;
    const controller = new AbortController();
    void fetchTopicShorts(topic, controller.signal, true);
    return () => controller.abort();
  }, [refreshSignal, topic, fetchTopicShorts]);

  // StrictMode-safe alignment directly onto the Short card tapped from the Home screen
  useEffect(() => {
    if (!initialLaunch?.shortId || shorts.length === 0) return;
    const targetIdx = shorts.findIndex((s) => s.id === initialLaunch.shortId);
    if (targetIdx <= 0) return;

    const raf = window.requestAnimationFrame(() => {
      const container = scrollerRef.current;
      if (!container) return;
      const cardEl = cardRefs.current.get(targetIdx);
      const top = cardEl ? cardEl.offsetTop : targetIdx * container.clientHeight;
      container.scrollTo({ top, behavior: 'auto' });
      setActiveIndex(targetIdx);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [initialLaunch?.launchKey, initialLaunch?.shortId, shorts.length]);

  const activeShort = shorts[activeIndex] ?? null;

  // Progressively hydrate real YouTube channel logos, names & handles for the active and upcoming Shorts
  useEffect(() => {
    if (shorts.length === 0) return;
    const start = Math.max(0, activeIndex - 1);
    const end = Math.min(shorts.length, activeIndex + 5);
    const candidates = shorts
      .slice(start, end)
      .filter(
        (s) =>
          (!s.channelAvatar || s.channelName === 'YouTube Shorts') &&
          !hydratedShortIdsRef.current.has(s.id)
      );

    if (candidates.length === 0) return;
    candidates.forEach((c) => hydratedShortIdsRef.current.add(c.id));

    let cancelled = false;
    void Promise.all(
      candidates.map(async (item) => {
        if (!cancelled) {
          setLoadingShortAvatars((prev) => ({ ...prev, [item.id]: true }));
        }
        try {
          const resp = await fetch(`/api/youtube/resolve?input=${encodeURIComponent(item.id)}`);
          let resolvedAvatar: string | null = item.channelAvatar;
          let resolvedName = item.channelName;
          let resolvedHandle = item.channelHandle;
          let resolvedChannelId = item.channelId;

          if (resp.ok) {
            const data = await resp.json();
            const resolved = data?.video || data;
            if (resolved?.channelAvatar) resolvedAvatar = resolved.channelAvatar;
            if (resolved?.channelName && resolved.channelName !== 'YouTube') {
              resolvedName = resolved.channelName;
            }
            if (resolved?.channelHandle) resolvedHandle = resolved.channelHandle;
            if (resolved?.channelId) resolvedChannelId = resolved.channelId;
          }

          if (!resolvedAvatar && (resolvedHandle || resolvedChannelId)) {
            const params = new URLSearchParams();
            if (resolvedHandle) params.set('handle', resolvedHandle);
            if (resolvedChannelId) params.set('channelId', resolvedChannelId);
            const chResp = await fetch(`/api/youtube/channel-avatar?${params.toString()}`);
            if (chResp.ok) {
              const chData = await chResp.json();
              if (chData?.avatarUrl) resolvedAvatar = chData.avatarUrl;
            }
          }

          if (!cancelled && (resolvedAvatar || resolvedName !== item.channelName || resolvedHandle)) {
            setShorts((prev) =>
              prev.map((s) =>
                s.id === item.id
                  ? {
                      ...s,
                      channelAvatar: resolvedAvatar || s.channelAvatar,
                      channelName: resolvedName || s.channelName,
                      channelHandle: resolvedHandle || s.channelHandle,
                      channelId: resolvedChannelId || s.channelId,
                    }
                  : s
              )
            );
          }
        } catch {
          // allow retry on next focus if transient network failure
          hydratedShortIdsRef.current.delete(item.id);
        } finally {
          if (!cancelled) {
            setLoadingShortAvatars((prev) => ({ ...prev, [item.id]: false }));
          }
        }
      })
    );

    return () => {
      cancelled = true;
    };
  }, [activeIndex, shorts]);

  // Record watched Short into user's Watch History once active for 1.5s
  useEffect(() => {
    if (!activeShort || suspended || paused) return;
    if (recordedShortIdsRef.current.has(activeShort.id)) return;
    const timer = window.setTimeout(() => {
      recordedShortIdsRef.current.add(activeShort.id);
      onRecordHistory(activeShort);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [activeShort, suspended, paused, onRecordHistory]);

  // Send commands cleanly to the active YouTube Shorts IFrame
  const postYtCommand = useCallback((func: string, args: unknown[] = []) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
    } catch {
      // ignore cross-origin race
    }
  }, []);

  // Apply exact volume & mute state cleanly to YouTube Shorts IFrame
  const applyAudioToIframe = useCallback(
    (vol: number, isMuted: boolean) => {
      const clamped = Math.max(0, Math.min(100, Math.round(vol)));
      postYtCommand('setVolume', [clamped]);
      if (isMuted || clamped === 0) {
        postYtCommand('mute');
      } else {
        postYtCommand('unMute');
      }
    },
    [postYtCommand]
  );

  // Sync volume & mute state whenever either changes
  useEffect(() => {
    applyAudioToIframe(volume, muted);
  }, [volume, muted, applyAudioToIframe]);

  const handleIframeLoad = useCallback(
    (videoId: string) => {
      setIframeLoadedId(videoId);
      const win = iframeRef.current?.contentWindow;
      if (win) {
        try {
          win.postMessage(JSON.stringify({ event: 'listening' }), '*');
        } catch {
          // ignore
        }
      }
      applyAudioToIframe(volume, muted);
      if (volumeHandshakeTimerRef.current) {
        window.clearTimeout(volumeHandshakeTimerRef.current);
      }
      volumeHandshakeTimerRef.current = window.setTimeout(() => {
        applyAudioToIframe(volume, muted);
      }, 360);
    },
    [applyAudioToIframe, volume, muted]
  );

  // Keep initialMuteRef updated ONLY when switching to a different Short (never reload current iframe on mute toggle)
  useEffect(() => {
    initialMuteRef.current = muted || volume === 0;
    setShortTime(0);
    setShortDuration(0);
    setIsScrubbingShort(false);
    setScrubPreviewSec(null);
  }, [activeShort?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Listen to YouTube IFrame postMessage infoDelivery for real-time progress bar & seamless looping (no playlist overlay!)
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (
        event.origin !== 'https://www.youtube-nocookie.com' &&
        event.origin !== 'https://www.youtube.com'
      ) {
        return;
      }
      if (!iframeRef.current?.contentWindow || event.source !== iframeRef.current.contentWindow) {
        return;
      }
      let payload: any;
      try {
        payload = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      if (!payload || typeof payload !== 'object') return;
      const info = payload.info;
      if (!info || typeof info !== 'object') return;

      if (typeof info.duration === 'number' && Number.isFinite(info.duration) && info.duration > 0) {
        setShortDuration(info.duration);
      }
      if (
        typeof info.currentTime === 'number' &&
        Number.isFinite(info.currentTime) &&
        !isScrubbingShort
      ) {
        setShortTime(Math.max(0, info.currentTime));
      }
      // Seamless loop without YouTube's playlist/prev-next center overlay
      if (info.playerState === 0 && !paused && !suspended) {
        setShortTime(0);
        postYtCommand('seekTo', [0, true]);
        postYtCommand('playVideo');
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [isScrubbingShort, paused, suspended, postYtCommand]);

  // Smooth local progress interpolation between YouTube infoDelivery ticks
  useEffect(() => {
    if (!activeShort || suspended || paused || isScrubbingShort || shortDuration <= 0) return;
    const stepMs = 200;
    const rate = hold2x ? 2 : 1;
    const id = window.setInterval(() => {
      setShortTime((prev) => {
        const next = prev + (stepMs / 1000) * rate;
        return next >= shortDuration ? shortDuration : next;
      });
    }, stepMs);
    return () => window.clearInterval(id);
  }, [activeShort, suspended, paused, isScrubbingShort, shortDuration, hold2x]);

  // Sync play/pause state whenever paused or suspended changes
  useEffect(() => {
    if (suspended || paused) {
      postYtCommand('pauseVideo');
    } else {
      postYtCommand('playVideo');
    }
  }, [suspended, paused, postYtCommand]);

  // Sync 2x speed hold
  useEffect(() => {
    postYtCommand('setPlaybackRate', [hold2x ? 2 : 1]);
  }, [hold2x, postYtCommand]);

  const formatShortClock = (sec: number) => {
    const safe = Math.max(0, Math.floor(sec));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const computeScrubSeconds = (clientX: number, trackEl: HTMLDivElement): number => {
    const rect = trackEl.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const effectiveDur = shortDuration > 0 ? shortDuration : 60;
    return ratio * effectiveDur;
  };

  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const track = e.currentTarget;
    scrubTrackRef.current = track;
    try {
      track.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const targetSec = computeScrubSeconds(e.clientX, track);
    setIsScrubbingShort(true);
    setScrubPreviewSec(targetSec);
    setShortTime(targetSec);
    postYtCommand('seekTo', [targetSec, false]);
  };

  const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingShort) return;
    e.stopPropagation();
    const track = scrubTrackRef.current || e.currentTarget;
    const targetSec = computeScrubSeconds(e.clientX, track);
    setScrubPreviewSec(targetSec);
    setShortTime(targetSec);
    postYtCommand('seekTo', [targetSec, false]);
  };

  const handleScrubPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingShort) return;
    e.stopPropagation();
    const track = scrubTrackRef.current || e.currentTarget;
    try {
      if (track.hasPointerCapture(e.pointerId)) {
        track.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    const targetSec = computeScrubSeconds(e.clientX, track);
    setShortTime(targetSec);
    setIsScrubbingShort(false);
    setScrubPreviewSec(null);
    postYtCommand('seekTo', [targetSec, true]);
    if (!paused && !suspended) {
      postYtCommand('playVideo');
    }
  };

  // 60–144Hz scroll-linked depth transitions: outgoing video softly fades & scales back while incoming Short glides smoothly into clarity
  const syncCardTransitions = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const viewportH = scroller.clientHeight || 1;
    const scrollTop = scroller.scrollTop;

    stageRefs.current.forEach((stageEl, idx) => {
      const progress = (scrollTop - idx * viewportH) / viewportH;
      const clamped = Math.max(-1, Math.min(1, progress));
      const absP = Math.abs(clamped);

      const scale = 1 - absP * 0.065;
      const translateY = clamped * 14;
      const cardOpacity = 1 - Math.pow(absP, 1.25) * 0.65;

      stageEl.style.transform = `translate3d(0, ${translateY.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
      stageEl.style.opacity = cardOpacity.toFixed(3);

      const veilEl = veilRefs.current.get(idx);
      if (veilEl) {
        veilEl.style.opacity = (absP * 0.55).toFixed(3);
      }

      const hudEl = hudRefs.current.get(idx);
      if (hudEl) {
        hudEl.style.opacity = Math.max(0, 1 - absP * 2.15).toFixed(3);
      }
    });
  }, []);

  const handleScrollerScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      syncCardTransitions();
    });
  }, [syncCardTransitions]);

  useEffect(() => {
    syncCardTransitions();
  }, [shorts, activeIndex, syncCardTransitions]);

  const cancelSnapAnimation = useCallback(() => {
    if (snapAnimRafRef.current !== null) {
      window.cancelAnimationFrame(snapAnimRafRef.current);
      snapAnimRafRef.current = null;
      if (scrollerRef.current) {
        scrollerRef.current.style.scrollSnapType = '';
      }
    }
  }, []);

  // Release 2x hold cleanly & clean up timers/RAFs on unmount
  useEffect(() => {
    const release = () => {
      if (holdTimerRef.current) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      setHold2x(false);
    };
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', release);
    return () => {
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', release);
      release();
      cancelSnapAnimation();
      if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      if (heartTimerRef.current) window.clearTimeout(heartTimerRef.current);
      if (volumeHandshakeTimerRef.current) window.clearTimeout(volumeHandshakeTimerRef.current);
      if (scrollRafRef.current !== null) window.cancelAnimationFrame(scrollRafRef.current);
    };
  }, [cancelSnapAnimation]);

  // Observe which vertical Short card is snapped into center view
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root || shorts.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0.55;
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio >= bestRatio) {
            const idxAttr = Number((entry.target as HTMLElement).dataset.shortIndex);
            if (Number.isFinite(idxAttr)) {
              bestRatio = entry.intersectionRatio;
              bestIdx = idxAttr;
            }
          }
        });
        if (bestIdx >= 0) {
          setActiveIndex((prev) => {
            if (prev !== bestIdx) {
              setPaused(false);
              setHold2x(false);
              setExpandedCaptionId(null);
              setVolumeOpen(false);
              setIframeLoadedId(null);
            }
            return bestIdx;
          });
        }
      },
      { root, threshold: [0.55, 0.75, 0.9] }
    );

    cardRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [shorts]);

  // Silky cubic-out spring vertical transition (mirrors YouTube Mobile's smooth swipe settle)
  const scrollToShort = useCallback(
    (targetIdx: number) => {
      const scroller = scrollerRef.current;
      if (!scroller) return;
      const clamped = Math.max(0, Math.min(shorts.length - 1, targetIdx));
      const targetTop = clamped * scroller.clientHeight;
      const startTop = scroller.scrollTop;
      const delta = targetTop - startTop;

      cancelSnapAnimation();
      if (Math.abs(delta) < 2) {
        scroller.scrollTop = targetTop;
        syncCardTransitions();
        return;
      }

      const durationMs = 340;
      const startTime = performance.now();
      scroller.style.scrollSnapType = 'none';

      const step = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);
        // Smooth cubic ease-out deceleration
        const eased = 1 - Math.pow(1 - t, 3);
        scroller.scrollTop = startTop + delta * eased;
        syncCardTransitions();

        if (t < 1) {
          snapAnimRafRef.current = window.requestAnimationFrame(step);
        } else {
          snapAnimRafRef.current = null;
          scroller.scrollTop = targetTop;
          scroller.style.scrollSnapType = '';
          syncCardTransitions();
        }
      };

      snapAnimRafRef.current = window.requestAnimationFrame(step);
    },
    [shorts.length, cancelSnapAnimation, syncCardTransitions]
  );

  // Desktop keyboard controls: ArrowUp / ArrowDown / Space / M / +/- volume
  useEffect(() => {
    if (suspended || commentsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowDown' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        scrollToShort(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        scrollToShort(activeIndex - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setMuted((m) => !m);
      } else if (e.key === '+' || e.key === '=' || e.key === ']') {
        e.preventDefault();
        setMuted(false);
        setVolume(Math.min(100, volume + 10));
      } else if (e.key === '-' || e.key === '[') {
        e.preventDefault();
        const nextV = Math.max(0, volume - 10);
        setVolume(nextV);
        if (nextV === 0) setMuted(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [suspended, commentsOpen, activeIndex, scrollToShort, volume, setVolume, setMuted]);

  const triggerPlayPausePulse = (nextPaused: boolean) => {
    setTapPulse(nextPaused ? 'pause' : 'play');
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => setTapPulse(null), 550);
  };

  const handleLikeShort = useCallback((videoId: string, forceLike = false) => {
    setLikedIds((prev) => {
      const nextVal = forceLike ? true : !prev[videoId];
      if (nextVal) {
        setDislikedIds((d) => ({ ...d, [videoId]: false }));
      }
      return { ...prev, [videoId]: nextVal };
    });
  }, []);

  const handleDislikeShort = useCallback((videoId: string) => {
    setDislikedIds((prev) => {
      const nextVal = !prev[videoId];
      if (nextVal) {
        setLikedIds((l) => ({ ...l, [videoId]: false }));
      }
      return { ...prev, [videoId]: nextVal };
    });
  }, []);

  // Unified Touch + Mouse Gesture Handler on the active Short stage:
  // - Vertical swipe/drag (touch OR mouse drag) -> switches smoothly to next/prev Short (cancels 2x hold!)
  // - Stationary long-press (>340ms with <10px movement) -> 2x Fast Forward while held
  // - Single stationary tap -> Pause/Play | Double tap -> Heart Like
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cancelSnapAnimation();
    if (volumeOpen) setVolumeOpen(false);
    didHoldRef.current = false;
    gestureRef.current = {
      active: true,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      startTime: Date.now(),
      startScrollTop: scrollerRef.current?.scrollTop ?? 0,
      isSwiping: false,
    };

    if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      if (gestureRef.current.active && !gestureRef.current.isSwiping) {
        didHoldRef.current = true;
        setHold2x(true);
      }
    }, 340);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || g.pointerId !== e.pointerId) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    const dist = Math.hypot(dx, dy);

    // If the user starts moving their finger/mouse before 2x activates, switch immediately to swipe mode
    if (!g.isSwiping && !didHoldRef.current && dist > 10) {
      g.isSwiping = true;
      if (holdTimerRef.current) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      if (g.pointerType === 'mouse') {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore unsupported capture
        }
        if (scrollerRef.current) {
          scrollerRef.current.style.scrollSnapType = 'none';
        }
      }
    }

    // Live 1:1 vertical drag feedback on mouse / desktop preview + live depth fade
    if (g.isSwiping && g.pointerType === 'mouse' && scrollerRef.current) {
      scrollerRef.current.scrollTop = g.startScrollTop - dy;
      syncCardTransitions();
    }
  };

  const finishSwipeGesture = (
    e: React.PointerEvent<HTMLDivElement>,
    cancelled: boolean
  ) => {
    const g = gestureRef.current;
    const wasSwiping = g.isSwiping;
    const dy = e.clientY - g.startY;
    const elapsed = Math.max(1, Date.now() - g.startTime);
    const velocity = Math.abs(dy) / elapsed;
    const pointerType = g.pointerType;

    g.active = false;
    g.isSwiping = false;

    if (pointerType === 'mouse') {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      if (scrollerRef.current) {
        scrollerRef.current.style.scrollSnapType = '';
      }
      if (wasSwiping) {
        if (!cancelled && (dy <= -46 || (dy <= -22 && velocity > 0.35))) {
          scrollToShort(activeIndex + 1);
        } else if (!cancelled && (dy >= 46 || (dy >= 22 && velocity > 0.35))) {
          scrollToShort(activeIndex - 1);
        } else {
          scrollToShort(activeIndex);
        }
      }
    }
    return wasSwiping;
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>, videoId: string) => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    const g = gestureRef.current;
    if (!g.active || g.pointerId !== e.pointerId) return;

    if (didHoldRef.current) {
      didHoldRef.current = false;
      setHold2x(false);
      g.active = false;
      g.isSwiping = false;
      return;
    }

    const wasSwiping = finishSwipeGesture(e, false);
    if (wasSwiping) {
      return;
    }

    const now = Date.now();
    if (now - lastTapAtRef.current < 270) {
      // Double tap -> Like + Heart burst!
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapAtRef.current = 0;
      const rect = e.currentTarget.getBoundingClientRect();
      setHeartBurst({
        id: now,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
      handleLikeShort(videoId, true);
      if (heartTimerRef.current) window.clearTimeout(heartTimerRef.current);
      heartTimerRef.current = window.setTimeout(() => setHeartBurst(null), 650);
    } else {
      lastTapAtRef.current = now;
      if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = window.setTimeout(() => {
        setPaused((prev) => {
          const next = !prev;
          triggerPlayPausePulse(next);
          return next;
        });
      }, 260);
    }
  };

  const handleStagePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (didHoldRef.current) {
      didHoldRef.current = false;
      setHold2x(false);
    }
    if (gestureRef.current.active && gestureRef.current.pointerId === e.pointerId) {
      finishSwipeGesture(e, true);
    }
  };

  const handleStageWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (commentsOpen || Math.abs(e.deltaY) < 28) return;
      const now = Date.now();
      if (now < wheelLockUntilRef.current) return;
      wheelLockUntilRef.current = now + 420;
      if (e.deltaY > 0) {
        scrollToShort(activeIndex + 1);
      } else {
        scrollToShort(activeIndex - 1);
      }
    },
    [commentsOpen, activeIndex, scrollToShort]
  );

  const activeComments = useMemo(() => {
    if (!activeShort) return [];
    const userAdded = shortComments[activeShort.id] ?? [];
    const seed = activeShort.comments ?? [];
    return [...userAdded, ...seed];
  }, [activeShort, shortComments]);

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShort) return;
    const text = commentDraft.trim();
    if (!text) return;
    const newComment: VideoComment = {
      id: `sc-${Date.now()}`,
      author: 'Bạn',
      timeAgo: 'Vừa xong',
      text: text.slice(0, 300),
      likes: '1',
    };
    setShortComments((prev) => ({
      ...prev,
      [activeShort.id]: [newComment, ...(prev[activeShort.id] ?? [])],
    }));
    setCommentDraft('');
    onToast('Đã gửi bình luận cho Short');
  };

  // Stable Shorts embed URL: omits `playlist` & `loop` so YouTube NEVER renders the giant center [⏮][⏸][⏭] playlist controls!
  // Looping is handled cleanly via postMessage playerState === 0; audio changes live via postMessage without reloading the iframe.
  const buildShortsEmbedUrl = (videoId: string) => {
    const params = new URLSearchParams({
      autoplay: '1',
      mute: initialMuteRef.current ? '1' : '0',
      controls: '0',
      playsinline: '1',
      rel: '0',
      fs: '0',
      disablekb: '1',
      modestbranding: '1',
      enablejsapi: '1',
      iv_load_policy: '3',
    });
    if (typeof window !== 'undefined' && window.location?.origin) {
      params.set('origin', window.location.origin);
    }
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
  };

  return (
    <div className="relative flex flex-col w-full h-[calc(100dvh-50px)] sm:h-[calc(100dvh-54px)] overflow-hidden select-none">
      {/* Pinned Liquid Glass Topic & Quick-Control Strip — 100% synchronized with Home Discover bar */}
      <div className="shrink-0 z-20 liquid-glass-bar border-b border-white/50 dark:border-white/10 py-2">
        <div className="w-full max-w-[1600px] mx-auto">
          <HorizontalDragStrip className="flex items-center gap-2 py-0.5 px-3 sm:px-4 md:px-6">
            <button
              type="button"
              onClick={() => setVolumeOpen((v) => !v)}
              aria-label="Điều chỉnh âm lượng Shorts"
              title="Âm lượng Shorts"
              className={`min-h-[36px] px-2.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all active:scale-95 ${
                volumeOpen || muted || volume === 0
                  ? 'liquid-glass-pill text-[#0B4FD6] dark:text-white font-bold'
                  : 'liquid-glass-orb text-[#0B162C] dark:text-white/90 hover:brightness-110'
              }`}
            >
              {muted || volume === 0 ? (
                <VolumeX className="w-4 h-4 shrink-0" />
              ) : volume < 50 ? (
                <Volume1 className="w-4 h-4 shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 shrink-0" />
              )}
              <span className="tabular-nums text-[11.5px]">
                {muted || volume === 0 ? 'Tắt' : `${volume}%`}
              </span>
            </button>

            {activeShort && (
              <GlassIconButton
                size="sm"
                onClick={() => onOpenFullPlayer(activeShort)}
                aria-label="Mở bằng trình phát đầy đủ NonePlay"
                title="Mở trình phát đầy đủ (EQ, 4K, tốc độ)"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </GlassIconButton>
            )}

            <GlassIconButton
              size="sm"
              onClick={() => void fetchTopicShorts(topic, undefined, true)}
              aria-label="Làm mới Shorts"
              title="Làm mới Shorts"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </GlassIconButton>

            {SHORTS_TOPICS.map((t) => {
              const selected = topic === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTopic(t.id)}
                  className={`min-h-[36px] px-3.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all active:scale-95 ${
                    selected
                      ? 'liquid-glass-pill text-[#0B4FD6] dark:text-white font-bold'
                      : 'liquid-glass-orb text-[#33486B] dark:text-white/80 hover:brightness-110'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </HorizontalDragStrip>
        </div>
      </div>

      {/* Floating Liquid Glass Volume Popover for Shorts (Zero layout shift) */}
      {volumeOpen && (
        <div className="absolute top-[58px] left-1/2 -translate-x-1/2 z-30 w-[min(340px,calc(100%-24px))] liquid-glass-panel rounded-full px-3.5 py-2 flex items-center gap-2.5 animate-spring-pop shadow-[0_14px_34px_rgba(4,12,32,0.5)]">
          <button
            type="button"
            onClick={() => {
              if (muted || volume === 0) {
                setMuted(false);
                if (volume === 0) setVolume(75);
              } else {
                setMuted(true);
              }
            }}
            aria-label={muted || volume === 0 ? 'Bật âm thanh' : 'Tắt tiếng'}
            className="liquid-glass-orb w-8 h-8 rounded-full flex items-center justify-center text-[#0B162C] dark:text-white shrink-0 active:scale-90 transition-transform"
          >
            {muted || volume === 0 ? (
              <VolumeX className="w-4 h-4 text-[#FF6B7E]" />
            ) : volume < 50 ? (
              <Volume1 className="w-4 h-4 text-[#38D4FF]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#38D4FF]" />
            )}
          </button>

          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={muted ? 0 : volume}
            onChange={(e) => {
              const nextVal = Number(e.target.value);
              setVolume(nextVal);
              if (nextVal === 0) {
                setMuted(true);
              } else if (muted) {
                setMuted(false);
              }
            }}
            aria-label="Thanh trượt âm lượng Shorts"
            style={{
              background: `linear-gradient(to right, #38D4FF 0%, #1665F8 ${muted ? 0 : volume}%, rgba(148,163,184,0.28) ${muted ? 0 : volume}%, rgba(148,163,184,0.28) 100%)`,
            }}
            className="speed-slider flex-1 h-2 rounded-full"
          />

          <span className="font-mono text-xs font-bold tabular-nums text-[#0B4FD6] dark:text-[#7FD9FF] w-9 text-right shrink-0">
            {muted ? '0%' : `${volume}%`}
          </span>

          <button
            type="button"
            onClick={() => setVolumeOpen(false)}
            aria-label="Đóng thanh âm lượng"
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#465A7D] dark:text-white/75 hover:bg-white/25 dark:hover:bg-white/10 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Vertical Snap-Scroll Stage (Cleanly framed above mobile floating capsule dock) */}
      <div className="flex-1 min-h-0 relative overflow-hidden pb-[78px] lg:pb-3">
        {loading && shorts.length === 0 ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-3 px-6 text-center">
            <div className="liquid-glass-orb w-14 h-14 rounded-full flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#38D4FF]" />
            </div>
            <p className="font-display text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF]">
              Đang tải video Shorts...
            </p>
          </div>
        ) : shorts.length === 0 ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-3.5 px-6 text-center">
            <div className="liquid-glass-card rounded-[24px] p-6 max-w-sm w-full space-y-3">
              <p className="font-display text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                {loadError || 'Không có video Shorts nào lúc này'}
              </p>
              <button
                type="button"
                onClick={() => void fetchTopicShorts(topic)}
                className="inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold bg-gradient-to-r from-[#339BFF] to-[#1665F8] text-white shadow-[0_6px_18px_rgba(22,101,248,0.4)] active:scale-95 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Thử tải lại Shorts
              </button>
            </div>
          </div>
        ) : (
          <div
            ref={scrollerRef}
            onScroll={handleScrollerScroll}
            onWheel={handleStageWheel}
            className="w-full h-full overflow-y-auto snap-y snap-mandatory no-scrollbar overscroll-y-contain"
          >
            {shorts.map((short, idx) => {
              const isActive = idx === activeIndex;
              const isSaved = savedIds.includes(short.id);
              const isLiked = Boolean(likedIds[short.id]);
              const isDisliked = Boolean(dislikedIds[short.id]);
              const subscribed = isChannelSubscribed(short.channelName);
              const isExpanded = expandedCaptionId === short.id;

              return (
                <section
                  key={`short-${short.id}-${idx}`}
                  ref={(el) => {
                    if (el) cardRefs.current.set(idx, el);
                    else cardRefs.current.delete(idx);
                  }}
                  data-short-index={idx}
                  aria-label={short.title}
                  className="relative w-full h-full snap-start snap-always flex items-center justify-center px-2.5 pt-2 pb-1.5 md:px-4 md:py-2"
                >
                  {/* Curved 9:16 Liquid Glass Video Card — GPU scroll-linked fade & subtle scale-back */}
                  <div
                    ref={(el) => {
                      if (el) stageRefs.current.set(idx, el);
                      else stageRefs.current.delete(idx);
                    }}
                    className="liquid-glass-card will-change-transform relative w-full h-full md:w-auto md:max-w-full md:aspect-[9/16] bg-[#070B14] rounded-[24px] overflow-hidden shadow-[0_18px_50px_rgba(4,10,26,0.52)]"
                  >
                    {/* High-res Background Poster (instant visual while iframe loads or during swipe cross-dissolve) */}
                    <img
                      src={short.thumbnail}
                      alt={short.title}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover scale-105 opacity-80"
                    />

                    {/* Live YouTube Vertical IFrame — fades in seamlessly over poster once loaded */}
                    {isActive && !suspended && (
                      <iframe
                        ref={iframeRef}
                        key={`yt-short-frame-${short.id}`}
                        src={buildShortsEmbedUrl(short.id)}
                        title={short.title}
                        onLoad={() => handleIframeLoad(short.id)}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                        className={`absolute left-0 right-0 -top-[72px] w-full h-[calc(100%+162px)] border-0 pointer-events-none transition-opacity duration-300 ${
                          iframeLoadedId === short.id ? 'opacity-100' : 'opacity-0'
                        }`}
                      />
                    )}

                    {/* Scroll-Linked Outgoing Dimming Veil (old video smoothly darkens as you swipe away) */}
                    <div
                      ref={(el) => {
                        if (el) veilRefs.current.set(idx, el);
                        else veilRefs.current.delete(idx);
                      }}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-[12] bg-[#04070F] opacity-0 will-change-[opacity]"
                    />

                    {/* Interactive Touch & Mouse-Drag Overlay: Vertical Swipe -> Switch Short | Stationary Hold -> 2x Speed | Tap -> Play/Pause | Double Tap -> Like */}
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label={paused ? 'Tiếp tục phát Short' : 'Tạm dừng Short'}
                      onPointerDown={handleStagePointerDown}
                      onPointerMove={handleStagePointerMove}
                      onPointerUp={(e) => handleStagePointerUp(e, short.id)}
                      onPointerCancel={handleStagePointerCancel}
                      onContextMenu={(e) => e.preventDefault()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          setPaused((p) => !p);
                        }
                      }}
                      className="absolute inset-0 z-10 cursor-grab active:cursor-grabbing touch-pan-y android-gesture-surface"
                    />

                    {/* Top & Bottom Scrim Gradients for WCAG AA legibility */}
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/55 via-black/15 to-transparent z-10" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-black/92 via-black/50 to-transparent z-10" />

                    {/* Hold 2x Speed Indicator */}
                    {isActive && hold2x && (
                      <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-20 liquid-glass-hud px-3.5 py-1.5 rounded-full text-white text-xs font-bold flex items-center gap-1.5 animate-spring-pop">
                        <FastForward className="w-3.5 h-3.5 text-[#38D4FF]" />
                        <span>Đang tua nhanh 2x</span>
                      </div>
                    )}

                    {/* Center Tap Play/Pause Feedback Pulse */}
                    {isActive && (tapPulse || paused) && (
                      <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                        <div className="liquid-glass-hud w-16 h-16 rounded-full text-white flex items-center justify-center shadow-2xl animate-spring-pop">
                          {paused ? (
                            <Play className="w-7 h-7 fill-white translate-x-0.5" />
                          ) : (
                            <Pause className="w-7 h-7 fill-white" />
                          )}
                        </div>
                      </div>
                    )}

                    {/* Double-Tap Heart Burst Animation */}
                    {isActive && heartBurst && (
                      <div
                        key={heartBurst.id}
                        style={{ left: heartBurst.x, top: heartBurst.y }}
                        className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 animate-spring-pop"
                      >
                        <Heart className="w-20 h-20 fill-[#FF3B5C] text-[#FF3B5C] drop-shadow-[0_8px_24px_rgba(255,59,92,0.75)]" />
                      </div>
                    )}

                    {/* Scroll-Linked HUD Layer (Right Action Rail + Bottom-Left Creator/Caption smoothly dissolve during swipe) */}
                    <div
                      ref={(el) => {
                        if (el) hudRefs.current.set(idx, el);
                        else hudRefs.current.delete(idx);
                      }}
                      className="pointer-events-none absolute inset-0 z-20 will-change-[opacity]"
                    >
                    {/* RIGHT FLOATING ACTION RAIL (Compact ergonomic YouTube Mobile stack — zero top collision) */}
                    <div className="pointer-events-auto absolute right-2.5 sm:right-3 bottom-3.5 flex flex-col items-center gap-2.5 sm:gap-3">
                      {/* Like */}
                      <button
                        type="button"
                        onClick={() => handleLikeShort(short.id)}
                        aria-label="Thích video ngắn này"
                        className="flex flex-col items-center gap-0.5 group active:scale-90 transition-transform"
                      >
                        <span
                          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition-all ${
                            isLiked
                              ? 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white shadow-[0_4px_16px_rgba(51,155,255,0.55)] border border-white/50'
                              : 'liquid-glass-hud text-white hover:brightness-110'
                          }`}
                        >
                          <ThumbsUp className={`w-[18px] h-[18px] sm:w-5 sm:h-5 ${isLiked ? 'fill-white' : ''}`} />
                        </span>
                        <span className="text-[10.5px] font-semibold text-white drop-shadow">
                          {isLiked ? 'Đã thích' : 'Thích'}
                        </span>
                      </button>

                      {/* Dislike */}
                      <button
                        type="button"
                        onClick={() => handleDislikeShort(short.id)}
                        aria-label="Không thích"
                        className="flex flex-col items-center gap-0.5 group active:scale-90 transition-transform"
                      >
                        <span
                          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition-all ${
                            isDisliked
                              ? 'bg-white/95 text-[#0B162C]'
                              : 'liquid-glass-hud text-white hover:brightness-110'
                          }`}
                        >
                          <ThumbsDown className={`w-[18px] h-[18px] sm:w-5 sm:h-5 ${isDisliked ? 'fill-current' : ''}`} />
                        </span>
                        <span className="text-[10.5px] font-semibold text-white drop-shadow">
                          Không thích
                        </span>
                      </button>

                      {/* Comments */}
                      <button
                        type="button"
                        onClick={() => setCommentsOpen(true)}
                        aria-label="Mở bình luận"
                        className="flex flex-col items-center gap-0.5 group active:scale-90 transition-transform"
                      >
                        <span className="liquid-glass-hud w-10 h-10 sm:w-11 sm:h-11 rounded-full text-white flex items-center justify-center hover:brightness-110">
                          <MessageSquare className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
                        </span>
                        <span className="text-[10.5px] font-semibold text-white drop-shadow tabular-nums">
                          {activeComments.length > 0 ? activeComments.length : 'Bình luận'}
                        </span>
                      </button>

                      {/* Save / Watch Later */}
                      <button
                        type="button"
                        onClick={() => onToggleSave(short.id)}
                        aria-label={isSaved ? 'Bỏ lưu Xem sau' : 'Lưu vào Xem sau'}
                        className="flex flex-col items-center gap-0.5 group active:scale-90 transition-transform"
                      >
                        <span
                          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition-all ${
                            isSaved
                              ? 'bg-gradient-to-br from-[#38D4FF] to-[#1665F8] text-white border border-white/50 shadow-md'
                              : 'liquid-glass-hud text-white hover:brightness-110'
                          }`}
                        >
                          {isSaved ? (
                            <BookmarkCheck className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
                          ) : (
                            <Bookmark className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
                          )}
                        </span>
                        <span className="text-[10.5px] font-semibold text-white drop-shadow">
                          {isSaved ? 'Đã lưu' : 'Lưu'}
                        </span>
                      </button>

                      {/* Share */}
                      <button
                        type="button"
                        onClick={() => onShareShort(short)}
                        aria-label="Chia sẻ Short"
                        className="flex flex-col items-center gap-0.5 group active:scale-90 transition-transform"
                      >
                        <span className="liquid-glass-hud w-10 h-10 sm:w-11 sm:h-11 rounded-full text-white flex items-center justify-center hover:brightness-110">
                          <Share2 className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
                        </span>
                        <span className="text-[10.5px] font-semibold text-white drop-shadow">
                          Chia sẻ
                        </span>
                      </button>

                      {/* Spinning Audio Sound Disc */}
                      <button
                        type="button"
                        onClick={() =>
                          onOpenChannel({
                            name: short.channelName,
                            handle: short.channelHandle,
                            channelId: short.channelId,
                            avatar: short.channelAvatar,
                            bannerThumb: short.thumbnail,
                          })
                        }
                        aria-label={`Âm thanh của ${short.channelName}`}
                        className={`mt-0.5 w-9 h-9 rounded-xl overflow-hidden border-2 border-white/75 shadow-lg flex items-center justify-center bg-[#0D1A33] ${
                          isActive && !paused ? 'animate-[spin_6s_linear_infinite]' : ''
                        }`}
                      >
                        {short.channelAvatar ? (
                          <img
                            src={short.channelAvatar}
                            alt={short.channelName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Disc3 className="w-4 h-4 text-[#7FD9FF]" />
                        )}
                      </button>
                    </div>

                    {/* BOTTOM-LEFT CREATOR & CAPTION OVERLAY */}
                    <div className="pointer-events-auto absolute left-3.5 right-[66px] bottom-5 space-y-2 text-white">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenChannel({
                              name: short.channelName,
                              handle: short.channelHandle,
                              channelId: short.channelId,
                              avatar: short.channelAvatar,
                              bannerThumb: short.thumbnail,
                            })
                          }
                          className="flex items-center gap-2 min-w-0 group"
                        >
                          <ChannelAvatar
                            channelName={short.channelName}
                            avatarUrl={short.channelAvatar}
                            loading={Boolean(loadingShortAvatars[short.id])}
                            size="sm"
                          />
                          <span className="font-display text-[13.5px] font-bold text-white drop-shadow truncate group-hover:text-[#7FD9FF] transition-colors">
                            {short.channelHandle || `@${short.channelName.replace(/\s+/g, '')}`}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onToggleSubscribe({
                              name: short.channelName,
                              handle: short.channelHandle,
                              channelId: short.channelId,
                              avatar: short.channelAvatar,
                              bannerThumb: short.thumbnail,
                            })
                          }
                          className={`min-h-[28px] px-3 rounded-full text-[11.5px] font-bold shrink-0 flex items-center gap-1 active:scale-95 transition-all ${
                            subscribed
                              ? 'liquid-glass-hud text-white/95'
                              : 'bg-white text-[#0B162C] hover:bg-[#EAF4FF] shadow-md'
                          }`}
                        >
                          {subscribed && <Check className="w-3 h-3 text-[#38D4FF]" />}
                          <span>{subscribed ? 'Đã đăng ký' : 'Đăng ký'}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCaptionId((curr) => (curr === short.id ? null : short.id))
                        }
                        className="text-left block w-full"
                      >
                        <p
                          className={`text-[13px] font-medium text-white/95 leading-snug drop-shadow ${
                            isExpanded ? '' : 'line-clamp-2'
                          }`}
                        >
                          {short.title}
                        </p>
                        {short.viewsText && short.viewsText !== 'Shorts' && (
                          <p className="mt-1 text-[11px] text-white/75 font-medium truncate">
                            {short.viewsText}
                          </p>
                        )}
                      </button>
                    </div>
                    </div>

                    {/* Interactive YouTube-Mobile Shorts Timeline Scrubber Bar */}
                    {isActive && (
                      <div
                        role="slider"
                        tabIndex={0}
                        aria-label="Kéo tua thời gian Short"
                        aria-valuemin={0}
                        aria-valuemax={Math.round(shortDuration || 60)}
                        aria-valuenow={Math.round(scrubPreviewSec ?? shortTime)}
                        onPointerDown={handleScrubPointerDown}
                        onPointerMove={handleScrubPointerMove}
                        onPointerUp={handleScrubPointerUp}
                        onPointerCancel={handleScrubPointerUp}
                        onClick={(e) => e.stopPropagation()}
                        className="group/scrub absolute inset-x-3 bottom-0 h-7 z-30 flex items-end pb-1.5 cursor-pointer touch-none"
                      >
                        {(() => {
                          const effectiveDur = shortDuration > 0 ? shortDuration : 60;
                          const displayTime = scrubPreviewSec ?? shortTime;
                          const pct = Math.max(0, Math.min(100, (displayTime / effectiveDur) * 100));
                          return (
                            <>
                              {/* Floating Liquid Glass Time Preview Pill while scrubbing */}
                              {isScrubbingShort && (
                                <div
                                  style={{ left: `${Math.max(14, Math.min(86, pct))}%` }}
                                  className="pointer-events-none absolute bottom-7 -translate-x-1/2 liquid-glass-hud px-2.5 py-1 rounded-full text-[11px] font-mono font-bold tabular-nums text-white whitespace-nowrap shadow-xl"
                                >
                                  <span>{formatShortClock(displayTime)}</span>
                                  {shortDuration > 0 && (
                                    <span className="text-white/65">
                                      {' '}
                                      / {formatShortClock(shortDuration)}
                                    </span>
                                  )}
                                </div>
                              )}

                              <div
                                className={`relative w-full rounded-full bg-white/25 transition-[height] duration-150 ${
                                  isScrubbingShort
                                    ? 'h-[6px]'
                                    : 'h-[3px] group-hover/scrub:h-[5px]'
                                }`}
                              >
                                <div
                                  style={{ width: `${pct}%` }}
                                  className={`h-full rounded-full bg-gradient-to-r from-[#38D4FF] via-[#339BFF] to-[#1665F8] ${
                                    isScrubbingShort ? '' : 'transition-[width] duration-200 linear'
                                  }`}
                                />
                                <span
                                  style={{ left: `${pct}%` }}
                                  className={`pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_12px_rgba(56,212,255,0.9)] transition-all duration-150 ${
                                    isScrubbingShort
                                      ? 'w-3.5 h-3.5 opacity-100 scale-100'
                                      : 'w-2.5 h-2.5 opacity-0 scale-75 group-hover/scrub:opacity-100 group-hover/scrub:scale-100'
                                  }`}
                                />
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Prev / Next Vertical Floating Navigation Orbs */}
      {shorts.length > 1 && (
        <div className="hidden md:flex flex-col items-center gap-2.5 fixed right-6 top-1/2 -translate-y-1/2 z-20">
          <button
            type="button"
            disabled={activeIndex <= 0}
            onClick={() => scrollToShort(activeIndex - 1)}
            aria-label="Short trước"
            title="Short trước (↑)"
            className="liquid-glass-orb w-12 h-12 rounded-full text-[#0B162C] dark:text-white flex items-center justify-center disabled:opacity-35 hover:brightness-110 active:scale-90 transition-all"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <span className="text-[11px] font-mono font-bold tabular-nums text-[#465A7D] dark:text-[#9EB5D6]">
            {activeIndex + 1}/{shorts.length}
          </span>
          <button
            type="button"
            disabled={activeIndex >= shorts.length - 1}
            onClick={() => scrollToShort(activeIndex + 1)}
            aria-label="Short tiếp theo"
            title="Short tiếp theo (↓)"
            className="liquid-glass-orb w-12 h-12 rounded-full text-[#0B162C] dark:text-white flex items-center justify-center disabled:opacity-35 hover:brightness-110 active:scale-90 transition-all"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Slide-Up Liquid Glass Comments Drawer */}
      {commentsOpen && activeShort && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end md:items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="Bình luận Short"
          onClick={() => setCommentsOpen(false)}
        >
          <div
            className="liquid-glass-sheet w-full max-w-lg rounded-t-3xl md:rounded-3xl p-4 pb-6 max-h-[75dvh] flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-white/40 mx-auto md:hidden" />
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/25 dark:border-white/10">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                  Bình luận ({activeComments.length})
                </h3>
                <p className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6] truncate">
                  {activeShort.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCommentsOpen(false)}
                aria-label="Đóng bình luận"
                className="liquid-glass-orb w-9 h-9 rounded-full flex items-center justify-center text-[#0B162C] dark:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-[120px]">
              {activeComments.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#465A7D] dark:text-[#9EB5D6]">
                  Chưa có bình luận nào. Hãy là người đầu tiên nhận xét về Short này!
                </div>
              ) : (
                activeComments.map((c) => (
                  <div
                    key={c.id}
                    className="liquid-glass-surface rounded-2xl p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                        {c.author}
                      </span>
                      <span className="text-[#465A7D] dark:text-[#9EB5D6]">{c.timeAgo}</span>
                    </div>
                    <p className="text-xs text-[#283B5E] dark:text-[#DCEBFF] leading-relaxed">
                      {c.text}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSubmitComment} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="Viết bình luận cho Short..."
                maxLength={300}
                className="flex-1 min-h-[42px] px-3.5 rounded-full bg-white/80 dark:bg-[#0D1629]/85 border border-white/50 dark:border-white/15 text-xs text-[#0B162C] dark:text-white placeholder:text-[#6980A6] focus:outline-none focus:ring-2 focus:ring-[#38D4FF]"
              />
              <button
                type="submit"
                disabled={!commentDraft.trim()}
                aria-label="Gửi bình luận"
                className="w-10 h-10 rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white flex items-center justify-center shrink-0 disabled:opacity-45 active:scale-95 transition-transform"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
