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
  Bell,
  BellRing,
  ChevronRight,
} from 'lucide-react';
import {
  NONEPLAY_CATEGORIES,
  type ContentTab,
  type EqSettings,
  type FeedCategory,
  type MainNavTab,
  type ShieldPreferences,
  type VideoComment,
  type VideoItem,
  type VideoQualityPreference,
} from './types/video';
import { usePlayerPreferences } from './hooks/usePlayerPreferences';
import { useDisplayOptimization } from './hooks/useDisplayOptimization';
import { BrandMark, GlassIconButton } from './components/BrandMark';
import { ChannelAvatar } from './components/ChannelAvatar';
import { FloatingGlassDock, DesktopNavigationRail } from './components/FloatingGlassDock';
import { VideoFeedView, HorizontalDragStrip } from './components/VideoFeedView';
import { InteractivePlayerSheet } from './components/InteractivePlayerSheet';
import {
  PersistentYouTubePlayer,
  formatYouTubeQualityBadge,
  preloadYouTubeIframeAPI,
  type PersistentPlayerHandle,
} from './components/PersistentYouTubePlayer';
import { FloatingShortcutBubble } from './components/FloatingShortcutBubble';
import { SpeedSettingsSheet } from './components/SpeedSettingsSheet';
import { YouTubeScrubberBar } from './components/YouTubeScrubberBar';
import {
  AudioEqualizerSheet,
  SleepTimerSheet,
  PasteLinkDialog,
  PureFocusChrome,
  ShareVideoSheet,
} from './components/NonePlayUtilitySheets';
import { SearchOverlay } from './components/SearchOverlay';
import { LiquidGlassOptics } from './components/LiquidGlassOptics';
import { ChannelProfileView, type ChannelTarget } from './components/ChannelProfileView';
import {
  PrivacySecurityOverlays,
  LOCK_ACTIVE_STORAGE_KEY,
  PIN_HASH_STORAGE_KEY,
} from './components/PrivacyAndLegalSection';
import {
  clearGoogleAccessToken,
  formatGoogleAuthError,
  getYouTubeAccessToken,
  signInWithGoogle,
  signOutGoogle,
  subscribeGoogleAuthState,
  type GoogleUserProfile,
} from './lib/googleAuth';
import {
  fetchYouTubeAccountData,
  fetchYouTubePlaylistVideos,
  getAccountHistoryKey,
  getAccountSavedKey,
  readAccountSavedVideos,
  readAccountWatchHistory,
  writeAccountSavedVideos,
  writeAccountWatchHistory,
  YouTubeAuthExpiredError,
  type WatchedVideoRecord,
  type YouTubeAccountSnapshot,
  type YouTubeUserPlaylist,
} from './lib/youtubeAccount';
import { GoogleUserAvatar, HeaderGoogleAccountControl } from './components/GoogleAccountCard';
import {
  ShortsFeedView,
  type ShortsLaunchPayload,
  type ShortsTopic,
} from './components/ShortsFeedView';
import { OfflineIndicator, PWAInstallHeaderButton } from './components/PWAInstallControl';
import { useAndroidBackNavigation } from './hooks/useAndroidBackNavigation';
import { evaluateNavDoubleTap, type NavTapState } from './utils/navDoubleTap';

function mapCategoryToShortsTopic(cat: FeedCategory): ShortsTopic {
  switch (cat) {
    case 'music':
    case 'lofi':
      return 'music';
    case 'tech':
    case 'coding':
    case 'science':
      return 'tech';
    case 'travel':
      return 'travel';
    case 'podcast':
      return 'comedy';
    case 'trending':
    default:
      return 'trending';
  }
}

const SAVED_STORAGE_KEY = 'noneplay_saved_ids_v1';
const HISTORY_STORAGE_KEY = 'noneplay_history_ids_v1';
const SUBSCRIBED_CHANNELS_KEY = 'noneplay_subscribed_channels_v1';
const SHIELD_STORAGE_KEY = 'noneplay_shield_prefs_v1';
const SHORTS_FEATURE_MIGRATED_KEY = 'noneplay_shorts_enabled_v1';
const EQ_STORAGE_KEY = 'noneplay_eq_settings_v1';

const DEFAULT_SHIELD_PREFS: ShieldPreferences = {
  adBlockerEnabled: true,
  cosmeticFilterEnabled: true,
  hideShorts: false,
  focusMode: false,
  preferWebPlayer: false,
  backgroundPlayEnabled: true,
  ecoModeEnabled: false,
  darkMode: true,
  shortcutBubbleOpacityPercent: 85,
  brightnessPercent: 100,
  biometricLockEnabled: false,
  blurOnAppSwitch: false,
  feedAutoplayMode: 'always',
  refreshRateMode: 'adaptive',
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
    setVideoQuality,
  } = usePlayerPreferences();

  const [activeNav, setActiveNav] = useState<MainNavTab>('home');
  const [category, setCategory] = useState<FeedCategory>('trending');
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [homeShortsByTopic, setHomeShortsByTopic] = useState<
    Partial<Record<ShortsTopic, VideoItem[]>>
  >({});
  const [homeShortsLoading, setHomeShortsLoading] = useState(false);
  const [shortsLaunch, setShortsLaunch] = useState<ShortsLaunchPayload | null>(null);
  const [shortsRefreshSignal, setShortsRefreshSignal] = useState(0);
  const lastNavTapRef = useRef<NavTapState | null>(null);
  const [loadingAvatars, setLoadingAvatars] = useState<Record<string, boolean>>({});

  // Persistent per-account Watch Later & Watch History (100% real user actions, empty until used)
  const [savedVideosList, setSavedVideosList] = useState<VideoItem[]>(() =>
    readAccountSavedVideos(null)
  );
  const [watchHistory, setWatchHistory] = useState<WatchedVideoRecord[]>(() =>
    readAccountWatchHistory(null)
  );
  const savedIds = useMemo(() => savedVideosList.map((v) => v.id), [savedVideosList]);
  const [shieldPrefs, setShieldPrefs] = useState<ShieldPreferences>(() => {
    const stored = readStoredJson(SHIELD_STORAGE_KEY, DEFAULT_SHIELD_PREFS);
    let hideShorts = stored.hideShorts;
    try {
      if (!window.localStorage.getItem(SHORTS_FEATURE_MIGRATED_KEY)) {
        hideShorts = false;
        window.localStorage.setItem(SHORTS_FEATURE_MIGRATED_KEY, '1');
      }
    } catch {
      // ignore storage access issues
    }
    return {
      ...stored,
      hideShorts,
      brightnessPercent: 100,
    };
  });
  const [eqSettings, setEqSettings] = useState<EqSettings>(() =>
    readStoredJson(EQ_STORAGE_KEY, DEFAULT_EQ)
  );
  const displayProfile = useDisplayOptimization(
    shieldPrefs.refreshRateMode ?? 'adaptive',
    shieldPrefs.ecoModeEnabled
  );

  // Active player state (null initially so Home opens directly onto the NonePlay DiscoverScreen!)
  const [activeVideo, setActiveVideo] = useState<VideoItem | null>(null);
  const [miniCollapsed, setMiniCollapsed] = useState(false);
  const [pureFocusMode, setPureFocusMode] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackTime, setPlaybackTime] = useState(0);
  const [playbackDuration, setPlaybackDuration] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubPreviewTime, setScrubPreviewTime] = useState<number | null>(null);

  useEffect(() => {
    setPlaybackTime(0);
    setPlaybackDuration(0);
    setIsScrubbing(false);
    setScrubPreviewTime(null);
  }, [activeVideo?.id]);

  // Warm up YouTube IFrame API immediately on app load so opening any video auto-plays instantly
  useEffect(() => {
    preloadYouTubeIframeAPI();
  }, []);
  const [isAudioOnly, setIsAudioOnly] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  const [contentTab, setContentTab] = useState<ContentTab>('upnext');
  const [rateInfo, setRateInfo] = useState({ effectiveRate: 1, maxNativeRate: 2 });
  const [qualityInfo, setQualityInfo] = useState<{
    activeQuality: string;
    availableQualities: string[];
  }>({ activeQuality: 'hd2160', availableQualities: [] });

  // Sheets, Bubble, Dialogs & Comments
  const [bubbleExpanded, setBubbleExpanded] = useState(false);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const [eqOpen, setEqOpen] = useState(false);
  const [sleepTimerOpen, setSleepTimerOpen] = useState(false);
  const [pasteLinkOpen, setPasteLinkOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareTargetVideo, setShareTargetVideo] = useState<VideoItem | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeChannel, setActiveChannel] = useState<ChannelTarget | null>(null);
  const [subscribedChannels, setSubscribedChannels] = useState<ChannelTarget[]>(() => {
    const isSafeStoredImg = (u: unknown): string | null => {
      if (typeof u !== 'string' || !u || u.length > 500) return null;
      if (u.startsWith('/api/youtube/avatar-proxy?url=')) return u;
      try {
        const p = new URL(u);
        if (
          p.protocol === 'https:' &&
          !p.username &&
          !p.password &&
          (p.hostname === 'yt3.googleusercontent.com' ||
            p.hostname === 'yt3.ggpht.com' ||
            p.hostname === 'i.ytimg.com' ||
            p.hostname === 'i9.ytimg.com')
        ) {
          return p.toString();
        }
      } catch {
        return null;
      }
      return null;
    };

    try {
      const raw = localStorage.getItem(SUBSCRIBED_CHANNELS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed
            .filter((item): item is ChannelTarget => Boolean(item && typeof item.name === 'string'))
            .slice(0, 80)
            .map((item) => ({
              name: item.name.slice(0, 100),
              handle: typeof item.handle === 'string' ? item.handle.slice(0, 64) : undefined,
              channelId: typeof item.channelId === 'string' ? item.channelId.slice(0, 40) : undefined,
              avatar: isSafeStoredImg(item.avatar),
              bannerThumb: isSafeStoredImg(item.bannerThumb) || undefined,
            }));
        }
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [sleepTimerRemainingSeconds, setSleepTimerRemainingSeconds] = useState<number | null>(null);
  const [biometricLocked, setBiometricLocked] = useState<boolean>(() => {
    try {
      return Boolean(
        shieldPrefs.biometricLockEnabled && localStorage.getItem(LOCK_ACTIVE_STORAGE_KEY) === '1'
      );
    } catch {
      return false;
    }
  });
  const hiddenSinceRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      if (biometricLocked && shieldPrefs.biometricLockEnabled) {
        localStorage.setItem(LOCK_ACTIVE_STORAGE_KEY, '1');
      } else {
        localStorage.removeItem(LOCK_ACTIVE_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, [biometricLocked, shieldPrefs.biometricLockEnabled]);

  useEffect(() => {
    if (!shieldPrefs.biometricLockEnabled) {
      setBiometricLocked(false);
      hiddenSinceRef.current = null;
      return;
    }
    const onVisChange = () => {
      if (document.hidden) {
        hiddenSinceRef.current = Date.now();
      } else if (hiddenSinceRef.current && Date.now() - hiddenSinceRef.current >= 15000) {
        setBiometricLocked(true);
        hiddenSinceRef.current = null;
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, [shieldPrefs.biometricLockEnabled]);
  const [commentInput, setCommentInput] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [headerVisible, setHeaderVisible] = useState(true);
  const [googleUser, setGoogleUser] = useState<GoogleUserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Real YouTube Account Data (Subscriptions, Channel Uploads, Liked Videos, Playlists)
  const [ytAccountData, setYtAccountData] = useState<YouTubeAccountSnapshot | null>(null);
  const [ytSyncing, setYtSyncing] = useState(false);
  const [ytNeedsReauth, setYtNeedsReauth] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);
  const [selectedPlaylist, setSelectedPlaylist] = useState<YouTubeUserPlaylist | null>(null);
  const [selectedPlaylistVideos, setSelectedPlaylistVideos] = useState<VideoItem[]>([]);
  const [selectedPlaylistLoading, setSelectedPlaylistLoading] = useState(false);
  const [openSubscriptionsAllSignal, setOpenSubscriptionsAllSignal] = useState(0);

  const playerRef = useRef<PersistentPlayerHandle | null>(null);
  const hydratedIdsRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);
  const speedBeforeHoldRef = useRef<number | null>(null);
  const lastScrollYRef = useRef(0);
  const scrollDeltaAccRef = useRef(0);
  const ytSyncAbortRef = useRef<AbortController | null>(null);
  const playlistAbortRef = useRef<AbortController | null>(null);
  const activeUidRef = useRef<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2600);
  }, []);

  const syncYouTubeAccountData = useCallback(
    async (tokenOverride?: string | null) => {
      const token = tokenOverride ?? getYouTubeAccessToken();
      if (!token) {
        setYtNeedsReauth(true);
        return;
      }

      ytSyncAbortRef.current?.abort();
      const controller = new AbortController();
      ytSyncAbortRef.current = controller;

      setYtSyncing(true);
      setYtError(null);
      setYtNeedsReauth(false);

      try {
        const snapshot = await fetchYouTubeAccountData(token, controller.signal);
        if (controller.signal.aborted) return;
        setYtAccountData(snapshot);
        setYtNeedsReauth(false);
        setYtError(null);
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof YouTubeAuthExpiredError) {
          clearGoogleAccessToken();
          setYtNeedsReauth(true);
          setYtError(err.message);
        } else {
          setYtError(
            err instanceof Error
              ? err.message
              : 'Không thể đồng bộ dữ liệu YouTube lúc này. Vui lòng thử lại.'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setYtSyncing(false);
        }
      }
    },
    []
  );

  // Switch per-account Watch History & Watch Later cleanly whenever the signed-in Google UID changes
  useEffect(() => {
    const nextUid = googleUser?.uid ?? null;
    if (activeUidRef.current === nextUid) return;
    activeUidRef.current = nextUid;

    const acctHistory = readAccountWatchHistory(nextUid);
    const acctSaved = readAccountSavedVideos(nextUid);

    if (nextUid) {
      setWatchHistory(acctHistory);
      setSavedVideosList(acctSaved);
    } else {
      setWatchHistory(acctHistory);
      setSavedVideosList(acctSaved);
    }
  }, [googleUser?.uid]);

  useEffect(() => {
    let active = true;
    try {
      const unsubscribe = subscribeGoogleAuthState((user) => {
        if (!active) return;
        setGoogleUser(user);
        setAuthLoading(false);
        if (!user) {
          ytSyncAbortRef.current?.abort();
          playlistAbortRef.current?.abort();
          setYtAccountData(null);
          setYtSyncing(false);
          setYtNeedsReauth(false);
          setYtError(null);
          setSelectedPlaylist(null);
          setSelectedPlaylistVideos([]);
        } else {
          const token = getYouTubeAccessToken();
          if (token) {
            void syncYouTubeAccountData(token);
          } else {
            setYtNeedsReauth(true);
          }
        }
      });
      return () => {
        active = false;
        unsubscribe();
      };
    } catch {
      setAuthLoading(false);
      return () => {
        active = false;
      };
    }
  }, [syncYouTubeAccountData]);

  const handleGoogleSignIn = useCallback(async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const { profile } = await signInWithGoogle({ includeYouTubeScope: false });
      setGoogleUser(profile);
      setYtNeedsReauth(true);
      setYtError(null);
      showToast(`Chào mừng ${profile.displayName || profile.email || 'bạn'} đến với NonePlay`);
    } catch (error) {
      const msg = formatGoogleAuthError(error, false);
      setAuthError(msg);
      showToast(msg);
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const handleSyncYouTube = useCallback(async () => {
    const existingToken = getYouTubeAccessToken();
    if (existingToken && !ytNeedsReauth) {
      await syncYouTubeAccountData(existingToken);
      return;
    }
    setYtError(null);
    setAuthBusy(true);
    try {
      const { profile, accessToken } = await signInWithGoogle({
        includeYouTubeScope: true,
        forceConsent: true,
      });
      setGoogleUser(profile);
      if (accessToken) {
        await syncYouTubeAccountData(accessToken);
        showToast('Đã đồng bộ dữ liệu YouTube của tài khoản');
      } else {
        setYtNeedsReauth(true);
        showToast('Chưa nhận được mã truy cập YouTube. Vui lòng thử lại.');
      }
    } catch (error) {
      const msg = formatGoogleAuthError(error, true);
      setYtError(msg);
      showToast('Không thể đồng bộ quyền YouTube cho tài khoản này');
    } finally {
      setAuthBusy(false);
    }
  }, [ytNeedsReauth, syncYouTubeAccountData, showToast]);

  const handleOpenPlaylist = useCallback(
    async (playlist: YouTubeUserPlaylist) => {
      if (selectedPlaylist?.id === playlist.id) {
        setSelectedPlaylist(null);
        setSelectedPlaylistVideos([]);
        return;
      }
      const token = getYouTubeAccessToken();
      if (!token) {
        setYtNeedsReauth(true);
        showToast('Nhấn Đồng bộ YouTube để mở danh sách phát của bạn');
        return;
      }

      playlistAbortRef.current?.abort();
      const controller = new AbortController();
      playlistAbortRef.current = controller;

      setSelectedPlaylist(playlist);
      setSelectedPlaylistVideos([]);
      setSelectedPlaylistLoading(true);
      try {
        const items = await fetchYouTubePlaylistVideos(token, playlist.id, controller.signal);
        if (!controller.signal.aborted) {
          setSelectedPlaylistVideos(items);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof YouTubeAuthExpiredError) {
          clearGoogleAccessToken();
          setYtNeedsReauth(true);
          setYtError(err.message);
        }
        showToast('Không tải được danh sách phát. Vui lòng đồng bộ lại YouTube.');
      } finally {
        if (!controller.signal.aborted) {
          setSelectedPlaylistLoading(false);
        }
      }
    },
    [selectedPlaylist?.id, showToast]
  );

  const handleGoogleSignOut = useCallback(async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      ytSyncAbortRef.current?.abort();
      playlistAbortRef.current?.abort();
      await signOutGoogle();
      setGoogleUser(null);
      setYtAccountData(null);
      setYtNeedsReauth(false);
      setYtError(null);
      setSelectedPlaylist(null);
      setSelectedPlaylistVideos([]);
      showToast('Đã đăng xuất tài khoản Google');
    } catch {
      const msg = 'Không thể đăng xuất lúc này. Vui lòng thử lại.';
      setAuthError(msg);
      showToast(msg);
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  useEffect(() => {
    try {
      localStorage.setItem(SUBSCRIBED_CHANNELS_KEY, JSON.stringify(subscribedChannels));
    } catch {
      // ignore storage errors
    }
  }, [subscribedChannels]);

  const isChannelSubscribed = useCallback(
    (channelName: string) =>
      subscribedChannels.some(
        (c) => c.name.trim().toLowerCase() === channelName.trim().toLowerCase()
      ),
    [subscribedChannels]
  );

  const handleToggleSubscribe = useCallback(
    (channel: ChannelTarget) => {
      const key = channel.name.trim().toLowerCase();
      setSubscribedChannels((prev) => {
        const exists = prev.some((c) => c.name.trim().toLowerCase() === key);
        if (exists) {
          showToast(`Đã hủy đăng ký kênh ${channel.name}`);
          return prev.filter((c) => c.name.trim().toLowerCase() !== key);
        }
        showToast(`Đã đăng ký kênh ${channel.name}`);
        return [channel, ...prev];
      });
    },
    [showToast]
  );

  const handleOpenChannel = useCallback(
    (channel: ChannelTarget) => {
      setActiveChannel(channel);
      setBubbleExpanded(false);
      setPureFocusMode(false);
      if (activeVideo) {
        setMiniCollapsed(true);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setHeaderVisible(true);
    },
    [activeVideo]
  );

  // Sync NonePlay Light / Dark Sapphire theme with <html>.dark & Android PWA theme-color
  useEffect(() => {
    document.documentElement.classList.toggle('dark', shieldPrefs.darkMode);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', shieldPrefs.darkMode ? '#090B10' : '#EFF5FE');
    }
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

  // Persist per-account Watch Later & Watch History
  useEffect(() => {
    writeAccountSavedVideos(googleUser?.uid ?? null, savedVideosList);
  }, [googleUser?.uid, savedVideosList]);

  useEffect(() => {
    writeAccountWatchHistory(googleUser?.uid ?? null, watchHistory);
  }, [googleUser?.uid, watchHistory]);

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
            let resolvedAvatar: string | null = null;
            let resolvedName: string | undefined;
            let resolvedHandle: string | undefined;
            if (resp.ok) {
              const data = await resp.json();
              const resolved = data?.video || data;
              resolvedAvatar = resolved?.channelAvatar || null;
              resolvedName = resolved?.channelName;
              resolvedHandle = resolved?.channelHandle;
            }
            if (!resolvedAvatar && (item.channelHandle || item.channelId)) {
              const params = new URLSearchParams();
              if (item.channelHandle) params.set('handle', item.channelHandle);
              if (item.channelId) params.set('channelId', item.channelId);
              const chResp = await fetch(`/api/youtube/channel-avatar?${params.toString()}`);
              if (chResp.ok) {
                const chData = await chResp.json();
                resolvedAvatar = chData?.avatarUrl || null;
              }
            }
            if (!cancelled && resolvedAvatar) {
              setVideos((prev) =>
                prev.map((v) =>
                  v.id === item.id
                    ? {
                        ...v,
                        channelAvatar: resolvedAvatar,
                        channelName: resolvedName || v.channelName,
                        channelHandle: resolvedHandle || v.channelHandle,
                      }
                    : v
                )
              );
              setActiveVideo((curr) =>
                curr && curr.id === item.id
                  ? {
                      ...curr,
                      channelAvatar: resolvedAvatar,
                      channelName: resolvedName || curr.channelName,
                      channelHandle: resolvedHandle || curr.channelHandle,
                    }
                  : curr
              );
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

  const recordHistory = useCallback((video: VideoItem) => {
    setWatchHistory((prev) =>
      [
        { video, watchedAt: Date.now() },
        ...prev.filter((entry) => entry.video.id !== video.id),
      ].slice(0, 60)
    );
  }, []);

  const handleRemoveHistoryItem = useCallback(
    (videoId: string) => {
      setWatchHistory((prev) => prev.filter((entry) => entry.video.id !== videoId));
      showToast('Đã xóa video khỏi lịch sử xem');
    },
    [showToast]
  );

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
      recordHistory(video);

      // Call directly inside user gesture so audio unlocks & plays immediately if player is mounted
      playerRef.current?.loadVideoFromGesture(video.id);
    },
    [mergeVideoIntoCatalog, recordHistory]
  );

  const handleToggleSave = useCallback(
    (videoId: string) => {
      setSavedVideosList((prev) => {
        const exists = prev.some((v) => v.id === videoId);
        if (exists) {
          showToast('Đã bỏ khỏi danh sách Xem sau');
          return prev.filter((v) => v.id !== videoId);
        }
        const candidate =
          (activeVideo?.id === videoId ? activeVideo : null) ||
          videos.find((v) => v.id === videoId) ||
          Object.values(homeShortsByTopic)
            .flat()
            .find((v): v is VideoItem => Boolean(v && v.id === videoId)) ||
          ytAccountData?.subscriptionVideos.find((v) => v.id === videoId) ||
          ytAccountData?.likedVideos.find((v) => v.id === videoId) ||
          selectedPlaylistVideos.find((v) => v.id === videoId) ||
          watchHistory.find((r) => r.video.id === videoId)?.video || {
            id: videoId,
            title: 'Video YouTube',
            channelName: 'YouTube',
            channelAvatar: null,
            viewsText: '',
            publishedText: '',
            durationText: '',
            thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          };
        showToast('Đã lưu vào Xem sau');
        return [candidate, ...prev].slice(0, 80);
      });
    },
    [
      activeVideo,
      videos,
      homeShortsByTopic,
      ytAccountData,
      selectedPlaylistVideos,
      watchHistory,
      showToast,
    ]
  );

  const fetchCategoryVideos = useCallback(
    async (targetCat: FeedCategory, opts?: { prepend?: boolean; refresh?: boolean }) => {
      const meta = NONEPLAY_CATEGORIES.find((c) => c.id === targetCat);
      if (!meta) return;

      setFeedLoading(true);
      setFeedError(null);
      try {
        const refreshParam = opts?.refresh ? '&refresh=1' : '';
        const resp = await fetch(
          `/api/youtube/search?q=${encodeURIComponent(meta.query)}${refreshParam}`
        );
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
        const data = await resp.json();
        const fetched: VideoItem[] = Array.isArray(data?.results) ? data.results : [];
        if (fetched.length === 0) {
          setFeedError('Không tìm thấy video YouTube nào cho danh mục này lúc này.');
          return;
        }
        setVideos((prev) => {
          const existingMap = new Map(prev.map((p) => [p.id, p]));
          const tagged = fetched.map((item) => ({
            ...item,
            channelAvatar: item.channelAvatar || existingMap.get(item.id)?.channelAvatar || null,
            category: targetCat,
          }));
          const freshIds = new Set(tagged.map((item) => item.id));
          if (opts?.prepend) {
            return [...tagged, ...prev.filter((p) => !freshIds.has(p.id))];
          }
          return [...prev.filter((p) => !freshIds.has(p.id)), ...tagged];
        });
      } catch {
        setFeedError('Không thể kết nối tới YouTube lúc này. Vui lòng thử tải lại.');
      } finally {
        setFeedLoading(false);
      }
    },
    []
  );

  // Fetch real live YouTube videos immediately on initial startup
  useEffect(() => {
    void fetchCategoryVideos('trending', { prepend: true });
  }, [fetchCategoryVideos]);

  const activeHomeShortsTopic = useMemo(() => mapCategoryToShortsTopic(category), [category]);
  const activeHomeShorts = homeShortsByTopic[activeHomeShortsTopic] ?? [];

  const fetchHomeShorts = useCallback(
    async (targetTopic: ShortsTopic, opts?: { force?: boolean; refresh?: boolean }) => {
      if (!opts?.force && !opts?.refresh && (homeShortsByTopic[targetTopic]?.length ?? 0) > 0) {
        return;
      }
      setHomeShortsLoading(true);
      try {
        const refreshParam = opts?.refresh ? '&refresh=1' : '';
        const resp = await fetch(
          `/api/youtube/shorts?topic=${encodeURIComponent(targetTopic)}${refreshParam}`
        );
        if (resp.ok) {
          const data = await resp.json();
          const list: VideoItem[] = Array.isArray(data?.shorts) ? data.shorts : [];
          if (list.length > 0) {
            setHomeShortsByTopic((prev) => ({ ...prev, [targetTopic]: list }));
          }
        }
      } catch {
        // Keep honest empty shelf if upstream is unreachable
      } finally {
        setHomeShortsLoading(false);
      }
    },
    [homeShortsByTopic]
  );

  // Load real live YouTube Shorts for the Home shelf (just like YouTube Mobile)
  useEffect(() => {
    if (shieldPrefs.hideShorts) return;
    if ((homeShortsByTopic[activeHomeShortsTopic]?.length ?? 0) > 0) return;
    void fetchHomeShorts(activeHomeShortsTopic);
  }, [shieldPrefs.hideShorts, activeHomeShortsTopic, homeShortsByTopic, fetchHomeShorts]);

  const handleOpenHomeShort = useCallback(
    (short: VideoItem) => {
      if (isPlaying) {
        playerRef.current?.togglePlayPause();
      }
      if (activeVideo && !miniCollapsed) {
        setMiniCollapsed(true);
        setPureFocusMode(false);
      }
      setActiveChannel(null);
      setShortsLaunch({
        topic: activeHomeShortsTopic,
        shortId: short.id,
        shorts: activeHomeShorts.length > 0 ? activeHomeShorts : [short],
        launchKey: Date.now(),
      });
      setActiveNav('shorts');
      setHeaderVisible(true);
      window.scrollTo({ top: 0 });
    },
    [activeHomeShortsTopic, activeHomeShorts, isPlaying, activeVideo, miniCollapsed]
  );

  const handleOpenAllHomeShorts = useCallback(() => {
    if (isPlaying) {
      playerRef.current?.togglePlayPause();
    }
    if (activeVideo && !miniCollapsed) {
      setMiniCollapsed(true);
      setPureFocusMode(false);
    }
    setActiveChannel(null);
    setShortsLaunch({
      topic: activeHomeShortsTopic,
      shortId: activeHomeShorts[0]?.id,
      shorts: activeHomeShorts.length > 0 ? activeHomeShorts : undefined,
      launchKey: Date.now(),
    });
    setActiveNav('shorts');
    setHeaderVisible(true);
    window.scrollTo({ top: 0 });
  }, [activeHomeShortsTopic, activeHomeShorts, isPlaying, activeVideo, miniCollapsed]);

  const handleCategoryChange = useCallback(
    async (nextCat: FeedCategory) => {
      setCategory(nextCat);
      const existingCount = videos.filter((v) => v.category === nextCat).length;
      if (existingCount >= 4) return;
      await fetchCategoryVideos(nextCat);
    },
    [videos, fetchCategoryVideos]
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

  // Links opened or shared into the Android app
  useEffect(() => {
    const shell = window as Window & { __npPendingLink?: string };
    const openPending = () => {
      const link = shell.__npPendingLink;
      if (!link) return;
      delete shell.__npPendingLink;
      void handleSubmitPasteLink(link).then((problem) => problem && showToast(problem));
    };
    openPending();
    window.addEventListener('noneplay:link', openPending);
    return () => window.removeEventListener('noneplay:link', openPending);
  }, [handleSubmitPasteLink, showToast]);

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

  const handleVideoQualityChange = useCallback(
    (quality: VideoQualityPreference) => {
      setVideoQuality(quality);
      playerRef.current?.applyQuality(quality);
      showToast(
        quality === 'max'
          ? 'Độ phân giải: Luôn dùng mức cao nhất của YouTube (4K/8K)'
          : quality === 'auto'
            ? 'Độ phân giải: Tự động theo tốc độ mạng'
            : `Đã chọn độ phân giải ưu tiên ${formatYouTubeQualityBadge(quality)}`
      );
    },
    [setVideoQuality, showToast]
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

  const handleShareActive = useCallback(() => {
    if (!activeVideo) return;
    setShareOpen(true);
  }, [activeVideo]);

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVideo || !commentInput.trim()) return;
    const newComment: VideoComment = {
      id: `local-${Date.now()}`,
      author: googleUser?.displayName || 'Bạn',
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

  // Track viewport orientation so Landscape Fullscreen rotates 90deg seamlessly on portrait screens
  const [isPortraitViewport, setIsPortraitViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );

  useEffect(() => {
    const updateViewport = () => {
      setIsPortraitViewport(window.innerHeight > window.innerWidth);
    };
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
    };
  }, []);

  const shouldRotateLandscape = Boolean(pureFocusMode && isPortraitViewport);

  // Request native hardware landscape lock when entering fullscreen on mobile devices (graceful no-op on desktop)
  useEffect(() => {
    const orientationApi = (
      typeof screen !== 'undefined' ? screen.orientation : undefined
    ) as (ScreenOrientation & { lock?: (mode: string) => Promise<void>; unlock?: () => void }) | undefined;
    if (!orientationApi) return;

    if (pureFocusMode) {
      orientationApi.lock?.('landscape')?.catch?.(() => {});
    } else {
      try {
        orientationApi.unlock?.();
      } catch {
        // ignore unsupported browser unlock
      }
    }
  }, [pureFocusMode]);

  useEffect(() => {
    if (shieldPrefs.hideShorts && activeNav === 'shorts') {
      setActiveNav('home');
    }
  }, [shieldPrefs.hideShorts, activeNav]);

  // Android system Back gesture / hardware Back button handler
  useAndroidBackNavigation(
    {
      pureFocusMode,
      bubbleExpanded,
      quickSettingsOpen,
      eqOpen,
      sleepTimerOpen,
      pasteLinkOpen,
      shareOpen,
      searchOpen,
      isPlayerExpanded,
      hasActiveChannel: Boolean(activeChannel),
      activeNav,
    },
    (action) => {
      switch (action) {
        case 'exit_focus':
          setPureFocusMode(false);
          break;
        case 'close_bubble':
          setBubbleExpanded(false);
          break;
        case 'close_sleep_timer':
          setSleepTimerOpen(false);
          break;
        case 'close_eq':
          setEqOpen(false);
          break;
        case 'close_quick_settings':
          setQuickSettingsOpen(false);
          break;
        case 'close_paste_link':
          setPasteLinkOpen(false);
          break;
        case 'close_share':
          setShareOpen(false);
          break;
        case 'close_search':
          setSearchOpen(false);
          break;
        case 'minimize_player':
          setMiniCollapsed(true);
          break;
        case 'close_channel':
          setActiveChannel(null);
          break;
        case 'go_home':
          setActiveNav('home');
          break;
      }
    }
  );

  const handleSelectNav = useCallback(
    (tab: MainNavTab) => {
      const { shouldRefresh, nextTap } = evaluateNavDoubleTap(
        lastNavTapRef.current,
        tab,
        Date.now()
      );
      lastNavTapRef.current = nextTap;

      setActiveChannel(null);
      if (tab === 'shorts') {
        if (!shouldRefresh) {
          setShortsLaunch(null);
        }
        if (isPlaying) {
          playerRef.current?.togglePlayPause();
        }
      }
      if (tab === activeNav) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setHeaderVisible(true);
      } else {
        setActiveNav(tab);
        setHeaderVisible(true);
        window.scrollTo({ top: 0 });
      }
      if (activeVideo && !miniCollapsed) {
        setMiniCollapsed(true);
        setPureFocusMode(false);
      }

      if (shouldRefresh) {
        if (tab === 'home') {
          showToast('Đang làm mới video Trang chủ...');
          void Promise.all([
            fetchCategoryVideos(category, { prepend: true, refresh: true }),
            shieldPrefs.hideShorts
              ? Promise.resolve()
              : fetchHomeShorts(activeHomeShortsTopic, { force: true, refresh: true }),
          ]).then(() => {
            showToast('Đã làm mới video Trang chủ');
          });
        } else if (tab === 'shorts') {
          showToast('Đang làm mới video Shorts...');
          setShortsRefreshSignal((n) => n + 1);
        }
      }
    },
    [
      activeNav,
      activeVideo,
      miniCollapsed,
      isPlaying,
      category,
      shieldPrefs.hideShorts,
      activeHomeShortsTopic,
      fetchCategoryVideos,
      fetchHomeShorts,
      showToast,
    ]
  );

  // Lock BOTH html and body scroll while full-screen player or search overlay is open (eliminates double scrollbar completely)
  useEffect(() => {
    const shouldLock = Boolean(isPlayerExpanded || pureFocusMode || searchOpen);
    if (!shouldLock) return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, [isPlayerExpanded, pureFocusMode, searchOpen]);

  // Standard YouTube desktop keyboard shortcuts while watching expanded/fullscreen video
  useEffect(() => {
    if (!isPlayerExpanded && !pureFocusMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (
        searchOpen ||
        quickSettingsOpen ||
        eqOpen ||
        sleepTimerOpen ||
        pasteLinkOpen ||
        shareOpen ||
        bubbleExpanded
      ) {
        return;
      }

      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        playerRef.current?.togglePlayPause();
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        playerRef.current?.seekBy(-10);
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
        e.preventDefault();
        playerRef.current?.seekBy(10);
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        handleMutedChange(!prefs.userMuted);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setPureFocusMode((v) => !v);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (pureFocusMode) {
          setPureFocusMode(false);
        } else {
          setMiniCollapsed(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isPlayerExpanded,
    pureFocusMode,
    searchOpen,
    quickSettingsOpen,
    eqOpen,
    sleepTimerOpen,
    pasteLinkOpen,
    shareOpen,
    bubbleExpanded,
    prefs.userMuted,
    handleMutedChange,
  ]);

  return (
    <div className="min-h-[100dvh] flex liquid-glass-canvas text-[#0B162C] dark:text-[#F2F7FF] transition-colors duration-200">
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
        onSelectNav={handleSelectNav}
        onOpenAdd={() => setPasteLinkOpen(true)}
        googleUser={googleUser}
        hideShorts={shieldPrefs.hideShorts}
      />

      {/* Main Content Shell (Discover / Shorts / Subscriptions / You) */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Scroll-Reactive Top App Bar: YouTube iOS 26 Crystal-Clear Liquid Glass */}
        <header
          className={`sticky top-0 z-30 h-[50px] sm:h-[54px] px-3 sm:px-4 md:px-6 liquid-glass-bar border-b border-white/50 dark:border-white/10 flex items-center justify-between gap-2 sm:gap-3 will-change-transform transition-[transform,opacity] duration-250 ease-out ${
            headerVisible || (activeNav === 'shorts' && !activeChannel)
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

          <div className="flex items-center gap-1.5 sm:gap-2">
            <PWAInstallHeaderButton onNotify={showToast} />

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

            {/* Signed out: sign-in lives only in the "Bạn" tab, not in the top bar */}
            {googleUser && (
              <HeaderGoogleAccountControl
                user={googleUser}
                authLoading={authLoading}
                authBusy={authBusy}
                authError={authError}
                activeYouTab={activeNav === 'you'}
                onSignIn={handleGoogleSignIn}
                onSignOut={handleGoogleSignOut}
                onOpenYouTab={() => handleSelectNav('you')}
                onClearError={() => setAuthError(null)}
              />
            )}
          </div>
        </header>

        {/* Active Screen Body (Discover / Shorts / Subscriptions / You / Creator Channel) */}
        <main
          className={`flex-1 ${
            activeNav === 'shorts' && !activeChannel
              ? ''
              : activeVideo && miniCollapsed
                ? 'pb-44 lg:pb-12'
                : 'pb-28 lg:pb-10'
          }`}
        >
          {activeChannel ? (
            <ChannelProfileView
              channel={activeChannel}
              localVideos={videos}
              activeVideoId={activeVideo?.id ?? null}
              savedIds={savedIds}
              isSubscribed={isChannelSubscribed(activeChannel.name)}
              feedAutoplayMode={shieldPrefs.feedAutoplayMode}
              inlineAutoplaySuspended={Boolean(
                isPlayerExpanded ||
                  (activeVideo && isPlaying) ||
                  searchOpen ||
                  pasteLinkOpen ||
                  shareOpen ||
                  biometricLocked
              )}
              onToggleSubscribe={handleToggleSubscribe}
              onSelectVideo={handleSelectVideo}
              onToggleSave={handleToggleSave}
              onBack={() => setActiveChannel(null)}
              onToast={showToast}
            />
          ) : activeNav === 'shorts' ? (
            <ShortsFeedView
              key={shortsLaunch ? `launch-${shortsLaunch.launchKey}` : 'shorts-default'}
              initialLaunch={shortsLaunch}
              refreshSignal={shortsRefreshSignal}
              savedIds={savedIds}
              volume={prefs.volume}
              muted={prefs.userMuted}
              onVolumeChange={handleVolumeChange}
              onMutedChange={handleMutedChange}
              isChannelSubscribed={isChannelSubscribed}
              onToggleSubscribe={handleToggleSubscribe}
              onToggleSave={handleToggleSave}
              onOpenChannel={handleOpenChannel}
              onOpenFullPlayer={handleSelectVideo}
              onShareShort={(vid) => {
                setShareTargetVideo(vid);
                setShareOpen(true);
              }}
              onRecordHistory={recordHistory}
              onToast={showToast}
              suspended={Boolean(
                isPlayerExpanded ||
                  pureFocusMode ||
                  searchOpen ||
                  pasteLinkOpen ||
                  shareOpen ||
                  biometricLocked
              )}
            />
          ) : (
            <VideoFeedView
              activeNav={activeNav}
              category={category}
              headerVisible={headerVisible}
              onCategoryChange={handleCategoryChange}
              videos={videos}
              activeVideoId={activeVideo?.id ?? null}
              savedIds={savedIds}
              savedVideosList={savedVideosList}
              watchHistory={watchHistory}
              subscribedChannels={subscribedChannels}
              isChannelSubscribed={isChannelSubscribed}
              onToggleSubscribe={handleToggleSubscribe}
              loadingAvatars={loadingAvatars}
              feedLoading={feedLoading}
              feedError={feedError}
              homeShorts={activeHomeShorts}
              homeShortsLoading={homeShortsLoading}
              onOpenHomeShort={handleOpenHomeShort}
              onOpenAllShorts={handleOpenAllHomeShorts}
              shieldPrefs={shieldPrefs}
              autoplayNext={prefs.autoplayNext}
              videoQuality={prefs.videoQuality}
              displayProfile={displayProfile}
              inlineAutoplaySuspended={Boolean(
                isPlayerExpanded ||
                  (activeVideo && isPlaying) ||
                  searchOpen ||
                  pasteLinkOpen ||
                  shareOpen ||
                  biometricLocked
              )}
              sleepTimerRemainingSeconds={sleepTimerRemainingSeconds}
              googleUser={googleUser}
              authLoading={authLoading}
              authBusy={authBusy}
              authError={authError}
              ytAccountData={ytAccountData}
              ytSyncing={ytSyncing}
              ytNeedsReauth={ytNeedsReauth}
              ytError={ytError}
              selectedPlaylist={selectedPlaylist}
              selectedPlaylistVideos={selectedPlaylistVideos}
              selectedPlaylistLoading={selectedPlaylistLoading}
              onGoogleSignIn={handleGoogleSignIn}
              onGoogleSignOut={handleGoogleSignOut}
              onSyncYouTube={handleSyncYouTube}
              onOpenPlaylist={handleOpenPlaylist}
              onClosePlaylist={() => {
                setSelectedPlaylist(null);
                setSelectedPlaylistVideos([]);
              }}
              onRemoveHistoryItem={handleRemoveHistoryItem}
              onJumpToSubscriptionsAll={() => {
                setActiveNav('subscriptions');
                setOpenSubscriptionsAllSignal((n) => n + 1);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onJumpToHome={() => {
                setActiveNav('home');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              openSubscriptionsAllSignal={openSubscriptionsAllSignal}
              onUpdateShield={updateShieldPrefs}
              onSetAutoplayNext={setAutoplayNext}
              onSetVideoQuality={handleVideoQualityChange}
              onSelectVideo={handleSelectVideo}
              onOpenChannel={handleOpenChannel}
              onToggleSave={handleToggleSave}
              onClearHistory={() => {
                setWatchHistory([]);
                showToast('Đã xóa toàn bộ lịch sử xem');
              }}
              onOpenPasteLink={() => setPasteLinkOpen(true)}
              onOpenEq={() => setEqOpen(true)}
              onOpenSleepTimer={() => setSleepTimerOpen(true)}
              onTriggerLockNow={() => setBiometricLocked(true)}
              onResetAllData={() => {
                const currentUid = googleUser?.uid ?? null;
                if (googleUser) {
                  void signOutGoogle().catch(() => {});
                  setGoogleUser(null);
                }
                setYtAccountData(null);
                setSelectedPlaylist(null);
                setSelectedPlaylistVideos([]);
                try {
                  [
                    SAVED_STORAGE_KEY,
                    HISTORY_STORAGE_KEY,
                    getAccountHistoryKey(currentUid),
                    getAccountSavedKey(currentUid),
                    getAccountHistoryKey(null),
                    getAccountSavedKey(null),
                    SUBSCRIBED_CHANNELS_KEY,
                    SHIELD_STORAGE_KEY,
                    EQ_STORAGE_KEY,
                    LOCK_ACTIVE_STORAGE_KEY,
                    PIN_HASH_STORAGE_KEY,
                    'noneplay_shortcut_dock_v2',
                    'noneplay_prefs_v1',
                  ].forEach((k) => window.localStorage.removeItem(k));
                } catch {
                  // ignore
                }
                setSavedVideosList([]);
                setWatchHistory([]);
                setSubscribedChannels([]);
                setShieldPrefs(DEFAULT_SHIELD_PREFS);
                setEqSettings(DEFAULT_EQ);
                setActiveVideo(null);
                setActiveChannel(null);
                setMiniCollapsed(false);
                setPureFocusMode(false);
                setBiometricLocked(false);
                setSleepTimerRemainingSeconds(null);
                setActiveNav('home');
                showToast('Đã xóa toàn bộ dữ liệu cục bộ và đặt lại NonePlay');
              }}
              onToast={showToast}
              onRefreshFeed={async () => {
                if (activeNav === 'subscriptions') {
                  if (googleUser) {
                    await handleSyncYouTube();
                    return;
                  }
                  const firstSub = subscribedChannels[0];
                  if (firstSub) {
                    try {
                      const resp = await fetch(
                        `/api/youtube/search?q=${encodeURIComponent(`${firstSub.name} mới nhất`)}`
                      );
                      if (resp.ok) {
                        const data = await resp.json();
                        const fetched: VideoItem[] = Array.isArray(data?.results) ? data.results : [];
                        if (fetched.length > 0) {
                          setVideos((prev) => {
                            const freshIds = new Set(fetched.map((i) => i.id));
                            return [...fetched, ...prev.filter((p) => !freshIds.has(p.id))];
                          });
                        }
                      }
                    } catch {
                      // ignore offline errors
                    }
                  }
                  return;
                }
                await Promise.all([
                  fetchCategoryVideos(category, { prepend: true, refresh: true }),
                  shieldPrefs.hideShorts
                    ? Promise.resolve()
                    : fetchHomeShorts(activeHomeShortsTopic, { force: true, refresh: true }),
                ]);
                // Retry hydrating any video still missing a real channel avatar
                videos.forEach((v) => {
                  if (!v.channelAvatar) hydratedIdsRef.current.delete(v.id);
                });
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Floating Frosted-Glass Capsule Bottom Dock */}
      {!isPlayerExpanded && !pureFocusMode && (
        <FloatingGlassDock
          activeNav={activeNav}
          onSelectNav={handleSelectNav}
          onOpenAdd={() => setPasteLinkOpen(true)}
          googleUser={googleUser}
          hideShorts={shieldPrefs.hideShorts}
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
                : 'fixed inset-0 z-40 liquid-glass-canvas overflow-y-auto no-scrollbar'
          }
        >
          {/* Expanded Top Bar (YouTube iOS 26 Liquid Glass) */}
          {isPlayerExpanded && (
            <div className="sticky top-0 z-30 h-[52px] px-3 md:px-6 liquid-glass-bar border-b border-white/45 dark:border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <GlassIconButton
                  size="sm"
                  onClick={() => {
                    setMiniCollapsed(true);
                    setBubbleExpanded(false);
                  }}
                  aria-label="Thu gọn video dạng cửa sổ nhỏ"
                  title="Thu nhỏ video"
                >
                  <ChevronDown className="w-5 h-5" />
                </GlassIconButton>
                <BrandMark className="w-7 h-7 hidden sm:flex" />
                <button
                  type="button"
                  onClick={() =>
                    handleOpenChannel({
                      name: activeVideo.channelName,
                      handle: activeVideo.channelHandle,
                      avatar: activeVideo.channelAvatar,
                      bannerThumb: activeVideo.thumbnail,
                    })
                  }
                  className="font-display text-sm font-bold truncate text-[#0B162C] dark:text-[#F2F7FF] hover:text-[#145CF0] dark:hover:text-[#38D4FF] transition-colors flex items-center gap-0.5 min-w-0"
                  title={`Vào kênh ${activeVideo.channelName}`}
                >
                  <span className="truncate">{activeVideo.channelName}</span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-65 shrink-0" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setQuickSettingsOpen(true)}
                  title="Độ phân giải YouTube & Chỉnh nhanh"
                  className="liquid-glass-orb min-h-[36px] px-2.5 rounded-full font-mono text-[11px] font-bold tabular-nums text-[#044A73] dark:text-[#7FD9FF] active:scale-95 transition-transform"
                >
                  {formatYouTubeQualityBadge(
                    qualityInfo.activeQuality ||
                      (prefs.videoQuality === 'max' ? 'max' : prefs.videoQuality)
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setQuickSettingsOpen(true)}
                  className="liquid-glass-orb min-h-[36px] px-3 rounded-full font-mono text-xs font-bold tabular-nums text-[#145CF0] dark:text-[#38D4FF] active:scale-95 transition-transform"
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

          {/* Main Player Grid (or Rotated Aspect-Ratio Landscape Fullscreen, or Floating Mini-Player) */}
          <div
            className={
              pureFocusMode
                ? 'flex items-center justify-center overflow-hidden bg-black'
                : miniCollapsed
                  ? ''
                  : 'max-w-[1520px] mx-auto lg:px-6 lg:py-5 pb-28 lg:pb-10 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_356px] xl:grid-cols-[minmax(0,1fr)_396px] lg:gap-6 items-start'
            }
            style={
              pureFocusMode
                ? shouldRotateLandscape
                  ? {
                      width: '100dvh',
                      height: '100vw',
                      flexShrink: 0,
                      transform: 'rotate(90deg)',
                      transformOrigin: 'center center',
                      transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }
                  : {
                      width: '100vw',
                      height: '100dvh',
                      flexShrink: 0,
                    }
                : undefined
            }
          >
            {/* Primary Column: Persistent Video Stage + Metadata + Controls */}
            <div
              className={
                pureFocusMode
                  ? 'flex items-center justify-center overflow-hidden'
                  : 'min-w-0'
              }
              style={
                pureFocusMode
                  ? prefs.fitMode === 'fill'
                    ? { width: '100%', height: '100%' }
                    : shouldRotateLandscape
                      ? {
                          width: 'min(100dvh, calc(100vw * 16 / 9))',
                          height: 'min(100vw, calc(100dvh * 9 / 16))',
                        }
                      : {
                          width: 'min(100vw, calc(100dvh * 16 / 9))',
                          height: 'min(100dvh, calc(100vw * 9 / 16))',
                        }
                  : undefined
              }
            >
              <InteractivePlayerSheet
                video={activeVideo}
                fitMode={prefs.fitMode}
                miniCollapsed={miniCollapsed && !pureFocusMode}
                isFullscreenMode={pureFocusMode}
                isRotatedLandscape={shouldRotateLandscape}
                hideCollapsedBanner={true}
                isPlaying={isPlaying}
                currentTime={playbackTime}
                duration={playbackDuration}
                brightnessPercent={shieldPrefs.brightnessPercent}
                volumePercent={prefs.userMuted ? 0 : prefs.volume}
                onMiniCollapsedChange={(collapsed) => {
                  setMiniCollapsed(collapsed);
                  if (collapsed) setBubbleExpanded(false);
                }}
                onFitModeChange={setFitMode}
                onTogglePlayPause={() => playerRef.current?.togglePlayPause()}
                onSeekBy={(sec) => playerRef.current?.seekBy(sec)}
                onSeekTo={(sec) => {
                  setPlaybackTime(sec);
                  playerRef.current?.seekTo(sec);
                }}
                onScrubPreviewChange={(previewSec) => {
                  setScrubPreviewTime(previewSec);
                  setIsScrubbing(previewSec !== null);
                }}
                onHoldSpeedChange={handleHoldSpeedChange}
                onBrightnessChange={(val) => updateShieldPrefs({ brightnessPercent: val })}
                onVolumeChange={handleVolumeChange}
                onEnterPureFocus={() => setPureFocusMode(true)}
                onExitPureFocus={() => setPureFocusMode(false)}
                onNext={handlePlayNext}
                onClose={() => {
                  setActiveVideo(null);
                  setMiniCollapsed(false);
                  setPureFocusMode(false);
                }}
                onGestureToast={showToast}
              >
                {({ liveZoomScale, isGestureActive }) => (
                  <div className={pureFocusMode ? 'relative w-full h-full' : 'relative w-full'}>
                    <PersistentYouTubePlayer
                      ref={playerRef}
                      videoId={activeVideo.id}
                      title={activeVideo.title}
                      thumbnail={activeVideo.thumbnail}
                      fitMode={prefs.fitMode}
                      playerMode={prefs.playerMode}
                      playbackRate={prefs.playbackRate}
                      preferredQuality={prefs.videoQuality}
                      progressPollMs={displayProfile.progressPollMs}
                      volume={prefs.volume}
                      userMuted={prefs.userMuted}
                      isMini={miniCollapsed && !pureFocusMode}
                      isLandscapeFullscreen={pureFocusMode}
                      liveZoomScale={liveZoomScale}
                      isGestureActive={isGestureActive}
                      onPlayingChange={setIsPlaying}
                      onProgressChange={(current, duration) => {
                        if (!isScrubbing) {
                          setPlaybackTime(current);
                        }
                        if (duration > 0) {
                          setPlaybackDuration(duration);
                        }
                      }}
                      onUserMutedChange={handleMutedChange}
                      onVideoEnded={handleVideoEnded}
                      onRateCapChange={setRateInfo}
                      onQualityStateChange={setQualityInfo}
                    />

                    {/* Audio-Only Liquid Glass Cover (keeps iframe audio playing smoothly!) */}
                    {isAudioOnly && !miniCollapsed && (
                      <div className="absolute inset-0 z-20 bg-[#070B14]/75 backdrop-blur-2xl flex items-center justify-center p-4">
                        <div className="liquid-glass-hud rounded-[24px] px-5 py-4 flex flex-col items-center justify-center text-center max-w-xs w-full">
                          <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] border border-white/55 text-white flex items-center justify-center shadow-xl mb-2.5">
                            <Headphones className="w-7 h-7" />
                          </div>
                          <p className="font-display text-sm font-bold text-white line-clamp-1">
                            Đang phát chế độ Chỉ nghe nhạc
                          </p>
                          <p className="text-xs text-white/75 mt-1 line-clamp-1">
                            {activeVideo.channelName} • Tiết kiệm pin
                          </p>
                          <button
                            type="button"
                            onClick={() => setIsAudioOnly(false)}
                            className="liquid-glass-orb mt-3.5 min-h-[36px] px-4 rounded-full text-xs font-semibold text-white flex items-center gap-1.5 active:scale-95 transition-transform"
                          >
                            <Video className="w-4 h-4" />
                            <span>Hiện lại khung hình</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </InteractivePlayerSheet>

              {/* Expanded Video External Timeline Scrubber, Metadata, Channel Logo, Mode Switcher & Transport Bar */}
              {isPlayerExpanded && (
                <div className="px-3.5 lg:px-0 pt-1.5 space-y-3.5">
                  {/* Tactile YouTube-Style Timeline Scrubber (1:1 drag, tap-to-seek, Liquid Glass preview bubble) */}
                  <YouTubeScrubberBar
                    currentTime={playbackTime}
                    duration={playbackDuration}
                    previewTime={scrubPreviewTime}
                    onSeekTo={(targetSec) => {
                      setPlaybackTime(targetSec);
                      playerRef.current?.seekTo(targetSec);
                    }}
                    onScrubStateChange={(scrubbing, previewSec) => {
                      setIsScrubbing(scrubbing);
                      setScrubPreviewTime(previewSec);
                    }}
                  />

                  <div>
                    <h1 className="font-display text-base sm:text-lg font-bold text-[#0B162C] dark:text-[#F2F7FF] leading-snug">
                      {activeVideo.title}
                    </h1>
                    <p className="mt-1 text-xs text-[#465A7D] dark:text-[#9EB5D6]">
                      {[activeVideo.viewsText, activeVideo.publishedText].filter(Boolean).join(' • ')}
                    </p>
                  </div>

                  {/* Channel Row + Subscribe + iOS 26 Liquid Glass Transport Controls */}
                  <div className="liquid-glass-surface flex flex-col gap-3 p-3 rounded-2xl">
                    <div className="flex items-center justify-between gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenChannel({
                            name: activeVideo.channelName,
                            handle: activeVideo.channelHandle,
                            avatar: activeVideo.channelAvatar,
                            bannerThumb: activeVideo.thumbnail,
                          })
                        }
                        title={`Vào kênh ${activeVideo.channelName}`}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left group active:scale-[0.99] transition-transform"
                      >
                        <ChannelAvatar
                          channelName={activeVideo.channelName}
                          avatarUrl={activeVideo.channelAvatar}
                          size="lg"
                          loading={Boolean(loadingAvatars[activeVideo.id])}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF] truncate flex items-center gap-1 group-hover:text-[#145CF0] dark:group-hover:text-[#38D4FF] transition-colors">
                            <span className="truncate">{activeVideo.channelName}</span>
                            <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
                          </p>
                          <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] truncate">
                            {activeVideo.channelHandle || 'Kênh YouTube chính thức'}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleToggleSubscribe({
                            name: activeVideo.channelName,
                            handle: activeVideo.channelHandle,
                            avatar: activeVideo.channelAvatar,
                            bannerThumb: activeVideo.thumbnail,
                          })
                        }
                        className={`min-h-[34px] px-3 rounded-full text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-95 transition-all ${
                          isChannelSubscribed(activeVideo.channelName)
                            ? 'liquid-glass-orb text-[#0B162C] dark:text-white'
                            : 'bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white border border-white/55 shadow-sm'
                        }`}
                      >
                        {isChannelSubscribed(activeVideo.channelName) ? (
                          <>
                            <BellRing className="w-3.5 h-3.5 text-[#38D4FF]" />
                            <span>Đã đăng ký</span>
                          </>
                        ) : (
                          <>
                            <Bell className="w-3.5 h-3.5" />
                            <span>Đăng ký</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex items-center justify-center sm:justify-start gap-1.5">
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

                  {/* Mode Switcher: Chế độ chuẩn | Chế độ đầy đủ + Quick Actions (Liquid Glass) */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="liquid-glass-surface inline-flex p-1 rounded-full">
                      {[
                        { id: 'standard' as const, label: 'Chế độ chuẩn' },
                        { id: 'full' as const, label: 'Chế độ đầy đủ' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPlayerMode(m.id)}
                          className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold transition-all ${
                            prefs.playerMode === m.id
                              ? 'liquid-glass-pill text-[#0B4FD6] dark:text-white font-bold'
                              : 'text-[#465A7D] dark:text-white/75'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    <HorizontalDragStrip className="flex items-center gap-1.5 py-0.5 w-full sm:w-auto sm:flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleMutedChange(!prefs.userMuted)}
                        className="liquid-glass-orb min-h-[36px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
                      >
                        {prefs.userMuted ? (
                          <VolumeX className="w-3.5 h-3.5 text-[#D92D4A]" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-[#145CF0] dark:text-[#38D4FF]" />
                        )}
                        <span>{prefs.userMuted ? 'Đã tắt loa' : `${prefs.volume}%`}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleShareActive}
                        className="liquid-glass-orb min-h-[36px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
                      >
                        <Share2 className="w-3.5 h-3.5 text-[#145CF0] dark:text-[#38D4FF]" />
                        <span>Chia sẻ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setQuickSettingsOpen(true)}
                        className="liquid-glass-orb min-h-[36px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-[#145CF0] dark:text-[#38D4FF]" />
                        <span>Chỉnh nhanh</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEqOpen(true)}
                        className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 transition-all ${
                          eqSettings.enabled
                            ? 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white shadow-sm'
                            : 'liquid-glass-orb'
                        }`}
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>EQ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSleepTimerOpen(true)}
                        className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 transition-all ${
                          sleepTimerRemainingSeconds !== null
                            ? 'bg-gradient-to-br from-[#8DA2FF] to-[#4F46E5] text-white shadow-sm'
                            : 'liquid-glass-orb'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Hẹn giờ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleSave(activeVideo.id)}
                        className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 transition-all ${
                          savedIds.includes(activeVideo.id)
                            ? 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white shadow-sm'
                            : 'liquid-glass-orb'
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
                        className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 transition-all ${
                          isLooping
                            ? 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white shadow-sm'
                            : 'liquid-glass-orb'
                        }`}
                      >
                        <Repeat className="w-3.5 h-3.5" />
                        <span>Lặp</span>
                      </button>
                    </HorizontalDragStrip>
                  </div>
                </div>
              )}
            </div>

            {/* Secondary Column: Tiếp theo | Bình luận */}
            {isPlayerExpanded && (
              <section className="px-3.5 lg:px-0 mt-4 lg:mt-0 space-y-3">
                <div className="liquid-glass-surface flex items-center justify-between gap-2 p-1.5 rounded-full">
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
                        className={`min-h-[36px] rounded-full text-xs font-semibold transition-all ${
                          contentTab === t.id
                            ? 'liquid-glass-pill text-[#0B4FD6] dark:text-white font-bold'
                            : 'text-[#465A7D] dark:text-white/75'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {contentTab === 'upnext' ? (
                  <div className="space-y-2.5">
                    <div className="liquid-glass-surface flex items-center justify-between px-3.5 py-2.5 rounded-2xl">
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
                          className="liquid-glass-surface w-full flex items-start gap-2.5 p-2 rounded-2xl hover:brightness-105 text-left transition-all"
                        >
                          <div className="relative w-32 aspect-video rounded-xl overflow-hidden bg-black shrink-0">
                            <img
                              src={v.thumbnail}
                              alt={v.title}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                            {v.durationText && (
                              <span className="liquid-glass-hud absolute bottom-1 right-1 px-1.5 py-0.5 rounded-full text-[10px] font-mono text-white">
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
                      <GoogleUserAvatar
                        user={googleUser}
                        size="sm"
                        className="ring-1 ring-white/40"
                      />
                      <input
                        type="text"
                        value={commentInput}
                        onChange={(e) => setCommentInput(e.target.value)}
                        placeholder="Viết bình luận của bạn..."
                        className="liquid-glass-surface flex-1 min-h-[42px] px-3.5 rounded-full focus:ring-2 focus:ring-[#339BFF]/70 focus:outline-none text-xs text-[#0B162C] dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={!commentInput.trim()}
                        aria-label="Gửi bình luận"
                        className="w-10 h-10 rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] disabled:opacity-45 text-white flex items-center justify-center shrink-0 shadow-md"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>

                    <div className="space-y-2.5">
                      {(activeVideo.comments || []).length === 0 ? (
                        <p className="liquid-glass-surface rounded-2xl text-xs text-center text-[#465A7D] dark:text-[#9EB5D6] py-6 px-4">
                          Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ cảm nghĩ!
                        </p>
                      ) : (
                        (activeVideo.comments || []).map((c) => (
                          <div
                            key={c.id}
                            className="liquid-glass-surface p-3 rounded-2xl"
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
            <div className="lg:hidden fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-3.5 right-3.5 z-30 flex justify-center pointer-events-none">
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

          {/* Landscape Fullscreen / Pure Focus Overlay Chrome */}
          {pureFocusMode && (
            <PureFocusChrome
              fitMode={prefs.fitMode}
              isRotatedLandscape={shouldRotateLandscape}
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
        videoQuality={prefs.videoQuality}
        activeQuality={qualityInfo.activeQuality}
        availableQualities={qualityInfo.availableQualities}
        onVideoQualityChange={handleVideoQualityChange}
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
        onSelectSeconds={(seconds, toastLabel) => {
          setSleepTimerRemainingSeconds(seconds);
          showToast(toastLabel);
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

      <ShareVideoSheet
        open={shareOpen}
        video={shareTargetVideo ?? activeVideo}
        currentTime={shareTargetVideo ? 0 : playbackTime}
        onClose={() => {
          setShareOpen(false);
          setShareTargetVideo(null);
        }}
        onToast={showToast}
      />

      <SearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectVideo={handleSelectVideo}
        savedIds={savedIds}
        onToggleSave={handleToggleSave}
      />

      {/* Crystal-Clear YouTube iOS 26 Liquid Glass Toast (auto-rotates cleanly in landscape fullscreen!) */}
      {toastMessage && (
        shouldRotateLandscape ? (
          <div className="pointer-events-none fixed inset-y-0 right-4 z-[70] flex items-center justify-center">
            <div
              role="status"
              className="liquid-glass-hud px-4 py-2 rounded-full text-white text-xs font-semibold whitespace-nowrap max-w-[76dvh] truncate origin-center rotate-90 flex items-center gap-2"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#38D4FF] shrink-0" />
              <span className="truncate">{toastMessage}</span>
            </div>
          </div>
        ) : (
          <div
            role="status"
            className="pointer-events-none liquid-glass-toast fixed top-[64px] left-1/2 -translate-x-1/2 z-[70] px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap max-w-[90vw] flex items-center gap-2 animate-spring-pop"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#339BFF] dark:bg-[#38D4FF] shrink-0" />
            <span className="truncate">{toastMessage}</span>
          </div>
        )
      )}
      <PrivacySecurityOverlays
        blurOnAppSwitch={shieldPrefs.blurOnAppSwitch}
        biometricLocked={biometricLocked}
        googleUser={googleUser}
        onUnlockBiometric={() => {
          setBiometricLocked(false);
          showToast('Đã mở khóa NonePlay thành công');
        }}
        onEmergencyResetData={() => {
          const currentUid = googleUser?.uid ?? null;
          if (googleUser) {
            void signOutGoogle().catch(() => {});
            setGoogleUser(null);
          }
          setYtAccountData(null);
          setSelectedPlaylist(null);
          setSelectedPlaylistVideos([]);
          try {
            [
              SAVED_STORAGE_KEY,
              HISTORY_STORAGE_KEY,
              getAccountHistoryKey(currentUid),
              getAccountSavedKey(currentUid),
              getAccountHistoryKey(null),
              getAccountSavedKey(null),
              SUBSCRIBED_CHANNELS_KEY,
              SHIELD_STORAGE_KEY,
              EQ_STORAGE_KEY,
              LOCK_ACTIVE_STORAGE_KEY,
              PIN_HASH_STORAGE_KEY,
              'noneplay_shortcut_dock_v2',
              'noneplay_prefs_v1',
              'noneplay_supporter_receipts_v1',
              'noneplay_feedback_log_v1',
            ].forEach((k) => window.localStorage.removeItem(k));
          } catch {
            // ignore
          }
          setSavedVideosList([]);
          setWatchHistory([]);
          setSubscribedChannels([]);
          setShieldPrefs(DEFAULT_SHIELD_PREFS);
          setEqSettings(DEFAULT_EQ);
          setActiveVideo(null);
          setActiveChannel(null);
          setBiometricLocked(false);
          setActiveNav('home');
          showToast('Đã xóa toàn bộ dữ liệu cá nhân và đặt lại khóa NonePlay');
        }}
      />
      <OfflineIndicator />
    </div>
  );
}
