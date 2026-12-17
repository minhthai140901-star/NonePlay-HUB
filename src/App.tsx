import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  Sun,
  Moon,
  ChevronDown,
  X,
  SkipBack,
  SkipForward,
  RotateCcw,
  RotateCw,
  Play,
  Pause,
  SlidersHorizontal,
  Sliders,
  Maximize,
  Monitor,
  Focus,
  Headphones,
  Video,
  Bookmark,
  BookmarkCheck,
  Repeat,
  Share2,
  Send,
  ThumbsUp,
  Clock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SAMPLE_VIDEOS } from './data/sampleVideos';
import {
  NONEPLAY_CATEGORIES,
  type ContentTab,
  type EqSettings,
  type FeedCategory,
  type MainNavTab,
  type ShieldPreferences,
  type VideoComment,
  type VideoItem,
} from './types/video';
import { usePlayerPreferences } from './hooks/usePlayerPreferences';
import { BrandMark, GlassIconButton } from './components/BrandMark';
import { ChannelAvatar } from './components/ChannelAvatar';
import { FloatingGlassDock, DesktopNavigationRail } from './components/FloatingGlassDock';
import { VideoFeedView } from './components/VideoFeedView';
import { InteractivePlayerSheet } from './components/InteractivePlayerSheet';
import {
  PersistentYouTubePlayer,
  type PersistentPlayerHandle,
} from './components/PersistentYouTubePlayer';
import { FloatingShortcutBubble } from './components/FloatingShortcutBubble';
import { SpeedSettingsSheet } from './components/SpeedSettingsSheet';
import {
  AudioEqualizerSheet,
  SleepTimerSheet,
  PasteLinkDialog,
  PureFocusChrome,
} from './components/NonePlayUtilitySheets';
import { SearchOverlay } from './components/SearchOverlay';
import { LiquidGlassOptics } from './components/LiquidGlassOptics';

const SAVED_STORAGE_KEY = 'noneplay_saved_ids_v1';
const HISTORY_STORAGE_KEY = 'noneplay_history_ids_v1';
const SHIELD_STORAGE_KEY = 'noneplay_shield_prefs_v1';
const EQ_STORAGE_KEY = 'noneplay_eq_settings_v1';

const DEFAULT_SHIELD_PREFS: ShieldPreferences = {
  adBlockerEnabled: true,
  cosmeticFilterEnabled: true,
  hideShorts: true,
  focusMode: false,
  preferWebPlayer: false,
  backgroundPlayEnabled: true,
  ecoModeEnabled: false,
  darkMode: true,
  shortcutBubbleOpacityPercent: 85,
  brightnessPercent: 100,
};

const DEFAULT_EQ: EqSettings = {
  enabled: false,
  preset: 'flat',
  bands: [0, 0, 0, 0, 0],
  bassBoost: 15,
  loudness: 0,
};

function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) };
  } catch {
    return fallback;
  }
}

function readStoredArray(key: string, fallback: string[]): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const {
    prefs,
    setPlaybackRate,
    setVolume,
    setUserMuted,
    setFitMode,
    toggleFitMode,
    setPlayerMode,
    setAutoplayNext,
  } = usePlayerPreferences();

  const [activeNav, setActiveNav] = useState<MainNavTab>('home');
  const [category, setCategory] = useState<FeedCategory>('trending');
  const [videos, setVideos] = useState<VideoItem[]>(SAMPLE_VIDEOS);
  const [feedLoading, setFeedLoading] = useState(false);
  const [loadingAvatars, setLoadingAvatars] = useState<Record<string, boolean>>({});

  // Persistent NonePlay library & preferences
  const [savedIds, setSavedIds] = useState<string[]>(() =>
    readStoredArray(SAVED_STORAGE_KEY, [SAMPLE_VIDEOS[0].id])
  );
  const [historyIds, setHistoryIds] = useState<string[]>(() =>
    readStoredArray(HISTORY_STORAGE_KEY, [SAMPLE_VIDEOS[0].id, SAMPLE_VIDEOS[2].id])
  );
  const [shieldPrefs, setShieldPrefs] = useState<ShieldPreferences>(() => ({
    ...readStoredJson(SHIELD_STORAGE_KEY, DEFAULT_SHIELD_PREFS),
    brightnessPercent: 100,
  }));
  const [eqSettings, setEqSettings] = useState<EqSettings>(() =>
    readStoredJson(EQ_STORAGE_KEY, DEFAULT_EQ)
  );

  // Active player state (null initially so Home opens directly onto the NonePlay DiscoverScreen!)
  const [activeVideo, setActiveVideo] = useState<VideoItem | null>(null);
  const [miniCollapsed, setMiniCollapsed] = useState(false);
  const [pureFocusMode, setPureFocusMode] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioOnly, setIsAudioOnly] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  const [contentTab, setContentTab] = useState<ContentTab>('upnext');
  const [rateInfo, setRateInfo] = useState({ effectiveRate: 1, maxNativeRate: 2 });

  // Sheets, Bubble, Dialogs & Comments
  const [bubbleExpanded, setBubbleExpanded] = useState(false);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const [eqOpen, setEqOpen] = useState(false);
  const [sleepTimerOpen, setSleepTimerOpen] = useState(false);
  const [pasteLinkOpen, setPasteLinkOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [sleepTimerRemainingSeconds, setSleepTimerRemainingSeconds] = useState<number | null>(null);
  const [commentInput, setCommentInput] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [headerVisible, setHeaderVisible] = useState(true);

  const playerRef = useRef<PersistentPlayerHandle | null>(null);
  const hydratedIdsRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);
  const speedBeforeHoldRef = useRef<number | null>(null);
  const lastScrollYRef = useRef(0);
  const scrollDeltaAccRef = useRef(0);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2600);
  }, []);

  // Sync NonePlay Light / Dark Sapphire theme with <html>.dark
  useEffect(() => {
    document.documentElement.classList.toggle('dark', shieldPrefs.darkMode);
  }, [shieldPrefs.darkMode]);

  // Scroll-reactive Top Logo Bar auto-hide (hides ONLY the logo header on scroll down; category strip stays pinned at top)
  useEffect(() => {
    setHeaderVisible(true);
    lastScrollYRef.current = window.scrollY;
    scrollDeltaAccRef.current = 0;
  }, [activeNav]);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const dy = y - lastScrollYRef.current;
      lastScrollYRef.current = y;

      if (y <= 16) {
        scrollDeltaAccRef.current = 0;
        setHeaderVisible(true);
        return;
      }

      // Reset accumulator on direction reversal for crisp hysteresis
      if ((dy > 0 && scrollDeltaAccRef.current < 0) || (dy < 0 && scrollDeltaAccRef.current > 0)) {
        scrollDeltaAccRef.current = 0;
      }
      scrollDeltaAccRef.current += dy;

      if (scrollDeltaAccRef.current > 24 && y > 56) {
        setHeaderVisible(false);
        scrollDeltaAccRef.current = 0;
      } else if (scrollDeltaAccRef.current < -12) {
        setHeaderVisible(true);
        scrollDeltaAccRef.current = 0;
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Persist user data
  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIds));
    } catch {
      // ignore
    }
  }, [savedIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(historyIds));
    } catch {
      // ignore
    }
  }, [historyIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SHIELD_STORAGE_KEY, JSON.stringify(shieldPrefs));
    } catch {
      // ignore
    }
  }, [shieldPrefs]);

  useEffect(() => {
    try {
      window.localStorage.setItem(EQ_STORAGE_KEY, JSON.stringify(eqSettings));
    } catch {
      // ignore
    }
  }, [eqSettings]);

  // Live Sleep Timer Countdown
  useEffect(() => {
    if (sleepTimerRemainingSeconds === null) return;
    if (sleepTimerRemainingSeconds <= 0) {
      setSleepTimerRemainingSeconds(null);
      if (isPlaying) {
        playerRef.current?.togglePlayPause();
      }
      showToast('Hết giờ hẹn tắt • NonePlay đã tạm dừng phát');
      return;
    }
    const id = window.setInterval(() => {
      setSleepTimerRemainingSeconds((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerRemainingSeconds, isPlaying, showToast]);

  // Background hydration of real YouTube channel avatars via /api/youtube/resolve
  useEffect(() => {
    const missing = videos.filter((v) => !v.channelAvatar && !hydratedIdsRef.current.has(v.id));
    if (missing.length === 0) return;

    missing.forEach((v) => hydratedIdsRef.current.add(v.id));
    let cancelled = false;

    const hydrateBatch = async () => {
      await Promise.all(
        missing.slice(0, 10).map(async (item) => {
          if (cancelled) return;
          setLoadingAvatars((prev) => ({ ...prev, [item.id]: true }));
          try {
            const resp = await fetch(`/api/youtube/resolve?input=${encodeURIComponent(item.id)}`);
            if (resp.ok) {
              const data = await resp.json();
              const resolved = data?.video || data;
              if (!cancelled && resolved?.channelAvatar) {
                setVideos((prev) =>
                  prev.map((v) =>
                    v.id === item.id
                      ? {
                          ...v,
                          channelAvatar: resolved.channelAvatar,
                          channelName: resolved.channelName || v.channelName,
                          channelHandle: resolved.channelHandle || v.channelHandle,
                        }
                      : v
                  )
                );
                setActiveVideo((curr) =>
                  curr && curr.id === item.id
                    ? {
                        ...curr,
                        channelAvatar: resolved.channelAvatar,
                        channelName: resolved.channelName || curr.channelName,
                        channelHandle: resolved.channelHandle || curr.channelHandle,
                      }
                    : curr
                );
              }
            }
          } catch {
            // ignore network race
          } finally {
            if (!cancelled) {
              setLoadingAvatars((prev) => ({ ...prev, [item.id]: false }));
            }
          }
        })
      );
    };

    hydrateBatch();
    return () => {
      cancelled = true;
    };
  }, [videos]);

  const updateShieldPrefs = useCallback((patch: Partial<ShieldPreferences>) => {
    setShieldPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const recordHistory = useCallback((videoId: string) => {
    setHistoryIds((prev) => [videoId, ...prev.filter((id) => id !== videoId)].slice(0, 40));
  }, []);

  const mergeVideoIntoCatalog = useCallback((video: VideoItem, cat?: FeedCategory) => {
    setVideos((prev) => {
      const exists = prev.find((item) => item.id === video.id);
      if (exists) {
        return prev.map((item) =>
          item.id === video.id
            ? {
                ...item,
                ...video,
                channelAvatar: video.channelAvatar || item.channelAvatar,
                category: cat || item.category || video.category,
              }
            : item
        );
      }
      return [{ ...video, category: cat || video.category || 'trending' }, ...prev];
    });
  }, []);

  const handleSelectVideo = useCallback(
    (video: VideoItem) => {
      mergeVideoIntoCatalog(video);
      setActiveVideo(video);
      setMiniCollapsed(false);
      setPureFocusMode(false);
      setBubbleExpanded(false);
      recordHistory(video.id);

      // Call directly inside user gesture so audio unlocks & plays immediately if player is mounted
      playerRef.current?.loadVideoFromGesture(video.id);
    },
    [mergeVideoIntoCatalog, recordHistory]
  );

  const handleToggleSave = useCallback(
    (videoId: string) => {
      setSavedIds((prev) => {
        const exists = prev.includes(videoId);
        showToast(exists ? 'Đã bỏ khỏi danh sách Xem sau' : 'Đã lưu vào Xem sau');
        return exists ? prev.filter((id) => id !== videoId) : [videoId, ...prev];
      });
    },
    [showToast]
  );

  const handleCategoryChange = useCallback(
    async (nextCat: FeedCategory) => {
      setCategory(nextCat);
      const meta = NONEPLAY_CATEGORIES.find((c) => c.id === nextCat);
      if (!meta || nextCat === 'trending') return;

      const existingCount = videos.filter((v) => v.category === nextCat).length;
      if (existingCount >= 3) return;

      setFeedLoading(true);
      try {
        const resp = await fetch(`/api/youtube/search?q=${encodeURIComponent(meta.query)}`);
        if (resp.ok) {
          const data = await resp.json();
          const fetched: VideoItem[] = Array.isArray(data?.results) ? data.results : [];
          if (fetched.length > 0) {
            setVideos((prev) => {
              const seen = new Set(prev.map((p) => p.id));
              const tagged = fetched
                .filter((item) => !seen.has(item.id))
                .map((item) => ({ ...item, category: nextCat }));
              return [...prev, ...tagged];
            });
          }
        }
      } catch {
        // Fallback to local sample videos silently
      } finally {
        setFeedLoading(false);
      }
    },
    [videos]
  );

  const handleWebSearch = useCallback(
    async (queryOrUrl: string) => {
      setFeedLoading(true);
      try {
        const resp = await fetch(`/api/youtube/search?q=${encodeURIComponent(queryOrUrl)}`);
        const data = await resp.json();
        const list: VideoItem[] = Array.isArray(data?.results) ? data.results : [];
        if (data?.directMatch && list.length === 1) {
          handleSelectVideo(list[0]);
          showToast('Đã mở video sạch không quảng cáo');
          return;
        }
        if (list.length > 0) {
          setVideos((prev) => {
            const seen = new Set(list.map((i) => i.id));
            return [...list, ...prev.filter((p) => !seen.has(p.id))];
          });
          showToast(`Tìm thấy ${list.length} video sẵn sàng phát sạch`);
        } else {
          showToast('Không tìm thấy video phù hợp');
        }
      } catch {
        showToast('Không thể kết nối tìm kiếm lúc này');
      } finally {
        setFeedLoading(false);
      }
    },
    [handleSelectVideo, showToast]
  );

  const handleSubmitPasteLink = useCallback(
    async (urlOrId: string): Promise<string | null> => {
      try {
        const resp = await fetch(`/api/youtube/resolve?url=${encodeURIComponent(urlOrId)}`);
        if (resp.ok) {
          const video: VideoItem = await resp.json();
          if (video?.id) {
            handleSelectVideo(video);
            showToast('Đang phát đường dẫn YouTube trong NonePlay');
            return null;
          }
        }
        // Fallback to search endpoint which also extracts IDs
        const sResp = await fetch(`/api/youtube/search?q=${encodeURIComponent(urlOrId)}`);
        const sData = await sResp.json();
        const first: VideoItem | undefined = Array.isArray(sData?.results) ? sData.results[0] : undefined;
        if (first) {
          handleSelectVideo(first);
          showToast('Đang phát video trong NonePlay');
          return null;
        }
        return 'Đường dẫn YouTube không hợp lệ. Vui lòng dán link youtube.com hoặc youtu.be.';
      } catch {
        return 'Không thể phân tích đường dẫn lúc này. Vui lòng thử lại.';
      }
    },
    [handleSelectVideo, showToast]
  );

  const upNextVideos = useMemo(() => {
    if (!activeVideo) return videos;
    return videos.filter((v) => v.id !== activeVideo.id);
  }, [videos, activeVideo]);

  const handlePlayNext = useCallback(() => {
    if (!activeVideo || videos.length <= 1) return;
    const idx = videos.findIndex((v) => v.id === activeVideo.id);
    const next = videos[(idx + 1) % videos.length];
    if (next) {
      handleSelectVideo(next);
    }
  }, [activeVideo, videos, handleSelectVideo]);

  const handlePlayPrev = useCallback(() => {
    if (!activeVideo || videos.length <= 1) return;
    const idx = videos.findIndex((v) => v.id === activeVideo.id);
    const prev = videos[(idx - 1 + videos.length) % videos.length];
    if (prev) {
      handleSelectVideo(prev);
    }
  }, [activeVideo, videos, handleSelectVideo]);

  const handleVideoEnded = useCallback(() => {
    if (isLooping && activeVideo) {
      playerRef.current?.loadVideoFromGesture(activeVideo.id);
      return;
    }
    if (prefs.autoplayNext) {
      handlePlayNext();
    }
  }, [isLooping, activeVideo, prefs.autoplayNext, handlePlayNext]);

  const handleSpeedChange = useCallback(
    (rate: number) => {
      setPlaybackRate(rate);
      playerRef.current?.applySpeed(rate);
    },
    [setPlaybackRate]
  );

  const handleHoldSpeedChange = useCallback(
    (active: boolean) => {
      if (active) {
        if (speedBeforeHoldRef.current === null) {
          speedBeforeHoldRef.current = prefs.playbackRate;
        }
        const boostRate = prefs.playbackRate >= 2.0 ? 2.5 : 2.0;
        playerRef.current?.applySpeed(boostRate);
      } else if (speedBeforeHoldRef.current !== null) {
        const restore = speedBeforeHoldRef.current;
        speedBeforeHoldRef.current = null;
        playerRef.current?.applySpeed(restore);
      }
    },
    [prefs.playbackRate]
  );

  const handleVolumeChange = useCallback(
    (vol: number) => {
      setVolume(vol);
      playerRef.current?.applyAudioState(vol === 0, vol);
    },
    [setVolume]
  );

  const handleMutedChange = useCallback(
    (muted: boolean) => {
      setUserMuted(muted);
      playerRef.current?.applyAudioState(muted, prefs.volume);
    },
    [setUserMuted, prefs.volume]
  );

  const handleShareActive = useCallback(async () => {
    if (!activeVideo) return;
    const url = `https://www.youtube.com/watch?v=${activeVideo.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: activeVideo.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      showToast('Đã sao chép đường dẫn video');
    } catch {
      showToast('Đường dẫn: ' + url);
    }
  }, [activeVideo, showToast]);

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVideo || !commentInput.trim()) return;
    const newComment: VideoComment = {
      id: `local-${Date.now()}`,
      author: 'Bạn',
      timeAgo: 'Vừa xong',
      text: commentInput.trim(),
      likes: '1',
    };
    setVideos((prev) =>
      prev.map((v) =>
        v.id === activeVideo.id ? { ...v, comments: [newComment, ...(v.comments || [])] } : v
      )
    );
    setActiveVideo((curr) =>
      curr ? { ...curr, comments: [newComment, ...(curr.comments || [])] } : curr
    );
    setCommentInput('');
  };

  const formattedSpeed = useMemo(() => {
    const r = Math.round(prefs.playbackRate * 20) / 20;
    return Math.abs(r - Math.round(r)) < 0.01 ? `${Math.round(r)}x` : `${r}x`;
  }, [prefs.playbackRate]);

  const isPlayerExpanded = Boolean(activeVideo && !miniCollapsed && !pureFocusMode);

  return (
    <div className="min-h-[100dvh] flex bg-[#EFF5FE] dark:bg-[#090B10] text-[#0B162C] dark:text-[#F2F7FF] transition-colors duration-200">
      {/* Non-blocking brightness dimmer (never uses CSS filter on root, so position:fixed stays rock-solid) */}
      {activeVideo && !miniCollapsed && shieldPrefs.brightnessPercent < 100 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[100] bg-black transition-opacity duration-150"
          style={{
            opacity: Math.max(0, Math.min(0.68, (100 - shieldPrefs.brightnessPercent) / 100)),
          }}
        />
      )}

      {/* GPU SVG optical refraction maps + scroll-coupled mirror caustics */}
      <LiquidGlassOptics />

      {/* Desktop NavigationRail matching PurePlayApp.kt */}
      <DesktopNavigationRail
        activeNav={activeNav}
        onSelectNav={(tab) => {
          setActiveNav(tab);
          if (activeVideo && !miniCollapsed) {
            setMiniCollapsed(true);
            setPureFocusMode(false);
          }
        }}
        onOpenAdd={() => setPasteLinkOpen(true)}
      />

      {/* Main Content Shell (Discover / Subscriptions / WebYouTube / You) */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Scroll-Reactive Top App Bar: hides smoothly on scroll down, returns on slight scroll up */}
        <header
          className={`sticky top-0 z-30 h-[50px] sm:h-[54px] px-3 sm:px-4 md:px-6 bg-[#EFF5FE]/80 dark:bg-[#090B10]/76 backdrop-blur-2xl border-b border-[#B3CFF5]/35 dark:border-white/10 flex items-center justify-between gap-2 sm:gap-3 will-change-transform transition-[transform,opacity] duration-250 ease-out ${
            headerVisible
              ? 'translate-y-0 opacity-100'
              : '-translate-y-full opacity-0 pointer-events-none'
          }`}
        >
          <div className="flex items-center gap-2 sm:gap-2.5 select-none">
            <BrandMark className="w-7 h-7 sm:w-8 sm:h-8" />
            <span className="font-display text-[19px] sm:text-[21px] font-bold tracking-tight text-[#0B162C] dark:text-[#F2F7FF]">
              NonePlay
            </span>
          </div>

          <div className="flex items-center gap-2">
            <GlassIconButton
              size="sm"
              onClick={() => setSearchOpen(true)}
              aria-label="Tìm kiếm hoặc dán link YouTube"
              title="Tìm kiếm"
            >
              <Search className="w-4 h-4" />
            </GlassIconButton>

            <GlassIconButton
              size="sm"
              onClick={() => updateShieldPrefs({ darkMode: !shieldPrefs.darkMode })}
              aria-label={shieldPrefs.darkMode ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              title={shieldPrefs.darkMode ? 'Giao diện sáng' : 'Giao diện tối'}
            >
              {shieldPrefs.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </GlassIconButton>

            <button
              type="button"
              onClick={() => setActiveNav('you')}
              aria-label="Không gian của bạn"
              className={`w-9 h-9 rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white font-display font-bold text-sm flex items-center justify-center border-2 transition-all active:scale-95 ${
                activeNav === 'you'
                  ? 'border-[#38D4FF] shadow-[0_0_12px_rgba(56,212,255,0.55)]'
                  : 'border-white/50'
              }`}
            >
              N
            </button>
          </div>
        </header>

        {/* Active 4-Tab Screen Body */}
        <main
          className={`flex-1 ${
            activeVideo && miniCollapsed ? 'pb-40 lg:pb-12' : 'pb-24 lg:pb-10'
          }`}
        >
          <VideoFeedView
            activeNav={activeNav}
            category={category}
            headerVisible={headerVisible}
            onCategoryChange={handleCategoryChange}
            videos={videos}
            activeVideoId={activeVideo?.id ?? null}
            savedIds={savedIds}
            historyIds={historyIds}
            loadingAvatars={loadingAvatars}
            feedLoading={feedLoading}
            shieldPrefs={shieldPrefs}
            autoplayNext={prefs.autoplayNext}
            sleepTimerRemainingSeconds={sleepTimerRemainingSeconds}
            onUpdateShield={updateShieldPrefs}
            onSetAutoplayNext={setAutoplayNext}
            onSelectVideo={handleSelectVideo}
            onToggleSave={handleToggleSave}
            onClearHistory={() => {
              setHistoryIds([]);
              showToast('Đã xóa toàn bộ lịch sử xem');
            }}
            onOpenSearch={() => setSearchOpen(true)}
            onOpenPasteLink={() => setPasteLinkOpen(true)}
            onOpenEq={() => setEqOpen(true)}
            onOpenSleepTimer={() => setSleepTimerOpen(true)}
            onWebSearch={handleWebSearch}
            onRefreshFeed={async () => {
              const activeMeta = NONEPLAY_CATEGORIES.find((c) => c.id === category);
              const refreshQuery =
                activeNav === 'subscriptions'
                  ? 'MixiGaming mới nhất'
                  : activeMeta?.query || 'nhạc việt lofi chill';
              try {
                const resp = await fetch(`/api/youtube/search?q=${encodeURIComponent(refreshQuery)}`);
                if (resp.ok) {
                  const data = await resp.json();
                  const fetched: VideoItem[] = Array.isArray(data?.results) ? data.results : [];
                  if (fetched.length > 0) {
                    setVideos((prev) => {
                      const existingMap = new Map(prev.map((p) => [p.id, p]));
                      const freshTagged = fetched.map((item) => ({
                        ...item,
                        channelAvatar: item.channelAvatar || existingMap.get(item.id)?.channelAvatar || null,
                        category: category,
                      }));
                      const freshIds = new Set(freshTagged.map((i) => i.id));
                      return [...freshTagged, ...prev.filter((p) => !freshIds.has(p.id))];
                    });
                  }
                }
              } catch {
                // ignore offline errors and still re-trigger avatar hydration
              }
              // Retry hydrating any video still missing a real channel avatar
              videos.forEach((v) => {
                if (!v.channelAvatar) hydratedIdsRef.current.delete(v.id);
              });
              setVideos((prev) => [...prev]);
            }}
          />
        </main>
      </div>

      {/* Mobile Floating Frosted-Glass Capsule Bottom Dock */}
      {!isPlayerExpanded && !pureFocusMode && (
        <FloatingGlassDock
          activeNav={activeNav}
          onSelectNav={(tab) => setActiveNav(tab)}
          onOpenAdd={() => setPasteLinkOpen(true)}
        />
      )}

      {/* ==================== PERSISTENT NONEPLAY PLAYER LAYER ==================== */}
      {/* Single mounted container keeps PersistentYouTubePlayer alive across Expanded <-> MiniPlayer <-> PureFocus */}
      {activeVideo && (
        <div
          className={
            pureFocusMode
              ? 'fixed inset-0 z-50 bg-black flex items-center justify-center'
              : miniCollapsed
                ? 'fixed inset-0 z-40 pointer-events-none'
                : 'fixed inset-0 z-40 bg-[#EFF5FE] dark:bg-[#090B10] overflow-y-auto'
          }
        >
          {/* Expanded Top Bar */}
          {isPlayerExpanded && (
            <div className="sticky top-0 z-30 h-[52px] px-3 md:px-6 bg-[#EFF5FE]/92 dark:bg-[#090B10]/92 backdrop-blur-xl border-b border-[#B3CFF5]/40 dark:border-[#2D3A54]/40 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <GlassIconButton
                  size="sm"
                  onClick={() => setMiniCollapsed(true)}
                  aria-label="Thu gọn trình phát xuống thanh nổi"
                >
                  <ChevronDown className="w-5 h-5" />
                </GlassIconButton>
                <BrandMark className="w-7 h-7 hidden sm:flex" />
                <span className="font-display text-sm font-bold truncate text-[#0B162C] dark:text-[#F2F7FF]">
                  {activeVideo.channelName}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setQuickSettingsOpen(true)}
                  className="min-h-[36px] px-2.5 rounded-xl bg-[#D4E5FC] dark:bg-[#171C28] border border-[#B3CFF5] dark:border-[#2D3A54] font-mono text-xs font-bold tabular-nums text-[#145CF0] dark:text-[#38D4FF]"
                >
                  {formattedSpeed}
                </button>
                <GlassIconButton
                  size="sm"
                  selected={prefs.fitMode === 'fill'}
                  onClick={() => {
                    toggleFitMode();
                    showToast(
                      prefs.fitMode === 'fit' ? 'Phóng to phủ kín màn hình' : 'Khít khung chuẩn 16:9'
                    );
                  }}
                  aria-label="Chuyển tỷ lệ khung hình 16:9 / Phủ kín"
                  title={prefs.fitMode === 'fill' ? 'Đang phủ kín' : 'Khít 16:9'}
                >
                  {prefs.fitMode === 'fill' ? (
                    <Monitor className="w-4 h-4" />
                  ) : (
                    <Maximize className="w-4 h-4" />
                  )}
                </GlassIconButton>
                <GlassIconButton
                  size="sm"
                  onClick={() => setPureFocusMode(true)}
                  aria-label="Tập trung tuyệt đối"
                  title="Tập trung tuyệt đối"
                >
                  <Focus className="w-4 h-4" />
                </GlassIconButton>
                <GlassIconButton
                  size="sm"
                  onClick={() => {
                    setActiveVideo(null);
                    setMiniCollapsed(false);
                    setPureFocusMode(false);
                    setBubbleExpanded(false);
                  }}
                  aria-label="Đóng trình phát"
                  title="Đóng trình phát"
                >
                  <X className="w-4 h-4" />
                </GlassIconButton>
              </div>
            </div>
          )}

          {/* Main Player Grid (or Pure Focus Frame, or Floating Mini-Player) */}
          <div
            className={
              pureFocusMode
                ? 'w-full max-w-[1440px] px-0 md:px-4'
                : miniCollapsed
                  ? ''
                  : 'max-w-[1520px] mx-auto lg:px-6 lg:py-5 pb-28 lg:pb-10 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_356px] xl:grid-cols-[minmax(0,1fr)_396px] lg:gap-6 items-start'
            }
          >
            {/* Primary Column: Persistent Video Stage + Metadata + Controls */}
            <div className="min-w-0">
              <InteractivePlayerSheet
                video={activeVideo}
                fitMode={prefs.fitMode}
                miniCollapsed={miniCollapsed && !pureFocusMode}
                hideCollapsedBanner={true}
                isPlaying={isPlaying}
                brightnessPercent={shieldPrefs.brightnessPercent}
                volumePercent={prefs.userMuted ? 0 : prefs.volume}
                onMiniCollapsedChange={(collapsed) => {
                  setMiniCollapsed(collapsed);
                  if (collapsed) setBubbleExpanded(false);
                }}
                onFitModeChange={setFitMode}
                onTogglePlayPause={() => playerRef.current?.togglePlayPause()}
                onSeekBy={(sec) => playerRef.current?.seekBy(sec)}
                onHoldSpeedChange={handleHoldSpeedChange}
                onBrightnessChange={(val) => updateShieldPrefs({ brightnessPercent: val })}
                onVolumeChange={handleVolumeChange}
                onEnterPureFocus={() => setPureFocusMode(true)}
                onNext={handlePlayNext}
                onClose={() => {
                  setActiveVideo(null);
                  setMiniCollapsed(false);
                  setPureFocusMode(false);
                }}
                onGestureToast={showToast}
              >
                {({ liveZoomScale, isGestureActive }) => (
                  <div className="relative w-full">
                    <PersistentYouTubePlayer
                      ref={playerRef}
                      videoId={activeVideo.id}
                      title={activeVideo.title}
                      thumbnail={activeVideo.thumbnail}
                      fitMode={prefs.fitMode}
                      playerMode={prefs.playerMode}
                      playbackRate={prefs.playbackRate}
                      volume={prefs.volume}
                      userMuted={prefs.userMuted}
                      isMini={miniCollapsed && !pureFocusMode}
                      liveZoomScale={liveZoomScale}
                      isGestureActive={isGestureActive}
                      onPlayingChange={setIsPlaying}
                      onUserMutedChange={handleMutedChange}
                      onVideoEnded={handleVideoEnded}
                      onRateCapChange={setRateInfo}
                    />

                    {/* Audio-Only Frosted Cover (keeps iframe audio playing smoothly!) */}
                    {isAudioOnly && !miniCollapsed && (
                      <div className="absolute inset-0 z-20 bg-gradient-to-br from-[#0A1730]/95 via-[#0E2144]/95 to-[#090B10]/98 backdrop-blur-2xl flex flex-col items-center justify-center p-5 text-center">
                        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white flex items-center justify-center shadow-xl mb-3">
                          <Headphones className="w-8 h-8" />
                        </div>
                        <p className="font-display text-sm font-bold text-white line-clamp-1 max-w-md">
                          Đang phát chế độ Chỉ nghe nhạc
                        </p>
                        <p className="text-xs text-[#9EB5D6] mt-1">
                          {activeVideo.channelName} • Tiết kiệm pin khi nghe dài
                        </p>
                        <button
                          type="button"
                          onClick={() => setIsAudioOnly(false)}
                          className="mt-4 min-h-[38px] px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold text-white flex items-center gap-1.5"
                        >
                          <Video className="w-4 h-4" />
                          <span>Hiện lại khung hình</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </InteractivePlayerSheet>

              {/* Expanded Video Metadata, Channel Logo, Mode Switcher & Transport Bar */}
              {isPlayerExpanded && (
                <div className="px-3.5 lg:px-0 pt-3.5 space-y-3.5">
                  <div>
                    <h1 className="font-display text-base sm:text-lg font-bold text-[#0B162C] dark:text-[#F2F7FF] leading-snug">
                      {activeVideo.title}
                    </h1>
                    <p className="mt-1 text-xs text-[#465A7D] dark:text-[#9EB5D6]">
                      {[activeVideo.viewsText, activeVideo.publishedText].filter(Boolean).join(' • ')}
                    </p>
                  </div>

                  {/* Channel Row + 3D Glass Transport Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-white dark:bg-[#10131B] border border-[#B3CFF5]/60 dark:border-[#2D3A54]/60">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ChannelAvatar
                        channelName={activeVideo.channelName}
                        avatarUrl={activeVideo.channelAvatar}
                        size="lg"
                        loading={Boolean(loadingAvatars[activeVideo.id])}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF] truncate">
                          {activeVideo.channelName}
                        </p>
                        <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] truncate">
                          {activeVideo.channelHandle || 'Kênh YouTube chính thức'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <GlassIconButton size="sm" onClick={handlePlayPrev} aria-label="Video trước">
                        <SkipBack className="w-4 h-4" />
                      </GlassIconButton>
                      <GlassIconButton
                        size="sm"
                        onClick={() => playerRef.current?.seekBy(-10)}
                        aria-label="Tua lùi 10 giây"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </GlassIconButton>
                      <GlassIconButton
                        size="md"
                        selected={isPlaying}
                        onClick={() => playerRef.current?.togglePlayPause()}
                        aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
                      >
                        {isPlaying ? (
                          <Pause className="w-5 h-5" />
                        ) : (
                          <Play className="w-5 h-5 fill-current translate-x-0.5" />
                        )}
                      </GlassIconButton>
                      <GlassIconButton
                        size="sm"
                        onClick={() => playerRef.current?.seekBy(10)}
                        aria-label="Tua tới 10 giây"
                      >
                        <RotateCw className="w-4 h-4" />
                      </GlassIconButton>
                      <GlassIconButton size="sm" onClick={handlePlayNext} aria-label="Video tiếp theo">
                        <SkipForward className="w-4 h-4" />
                      </GlassIconButton>
                    </div>
                  </div>

                  {/* Mode Switcher: Chế độ chuẩn | Chế độ đầy đủ + Quick Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="inline-flex p-1 rounded-xl bg-[#E3EEFD] dark:bg-[#10131B] border border-[#B3CFF5]/60 dark:border-[#2D3A54]/60">
                      {[
                        { id: 'standard' as const, label: 'Chế độ chuẩn' },
                        { id: 'full' as const, label: 'Chế độ đầy đủ' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPlayerMode(m.id)}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-all ${
                            prefs.playerMode === m.id
                              ? 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white shadow-sm'
                              : 'text-[#465A7D] dark:text-[#9EB5D6]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      <button
                        type="button"
                        onClick={() => handleMutedChange(!prefs.userMuted)}
                        className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#171C28] border border-[#B3CFF5]/60 dark:border-[#2D3A54] text-xs font-semibold flex items-center gap-1.5 shrink-0"
                      >
                        {prefs.userMuted ? (
                          <VolumeX className="w-3.5 h-3.5 text-[#D92D4A]" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-[#145CF0] dark:text-[#3B95FF]" />
                        )}
                        <span>{prefs.userMuted ? 'Đã tắt loa' : `${prefs.volume}%`}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setQuickSettingsOpen(true)}
                        className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#171C28] border border-[#B3CFF5]/60 dark:border-[#2D3A54] text-xs font-semibold flex items-center gap-1.5 shrink-0"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-[#145CF0] dark:text-[#3B95FF]" />
                        <span>Chỉnh nhanh</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEqOpen(true)}
                        className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shrink-0 ${
                          eqSettings.enabled
                            ? 'bg-[#1665F8] text-white border-[#339BFF]'
                            : 'bg-white dark:bg-[#171C28] border-[#B3CFF5]/60 dark:border-[#2D3A54]'
                        }`}
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>EQ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSleepTimerOpen(true)}
                        className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shrink-0 ${
                          sleepTimerRemainingSeconds !== null
                            ? 'bg-[#4F46E5] text-white border-[#8DA2FF]'
                            : 'bg-white dark:bg-[#171C28] border-[#B3CFF5]/60 dark:border-[#2D3A54]'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Hẹn giờ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleSave(activeVideo.id)}
                        className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shrink-0 ${
                          savedIds.includes(activeVideo.id)
                            ? 'bg-[#1665F8] text-white border-[#339BFF]'
                            : 'bg-white dark:bg-[#171C28] border-[#B3CFF5]/60 dark:border-[#2D3A54]'
                        }`}
                      >
                        {savedIds.includes(activeVideo.id) ? (
                          <BookmarkCheck className="w-3.5 h-3.5" />
                        ) : (
                          <Bookmark className="w-3.5 h-3.5" />
                        )}
                        <span>{savedIds.includes(activeVideo.id) ? 'Đã lưu' : 'Xem sau'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsLooping((v) => !v)}
                        className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shrink-0 ${
                          isLooping
                            ? 'bg-[#1665F8] text-white border-[#339BFF]'
                            : 'bg-white dark:bg-[#171C28] border-[#B3CFF5]/60 dark:border-[#2D3A54]'
                        }`}
                      >
                        <Repeat className="w-3.5 h-3.5" />
                        <span>Lặp</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleShareActive}
                        className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#171C28] border border-[#B3CFF5]/60 dark:border-[#2D3A54] text-xs font-semibold flex items-center gap-1.5 shrink-0"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Chia sẻ</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Secondary Column: Tiếp theo | Bình luận */}
            {isPlayerExpanded && (
              <section className="px-3.5 lg:px-0 mt-4 lg:mt-0 space-y-3">
                <div className="flex items-center justify-between gap-2 p-1.5 rounded-2xl bg-[#E3EEFD] dark:bg-[#10131B] border border-[#B3CFF5]/60 dark:border-[#2D3A54]/60">
                  <div className="grid grid-cols-2 gap-1 flex-1">
                    {[
                      { id: 'upnext' as const, label: 'Tiếp theo' },
                      {
                        id: 'comments' as const,
                        label: `Bình luận (${activeVideo.comments?.length ?? 0})`,
                      },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setContentTab(t.id)}
                        className={`min-h-[36px] rounded-xl text-xs font-semibold transition-all ${
                          contentTab === t.id
                            ? 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white shadow-sm'
                            : 'text-[#465A7D] dark:text-[#9EB5D6]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {contentTab === 'upnext' ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-[#10131B] border border-[#B3CFF5]/60 dark:border-[#2D3A54]/60">
                      <span className="text-xs font-semibold text-[#0B162C] dark:text-[#F2F7FF]">
                        Tự phát video tiếp theo
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={prefs.autoplayNext}
                        onClick={() => setAutoplayNext(!prefs.autoplayNext)}
                        className={`relative w-11 h-6 rounded-full transition-colors ${
                          prefs.autoplayNext ? 'bg-[#1665F8]' : 'bg-slate-400/40 dark:bg-[#202738]'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            prefs.autoplayNext ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="space-y-2">
                      {upNextVideos.map((v) => (
                        <button
                          key={`next-${v.id}`}
                          type="button"
                          onClick={() => handleSelectVideo(v)}
                          className="w-full flex items-start gap-2.5 p-2 rounded-2xl bg-white dark:bg-[#10131B] border border-[#B3CFF5]/50 dark:border-[#2D3A54]/50 hover:border-[#339BFF] text-left transition-colors"
                        >
                          <div className="relative w-32 aspect-video rounded-xl overflow-hidden bg-black shrink-0">
                            <img
                              src={v.thumbnail}
                              alt={v.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover scale-115"
                            />
                            {v.durationText && (
                              <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white">
                                {v.durationText}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs sm:text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF] line-clamp-2 leading-snug">
                              {v.title}
                            </p>
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <ChannelAvatar
                                channelName={v.channelName}
                                avatarUrl={v.channelAvatar}
                                size="sm"
                              />
                              <span className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6] truncate">
                                {v.channelName}
                              </span>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <form onSubmit={handleAddComment} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={commentInput}
                        onChange={(e) => setCommentInput(e.target.value)}
                        placeholder="Viết bình luận của bạn..."
                        className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#10131B] border border-[#B3CFF5] dark:border-[#2D3A54] focus:border-[#339BFF] focus:outline-none text-xs text-[#0B162C] dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={!commentInput.trim()}
                        aria-label="Gửi bình luận"
                        className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#339BFF] to-[#0A39D6] disabled:opacity-45 text-white flex items-center justify-center shrink-0"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>

                    <div className="space-y-2.5">
                      {(activeVideo.comments || []).length === 0 ? (
                        <p className="text-xs text-center text-[#465A7D] dark:text-[#9EB5D6] py-6">
                          Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ cảm nghĩ!
                        </p>
                      ) : (
                        (activeVideo.comments || []).map((c) => (
                          <div
                            key={c.id}
                            className="p-3 rounded-2xl bg-white dark:bg-[#10131B] border border-[#B3CFF5]/50 dark:border-[#2D3A54]/50"
                          >
                            <div className="flex items-center justify-between text-[11px] text-[#465A7D] dark:text-[#9EB5D6] mb-1">
                              <span className="font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                                {c.author}
                              </span>
                              <span>{c.timeAgo}</span>
                            </div>
                            <p className="text-xs text-[#0B162C] dark:text-[#D6EAFF] leading-relaxed">
                              {c.text}
                            </p>
                            <div className="mt-1.5 flex items-center gap-1 text-[11px] text-[#465A7D] dark:text-[#9EB5D6]">
                              <ThumbsUp className="w-3 h-3" />
                              <span>{c.likes}</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Mobile One-Handed iOS Liquid Glass Bottom Player Dock */}
          {isPlayerExpanded && (
            <div className="lg:hidden fixed bottom-3 left-3.5 right-3.5 z-30 flex justify-center pointer-events-none">
              <div className="pointer-events-auto liquid-glass w-full max-w-[430px] px-2 py-1.5 rounded-[30px] flex items-center justify-around gap-1">
                {[
                  {
                    label: 'Thu gọn',
                    icon: <ChevronDown className="w-4 h-4" />,
                    onClick: () => setMiniCollapsed(true),
                  },
                  {
                    label: 'Tập trung',
                    icon: <Focus className="w-4 h-4" />,
                    onClick: () => setPureFocusMode(true),
                  },
                  {
                    label: 'Chỉnh nhanh',
                    icon: <SlidersHorizontal className="w-4 h-4" />,
                    onClick: () => setQuickSettingsOpen(true),
                  },
                  {
                    label: isAudioOnly ? 'Hiện hình' : 'Nghe nhạc',
                    icon: isAudioOnly ? <Video className="w-4 h-4" /> : <Headphones className="w-4 h-4" />,
                    onClick: () => setIsAudioOnly((v) => !v),
                  },
                ].map((act) => (
                  <button
                    key={act.label}
                    type="button"
                    onClick={act.onClick}
                    className="flex-1 min-h-[48px] rounded-[22px] flex flex-col items-center justify-center gap-0.5 text-[#145CF0] dark:text-white/90 hover:bg-white/15 active:scale-95 transition-all"
                  >
                    {act.icon}
                    <span className="text-[10px] font-semibold">{act.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Draggable Floating 3D Cobalt Shortcut Bubble Orb (expanded player) */}
          {isPlayerExpanded && (
            <FloatingShortcutBubble
              expanded={bubbleExpanded}
              onExpandedChange={setBubbleExpanded}
              isEqActive={eqSettings.enabled}
              isAudioOnly={isAudioOnly}
              playbackSpeed={prefs.playbackRate}
              isSleepTimerActive={sleepTimerRemainingSeconds !== null}
              isLooping={isLooping}
              isSaved={savedIds.includes(activeVideo.id)}
              opacityPercent={shieldPrefs.shortcutBubbleOpacityPercent}
              onOpenQuickSettings={() => setQuickSettingsOpen(true)}
              onOpenEq={() => setEqOpen(true)}
              onEnterPip={() => {
                setMiniCollapsed(true);
                showToast('Đã chuyển sang cửa sổ nổi thu gọn');
              }}
              onToggleAudioOnly={() => {
                setIsAudioOnly((v) => !v);
                showToast(isAudioOnly ? 'Đã hiện lại video' : 'Đã bật chế độ Chỉ nghe nhạc');
              }}
              onSelectSpeed={handleSpeedChange}
              onOpenSleepTimer={() => setSleepTimerOpen(true)}
              onToggleLoop={() => {
                setIsLooping((v) => !v);
                showToast(isLooping ? 'Đã tắt lặp lại' : 'Đã bật lặp lại video');
              }}
              onToggleSave={() => handleToggleSave(activeVideo.id)}
              onToggleFullscreen={() => playerRef.current?.toggleFullscreen()}
              onEnterPureFocusMode={() => setPureFocusMode(true)}
              onShare={handleShareActive}
            />
          )}

          {/* Pure Focus Mode Overlay Chrome */}
          {pureFocusMode && (
            <PureFocusChrome
              fitMode={prefs.fitMode}
              onToggleFit={() => toggleFitMode()}
              onExit={() => setPureFocusMode(false)}
            />
          )}
        </div>
      )}

      {/* ==================== MODAL SHEETS & DIALOGS ==================== */}
      <SpeedSettingsSheet
        open={quickSettingsOpen}
        onClose={() => setQuickSettingsOpen(false)}
        playbackRate={prefs.playbackRate}
        effectiveRate={rateInfo.effectiveRate}
        maxNativeRate={rateInfo.maxNativeRate}
        onPlaybackRateChange={handleSpeedChange}
        brightnessPercent={shieldPrefs.brightnessPercent}
        onBrightnessChange={(val) => updateShieldPrefs({ brightnessPercent: val })}
        volume={prefs.volume}
        userMuted={prefs.userMuted}
        onVolumeChange={handleVolumeChange}
        onMutedChange={handleMutedChange}
        fitMode={prefs.fitMode}
        onFitModeChange={setFitMode}
        eqEnabled={eqSettings.enabled}
        sleepTimerActive={sleepTimerRemainingSeconds !== null}
        ecoModeEnabled={shieldPrefs.ecoModeEnabled}
        onOpenEq={() => setEqOpen(true)}
        onOpenSleepTimer={() => setSleepTimerOpen(true)}
        onToggleEcoMode={() =>
          updateShieldPrefs({ ecoModeEnabled: !shieldPrefs.ecoModeEnabled })
        }
      />

      <AudioEqualizerSheet
        open={eqOpen}
        eq={eqSettings}
        onChange={setEqSettings}
        onClose={() => setEqOpen(false)}
      />

      <SleepTimerSheet
        open={sleepTimerOpen}
        remainingSeconds={sleepTimerRemainingSeconds}
        onSelectMinutes={(min) => {
          setSleepTimerRemainingSeconds(min === null ? null : min * 60);
          showToast(min === null ? 'Đã hủy hẹn giờ tắt' : `Đã hẹn giờ tắt sau ${min} phút`);
        }}
        onAddFiveMinutes={() => {
          setSleepTimerRemainingSeconds((prev) => (prev ?? 0) + 300);
          showToast('Đã thêm 5 phút hẹn giờ');
        }}
        onClose={() => setSleepTimerOpen(false)}
      />

      <PasteLinkDialog
        open={pasteLinkOpen}
        onClose={() => setPasteLinkOpen(false)}
        onSubmitLink={handleSubmitPasteLink}
      />

      <SearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectVideo={handleSelectVideo}
        savedIds={savedIds}
        onToggleSave={handleToggleSave}
      />

      {/* Subtle Floating Toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed top-[66px] left-1/2 -translate-x-1/2 z-[70] px-4 py-2 rounded-2xl bg-[#10131B]/92 dark:bg-[#172848]/95 text-white border border-[#339BFF]/45 text-xs font-semibold shadow-xl backdrop-blur-xl whitespace-nowrap max-w-[90vw] truncate"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
