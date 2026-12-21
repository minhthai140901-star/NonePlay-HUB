import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Plus,
  Play,
  Bookmark,
  BookmarkCheck,
  Clock,
  Shield,
  Sliders,
  Moon,
  Sun,
  Trash2,
  CheckCircle2,
  ArrowLeft,
  Bell,
  BellRing,
  ChevronRight,
  ArrowUpDown,
  Wifi,
  WifiOff,
  Signal,
  Sparkles,
  Monitor,
  Compass,
} from 'lucide-react';
import {
  NONEPLAY_CATEGORIES,
  type FeedAutoplayMode,
  type FeedCategory,
  type MainNavTab,
  type RefreshRateMode,
  type ShieldPreferences,
  type VideoItem,
  type VideoQualityPreference,
} from '../types/video';
import type { DisplayProfile } from '../hooks/useDisplayOptimization';
import { ChannelAvatar } from './ChannelAvatar';
import type { ChannelTarget } from './ChannelProfileView';
import { GlassIconButton } from './BrandMark';
import { PullToRefresh } from './PullToRefresh';
import { PrivacyAndLegalSection } from './PrivacyAndLegalSection';
import {
  InlineFeedPreviewOverlay,
  useFeedAutoplayFocus,
  useNetworkAutoplayStatus,
} from './FeedAutoplayPreview';
import type { GoogleUserProfile } from '../lib/googleAuth';
import type {
  WatchedVideoRecord,
  YouTubeAccountSnapshot,
  YouTubeUserPlaylist,
} from '../lib/youtubeAccount';
import { GoogleAccountBanner, GoogleSignInButton } from './GoogleAccountCard';
import {
  YouTubeMobileAccountShelves,
  YouTubeSyncPromptBar,
} from './YouTubeAccountShelves';
import { HomeShortsShelf } from './HomeShortsShelf';

interface VideoFeedViewProps {
  activeNav: MainNavTab;
  category: FeedCategory;
  headerVisible?: boolean;
  onCategoryChange: (cat: FeedCategory) => void;
  videos: VideoItem[];
  activeVideoId: string | null;
  savedIds: string[];
  savedVideosList: VideoItem[];
  watchHistory: WatchedVideoRecord[];
  subscribedChannels?: ChannelTarget[];
  isChannelSubscribed?: (channelName: string) => boolean;
  onToggleSubscribe?: (channel: ChannelTarget) => void;
  loadingAvatars: Record<string, boolean>;
  feedLoading: boolean;
  feedError?: string | null;
  homeShorts?: VideoItem[];
  homeShortsLoading?: boolean;
  onOpenHomeShort?: (short: VideoItem) => void;
  onOpenAllShorts?: () => void;
  shieldPrefs: ShieldPreferences;
  autoplayNext: boolean;
  videoQuality: VideoQualityPreference;
  displayProfile: DisplayProfile;
  inlineAutoplaySuspended?: boolean;
  sleepTimerRemainingSeconds: number | null;
  googleUser?: GoogleUserProfile | null;
  authLoading?: boolean;
  authBusy?: boolean;
  authError?: string | null;
  ytAccountData?: YouTubeAccountSnapshot | null;
  ytSyncing?: boolean;
  ytNeedsReauth?: boolean;
  ytError?: string | null;
  selectedPlaylist?: YouTubeUserPlaylist | null;
  selectedPlaylistVideos?: VideoItem[];
  selectedPlaylistLoading?: boolean;
  onGoogleSignIn?: () => void;
  onGoogleSignOut?: () => void;
  onSyncYouTube?: () => void;
  onOpenPlaylist?: (playlist: YouTubeUserPlaylist) => void;
  onClosePlaylist?: () => void;
  onRemoveHistoryItem?: (videoId: string) => void;
  onJumpToSubscriptionsAll?: () => void;
  onJumpToHome?: () => void;
  openSubscriptionsAllSignal?: number;
  onUpdateShield: (patch: Partial<ShieldPreferences>) => void;
  onSetAutoplayNext: (v: boolean) => void;
  onSetVideoQuality: (q: VideoQualityPreference) => void;
  onSelectVideo: (video: VideoItem) => void;
  onOpenChannel: (channel: ChannelTarget) => void;
  onToggleSave: (videoId: string) => void;
  onClearHistory: () => void;
  onOpenPasteLink: () => void;
  onOpenEq: () => void;
  onOpenSleepTimer: () => void;
  onTriggerLockNow: () => void;
  onResetAllData: () => void;
  onToast: (message: string) => void;
  onRefreshFeed: () => Promise<void> | void;
}

/**
 * Horizontal scroll strip supporting native touch swipe, desktop mouse click-and-drag,
 * mouse wheel scrolling, and natural YouTube-mobile edge-feather fade masks so off-screen
 * items smoothly dissolve instead of clipping abruptly.
 */
export const HorizontalDragStrip: React.FC<{
  className?: string;
  fadeEdges?: boolean;
  children: React.ReactNode;
}> = ({ className = '', fadeEdges = true, children }) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    dragged: boolean;
  }>({ active: false, startX: 0, startScrollLeft: 0, dragged: false });
  const suppressClickUntilRef = useRef(0);
  const [fadeState, setFadeState] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });

  const syncFadeEdges = useCallback(() => {
    const el = scrollerRef.current;
    if (!el || !fadeEdges) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const left = el.scrollLeft > 4;
    const right = maxScroll > 4 && el.scrollLeft < maxScroll - 4;
    setFadeState((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right }
    );
  }, [fadeEdges]);

  useEffect(() => {
    syncFadeEdges();
    const el = scrollerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => syncFadeEdges());
    ro.observe(el);
    return () => ro.disconnect();
  }, [syncFadeEdges, children]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !scrollerRef.current) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: scrollerRef.current.scrollLeft,
      dragged: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active || !scrollerRef.current) return;
    const dx = e.clientX - st.startX;
    if (Math.abs(dx) > 5) {
      st.dragged = true;
    }
    if (st.dragged) {
      e.preventDefault();
      scrollerRef.current.scrollLeft = st.startScrollLeft - dx;
      syncFadeEdges();
    }
  };

  const finishDrag = () => {
    const st = dragStateRef.current;
    if (!st.active) return;
    if (st.dragged) {
      suppressClickUntilRef.current = Date.now() + 220;
    }
    st.active = false;
    st.dragged = false;
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() < suppressClickUntilRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollerRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
      syncFadeEdges();
    }
  };

  const maskGradient = !fadeEdges
    ? undefined
    : fadeState.left && fadeState.right
      ? 'linear-gradient(to right, transparent 0%, #000 22px, #000 calc(100% - 26px), transparent 100%)'
      : fadeState.left
        ? 'linear-gradient(to right, transparent 0%, #000 22px, #000 100%)'
        : fadeState.right
          ? 'linear-gradient(to right, #000 0%, #000 calc(100% - 26px), transparent 100%)'
          : undefined;

  return (
    <div
      ref={scrollerRef}
      data-no-pull="true"
      onScroll={syncFadeEdges}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={finishDrag}
      onMouseLeave={finishDrag}
      onClickCapture={handleClickCapture}
      onWheel={handleWheel}
      style={
        maskGradient
          ? {
              maskImage: maskGradient,
              WebkitMaskImage: maskGradient,
            }
          : undefined
      }
      className={`overflow-x-auto no-scrollbar touch-pan-x select-none cursor-grab active:cursor-grabbing ${className}`}
    >
      {children}
    </div>
  );
};

export const VideoFeedView: React.FC<VideoFeedViewProps> = ({
  activeNav,
  category,
  headerVisible = true,
  onCategoryChange,
  videos,
  activeVideoId,
  savedIds,
  savedVideosList,
  watchHistory,
  subscribedChannels = [],
  isChannelSubscribed,
  onToggleSubscribe,
  loadingAvatars,
  feedLoading,
  feedError = null,
  homeShorts = [],
  homeShortsLoading = false,
  onOpenHomeShort,
  onOpenAllShorts,
  shieldPrefs,
  autoplayNext,
  videoQuality,
  displayProfile,
  inlineAutoplaySuspended = false,
  sleepTimerRemainingSeconds,
  googleUser = null,
  authLoading = false,
  authBusy = false,
  authError = null,
  ytAccountData = null,
  ytSyncing = false,
  ytNeedsReauth = false,
  ytError = null,
  selectedPlaylist = null,
  selectedPlaylistVideos = [],
  selectedPlaylistLoading = false,
  onGoogleSignIn,
  onGoogleSignOut,
  onSyncYouTube,
  onOpenPlaylist,
  onClosePlaylist,
  onRemoveHistoryItem,
  onJumpToSubscriptionsAll,
  onJumpToHome,
  openSubscriptionsAllSignal = 0,
  onUpdateShield,
  onSetAutoplayNext,
  onSetVideoQuality,
  onSelectVideo,
  onOpenChannel,
  onToggleSave,
  onClearHistory,
  onOpenPasteLink,
  onOpenEq,
  onOpenSleepTimer,
  onTriggerLockNow,
  onResetAllData,
  onToast,
  onRefreshFeed,
}) => {
  const [selectedSubChannel, setSelectedSubChannel] = useState<string>('ALL');
  const [allSubscriptionsOpen, setAllSubscriptionsOpen] = useState(false);
  const [subSortMode, setSubSortMode] = useState<'recent' | 'az'>('recent');
  const [librarySubTab, setLibrarySubTab] = useState<'history' | 'saved' | 'liked' | 'shield'>('history');
  const [previewMuted, setPreviewMuted] = useState(true);
  const [homeTopRowCount, setHomeTopRowCount] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    if (window.innerWidth >= 1536) return 4;
    if (window.innerWidth >= 1024) return 3;
    if (window.innerWidth >= 640) return 2;
    return 1;
  });
  const lastSubAllSignalRef = useRef(openSubscriptionsAllSignal);

  useEffect(() => {
    const updateCols = () => {
      if (window.innerWidth >= 1536) setHomeTopRowCount(4);
      else if (window.innerWidth >= 1024) setHomeTopRowCount(3);
      else if (window.innerWidth >= 640) setHomeTopRowCount(2);
      else setHomeTopRowCount(1);
    };
    updateCols();
    window.addEventListener('resize', updateCols);
    return () => window.removeEventListener('resize', updateCols);
  }, []);

  if (openSubscriptionsAllSignal !== lastSubAllSignalRef.current) {
    lastSubAllSignalRef.current = openSubscriptionsAllSignal;
    if (openSubscriptionsAllSignal > 0 && !allSubscriptionsOpen) {
      setAllSubscriptionsOpen(true);
    }
  }

  const networkStatus = useNetworkAutoplayStatus();
  const feedAutoplayMode: FeedAutoplayMode = shieldPrefs.feedAutoplayMode ?? 'always';
  const canInlineAutoplay =
    !inlineAutoplaySuspended &&
    !feedLoading &&
    networkStatus.allowedForMode(feedAutoplayMode);

  const listSignature = `${activeNav}|${category}|${selectedSubChannel}|${allSubscriptionsOpen}|${librarySubTab}|${videos.length}|${ytAccountData?.syncedAt ?? 0}`;
  const { focusedVideoId, registerCardRef } = useFeedAutoplayFocus(canInlineAutoplay, listSignature);

  const cycleFeedAutoplayMode = () => {
    const order: FeedAutoplayMode[] = ['always', 'wifi', 'off'];
    const next = order[(order.indexOf(feedAutoplayMode) + 1) % order.length];
    onUpdateShield({ feedAutoplayMode: next });
    if (next === 'always') {
      onToast('Tự phát khi lướt: Luôn bật (Wi-Fi & Dữ liệu di động)');
    } else if (next === 'wifi') {
      onToast('Tự phát khi lướt: Chỉ khi có Wi-Fi');
    } else {
      onToast('Đã tắt tự động phát khi lướt danh sách');
    }
  };

  const hasSyncedYouTubeSubs = Boolean(googleUser && ytAccountData);

  const uniqueChannels = useMemo(() => {
    const map = new Map<string, ChannelTarget & { newItemCount?: number }>();
    if (googleUser && ytAccountData?.subscriptions) {
      ytAccountData.subscriptions.forEach((ch) => {
        const key = ch.name.trim().toLowerCase();
        if (!map.has(key)) {
          map.set(key, ch);
        }
      });
    }
    if (!hasSyncedYouTubeSubs) {
      subscribedChannels.forEach((ch) => {
        const key = ch.name.trim().toLowerCase();
        if (!map.has(key)) {
          map.set(key, ch);
        }
      });
      // Only enrich avatars/handles of channels the user has genuinely subscribed to
      videos.forEach((v) => {
        const key = v.channelName.trim().toLowerCase();
        const existing = map.get(key);
        if (existing) {
          map.set(key, {
            ...existing,
            avatar: existing.avatar || v.channelAvatar,
            handle: existing.handle || v.channelHandle,
            bannerThumb: existing.bannerThumb || v.thumbnail,
          });
        }
      });
    }
    return Array.from(map.values());
  }, [googleUser, ytAccountData, hasSyncedYouTubeSubs, videos, subscribedChannels]);

  const savedVideos = savedVideosList;
  const historyVideos = useMemo(() => watchHistory.map((r) => r.video), [watchHistory]);
  const likedVideos = ytAccountData?.likedVideos ?? [];

  const homeVideos = useMemo(() => {
    if (category === 'trending') {
      return videos.filter((v) => !v.category || v.category === 'trending');
    }
    return videos.filter((v) => v.category === category);
  }, [videos, category]);

  const subscriptionSourceVideos = useMemo(() => {
    if (hasSyncedYouTubeSubs) {
      return ytAccountData?.subscriptionVideos ?? [];
    }
    if (subscribedChannels.length === 0) {
      return [];
    }
    const subKeys = new Set(subscribedChannels.map((c) => c.name.trim().toLowerCase()));
    return videos.filter((v) => subKeys.has(v.channelName.trim().toLowerCase()));
  }, [hasSyncedYouTubeSubs, ytAccountData, videos, subscribedChannels]);

  const subscriptionVideos = useMemo(() => {
    if (selectedSubChannel === 'ALL') return subscriptionSourceVideos;
    return subscriptionSourceVideos.filter(
      (v) => v.channelName.trim().toLowerCase() === selectedSubChannel.trim().toLowerCase()
    );
  }, [subscriptionSourceVideos, selectedSubChannel]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const renderVideoCard = (video: VideoItem) => {
    const isSaved = savedIds.includes(video.id);
    const isCurrent = activeVideoId === video.id;
    const isInlinePreview = focusedVideoId === video.id;

    return (
      <article
        key={video.id}
        ref={registerCardRef(video.id)}
        className="liquid-glass-card group flex flex-col rounded-[20px] overflow-hidden transition-transform duration-200 hover:brightness-[1.03]"
      >
        {/* 16:9 Thumbnail / Live YouTube-Mobile Autoplay Preview Stage */}
        <div className="relative w-full aspect-video bg-[#0A0B10] overflow-hidden">
          <button
            type="button"
            onClick={() => onSelectVideo(video)}
            className="relative w-full h-full block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B95FF]"
          >
            <img
              src={video.thumbnail}
              alt={video.title}
              referrerPolicy="no-referrer"
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            />
            <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/65 to-transparent" />

            {video.durationText && (
              <span
                className={`absolute bottom-2 right-2 px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold tabular-nums ${
                  video.durationText === 'LIVE'
                    ? 'bg-[#1665F8]/90 backdrop-blur-md text-white border border-white/35'
                    : 'liquid-glass-hud text-white'
                }`}
              >
                {video.durationText}
              </span>
            )}

            {isCurrent && (
              <span className="liquid-glass-hud absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold text-white flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#38D4FF] animate-pulse" />
                <span>Đang phát</span>
              </span>
            )}

            {!isInlinePreview && (
              <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <div className="liquid-glass-hud w-12 h-12 rounded-full text-white flex items-center justify-center">
                  <Play className="w-5 h-5 fill-white translate-x-0.5" />
                </div>
              </div>
            )}
          </button>

          {/* Autoplaying YouTube-Mobile Inline Feed Preview when scrolled into view */}
          {isInlinePreview && (
            <InlineFeedPreviewOverlay
              videoId={video.id}
              title={video.title}
              muted={previewMuted}
              onToggleMute={() => setPreviewMuted((m) => !m)}
              onOpenFullVideo={() => onSelectVideo(video)}
            />
          )}
        </div>

        {/* Metadata Row inside Liquid Glass Video Card */}
        <div className="flex items-start gap-2.5 sm:gap-3 px-3 pt-2.5 pb-3">
          <button
            type="button"
            onClick={() =>
              onOpenChannel({
                name: video.channelName,
                handle: video.channelHandle,
                avatar: video.channelAvatar,
                bannerThumb: video.thumbnail,
              })
            }
            aria-label={`Mở kênh ${video.channelName}`}
            title={`Vào kênh ${video.channelName}`}
            className="shrink-0 mt-0.5 rounded-full hover:scale-105 active:scale-95 transition-transform"
          >
            <ChannelAvatar
              channelName={video.channelName}
              avatarUrl={video.channelAvatar}
              size="md"
              loading={Boolean(loadingAvatars[video.id])}
            />
          </button>

          <button
            type="button"
            onClick={() => onSelectVideo(video)}
            className="flex-1 min-w-0 text-left"
          >
            <h2 className="font-display text-[15px] font-semibold text-[#0B162C] dark:text-[#F2F7FF] leading-snug line-clamp-2 group-hover:text-[#145CF0] dark:group-hover:text-[#3B95FF] transition-colors">
              {video.title}
            </h2>
            <p className="mt-0.5 text-xs text-[#465A7D] dark:text-[#9EB5D6] truncate">
              {[video.channelName, video.viewsText, video.publishedText].filter(Boolean).join(' • ')}
            </p>
          </button>

          <GlassIconButton
            size="sm"
            selected={isSaved}
            onClick={() => onToggleSave(video.id)}
            aria-label={isSaved ? 'Đã lưu' : 'Xem sau'}
          >
            {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
          </GlassIconButton>
        </div>
      </article>
    );
  };

  // ==================== TAB 1: TRANG CHỦ (DiscoverScreen) ====================
  if (activeNav === 'home') {
    return (
      <PullToRefresh onRefresh={onRefreshFeed} className="w-full max-w-[1600px] mx-auto">
        {/* Pinned Category Filter Strip: YouTube iOS 26 Crystal-Clear Liquid Glass */}
        <div
          className={`sticky top-[50px] sm:top-[54px] z-20 liquid-glass-bar border-b border-white/50 dark:border-white/10 py-2 will-change-transform transition-transform duration-250 ease-out ${
            headerVisible ? 'translate-y-0' : '-translate-y-[50px] sm:-translate-y-[54px]'
          }`}
        >
          <HorizontalDragStrip className="flex items-center gap-2 py-0.5 px-3 sm:px-4 md:px-6">
            <button
              type="button"
              onClick={onOpenPasteLink}
              aria-label="Dán đường dẫn YouTube"
              title="Dán đường dẫn YouTube"
              className="liquid-glass-orb w-9 h-9 rounded-full shrink-0 text-[#0B162C] dark:text-white/90 flex items-center justify-center hover:brightness-110 active:scale-90 transition-all"
            >
              <Plus className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={cycleFeedAutoplayMode}
              title="Đổi chế độ tự phát khi lướt (Wi-Fi / 4G-5G / Tắt)"
              className={`min-h-[36px] px-3 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all active:scale-95 ${
                feedAutoplayMode !== 'off'
                  ? 'liquid-glass-pill text-[#0B4FD6] dark:text-[#7FD9FF]'
                  : 'liquid-glass-orb text-[#465A7D] dark:text-white/65'
              }`}
            >
              {feedAutoplayMode === 'always' ? (
                <Signal className="w-3.5 h-3.5 shrink-0" />
              ) : feedAutoplayMode === 'wifi' ? (
                <Wifi className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {feedAutoplayMode === 'always'
                  ? 'Tự phát: Wi-Fi & 4G'
                  : feedAutoplayMode === 'wifi'
                    ? 'Tự phát: Chỉ Wi-Fi'
                    : 'Tự phát: Tắt'}
              </span>
            </button>

            {NONEPLAY_CATEGORIES.map((cat) => {
              const selected = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onCategoryChange(cat.id)}
                  className={`min-h-[36px] px-3.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all active:scale-95 ${
                    selected
                      ? 'liquid-glass-pill text-[#0B4FD6] dark:text-white font-bold'
                      : 'liquid-glass-orb text-[#33486B] dark:text-white/80 hover:brightness-110'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </HorizontalDragStrip>
        </div>

        {/* Active Sleep Timer Banner */}
        {sleepTimerRemainingSeconds !== null && (
          <div className="px-3 md:px-6 pt-2.5">
            <button
              type="button"
              onClick={onOpenSleepTimer}
              className="liquid-glass-surface w-full px-3.5 py-2.5 rounded-2xl text-[#282099] dark:text-[#DDE3FF] text-xs font-semibold flex items-center gap-2 active:scale-[0.99] transition-transform"
            >
              <Clock className="w-4 h-4 text-[#4F46E5] dark:text-[#8DA2FF]" />
              <span className="tabular-nums">
                Hẹn giờ tắt: Tự dừng sau {formatTimer(sleepTimerRemainingSeconds)}
              </span>
            </button>
          </div>
        )}

        {/* Loading skeleton cards on category switch */}
        {feedLoading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-y-4 sm:gap-x-4 md:gap-x-5 sm:px-4 md:px-6 pt-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="animate-pulse flex flex-col">
                <div className="w-full aspect-video sm:rounded-[14px] bg-[#D6E4FA] dark:bg-[#171C28]" />
                <div className="flex items-start gap-3 px-3 sm:px-0.5 pt-2.5">
                  <div className="w-10 h-10 rounded-full bg-[#D6E4FA] dark:bg-[#171C28] shrink-0" />
                  <div className="flex-1 space-y-2 pt-0.5">
                    <div className="h-3.5 rounded bg-[#D6E4FA] dark:bg-[#171C28] w-11/12" />
                    <div className="h-3 rounded bg-[#D6E4FA] dark:bg-[#171C28] w-2/3" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 4-Tier Responsive Liquid Glass Feed Grid + YouTube-Mobile Shorts Shelf */}
        {homeVideos.length > 0 ? (
          <div className="pt-3 sm:pt-4 pb-6 space-y-4 sm:space-y-5">
            {/* Top row: 1 featured video on phone (just like YouTube Mobile), 1 full balanced row on tablet/desktop */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4 md:gap-5 px-3 sm:px-4 md:px-6">
              {homeVideos
                .slice(0, shieldPrefs.hideShorts ? homeVideos.length : homeTopRowCount)
                .map(renderVideoCard)}
            </div>

            {/* YouTube-Mobile Shorts Shelf embedded directly in the Home feed */}
            {!shieldPrefs.hideShorts && (homeShortsLoading || homeShorts.length > 0) && (
              <HomeShortsShelf
                shorts={homeShorts}
                loading={homeShortsLoading}
                savedIds={savedIds}
                onOpenShort={(short) => onOpenHomeShort?.(short)}
                onOpenAllShorts={() => onOpenAllShorts?.()}
                onToggleSave={onToggleSave}
              />
            )}

            {/* Remaining live YouTube videos below the Shorts shelf */}
            {!shieldPrefs.hideShorts && homeVideos.length > homeTopRowCount && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4 md:gap-5 px-3 sm:px-4 md:px-6">
                {homeVideos.slice(homeTopRowCount).map(renderVideoCard)}
              </div>
            )}
          </div>
        ) : !feedLoading ? (
          <div className="space-y-4 pb-6">
            {!shieldPrefs.hideShorts && (homeShortsLoading || homeShorts.length > 0) && (
              <div className="pt-3">
                <HomeShortsShelf
                  shorts={homeShorts}
                  loading={homeShortsLoading}
                  savedIds={savedIds}
                  onOpenShort={(short) => onOpenHomeShort?.(short)}
                  onOpenAllShorts={() => onOpenAllShorts?.()}
                  onToggleSave={onToggleSave}
                />
              </div>
            )}
            <div className="px-4 py-12 flex justify-center">
              <div className="liquid-glass-card rounded-[24px] p-6 max-w-md w-full text-center space-y-3">
                <p className="font-display text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                  {feedError || 'Chưa tải được danh sách video từ YouTube.'}
                </p>
                <button
                  type="button"
                  onClick={() => void onRefreshFeed()}
                  className="inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold bg-gradient-to-r from-[#339BFF] to-[#1665F8] text-white shadow-[0_6px_18px_rgba(22,101,248,0.38)] active:scale-95 transition"
                >
                  Thử tải lại
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </PullToRefresh>
    );
  }

  // ==================== TAB 2: ĐĂNG KÝ (SubscriptionsScreen) ====================
  if (activeNav === 'subscriptions') {
    const channelLatestVideoMap = new Map<string, VideoItem>();
    subscriptionSourceVideos.forEach((v) => {
      const key = v.channelName.trim().toLowerCase();
      if (!channelLatestVideoMap.has(key)) {
        channelLatestVideoMap.set(key, v);
      }
    });

    const sortedAllChannels =
      subSortMode === 'az'
        ? [...uniqueChannels].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
        : uniqueChannels;

    const activeSelectedChannelObj =
      selectedSubChannel === 'ALL'
        ? null
        : uniqueChannels.find(
            (c) => c.name.trim().toLowerCase() === selectedSubChannel.trim().toLowerCase()
          ) ?? null;

    // Dedicated YouTube-Mobile "Tất cả" view: Full Subscribed Channels List + Latest Videos
    if (allSubscriptionsOpen) {
      return (
        <PullToRefresh onRefresh={onRefreshFeed} className="w-full max-w-[1600px] mx-auto pb-8">
          {/* Sticky YouTube-Mobile Sub-Header */}
          <div className="sticky top-[50px] sm:top-[54px] z-20 liquid-glass-bar border-b border-white/45 dark:border-white/10 px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setAllSubscriptionsOpen(false)}
                aria-label="Quay lại Kênh đã đăng ký"
                className="liquid-glass-orb w-9 h-9 rounded-full flex items-center justify-center text-[#0B162C] dark:text-white shrink-0 active:scale-90 transition-transform"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-[15px] sm:text-base font-bold text-[#0B162C] dark:text-[#F2F7FF] truncate">
                  Tất cả kênh đăng ký
                </h1>
                <p className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6] leading-tight">
                  {sortedAllChannels.length} kênh • {subscriptionSourceVideos.length} video mới nhất
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSubSortMode((m) => (m === 'recent' ? 'az' : 'recent'))}
              className="liquid-glass-orb min-h-[34px] px-3 rounded-full text-xs font-semibold text-[#145CF0] dark:text-[#7FD9FF] flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span>{subSortMode === 'recent' ? 'Mới nhất' : 'A – Z'}</span>
            </button>
          </div>

          <div className="px-3 sm:px-4 md:px-6 pt-4 space-y-6">
            {googleUser && (
              <YouTubeSyncPromptBar
                syncing={ytSyncing}
                needsReauth={ytNeedsReauth}
                error={ytError}
                hasSyncedData={Boolean(ytAccountData)}
                onSync={() => onSyncYouTube?.()}
              />
            )}

            {/* Section 1: Danh sách kênh đã đăng ký (YouTube mobile channel rows) */}
            <section aria-label="Danh sách các kênh đã đăng ký" className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-display text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                  Danh sách kênh ({sortedAllChannels.length})
                </h2>
                <span className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6]">
                  Chạm kênh để vào trang chủ sở hữu
                </span>
              </div>

              {sortedAllChannels.length === 0 ? (
                <div className="liquid-glass-surface rounded-2xl p-6 text-center text-xs text-[#465A7D] dark:text-[#9EB5D6]">
                  Chưa có kênh đăng ký nào trong tài khoản YouTube này.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {sortedAllChannels.map((ch) => {
                    const latestVid = channelLatestVideoMap.get(ch.name.trim().toLowerCase());
                    const subscribed = hasSyncedYouTubeSubs
                      ? true
                      : isChannelSubscribed
                        ? isChannelSubscribed(ch.name)
                        : true;

                    return (
                      <div
                        key={`all-ch-${ch.channelId || ch.name}`}
                        className="liquid-glass-surface rounded-2xl p-2.5 sm:p-3 flex items-center gap-3 transition-all hover:brightness-105"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenChannel(ch)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left group active:scale-[0.99] transition-transform"
                        >
                          <div className="relative shrink-0">
                            <ChannelAvatar
                              channelName={ch.name}
                              avatarUrl={ch.avatar}
                              size="lg"
                            />
                            {(latestVid || (ch.newItemCount && ch.newItemCount > 0)) && (
                              <span
                                title="Có video mới"
                                className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#339BFF] ring-2 ring-[#0E182B] dark:ring-[#0C1424]"
                              />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="font-display text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF] truncate flex items-center gap-1 group-hover:text-[#145CF0] dark:group-hover:text-[#38D4FF] transition-colors">
                              <span className="truncate">{ch.name}</span>
                              <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                            </p>
                            <p className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6] truncate mt-0.5">
                              {latestVid
                                ? `Mới nhất: ${latestVid.title}`
                                : ch.handle || `@${ch.name.replace(/\s+/g, '')}`}
                            </p>
                            {latestVid?.publishedText && (
                              <p className="text-[10.5px] text-[#145CF0] dark:text-[#7FD9FF] font-medium mt-0.5">
                                {latestVid.publishedText}
                                {latestVid.viewsText ? ` • ${latestVid.viewsText}` : ''}
                              </p>
                            )}
                          </div>
                        </button>

                        {!hasSyncedYouTubeSubs && onToggleSubscribe && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleSubscribe(ch);
                            }}
                            className={`min-h-[34px] px-3 rounded-full text-[11px] font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 transition-all ${
                              subscribed
                                ? 'liquid-glass-orb text-[#0B162C] dark:text-[#E2F0FF]'
                                : 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white shadow-sm'
                            }`}
                          >
                            {subscribed ? (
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
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Section 2: Video mới nhất từ các kênh đã đăng ký */}
            {subscriptionSourceVideos.length > 0 && (
              <section aria-label="Video mới nhất từ các kênh đăng ký" className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h2 className="font-display text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                    Video mới nhất
                  </h2>
                  <span className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6]">
                    Cập nhật từ các kênh bạn theo dõi
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4 md:gap-5">
                  {subscriptionSourceVideos.map(renderVideoCard)}
                </div>
              </section>
            )}
          </div>
        </PullToRefresh>
      );
    }

    const hasChannelsOrSyncing = uniqueChannels.length > 0 || ytSyncing;

    return (
      <PullToRefresh onRefresh={onRefreshFeed} className="w-full max-w-[1600px] mx-auto pb-6">
        <div className="liquid-glass-bar px-4 md:px-6 pt-4 pb-3 border-b border-white/45 dark:border-white/10">
          <div className={`flex items-center justify-between gap-3 ${hasChannelsOrSyncing ? 'mb-3' : ''}`}>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold text-[#0B162C] dark:text-[#F2F7FF] truncate">
                Kênh đã đăng ký
              </h1>
              {hasSyncedYouTubeSubs && (
                <p className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6] truncate">
                  Đồng bộ từ tài khoản YouTube • {uniqueChannels.length} kênh
                </p>
              )}
            </div>
            {uniqueChannels.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedSubChannel('ALL');
                  setAllSubscriptionsOpen(true);
                }}
                className="liquid-glass-orb min-h-[36px] px-3.5 rounded-full text-xs font-semibold text-[#145CF0] dark:text-[#7FD9FF] flex items-center gap-1 shrink-0 hover:brightness-110 active:scale-95 transition-all"
              >
                <span>Tất cả</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Horizontal Subscribed Channel Avatars Strip (only shown when user has subscribed channels) */}
          {uniqueChannels.length > 0 && (
            <HorizontalDragStrip className="-mx-4 md:-mx-6 px-4 md:px-6 flex items-center gap-3 pb-1">
              <button
                type="button"
                onClick={() => setSelectedSubChannel('ALL')}
                title="Hiện video từ tất cả kênh đã đăng ký"
                className="flex flex-col items-center gap-1.5 shrink-0 w-16 group active:scale-95 transition-transform"
              >
                <div
                  className={`w-12 h-12 rounded-full flex items-center justify-center text-xs font-bold transition-all group-hover:scale-105 ${
                    selectedSubChannel === 'ALL'
                      ? 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white border-2 border-white/65 shadow-[0_4px_14px_rgba(22,101,248,0.45)]'
                      : 'liquid-glass-orb text-[#465A7D] dark:text-white/85'
                  }`}
                >
                  Tất cả
                </div>
                <span className="text-[11px] font-medium text-[#465A7D] dark:text-[#9EB5D6] truncate w-full text-center">
                  Tất cả
                </span>
              </button>

              {uniqueChannels.map((ch) => {
                const active = selectedSubChannel === ch.name;
                return (
                  <button
                    key={ch.channelId || ch.name}
                    type="button"
                    onClick={() => {
                      if (active) {
                        onOpenChannel(ch);
                      } else {
                        setSelectedSubChannel(ch.name);
                      }
                    }}
                    title={`Lọc video của ${ch.name} (chạm lần nữa để vào kênh)`}
                    className="flex flex-col items-center gap-1.5 shrink-0 w-16 group active:scale-95 transition-transform"
                  >
                    <div className="relative">
                      <div
                        className={`p-0.5 rounded-full border-2 transition-all group-hover:scale-105 ${
                          active ? 'border-[#339BFF] scale-105 shadow-[0_0_12px_rgba(51,155,255,0.45)]' : 'border-transparent'
                        }`}
                      >
                        <ChannelAvatar channelName={ch.name} avatarUrl={ch.avatar} size="lg" />
                      </div>
                      {ch.newItemCount && ch.newItemCount > 0 ? (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-[#339BFF] ring-2 ring-[#0E182B]"
                        />
                      ) : null}
                    </div>
                    <span
                      className={`text-[11px] truncate w-full text-center ${
                        active
                          ? 'font-bold text-[#145CF0] dark:text-[#38D4FF]'
                          : 'text-[#465A7D] dark:text-[#9EB5D6] group-hover:text-[#0B162C] dark:group-hover:text-white'
                      }`}
                    >
                      {ch.name}
                    </span>
                  </button>
                );
              })}
            </HorizontalDragStrip>
          )}

          {/* Active Channel Filter Bar (like YouTube mobile) */}
          {activeSelectedChannelObj && (
            <div className="mt-2.5 pt-2.5 border-t border-white/25 dark:border-white/10 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#0B162C] dark:text-[#DCEBFF] truncate">
                Kênh: {activeSelectedChannelObj.name}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenChannel(activeSelectedChannelObj)}
                  className="liquid-glass-pill min-h-[34px] px-3.5 rounded-full text-[11.5px] font-semibold text-[#0B4FD6] dark:text-white flex items-center gap-1 active:scale-95 transition-transform"
                >
                  <span>Vào kênh</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSubChannel('ALL')}
                  className="liquid-glass-orb min-h-[34px] px-3 rounded-full text-[11.5px] font-semibold text-[#465A7D] dark:text-[#9EB5D6]"
                >
                  Tất cả
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Subscriptions Content Area */}
        <div className="px-3 sm:px-4 md:px-6 pt-4 space-y-4">
          {/* Unified Empty Hero State when 0 subscribed channels & not currently syncing */}
          {!hasChannelsOrSyncing ? (
            <div className="max-w-xl mx-auto pt-4 sm:pt-8">
              <div className="liquid-glass-surface rounded-[24px] p-6 sm:p-8 text-center space-y-4">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#339BFF]/20 via-[#1665F8]/18 to-[#38D4FF]/22 border border-[#339BFF]/35 text-[#145CF0] dark:text-[#7FD9FF] flex items-center justify-center shadow-[0_8px_24px_rgba(22,101,248,0.18)]">
                  <Bell className="w-6 h-6" />
                </div>

                <div className="space-y-1.5">
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                    Chưa có kênh đăng ký nào
                  </h2>
                  <p className="text-xs sm:text-[13px] text-[#465A7D] dark:text-[#9EB5D6] leading-relaxed max-w-md mx-auto">
                    {googleUser
                      ? 'Đồng bộ tài khoản YouTube của bạn hoặc nhấn Đăng ký kênh khi đang xem video để theo dõi video mới tại đây.'
                      : 'Đăng nhập bằng Google để đồng bộ các kênh YouTube bạn đang theo dõi, hoặc nhấn Đăng ký ngay trên video bất kỳ.'}
                  </p>
                </div>

                {googleUser && (ytError || ytNeedsReauth) && (
                  <YouTubeSyncPromptBar
                    syncing={ytSyncing}
                    needsReauth={ytNeedsReauth}
                    error={ytError}
                    hasSyncedData={Boolean(ytAccountData)}
                    onSync={() => onSyncYouTube?.()}
                  />
                )}

                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                  {!googleUser && !authLoading && (
                    <GoogleSignInButton
                      busy={authBusy}
                      onClick={() => onGoogleSignIn?.()}
                      className="w-full sm:w-auto"
                    />
                  )}
                  {googleUser && !ytAccountData && (
                    <button
                      type="button"
                      onClick={() => onSyncYouTube?.()}
                      className="w-full sm:w-auto min-h-[42px] px-5 rounded-full bg-gradient-to-r from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(22,101,248,0.38)] active:scale-95 transition-transform"
                    >
                      <BellRing className="w-4 h-4" />
                      <span>Đồng bộ kênh YouTube</span>
                    </button>
                  )}
                  {onJumpToHome && (
                    <button
                      type="button"
                      onClick={onJumpToHome}
                      className="w-full sm:w-auto liquid-glass-orb min-h-[42px] px-5 rounded-full text-xs sm:text-[13px] font-semibold text-[#0B162C] dark:text-[#E6F0FF] inline-flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
                    >
                      <Compass className="w-4 h-4 text-[#339BFF]" />
                      <span>Khám phá Trang chủ</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              {googleUser ? (
                <YouTubeSyncPromptBar
                  syncing={ytSyncing}
                  needsReauth={ytNeedsReauth}
                  error={ytError}
                  hasSyncedData={Boolean(ytAccountData)}
                  onSync={() => onSyncYouTube?.()}
                />
              ) : !authLoading ? (
                <div className="liquid-glass-surface rounded-[24px] p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <p className="text-xs text-[#465A7D] dark:text-[#C4D8F2] leading-relaxed">
                    Đăng nhập Google để đồng bộ thêm danh sách kênh bạn đã đăng ký trên YouTube.
                  </p>
                  <GoogleSignInButton
                    busy={authBusy}
                    compact
                    onClick={() => onGoogleSignIn?.()}
                    className="w-full sm:w-auto shrink-0"
                  />
                </div>
              ) : null}

              {ytSyncing && !ytAccountData ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4 md:gap-5">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="animate-pulse flex flex-col">
                      <div className="w-full aspect-video rounded-[16px] bg-[#D6E4FA] dark:bg-[#171C28]" />
                      <div className="flex items-start gap-3 pt-2.5">
                        <div className="w-9 h-9 rounded-full bg-[#D6E4FA] dark:bg-[#171C28] shrink-0" />
                        <div className="flex-1 space-y-2">
                          <div className="h-3.5 rounded bg-[#D6E4FA] dark:bg-[#171C28] w-11/12" />
                          <div className="h-3 rounded bg-[#D6E4FA] dark:bg-[#171C28] w-2/3" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : subscriptionVideos.length === 0 ? (
                <div className="liquid-glass-surface rounded-[24px] py-10 px-6 text-center space-y-3">
                  <p className="font-display text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF]">
                    {activeSelectedChannelObj
                      ? `Chưa có video mới tải lên gần đây từ ${activeSelectedChannelObj.name}`
                      : 'Chưa có video mới từ các kênh đã đăng ký'}
                  </p>
                  {activeSelectedChannelObj && (
                    <button
                      type="button"
                      onClick={() => onOpenChannel(activeSelectedChannelObj)}
                      className="liquid-glass-pill min-h-[40px] px-4 rounded-full text-xs font-semibold text-[#0B4FD6] dark:text-white inline-flex items-center gap-1"
                    >
                      <span>Mở trang kênh {activeSelectedChannelObj.name}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4 md:gap-5">
                  {subscriptionVideos.map(renderVideoCard)}
                </div>
              )}
            </>
          )}
        </div>
      </PullToRefresh>
    );
  }

  // ==================== TAB 3: BẠN (YouTube-Mobile LibraryScreen) ====================
  return (
    <div className="w-full max-w-5xl mx-auto px-3 sm:px-4 md:px-6 pt-3 sm:pt-4 pb-8 space-y-5">
      {/* NonePlay Google Account Profile & Quick Tools Card */}
      <GoogleAccountBanner
        user={googleUser}
        authLoading={authLoading}
        authBusy={authBusy}
        authError={authError}
        youtubeHandle={ytAccountData?.myChannel?.customUrl}
        youtubeSubCount={ytAccountData?.myChannel?.subscriberCountText}
        youtubeSyncing={ytSyncing}
        onSignIn={() => onGoogleSignIn?.()}
        onSignOut={() => onGoogleSignOut?.()}
        onSyncYouTube={googleUser ? () => onSyncYouTube?.() : undefined}
        actionsSlot={
          <>
            <button
              type="button"
              onClick={onOpenEq}
              className="liquid-glass-orb min-h-[40px] px-3.5 rounded-full text-xs font-semibold text-[#145CF0] dark:text-[#38D4FF] flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95 transition-transform"
            >
              <Sliders className="w-4 h-4 shrink-0" />
              <span>Âm thanh EQ</span>
            </button>
            <button
              type="button"
              onClick={onOpenSleepTimer}
              className="liquid-glass-orb min-h-[40px] px-3.5 rounded-full text-xs font-semibold text-[#4F46E5] dark:text-[#8DA2FF] flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95 transition-transform"
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span>Hẹn giờ tắt</span>
            </button>
          </>
        }
      />

      {/* YouTube-Mobile Signed-In Account Shelves: Video đã xem, Kênh đã đăng ký, Danh sách phát */}
      {googleUser && (
        <YouTubeMobileAccountShelves
          watchHistory={watchHistory}
          savedVideos={savedVideos}
          ytData={ytAccountData}
          ytSyncing={ytSyncing}
          ytNeedsReauth={ytNeedsReauth}
          ytError={ytError}
          onSyncYouTube={() => onSyncYouTube?.()}
          onSelectVideo={onSelectVideo}
          onOpenChannel={onOpenChannel}
          onRemoveHistoryItem={(vid) => onRemoveHistoryItem?.(vid)}
          onViewAllHistory={() => setLibrarySubTab('history')}
          onViewAllSaved={() => setLibrarySubTab('saved')}
          onViewAllLiked={() => setLibrarySubTab('liked')}
          onViewAllSubscriptions={() => onJumpToSubscriptionsAll?.()}
          onOpenPlaylist={(pl) => onOpenPlaylist?.(pl)}
          selectedPlaylist={selectedPlaylist}
          selectedPlaylistVideos={selectedPlaylistVideos}
          selectedPlaylistLoading={selectedPlaylistLoading}
          onClosePlaylist={() => onClosePlaylist?.()}
        />
      )}

      {/* Library Segment Switch */}
      <div
        role="tablist"
        aria-label="Thư viện và cài đặt"
        className={`liquid-glass-surface grid gap-1.5 p-1.5 rounded-full ${
          googleUser ? 'grid-cols-4' : 'grid-cols-3'
        }`}
      >
        {(
          googleUser
            ? [
                { id: 'history' as const, label: `Lịch sử (${historyVideos.length})` },
                { id: 'saved' as const, label: `Xem sau (${savedVideos.length})` },
                { id: 'liked' as const, label: `Đã thích (${likedVideos.length})` },
                { id: 'shield' as const, label: 'Cài đặt' },
              ]
            : [
                { id: 'history' as const, label: `Lịch sử (${historyVideos.length})` },
                { id: 'saved' as const, label: `Xem sau (${savedVideos.length})` },
                { id: 'shield' as const, label: 'Cài đặt' },
              ]
        ).map((tab) => {
          const active = librarySubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setLibrarySubTab(tab.id)}
              className={`min-h-[42px] px-2 sm:px-3 rounded-full text-[11.5px] sm:text-[13px] font-semibold truncate transition-all active:scale-[0.98] ${
                active
                  ? 'bg-gradient-to-r from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white shadow-[0_6px_16px_rgba(22,101,248,0.38)]'
                  : 'text-[#465A7D] dark:text-[#9EB5D6] hover:text-[#0B162C] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {librarySubTab === 'saved' && (
        savedVideos.length === 0 ? (
          <div className="liquid-glass-surface py-10 text-center rounded-[24px] px-6 space-y-2.5">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#339BFF]/14 border border-[#339BFF]/25 text-[#145CF0] dark:text-[#7FD9FF] flex items-center justify-center">
              <Bookmark className="w-5 h-5" />
            </div>
            <p className="font-display text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF]">
              Chưa có video nào được lưu
            </p>
            <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] max-w-sm mx-auto leading-relaxed">
              Chạm biểu tượng lưu trên thẻ video hoặc Shorts để thêm vào danh sách Xem sau.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {savedVideos.map(renderVideoCard)}
          </div>
        )
      )}

      {librarySubTab === 'liked' && googleUser && (
        ytSyncing && !ytAccountData ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2].map((n) => (
              <div key={n} className="animate-pulse flex flex-col">
                <div className="w-full aspect-video rounded-[16px] bg-[#D6E4FA] dark:bg-[#171C28]" />
                <div className="h-3.5 rounded bg-[#D6E4FA] dark:bg-[#171C28] w-3/4 mt-2.5" />
              </div>
            ))}
          </div>
        ) : likedVideos.length === 0 ? (
          <div className="liquid-glass-surface py-10 text-center rounded-[24px] px-6 space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#339BFF]/14 border border-[#339BFF]/25 text-[#145CF0] dark:text-[#7FD9FF] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <p className="font-display text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF]">
              {ytAccountData
                ? 'Chưa có video đã thích trên tài khoản YouTube này'
                : 'Chưa đồng bộ Video đã thích từ YouTube'}
            </p>
            {!ytAccountData && (
              <button
                type="button"
                onClick={() => onSyncYouTube?.()}
                className="liquid-glass-pill min-h-[40px] px-4 rounded-full text-xs font-semibold text-[#0B4FD6] dark:text-white"
              >
                Đồng bộ YouTube ngay
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {likedVideos.map(renderVideoCard)}
          </div>
        )
      )}

      {librarySubTab === 'history' && (
        <div className="space-y-3">
          {historyVideos.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClearHistory}
                className="min-h-[40px] px-4 rounded-full bg-[#FFE4E8]/80 dark:bg-[#4A1522]/75 backdrop-blur-md border border-[#FF6B7A]/35 text-[#7D0D25] dark:text-[#FF8592] text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-transform"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa toàn bộ lịch sử</span>
              </button>
            </div>
          )}
          {historyVideos.length === 0 ? (
            <div className="liquid-glass-surface py-10 text-center rounded-[24px] px-6 space-y-2.5">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#339BFF]/14 border border-[#339BFF]/25 text-[#145CF0] dark:text-[#7FD9FF] flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <p className="font-display text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF]">
                Lịch sử xem đang trống
              </p>
              <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] max-w-sm mx-auto leading-relaxed">
                Các video và Shorts bạn mở trên NonePlay sẽ tự động lưu tại đây để xem tiếp dễ dàng.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {historyVideos.map(renderVideoCard)}
            </div>
          )}
        </div>
      )}

      {librarySubTab === 'shield' && (
        <div className="space-y-3">
          {/* YouTube-Mobile Feed Autoplay Network Setting Card */}
          <div className="liquid-glass-surface p-4 rounded-[24px] space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF] flex items-center gap-1.5">
                  <Wifi className="w-4 h-4 text-[#38D4FF] shrink-0" />
                  <span>Phát tự động khi lướt danh sách</span>
                </p>
                <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] mt-0.5 leading-relaxed">
                  Tự phát xem trước không tiếng giống YouTube điện thoại. Mạng hiện tại:{' '}
                  <strong className="text-[#145CF0] dark:text-[#7FD9FF]">{networkStatus.label}</strong>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'always', label: 'Wi-Fi & 4G/5G', sub: 'Luôn tự phát' },
                  { id: 'wifi', label: 'Chỉ Wi-Fi', sub: 'Tiết kiệm data' },
                  { id: 'off', label: 'Tắt', sub: 'Chỉ phát khi bấm' },
                ] as { id: FeedAutoplayMode; label: string; sub: string }[]
              ).map((opt) => {
                const active = feedAutoplayMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onUpdateShield({ feedAutoplayMode: opt.id });
                      onToast(
                        opt.id === 'always'
                          ? 'Đã bật tự phát khi lướt trên Wi-Fi và dữ liệu di động'
                          : opt.id === 'wifi'
                            ? 'Chỉ tự phát khi lướt bằng kết nối Wi-Fi'
                            : 'Đã tắt tự phát khi lướt danh sách'
                      );
                    }}
                    className={`min-h-[48px] px-2 py-1.5 rounded-xl flex flex-col items-center justify-center text-center transition-all active:scale-95 ${
                      active
                        ? 'bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white shadow-md'
                        : 'liquid-glass-orb text-[#33486B] dark:text-[#D5E3F7]'
                    }`}
                  >
                    <span className="text-[11.5px] sm:text-xs font-bold leading-tight">
                      {opt.label}
                    </span>
                    <span
                      className={`text-[10px] leading-tight mt-0.5 ${
                        active ? 'text-white/85' : 'text-[#465A7D] dark:text-[#8CA4C8]'
                      }`}
                    >
                      {opt.sub}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Multi-Screen Resolution & Adaptive 60–144Hz Refresh Rate Card */}
          <div className="liquid-glass-surface p-4 rounded-[24px] space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF] flex items-center gap-1.5">
                  <Monitor className="w-4 h-4 text-[#38D4FF] shrink-0" />
                  <span>Hiển thị & Tốc độ quét 60–144Hz</span>
                </p>
                <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] mt-0.5 leading-relaxed">
                  {displayProfile.screenTier} ({displayProfile.physicalWidth}×{displayProfile.physicalHeight}) • {displayProfile.effectiveHz}Hz • {displayProfile.colorGamut}
                  {displayProfile.hdrSupported ? ' HDR' : ''}
                </p>
              </div>
              <span className="px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold bg-[#D4F1FF] dark:bg-[#0A324D] text-[#044A73] dark:text-[#38D4FF] shrink-0">
                {displayProfile.effectiveHz}Hz
              </span>
            </div>

            <div className="space-y-2">
              <p className="text-[11.5px] font-semibold text-[#465A7D] dark:text-[#9EB5D6] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#38D4FF]" />
                <span>Độ phân giải YouTube mặc định</span>
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'max', label: 'Cao nhất', sub: '4K / 8K' },
                    { id: 'hd1080', label: '1080p', sub: 'Full HD' },
                    { id: 'hd720', label: '720p', sub: 'HD' },
                    { id: 'auto', label: 'Tự động', sub: 'Theo mạng' },
                  ] as { id: VideoQualityPreference; label: string; sub: string }[]
                ).map((opt) => {
                  const active =
                    videoQuality === opt.id ||
                    (opt.id === 'max' && (videoQuality === 'highres' || videoQuality === 'hd2160' || videoQuality === 'hd1440'));
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetVideoQuality(opt.id)}
                      className={`min-h-[48px] px-1.5 py-1.5 rounded-2xl flex flex-col items-center justify-center text-center transition-all active:scale-95 ${
                        active
                          ? 'bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white shadow-md'
                          : 'liquid-glass-orb text-[#33486B] dark:text-[#D5E3F7]'
                      }`}
                    >
                      <span className="text-[11.5px] font-bold leading-tight">{opt.label}</span>
                      <span
                        className={`text-[10px] leading-tight mt-0.5 ${
                          active ? 'text-white/85' : 'text-[#465A7D] dark:text-[#8CA4C8]'
                        }`}
                      >
                        {opt.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11.5px] font-semibold text-[#465A7D] dark:text-[#9EB5D6]">
                Tốc độ quét thích ứng (60–144Hz)
              </p>
              <div className="grid grid-cols-5 gap-1.5">
                {(
                  [
                    { id: 'adaptive', label: 'Thích ứng' },
                    { id: '60', label: '60Hz' },
                    { id: '90', label: '90Hz' },
                    { id: '120', label: '120Hz' },
                    { id: '144', label: '144Hz' },
                  ] as { id: RefreshRateMode; label: string }[]
                ).map((hzOpt) => {
                  const currentMode = shieldPrefs.refreshRateMode ?? 'adaptive';
                  const active = currentMode === hzOpt.id;
                  return (
                    <button
                      key={hzOpt.id}
                      type="button"
                      onClick={() => {
                        onUpdateShield({ refreshRateMode: hzOpt.id });
                        onToast(
                          hzOpt.id === 'adaptive'
                            ? `Tốc độ quét thích ứng theo màn hình (${displayProfile.detectedHz}Hz)`
                            : `Đã chọn mục tiêu tốc độ quét ${hzOpt.label}`
                        );
                      }}
                      className={`min-h-[40px] px-1 rounded-2xl text-[11px] font-bold transition-all active:scale-95 ${
                        active
                          ? 'bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white shadow-md'
                          : 'liquid-glass-orb text-[#33486B] dark:text-[#D5E3F7]'
                      }`}
                    >
                      {hzOpt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Shield Toggles matching LibraryScreen.kt */}
          {[
            {
              title: 'Chặn quảng cáo tự động',
              desc: 'Ngăn quảng cáo xuất hiện ngay khi mở video',
              checked: shieldPrefs.adBlockerEnabled,
              onChange: (v: boolean) => onUpdateShield({ adBlockerEnabled: v }),
            },
            {
              title: 'Tự bỏ qua quảng cáo',
              desc: 'Ẩn khung quảng cáo và tự nhấn bỏ qua giúp bạn',
              checked: shieldPrefs.cosmeticFilterEnabled,
              onChange: (v: boolean) => onUpdateShield({ cosmeticFilterEnabled: v }),
            },
            {
              title: 'Ẩn video ngắn (Shorts)',
              desc: 'Ẩn mục video ngắn gây xao nhãng khi duyệt YouTube',
              checked: shieldPrefs.hideShorts,
              onChange: (v: boolean) => onUpdateShield({ hideShorts: v }),
            },
            {
              title: 'Nghe nhạc khi tắt màn hình',
              desc: 'Tiếp tục phát âm thanh khi thu gọn ứng dụng',
              checked: shieldPrefs.backgroundPlayEnabled,
              onChange: (v: boolean) => onUpdateShield({ backgroundPlayEnabled: v }),
            },
            {
              title: 'Tự phát video tiếp theo',
              desc: 'Tự chuyển sang video liên quan khi video hiện tại kết thúc',
              checked: autoplayNext,
              onChange: onSetAutoplayNext,
            },
            {
              title: 'Tiết kiệm pin & dữ liệu',
              desc: 'Giúp máy chạy nhẹ, mát hơn và tốn ít dung lượng mạng',
              checked: shieldPrefs.ecoModeEnabled,
              onChange: (v: boolean) => onUpdateShield({ ecoModeEnabled: v }),
            },
          ].map((row) => (
            <div
              key={row.title}
              className="liquid-glass-surface flex items-center justify-between gap-4 p-4 rounded-2xl"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF] flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-[#3B95FF] shrink-0" />
                  <span>{row.title}</span>
                </p>
                <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] mt-0.5">{row.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={row.checked}
                onClick={() => row.onChange(!row.checked)}
                className={`relative w-12 h-7 rounded-full shrink-0 transition-colors ${
                  row.checked ? 'bg-[#1665F8]' : 'bg-slate-400/40 dark:bg-white/15'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 ${
                    row.checked ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          ))}

          {/* Theme Switch & Shortcut Bubble Opacity Slider */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="liquid-glass-surface p-4 rounded-2xl flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF]">
                  Giao diện sáng / tối
                </p>
                <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] mt-0.5">
                  {shieldPrefs.darkMode ? 'Kính Sapphire Tối' : 'Kính Băng Sáng'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdateShield({ darkMode: !shieldPrefs.darkMode })}
                className="min-h-[40px] px-3.5 rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-md"
              >
                {shieldPrefs.darkMode ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
                <span>{shieldPrefs.darkMode ? 'Chuyển Sáng' : 'Chuyển Tối'}</span>
              </button>
            </div>

            <div className="liquid-glass-surface p-4 rounded-2xl">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF]">
                  Độ mờ bong bóng phím tắt
                </p>
                <span className="font-mono text-xs font-bold tabular-nums text-[#145CF0] dark:text-[#38D4FF]">
                  {shieldPrefs.shortcutBubbleOpacityPercent}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={shieldPrefs.shortcutBubbleOpacityPercent}
                onChange={(e) =>
                  onUpdateShield({ shortcutBubbleOpacityPercent: Number(e.target.value) })
                }
                aria-label="Độ mờ bong bóng phím tắt"
                className="speed-slider w-full"
                style={{
                  background: `linear-gradient(to right, #339BFF 0%, #339BFF ${shieldPrefs.shortcutBubbleOpacityPercent}%, rgba(148,163,184,0.25) ${shieldPrefs.shortcutBubbleOpacityPercent}%, rgba(148,163,184,0.25) 100%)`,
                  height: '7px',
                  borderRadius: '9999px',
                }}
              />
            </div>
          </div>

          <div className="liquid-glass-surface p-3.5 rounded-2xl flex items-center gap-2.5 text-xs text-[#044A73] dark:text-[#B5ECFF]">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#38D4FF]" />
            <span>
              Tự động bật tiếng khi mở video (nếu loa không tắt) và khóa khung hình 16:9 / Phủ kín đã được kích hoạt mặc định trên NonePlay.
            </span>
          </div>
        </div>
      )}

      {/* Bảo vệ quyền riêng tư, Ủng hộ phát triển, Điều khoản & Giấy phép mã nguồn mở */}
      <PrivacyAndLegalSection
        shieldPrefs={shieldPrefs}
        onUpdateShield={onUpdateShield}
        onTriggerLockNow={onTriggerLockNow}
        onResetAllData={onResetAllData}
        onToast={onToast}
      />
    </div>
  );
};
