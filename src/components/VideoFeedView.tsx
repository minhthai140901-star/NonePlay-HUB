import React, { useState, useMemo } from 'react';
import {
  Plus,
  Play,
  Bookmark,
  BookmarkCheck,
  Clock,
  Loader2,
  Search,
  Shield,
  Sliders,
  Moon,
  Sun,
  Trash2,
  Globe,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import {
  NONEPLAY_CATEGORIES,
  type FeedCategory,
  type MainNavTab,
  type ShieldPreferences,
  type VideoItem,
} from '../types/video';
import { ChannelAvatar } from './ChannelAvatar';
import { GlassIconButton } from './BrandMark';

interface VideoFeedViewProps {
  activeNav: MainNavTab;
  category: FeedCategory;
  headerVisible?: boolean;
  onCategoryChange: (cat: FeedCategory) => void;
  videos: VideoItem[];
  activeVideoId: string | null;
  savedIds: string[];
  historyIds: string[];
  loadingAvatars: Record<string, boolean>;
  feedLoading: boolean;
  shieldPrefs: ShieldPreferences;
  autoplayNext: boolean;
  sleepTimerRemainingSeconds: number | null;
  onUpdateShield: (patch: Partial<ShieldPreferences>) => void;
  onSetAutoplayNext: (v: boolean) => void;
  onSelectVideo: (video: VideoItem) => void;
  onToggleSave: (videoId: string) => void;
  onClearHistory: () => void;
  onOpenSearch: () => void;
  onOpenPasteLink: () => void;
  onOpenEq: () => void;
  onOpenSleepTimer: () => void;
  onWebSearch: (query: string) => void;
  onRefreshFeed: () => void;
}

export const VideoFeedView: React.FC<VideoFeedViewProps> = ({
  activeNav,
  category,
  headerVisible = true,
  onCategoryChange,
  videos,
  activeVideoId,
  savedIds,
  historyIds,
  loadingAvatars,
  feedLoading,
  shieldPrefs,
  autoplayNext,
  sleepTimerRemainingSeconds,
  onUpdateShield,
  onSetAutoplayNext,
  onSelectVideo,
  onToggleSave,
  onClearHistory,
  onOpenSearch,
  onOpenPasteLink,
  onOpenEq,
  onOpenSleepTimer,
  onWebSearch,
  onRefreshFeed,
}) => {
  const [selectedSubChannel, setSelectedSubChannel] = useState<string>('ALL');
  const [librarySubTab, setLibrarySubTab] = useState<'saved' | 'history' | 'shield'>('saved');
  const [webInput, setWebInput] = useState('');

  const uniqueChannels = useMemo(() => {
    const map = new Map<string, { name: string; avatar: string | null }>();
    videos.forEach((v) => {
      if (!map.has(v.channelName)) {
        map.set(v.channelName, { name: v.channelName, avatar: v.channelAvatar });
      }
    });
    return Array.from(map.values());
  }, [videos]);

  const savedVideos = useMemo(
    () => videos.filter((v) => savedIds.includes(v.id)),
    [videos, savedIds]
  );

  const historyVideos = useMemo(
    () =>
      historyIds
        .map((id) => videos.find((v) => v.id === id))
        .filter((v): v is VideoItem => Boolean(v)),
    [historyIds, videos]
  );

  const homeVideos = useMemo(() => {
    if (category === 'trending') return videos;
    const exact = videos.filter((v) => v.category === category);
    return exact.length > 0 ? exact : videos;
  }, [videos, category]);

  const subscriptionVideos = useMemo(() => {
    if (selectedSubChannel === 'ALL') return videos;
    return videos.filter((v) => v.channelName === selectedSubChannel);
  }, [videos, selectedSubChannel]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const renderVideoCard = (video: VideoItem) => {
    const isSaved = savedIds.includes(video.id);
    const isCurrent = activeVideoId === video.id;

    return (
      <article key={video.id} className="group flex flex-col">
        {/* Full-bleed 16:9 Thumbnail on portrait phones, rounded cards on foldables/tablets/desktop */}
        <button
          type="button"
          onClick={() => onSelectVideo(video)}
          className="relative w-full aspect-video bg-[#0A0B10] overflow-hidden sm:rounded-[14px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B95FF]"
        >
          <img
            src={video.thumbnail}
            alt={video.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover scale-[1.18] group-hover:scale-[1.22] transition-transform duration-300"
          />
          <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/65 to-transparent" />

          {video.durationText && (
            <span
              className={`absolute bottom-2 right-2 px-1.5 py-0.5 rounded-[5px] text-[11px] font-mono font-semibold tabular-nums ${
                video.durationText === 'LIVE'
                  ? 'bg-[#1665F8] text-white'
                  : 'bg-black/84 text-white'
              }`}
            >
              {video.durationText}
            </span>
          )}

          {isCurrent && (
            <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-md bg-gradient-to-r from-[#339BFF] to-[#1665F8] text-[11px] font-semibold text-white shadow-md">
              Đang phát
            </span>
          )}

          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <div className="w-12 h-12 rounded-full bg-black/70 backdrop-blur-md text-white flex items-center justify-center border border-white/25">
              <Play className="w-5 h-5 fill-white translate-x-0.5" />
            </div>
          </div>
        </button>

        {/* Metadata Row matching CinemaVideoCard in VideoCards.kt */}
        <div className="flex items-start gap-2.5 sm:gap-3 px-3 sm:px-0.5 pt-2.5 pb-3.5">
          <button
            type="button"
            onClick={() => onSelectVideo(video)}
            aria-label={`Mở video của ${video.channelName}`}
            className="shrink-0 mt-0.5"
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
      <div className="w-full max-w-[1600px] mx-auto">
        {/* Pinned Category Filter Strip: glides cleanly to y=0 when Top Logo Bar hides on scroll down */}
        <div
          className={`sticky top-[50px] sm:top-[54px] z-20 bg-[#EFF5FE]/80 dark:bg-[#090B10]/76 backdrop-blur-2xl border-b border-[#B3CFF5]/35 dark:border-white/10 px-3 sm:px-4 md:px-6 py-2 will-change-transform transition-transform duration-250 ease-out ${
            headerVisible ? 'translate-y-0' : '-translate-y-[50px] sm:-translate-y-[54px]'
          }`}
        >
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={onOpenPasteLink}
              aria-label="Dán đường dẫn YouTube"
              title="Dán đường dẫn YouTube"
              className="w-9 h-9 rounded-full shrink-0 bg-[#D4E5FC] dark:bg-[#202738] border border-[#B3CFF5] dark:border-[#2D3A54] text-[#0B162C] dark:text-[#F2F7FF] flex items-center justify-center hover:brightness-110 active:scale-90 transition-all"
            >
              <Plus className="w-4 h-4" />
            </button>

            {NONEPLAY_CATEGORIES.map((cat) => {
              const selected = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onCategoryChange(cat.id)}
                  className={`min-h-[36px] px-3.5 rounded-[18px] text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 border transition-all active:scale-95 ${
                    selected
                      ? 'bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white border-white/60 shadow-[0_3px_10px_rgba(22,101,248,0.4)]'
                      : 'bg-gradient-to-b from-white to-[#E2EEFD] dark:from-[#172848] dark:to-[#101D36] text-[#0B162C] dark:text-[#F2F7FF] border-[#B8D4F7] dark:border-[#BCE2FF]/20 hover:brightness-105'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Sleep Timer Banner */}
        {sleepTimerRemainingSeconds !== null && (
          <div className="px-3 md:px-6 pt-2.5">
            <button
              type="button"
              onClick={onOpenSleepTimer}
              className="w-full px-3.5 py-2 rounded-xl bg-[#E4E4FF] dark:bg-[#1D2554] text-[#282099] dark:text-[#DDE3FF] text-xs font-semibold flex items-center gap-2"
            >
              <Clock className="w-4 h-4 text-[#4F46E5] dark:text-[#8DA2FF]" />
              <span className="tabular-nums">
                Hẹn giờ tắt: Tự dừng sau {formatTimer(sleepTimerRemainingSeconds)}
              </span>
            </button>
          </div>
        )}

        {/* Loading indicator */}
        {feedLoading && (
          <div className="px-4 md:px-6 pt-3 flex items-center gap-2 text-xs text-[#145CF0] dark:text-[#3B95FF]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Đang tải video mới cho mục {NONEPLAY_CATEGORIES.find((c) => c.id === category)?.label}…</span>
          </div>
        )}

        {/* 4-Tier Responsive Feed Grid: 1 col phone -> 2 cols foldable/tablet -> 3 cols laptop -> 4 cols ultrawide */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-y-2 sm:gap-x-4 md:gap-x-5 sm:gap-y-5 sm:px-4 md:px-6 pt-2 sm:pt-4 pb-6">
          {homeVideos.map(renderVideoCard)}
        </div>
      </div>
    );
  }

  // ==================== TAB 2: ĐĂNG KÝ (SubscriptionsScreen) ====================
  if (activeNav === 'subscriptions') {
    return (
      <div className="w-full max-w-[1600px] mx-auto pb-6">
        <div className="px-4 md:px-6 pt-4 pb-3 border-b border-[#B3CFF5]/40 dark:border-[#2D3A54]/35">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h1 className="font-display text-lg font-bold text-[#0B162C] dark:text-[#F2F7FF]">
              Kênh đã đăng ký
            </h1>
            <button
              type="button"
              onClick={onRefreshFeed}
              className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#171C28] border border-[#B3CFF5] dark:border-[#2D3A54] text-xs font-semibold text-[#145CF0] dark:text-[#3B95FF] flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Làm mới</span>
            </button>
          </div>

          {/* Horizontal Subscribed Channel Avatars Strip */}
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSelectedSubChannel('ALL')}
              className="flex flex-col items-center gap-1.5 shrink-0 w-16"
            >
              <div
                className={`w-12 h-12 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-all ${
                  selectedSubChannel === 'ALL'
                    ? 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white border-[#BCE2FF]'
                    : 'bg-[#E3EEFD] dark:bg-[#171C28] text-[#465A7D] dark:text-[#9EB5D6] border-transparent'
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
                  key={ch.name}
                  type="button"
                  onClick={() => setSelectedSubChannel(ch.name)}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-16"
                >
                  <div
                    className={`p-0.5 rounded-full border-2 transition-all ${
                      active ? 'border-[#339BFF] scale-105' : 'border-transparent'
                    }`}
                  >
                    <ChannelAvatar channelName={ch.name} avatarUrl={ch.avatar} size="lg" />
                  </div>
                  <span
                    className={`text-[11px] truncate w-full text-center ${
                      active
                        ? 'font-bold text-[#145CF0] dark:text-[#3B95FF]'
                        : 'text-[#465A7D] dark:text-[#9EB5D6]'
                    }`}
                  >
                    {ch.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-y-2 sm:gap-x-4 md:gap-x-5 sm:gap-y-5 sm:px-4 md:px-6 pt-3">
          {subscriptionVideos.map(renderVideoCard)}
        </div>
      </div>
    );
  }

  // ==================== TAB 3: TRÌNH DUYỆT (WebYouTubeScreen) ====================
  if (activeNav === 'web') {
    const handleWebSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (!webInput.trim()) return;
      onWebSearch(webInput.trim());
    };

    return (
      <div className="w-full max-w-5xl mx-auto px-3 sm:px-4 md:px-6 pt-3 sm:pt-4 pb-8 space-y-5">
        <div className="rounded-2xl p-3.5 sm:p-4 overflow-hidden bg-gradient-to-br from-white to-[#E7F1FE] dark:from-[#152544]/90 dark:to-[#0E1A31]/95 border border-[#B5D2F7] dark:border-[#BCE2FF]/20">
          <div className="flex items-start gap-3 mb-3.5">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white flex items-center justify-center shadow-sm mt-0.5">
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-[15px] sm:text-base font-bold text-[#0B162C] dark:text-[#F2F7FF] leading-snug">
                Trình duyệt YouTube không quảng cáo
              </h1>
              <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] mt-0.5 leading-relaxed">
                Tìm kiếm trực tiếp hoặc dán đường dẫn YouTube để phát sạch trong NonePlay
              </p>
            </div>
          </div>

          <form
            onSubmit={handleWebSubmit}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
          >
            <input
              type="text"
              value={webInput}
              onChange={(e) => setWebInput(e.target.value)}
              placeholder="Dán link youtube.com/watch?v=... hoặc từ khóa..."
              className="w-full min-w-0 sm:flex-1 min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#090B10] border border-[#B3CFF5] dark:border-[#2D3A54] focus:border-[#3B95FF] focus:outline-none text-sm text-[#0B162C] dark:text-[#F2F7FF] placeholder:text-[#6980A6]"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-transform shadow-sm"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span>Xem không QC</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 mt-3 pt-1">
            {[
              { label: 'MixiGaming mới nhất', q: 'MixiGaming' },
              { label: 'Nhạc trẻ Chill 2026', q: 'nhạc trẻ chill việt nam' },
              { label: 'Đánh giá công nghệ', q: 'review công nghệ smartphone việt nam' },
              { label: 'Lofi tập trung', q: 'lofi hip hop study' },
            ].map((item) => (
              <button
                key={item.q}
                type="button"
                onClick={() => {
                  setWebInput(item.q);
                  onWebSearch(item.q);
                }}
                className="min-h-[34px] px-3 rounded-xl bg-[#E3EEFD] dark:bg-[#171C28] border border-[#B3CFF5]/60 dark:border-[#2D3A54] text-xs font-medium text-[#0B162C] dark:text-[#D6EAFF] flex items-center gap-1.5 whitespace-nowrap hover:brightness-105 active:scale-95 transition-all"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#3B95FF] shrink-0" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="min-w-0 font-display text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF] leading-snug">
              Kết quả trích xuất sẵn sàng phát sạch ({videos.length})
            </h2>
            <button
              type="button"
              onClick={onOpenSearch}
              className="text-xs font-semibold text-[#145CF0] dark:text-[#3B95FF] flex items-center gap-1 whitespace-nowrap shrink-0 hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>Tìm nâng cao</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {videos.map((v) => (
              <button
                key={`web-${v.id}`}
                type="button"
                onClick={() => onSelectVideo(v)}
                className="w-full min-w-0 flex items-center gap-3 p-2.5 rounded-2xl bg-white dark:bg-[#10131B] border border-[#B3CFF5]/60 dark:border-[#2D3A54]/60 text-left hover:border-[#3B95FF] transition-colors"
              >
                <div className="relative w-28 sm:w-32 aspect-video rounded-xl overflow-hidden bg-black shrink-0">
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
                  <p className="text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF] line-clamp-2 leading-snug">
                    {v.title}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2 min-w-0">
                    <ChannelAvatar channelName={v.channelName} avatarUrl={v.channelAvatar} size="sm" />
                    <span className="text-xs text-[#465A7D] dark:text-[#9EB5D6] truncate">
                      {v.channelName}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ==================== TAB 4: BẠN (LibraryScreen) ====================
  return (
    <div className="w-full max-w-5xl mx-auto px-3 sm:px-4 md:px-6 pt-3 sm:pt-4 pb-8 space-y-5">
      {/* NonePlay Profile & Quick Tools Card */}
      <div className="rounded-2xl p-3.5 sm:p-4 bg-gradient-to-br from-white to-[#E7F1FE] dark:from-[#152544]/90 dark:to-[#0E1A31]/95 border border-[#B5D2F7] dark:border-[#BCE2FF]/20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 shrink-0 rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white font-display font-bold text-lg flex items-center justify-center border border-white/50 shadow-md">
              N
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-[15px] sm:text-base font-bold text-[#0B162C] dark:text-[#F2F7FF] leading-snug">
                Không gian NonePlay của bạn
              </h1>
              <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] mt-0.5">
                {savedVideos.length} video xem sau • {historyVideos.length} video lịch sử • Chặn quảng cáo đang bật
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenEq}
              className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#171C28] border border-[#B3CFF5] dark:border-[#2D3A54] text-xs font-semibold text-[#145CF0] dark:text-[#38D4FF] flex items-center gap-1.5 whitespace-nowrap active:scale-95 transition-transform"
            >
              <Sliders className="w-4 h-4 shrink-0" />
              <span>Âm thanh EQ</span>
            </button>
            <button
              type="button"
              onClick={onOpenSleepTimer}
              className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#171C28] border border-[#B3CFF5] dark:border-[#2D3A54] text-xs font-semibold text-[#4F46E5] dark:text-[#8DA2FF] flex items-center gap-1.5 whitespace-nowrap active:scale-95 transition-transform"
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span>Hẹn giờ tắt</span>
            </button>
          </div>
        </div>
      </div>

      {/* Library 3-Segment Switch: Xem sau | Lịch sử | Chặn quảng cáo */}
      <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-[#E3EEFD] dark:bg-[#10131B] border border-[#B3CFF5]/60 dark:border-[#2D3A54]/60">
        {[
          { id: 'saved' as const, label: `Xem sau (${savedVideos.length})` },
          { id: 'history' as const, label: `Lịch sử (${historyVideos.length})` },
          { id: 'shield' as const, label: 'Chặn QC' },
        ].map((tab) => {
          const active = librarySubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setLibrarySubTab(tab.id)}
              className={`min-h-[40px] px-1.5 sm:px-2 rounded-xl text-[11px] sm:text-sm font-semibold truncate transition-all ${
                active
                  ? 'bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white shadow-md'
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
          <div className="py-12 text-center rounded-2xl bg-white/70 dark:bg-[#10131B] border border-[#B3CFF5]/50 dark:border-[#2D3A54]/50 px-6">
            <p className="font-display text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF]">
              Chưa có video nào được lưu
            </p>
            <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] mt-1">
              Chạm biểu tượng lưu trên thẻ video hoặc trong bong bóng phím tắt để thêm vào danh sách xem sau.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {savedVideos.map(renderVideoCard)}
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
                className="min-h-[38px] px-3 rounded-xl bg-[#FFE4E8] dark:bg-[#4A1522] text-[#7D0D25] dark:text-[#FF6B7A] text-xs font-semibold flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa toàn bộ lịch sử</span>
              </button>
            </div>
          )}
          {historyVideos.length === 0 ? (
            <div className="py-12 text-center rounded-2xl bg-white/70 dark:bg-[#10131B] border border-[#B3CFF5]/50 dark:border-[#2D3A54]/50 px-6">
              <p className="font-display text-sm font-semibold text-[#0B162C] dark:text-[#F2F7FF]">
                Lịch sử xem đang trống
              </p>
              <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] mt-1">
                Các video bạn mở trên NonePlay sẽ hiện tại đây.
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
              className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-white dark:bg-[#10131B] border border-[#B3CFF5]/60 dark:border-[#2D3A54]/60"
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
                  row.checked ? 'bg-[#1665F8]' : 'bg-slate-400/40 dark:bg-[#202738]'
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
            <div className="p-4 rounded-2xl bg-white dark:bg-[#10131B] border border-[#B3CFF5]/60 dark:border-[#2D3A54]/60 flex items-center justify-between gap-3">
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
                className="min-h-[40px] px-3.5 rounded-xl bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {shieldPrefs.darkMode ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
                <span>{shieldPrefs.darkMode ? 'Chuyển Sáng' : 'Chuyển Tối'}</span>
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#10131B] border border-[#B3CFF5]/60 dark:border-[#2D3A54]/60">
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

          <div className="p-3.5 rounded-2xl bg-[#D4F1FF]/55 dark:bg-[#0A324D]/55 border border-[#38D4FF]/35 flex items-center gap-2.5 text-xs text-[#044A73] dark:text-[#B5ECFF]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Tự động bật tiếng khi mở video (nếu loa không tắt) và khóa khung hình 16:9 / Phủ kín đã được kích hoạt mặc định trên NonePlay.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
