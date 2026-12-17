import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronRight,
  Copy,
  ExternalLink,
  Globe,
  Info,
  Link2,
  ListVideo,
  Loader2,
  MapPin,
  Play,
  Radio,
  Share2,
  TrendingUp,
  Users,
  Video as VideoIcon,
} from 'lucide-react';
import type { FeedAutoplayMode, VideoItem } from '../types/video';
import { ChannelAvatar } from './ChannelAvatar';
import { GlassIconButton } from './BrandMark';
import { HorizontalDragStrip } from './VideoFeedView';
import {
  InlineFeedPreviewOverlay,
  useFeedAutoplayFocus,
  useNetworkAutoplayStatus,
} from './FeedAutoplayPreview';

export interface ChannelTarget {
  name: string;
  handle?: string;
  channelId?: string;
  avatar: string | null;
  bannerThumb?: string;
}

interface ChannelExternalLink {
  title: string;
  url: string;
  displayUrl: string;
}

interface LiveChannelMetadata {
  name: string;
  handle: string;
  channelId?: string;
  avatar: string | null;
  banner: string | null;
  isVerified: boolean;
  subscriberCountText: string;
  videoCountText: string;
  viewCountText: string;
  joinedDateText: string;
  country: string;
  description: string;
  canonicalUrl: string;
  links: ChannelExternalLink[];
}

interface ChannelProfileViewProps {
  channel: ChannelTarget;
  localVideos: VideoItem[];
  activeVideoId: string | null;
  savedIds: string[];
  isSubscribed: boolean;
  feedAutoplayMode?: FeedAutoplayMode;
  inlineAutoplaySuspended?: boolean;
  onToggleSubscribe: (channel: ChannelTarget) => void;
  onSelectVideo: (video: VideoItem) => void;
  onToggleSave: (videoId: string) => void;
  onBack: () => void;
  onToast: (message: string) => void;
}

type ChannelTab = 'home' | 'videos' | 'live' | 'playlists' | 'about';
type VideoSortPill = 'latest' | 'popular' | 'oldest';

function buildYouTubeChannelUrl(channel: ChannelTarget): string {
  const cleanHandle = channel.handle?.trim();
  if (cleanHandle && cleanHandle.startsWith('@')) {
    return `https://www.youtube.com/${encodeURIComponent(cleanHandle)}`;
  }
  if (channel.channelId && /^UC[a-zA-Z0-9_-]{22}$/.test(channel.channelId)) {
    return `https://www.youtube.com/channel/${encodeURIComponent(channel.channelId)}`;
  }
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(channel.name)}`;
}

function parseViewsScore(viewsText?: string): number {
  if (!viewsText) return 0;
  const cleaned = viewsText.toLowerCase().replace(/\s+/g, ' ');
  const match = cleaned.match(/([\d.,]+)/);
  if (!match) return 0;
  const num = Number.parseFloat(match[1].replace(',', '.'));
  if (!Number.isFinite(num)) return 0;
  if (cleaned.includes('tỷ') || cleaned.includes('b')) return num * 1_000_000_000;
  if (cleaned.includes('tr') || cleaned.includes('m')) return num * 1_000_000;
  if (cleaned.includes('n') || cleaned.includes('k')) return num * 1_000;
  return num;
}

function parseDurationMinutes(durationText?: string): number {
  if (!durationText) return 0;
  if (durationText.toUpperCase() === 'LIVE') return 999;
  const parts = durationText.split(':').map((n) => Number.parseInt(n, 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 60 + parts[1];
  if (parts.length === 2) return parts[0];
  return 0;
}

function proxyImageIfNeeded(url: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('/api/youtube/avatar-proxy?url=')) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    if (
      parsed.hostname === 'yt3.googleusercontent.com' ||
      parsed.hostname === 'yt3.ggpht.com'
    ) {
      return `/api/youtube/avatar-proxy?url=${encodeURIComponent(parsed.toString())}`;
    }
    if (parsed.hostname === 'i.ytimg.com' || parsed.hostname === 'i9.ytimg.com') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeSafeExternalLink(rawUrl: string): { href: string; host: string } | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host.endsWith('.local')
    ) {
      return null;
    }
    return { href: parsed.toString(), host };
  } catch {
    return null;
  }
}

export const ChannelProfileView: React.FC<ChannelProfileViewProps> = ({
  channel,
  localVideos,
  activeVideoId,
  savedIds,
  isSubscribed,
  feedAutoplayMode = 'always',
  inlineAutoplaySuspended = false,
  onToggleSubscribe,
  onSelectVideo,
  onToggleSave,
  onBack,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<ChannelTab>('home');
  const [videoSort, setVideoSort] = useState<VideoSortPill>('latest');
  const [remoteVideos, setRemoteVideos] = useState<VideoItem[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(true);
  const [channelMeta, setChannelMeta] = useState<LiveChannelMetadata | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [previewMuted, setPreviewMuted] = useState(true);

  const networkStatus = useNetworkAutoplayStatus();
  const canInlineAutoplay =
    !inlineAutoplaySuspended &&
    subTab !== 'about' &&
    subTab !== 'playlists' &&
    networkStatus.allowedForMode(feedAutoplayMode);
  const { focusedVideoId, registerCardRef } = useFeedAutoplayFocus(
    canInlineAutoplay,
    `${channel.name}|${subTab}|${videoSort}|${remoteVideos.length}`
  );

  const normalizedName = channel.name.trim().toLowerCase();

  // Immediately show matching videos already in memory
  const localChannelVideos = useMemo(
    () =>
      localVideos.filter(
        (v) => v.channelName.trim().toLowerCase() === normalizedName
      ),
    [localVideos, normalizedName]
  );

  // Fetch real live YouTube channel metadata (banner, subscribers, bio, links, joined date, total views, country)
  useEffect(() => {
    let cancelled = false;
    setLoadingMeta(true);
    setChannelMeta(null);

    const qs = new URLSearchParams();
    if (channel.handle?.startsWith('@')) qs.set('handle', channel.handle);
    if (channel.channelId) qs.set('channelId', channel.channelId);
    qs.set('name', channel.name);

    fetch(`/api/youtube/channel?${qs.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: LiveChannelMetadata | null) => {
        if (!cancelled && data && data.name) {
          setChannelMeta(data);
        }
      })
      .catch(() => {
        // graceful fallback to local info
      })
      .finally(() => {
        if (!cancelled) setLoadingMeta(false);
      });

    return () => {
      cancelled = true;
    };
  }, [channel.name, channel.handle, channel.channelId]);

  // Fetch live videos belonging to this channel owner via /api/youtube/search
  useEffect(() => {
    let cancelled = false;
    setLoadingVideos(true);
    setRemoteVideos([]);

    const query = channel.handle?.startsWith('@')
      ? `${channel.name} ${channel.handle}`
      : channel.name;

    fetch(`/api/youtube/search?q=${encodeURIComponent(query)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const list: VideoItem[] = Array.isArray(data?.results) ? data.results : [];
        const exact = list.filter((v) => {
          const vn = v.channelName.trim().toLowerCase();
          return vn === normalizedName || vn.includes(normalizedName) || normalizedName.includes(vn);
        });
        const chosen = (exact.length >= 2 ? exact : list).map((v) => ({
          ...v,
          channelAvatar: v.channelAvatar || channel.avatar,
          channelHandle: v.channelHandle || channel.handle,
        }));
        setRemoteVideos(chosen);
      })
      .catch(() => {
        // gracefully keep local videos if offline
      })
      .finally(() => {
        if (!cancelled) setLoadingVideos(false);
      });

    return () => {
      cancelled = true;
    };
  }, [channel.name, channel.handle, channel.avatar, normalizedName]);

  // Deduplicated merged channel video list
  const mergedVideos = useMemo(() => {
    const map = new Map<string, VideoItem>();
    for (const v of localChannelVideos) {
      map.set(v.id, v);
    }
    for (const v of remoteVideos) {
      if (!map.has(v.id)) {
        map.set(v.id, v);
      }
    }
    return Array.from(map.values());
  }, [localChannelVideos, remoteVideos]);

  const popularVideos = useMemo(
    () => [...mergedVideos].sort((a, b) => parseViewsScore(b.viewsText) - parseViewsScore(a.viewsText)),
    [mergedVideos]
  );

  const sortedTabVideos = useMemo(() => {
    if (videoSort === 'popular') return popularVideos;
    if (videoSort === 'oldest') return [...mergedVideos].reverse();
    return mergedVideos;
  }, [mergedVideos, popularVideos, videoSort]);

  const liveOrStreamVideos = useMemo(
    () =>
      mergedVideos.filter(
        (v) =>
          v.durationText?.toUpperCase() === 'LIVE' ||
          parseDurationMinutes(v.durationText) >= 40 ||
          /live|stream|trực tiếp|full/i.test(v.title)
      ),
    [mergedVideos]
  );

  // Build smart YouTube-style playlists from channel videos (series + curated)
  const generatedPlaylists = useMemo(() => {
    const seriesMap = new Map<string, VideoItem[]>();
    mergedVideos.forEach((v) => {
      const m = v.title.match(/^\(([^#)]+)/) || v.title.match(/^\[([^\]]+)\]/);
      if (m && m[1]?.trim().length >= 3) {
        const key = m[1].trim();
        const arr = seriesMap.get(key) || [];
        arr.push(v);
        seriesMap.set(key, arr);
      }
    });

    const lists: { id: string; title: string; subtitle: string; videos: VideoItem[] }[] = [];
    if (mergedVideos.length > 0) {
      lists.push({
        id: 'uploads',
        title: 'Video tải lên gần đây',
        subtitle: `Tất cả video mới nhất từ ${channel.name}`,
        videos: mergedVideos,
      });
    }
    if (popularVideos.length > 1) {
      lists.push({
        id: 'popular-list',
        title: 'Video nổi bật & xem nhiều nhất',
        subtitle: 'Xếp hạng theo lượt xem trên kênh',
        videos: popularVideos,
      });
    }
    seriesMap.forEach((vids, seriesTitle) => {
      lists.push({
        id: `series-${seriesTitle}`,
        title: `Series ${seriesTitle}`,
        subtitle: `${vids.length} tập trong chuỗi video`,
        videos: vids,
      });
    });
    return lists;
  }, [mergedVideos, popularVideos, channel.name]);

  const realBannerUrl = proxyImageIfNeeded(channelMeta?.banner ?? null);
  const fallbackBanner = channel.bannerThumb || mergedVideos[0]?.thumbnail || null;
  const resolvedAvatar =
    channelMeta?.avatar ||
    channel.avatar ||
    mergedVideos.find((v) => v.channelAvatar)?.channelAvatar ||
    null;

  const displayName = channelMeta?.name || channel.name;
  const resolvedHandle =
    channelMeta?.handle ||
    channel.handle ||
    mergedVideos.find((v) => v.channelHandle)?.channelHandle ||
    `@${channel.name.replace(/\s+/g, '').toLowerCase()}`;

  const channelUrl =
    sanitizeSafeExternalLink(channelMeta?.canonicalUrl || '')?.href ||
    buildYouTubeChannelUrl({
      ...channel,
      handle: resolvedHandle,
    });

  const safeCreatorLinks = useMemo(
    () =>
      (channelMeta?.links || [])
        .map((lk) => {
          const safe = sanitizeSafeExternalLink(lk.url);
          if (!safe) return null;
          return { ...lk, url: safe.href, host: safe.host };
        })
        .filter((item): item is ChannelExternalLink & { host: string } => Boolean(item)),
    [channelMeta?.links]
  );

  const displayChannelUrlShort = channelUrl.replace(/^https?:\/\//i, '');
  const primaryLink = safeCreatorLinks[0] || null;
  const extraLinksCount = Math.max(0, safeCreatorLinks.length - 1);

  const statsSummaryLine = [
    resolvedHandle,
    channelMeta?.subscriberCountText || null,
    channelMeta?.videoCountText || `${mergedVideos.length} video`,
  ]
    .filter(Boolean)
    .join(' • ');

  const handleCopyChannelUrl = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(channelUrl);
        onToast(`Đã sao chép liên kết kênh ${displayName}`);
        return;
      }
    } catch {
      // ignore
    }
    onToast(displayChannelUrlShort);
  };

  const renderVideoCard = (video: VideoItem, keyPrefix = 'ch') => {
    const isSaved = savedIds.includes(video.id);
    const isCurrent = activeVideoId === video.id;
    const cardFocusKey = `${keyPrefix}-${video.id}`;
    const isInlinePreview = focusedVideoId === cardFocusKey;

    return (
      <article
        key={cardFocusKey}
        ref={registerCardRef(cardFocusKey)}
        className="liquid-glass-card group flex flex-col rounded-[20px] overflow-hidden transition-transform duration-200 hover:brightness-[1.03]"
      >
        <div className="relative w-full aspect-video bg-black overflow-hidden">
          <button
            type="button"
            onClick={() => onSelectVideo(video)}
            className="relative w-full h-full block text-left"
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
                    ? 'bg-[#EF4444]/90 text-white'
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

        <div className="flex items-start gap-2.5 px-3 pt-2.5 pb-3">
          <button
            type="button"
            onClick={() => onSelectVideo(video)}
            className="flex-1 min-w-0 text-left"
          >
            <h3 className="font-display text-[14px] font-semibold text-[#0B162C] dark:text-[#F2F7FF] leading-snug line-clamp-2 group-hover:text-[#145CF0] dark:group-hover:text-[#3B95FF] transition-colors">
              {video.title}
            </h3>
            <p className="mt-1 text-xs text-[#465A7D] dark:text-[#9EB5D6] truncate">
              {[video.viewsText, video.publishedText].filter(Boolean).join(' • ') || displayName}
            </p>
          </button>

          <GlassIconButton
            size="sm"
            selected={isSaved}
            onClick={() => onToggleSave(video.id)}
            aria-label={isSaved ? 'Đã lưu' : 'Xem sau'}
          >
            {isSaved ? (
              <BookmarkCheck className="w-4 h-4" />
            ) : (
              <Bookmark className="w-4 h-4" />
            )}
          </GlassIconButton>
        </div>
      </article>
    );
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto pb-8 animate-spring-pop">
      {/* Sticky Liquid Glass YouTube-Mobile Top Bar */}
      <div className="sticky top-[50px] sm:top-[54px] z-20 liquid-glass-bar border-b border-white/45 dark:border-white/10 px-3 sm:px-5 h-[52px] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <GlassIconButton
            size="sm"
            onClick={onBack}
            aria-label="Quay lại"
            title="Quay lại"
          >
            <ArrowLeft className="w-4 h-4" />
          </GlassIconButton>
          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-bold text-[#0B162C] dark:text-[#F2F7FF] truncate flex items-center gap-1.5">
              <span className="truncate">{displayName}</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-[#339BFF] dark:text-[#38D4FF] shrink-0" />
            </h1>
            <p className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6] truncate">
              {statsSummaryLine}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <GlassIconButton
            size="sm"
            onClick={handleCopyChannelUrl}
            aria-label="Chia sẻ kênh"
            title="Chia sẻ kênh"
          >
            <Share2 className="w-4 h-4" />
          </GlassIconButton>
          <a
            href={channelUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Mở kênh trên YouTube"
            title="Mở trên YouTube"
            className="liquid-glass-orb w-9 h-9 rounded-full text-[#145CF0] dark:text-white flex items-center justify-center hover:brightness-110 active:scale-90 transition-all"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>

      {/* YouTube Mobile Channel Header Card (Real Banner + Avatar + Stats + Bio + Links + Subscribe) */}
      <div className="px-3 sm:px-5 pt-3.5">
        <div className="liquid-glass-surface rounded-[26px] overflow-hidden">
          {/* Channel Banner Art */}
          <div className="relative h-24 sm:h-40 w-full overflow-hidden bg-gradient-to-br from-[#0A39D6]/45 via-[#1665F8]/30 to-[#38D4FF]/25">
            {realBannerUrl ? (
              <img
                src={realBannerUrl}
                alt={`Ảnh bìa ${displayName}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : fallbackBanner ? (
              <img
                src={fallbackBanner}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-110 blur-[6px] opacity-65"
              />
            ) : null}
            <div className="absolute inset-0 bg-gradient-to-t from-[#090B10]/70 via-transparent to-transparent" />
          </div>

          {/* YouTube Mobile Profile Header Body */}
          <div className="px-4 pb-4 pt-3.5 sm:px-6 sm:pb-5 space-y-3">
            {/* Avatar + Name + Handle + Subs + Video Count */}
            <div className="flex items-center gap-3.5">
              <div className="p-1 rounded-full liquid-glass-bubble shadow-lg shrink-0">
                <ChannelAvatar
                  channelName={displayName}
                  avatarUrl={resolvedAvatar}
                  size="lg"
                />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B162C] dark:text-white flex items-center gap-1.5 leading-tight">
                  <span className="truncate">{displayName}</span>
                  <CheckCircle2 className="w-4 h-4 text-[#339BFF] dark:text-[#38D4FF] shrink-0" />
                </h2>
                <p className="text-xs font-medium text-[#283B5E] dark:text-[#D5E3F7] mt-0.5 truncate">
                  {resolvedHandle}
                </p>
                <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] mt-0.5 flex items-center gap-1.5 flex-wrap">
                  {loadingMeta && !channelMeta ? (
                    <span className="inline-flex items-center gap-1 opacity-80">
                      <Loader2 className="w-3 h-3 animate-spin text-[#38D4FF]" />
                      <span>Đang tải thông tin kênh từ YouTube...</span>
                    </span>
                  ) : (
                    <>
                      {channelMeta?.subscriberCountText && (
                        <span>{channelMeta.subscriberCountText}</span>
                      )}
                      {channelMeta?.subscriberCountText && (channelMeta?.videoCountText || mergedVideos.length > 0) && (
                        <span>•</span>
                      )}
                      <span>{channelMeta?.videoCountText || `${mergedVideos.length} video`}</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {/* YouTube Mobile Clickable 1-2 line Bio Preview -> "...thêm >" opens Giới thiệu */}
            <button
              type="button"
              onClick={() => setSubTab('about')}
              className="w-full text-left group flex items-center justify-between gap-2 rounded-xl px-1 py-0.5 hover:bg-white/5 transition-colors"
            >
              <p className="text-xs sm:text-[13px] text-[#35496B] dark:text-[#B9CCE8] line-clamp-2 leading-relaxed">
                {channelMeta?.description
                  ? channelMeta.description
                  : `Tìm hiểu thêm về kênh ${displayName} (${resolvedHandle}), đường liên kết và thống kê hoạt động trên YouTube`}
              </p>
              <span className="text-xs font-bold text-[#0B162C] dark:text-white shrink-0 inline-flex items-center gap-0.5">
                <span>...thêm</span>
                <ChevronRight className="w-3.5 h-3.5 opacity-70" />
              </span>
            </button>

            {/* Primary Creator Link Preview (just like YouTube mobile!) */}
            {primaryLink && (
              <div className="flex items-center gap-1.5 text-xs flex-wrap px-1">
                <Link2 className="w-3.5 h-3.5 text-[#339BFF] dark:text-[#66C7FF] shrink-0" />
                <a
                  href={primaryLink.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="font-semibold text-[#145CF0] dark:text-[#66C7FF] hover:underline truncate max-w-[240px] sm:max-w-xs"
                >
                  {primaryLink.host}
                </a>
                {extraLinksCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setSubTab('about')}
                    className="font-semibold text-[#0B162C] dark:text-white hover:underline"
                  >
                    và {extraLinksCount} đường liên kết khác
                  </button>
                )}
              </div>
            )}

            {/* Full-Width YouTube Mobile Subscribe Action Row */}
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() =>
                  onToggleSubscribe({
                    ...channel,
                    name: displayName,
                    avatar: resolvedAvatar,
                    handle: resolvedHandle,
                    channelId: channelMeta?.channelId || channel.channelId,
                    bannerThumb: realBannerUrl || fallbackBanner || undefined,
                  })
                }
                className={`flex-1 sm:flex-none sm:min-w-[180px] min-h-[40px] px-5 rounded-full text-xs sm:text-[13px] font-bold flex items-center justify-center gap-2 transition-all active:scale-95 ${
                  isSubscribed
                    ? 'liquid-glass-orb text-[#0B162C] dark:text-white'
                    : 'bg-gradient-to-br from-[#339BFF] via-[#1665F8] to-[#0A39D6] text-white border border-white/55 shadow-md'
                }`}
              >
                {isSubscribed ? (
                  <>
                    <BellRing className="w-4 h-4 text-[#38D4FF]" />
                    <span>Đã đăng ký</span>
                  </>
                ) : (
                  <>
                    <Bell className="w-4 h-4" />
                    <span>Đăng ký</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleCopyChannelUrl}
                className="liquid-glass-orb min-h-[40px] px-4 rounded-full text-xs font-semibold text-[#0B162C] dark:text-white flex items-center gap-1.5 active:scale-95 transition-transform"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Chia sẻ</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Swipeable YouTube Mobile Channel Tabs: Trang chủ | Video | Phát trực tiếp | Danh sách phát | Giới thiệu */}
      <div className="px-3 sm:px-5 mt-3.5">
        <div className="liquid-glass-surface rounded-full p-1">
          <HorizontalDragStrip className="flex items-center gap-1">
            {[
              { id: 'home' as const, label: 'Trang chủ' },
              { id: 'videos' as const, label: 'Video' },
              { id: 'live' as const, label: 'Phát trực tiếp' },
              { id: 'playlists' as const, label: 'Danh sách phát' },
              { id: 'about' as const, label: 'Giới thiệu' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`min-h-[36px] px-4 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                  subTab === tab.id
                    ? 'liquid-glass-pill text-[#0B4FD6] dark:text-white font-bold'
                    : 'text-[#465A7D] dark:text-white/75 hover:text-[#0B162C] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </HorizontalDragStrip>
        </div>
      </div>

      {/* Channel Tab Content */}
      <div className="px-3 sm:px-5 mt-4">
        {/* ==================== TAB: TRANG CHỦ ==================== */}
        {subTab === 'home' && (
          <div className="space-y-6">
            {loadingVideos && mergedVideos.length === 0 ? (
              <div className="liquid-glass-surface rounded-[22px] py-14 flex flex-col items-center justify-center gap-2.5">
                <Loader2 className="w-6 h-6 text-[#38D4FF] animate-spin" />
                <p className="text-xs font-medium text-[#465A7D] dark:text-[#9EB5D6]">
                  Đang tải trang chủ kênh {displayName}...
                </p>
              </div>
            ) : mergedVideos.length === 0 ? (
              <div className="liquid-glass-surface rounded-[22px] py-12 px-5 text-center">
                <p className="text-sm font-semibold text-[#0B162C] dark:text-white">
                  Chưa tải được video cho kênh này
                </p>
              </div>
            ) : (
              <>
                {/* Featured Latest Video (YouTube Mobile Channel Trailer / Latest) */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <h3 className="font-display text-sm font-bold text-[#0B162C] dark:text-white">
                      Dành cho bạn
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSubTab('videos')}
                      className="text-xs font-semibold text-[#145CF0] dark:text-[#66C7FF] inline-flex items-center gap-0.5"
                    >
                      <span>Xem tất cả</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-w-xl">{renderVideoCard(mergedVideos[0], 'featured')}</div>
                </section>

                {/* Video mới tải lên */}
                {mergedVideos.length > 1 && (
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="font-display text-sm font-bold text-[#0B162C] dark:text-white">
                        Video mới nhất
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setVideoSort('latest');
                          setSubTab('videos');
                        }}
                        className="text-xs font-semibold text-[#145CF0] dark:text-[#66C7FF]"
                      >
                        Phát tất cả
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4">
                      {mergedVideos.slice(1, 5).map((v) => renderVideoCard(v, 'home-latest'))}
                    </div>
                  </section>
                )}

                {/* Video phổ biến */}
                {popularVideos.length > 1 && (
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="font-display text-sm font-bold text-[#0B162C] dark:text-white">
                        Video phổ biến
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setVideoSort('popular');
                          setSubTab('videos');
                        }}
                        className="text-xs font-semibold text-[#145CF0] dark:text-[#66C7FF]"
                      >
                        Xem thêm
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4">
                      {popularVideos.slice(0, 4).map((v) => renderVideoCard(v, 'home-pop'))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {/* ==================== TAB: VIDEO (Mới nhất | Phổ biến | Cũ nhất) ==================== */}
        {subTab === 'videos' && (
          <div className="space-y-3.5">
            <div className="flex items-center gap-2 flex-wrap">
              {[
                { id: 'latest' as const, label: 'Mới nhất' },
                { id: 'popular' as const, label: 'Phổ biến' },
                { id: 'oldest' as const, label: 'Cũ nhất' },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setVideoSort(pill.id)}
                  className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold transition-all active:scale-95 ${
                    videoSort === pill.id
                      ? 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white shadow-sm'
                      : 'liquid-glass-orb text-[#33486B] dark:text-white/80'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
              {loadingVideos && (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#465A7D] dark:text-[#9EB5D6] ml-1">
                  <Loader2 className="w-3.5 h-3.5 text-[#38D4FF] animate-spin" />
                  <span>Đang cập nhật...</span>
                </span>
              )}
            </div>

            {sortedTabVideos.length === 0 ? (
              <div className="liquid-glass-surface rounded-[22px] py-12 px-5 text-center">
                <p className="text-sm font-semibold text-[#0B162C] dark:text-white">
                  Chưa có video nào cho mục này
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4">
                {sortedTabVideos.map((v) => renderVideoCard(v, 'vid'))}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB: PHÁT TRỰC TIẾP ==================== */}
        {subTab === 'live' && (
          <div className="space-y-3.5">
            {liveOrStreamVideos.length === 0 ? (
              <div className="liquid-glass-surface rounded-[22px] py-12 px-5 text-center space-y-2">
                <Radio className="w-7 h-7 mx-auto text-[#38D4FF] opacity-80" />
                <p className="text-sm font-semibold text-[#0B162C] dark:text-white">
                  Chưa có buổi phát trực tiếp nào gần đây
                </p>
                <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6]">
                  Các buổi livestream hoặc bản phát lại dài của {displayName} sẽ xuất hiện tại đây.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4">
                {liveOrStreamVideos.map((v) => renderVideoCard(v, 'live'))}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB: DANH SÁCH PHÁT ==================== */}
        {subTab === 'playlists' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {generatedPlaylists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => onSelectVideo(pl.videos[0])}
                className="liquid-glass-card rounded-[20px] overflow-hidden text-left group hover:brightness-105 active:scale-[0.99] transition-all"
              >
                <div className="relative aspect-video bg-black overflow-hidden">
                  <img
                    src={pl.videos[0].thumbnail}
                    alt={pl.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 to-transparent" />
                  <span className="liquid-glass-hud absolute bottom-2 right-2 px-2.5 py-1 rounded-full text-[11px] font-semibold text-white inline-flex items-center gap-1.5">
                    <ListVideo className="w-3.5 h-3.5 text-[#38D4FF]" />
                    <span>{pl.videos.length} video</span>
                  </span>
                </div>
                <div className="p-3.5">
                  <h3 className="font-display text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF] line-clamp-1">
                    {pl.title}
                  </h3>
                  <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] mt-0.5 line-clamp-1">
                    {pl.subtitle}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* ==================== TAB: GIỚI THIỆU (Authentic YouTube Mobile About) ==================== */}
        {subTab === 'about' && (
          <div className="max-w-2xl space-y-4">
            {/* 1. Mô tả */}
            <div className="liquid-glass-surface rounded-[22px] p-4 sm:p-5 space-y-2.5">
              <h3 className="font-display text-sm font-bold text-[#0B162C] dark:text-white">
                Mô tả
              </h3>
              {loadingMeta && !channelMeta ? (
                <div className="flex items-center gap-2 text-xs text-[#465A7D] dark:text-[#9EB5D6] py-2">
                  <Loader2 className="w-4 h-4 text-[#38D4FF] animate-spin" />
                  <span>Đang tải phần giới thiệu chính thức từ YouTube...</span>
                </div>
              ) : (
                <p className="text-xs sm:text-[13.5px] text-[#283B5E] dark:text-[#D5E3F7] leading-relaxed whitespace-pre-line">
                  {channelMeta?.description?.trim()
                    ? channelMeta.description
                    : `Chào mừng bạn đến với kênh ${displayName} (${resolvedHandle}) trên YouTube. Toàn bộ video của kênh được phát sạch không quảng cáo trong NonePlay.`}
                </p>
              )}
            </div>

            {/* 2. Đường liên kết */}
            {safeCreatorLinks.length > 0 && (
              <div className="liquid-glass-surface rounded-[22px] p-4 sm:p-5 space-y-3">
                <h3 className="font-display text-sm font-bold text-[#0B162C] dark:text-white">
                  Đường liên kết
                </h3>
                <div className="space-y-2.5">
                  {safeCreatorLinks.map((lk, idx) => (
                    <a
                      key={`${lk.url}-${idx}`}
                      href={lk.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="flex items-center gap-3 p-2.5 rounded-2xl liquid-glass-orb hover:brightness-110 transition-all"
                    >
                      <div className="w-9 h-9 rounded-full bg-[#339BFF]/15 text-[#145CF0] dark:text-[#66C7FF] flex items-center justify-center shrink-0">
                        <Link2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-[13px] font-bold text-[#0B162C] dark:text-white truncate">
                          {lk.title}
                        </p>
                        <p className="text-[11.5px] text-[#145CF0] dark:text-[#66C7FF] truncate">
                          {lk.host} • {lk.displayUrl}
                        </p>
                      </div>
                      <ExternalLink className="w-4 h-4 text-[#465A7D] dark:text-[#8CA4C8] shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* 3. Thông tin thêm (Exact YouTube Mobile Metadata Rows) */}
            <div className="liquid-glass-surface rounded-[22px] p-4 sm:p-5 space-y-3.5">
              <h3 className="font-display text-sm font-bold text-[#0B162C] dark:text-white">
                Thông tin thêm
              </h3>

              <div className="space-y-3 text-xs sm:text-[13px] text-[#283B5E] dark:text-[#D5E3F7]">
                {/* Channel URL + copy */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Globe className="w-4 h-4 text-[#465A7D] dark:text-[#8CA4C8] shrink-0" />
                    <a
                      href={channelUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#145CF0] dark:text-[#66C7FF] hover:underline truncate"
                    >
                      {displayChannelUrlShort}
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyChannelUrl}
                    aria-label="Sao chép đường dẫn kênh"
                    className="liquid-glass-orb w-8 h-8 rounded-full flex items-center justify-center text-[#465A7D] dark:text-white/80 shrink-0 active:scale-90 transition-transform"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>

                {channelMeta?.country && (
                  <div className="flex items-center gap-3">
                    <MapPin className="w-4 h-4 text-[#465A7D] dark:text-[#8CA4C8] shrink-0" />
                    <span>{channelMeta.country}</span>
                  </div>
                )}

                {channelMeta?.joinedDateText && (
                  <div className="flex items-center gap-3">
                    <Info className="w-4 h-4 text-[#465A7D] dark:text-[#8CA4C8] shrink-0" />
                    <span>{channelMeta.joinedDateText}</span>
                  </div>
                )}

                {channelMeta?.subscriberCountText && (
                  <div className="flex items-center gap-3">
                    <Users className="w-4 h-4 text-[#465A7D] dark:text-[#8CA4C8] shrink-0" />
                    <span>{channelMeta.subscriberCountText}</span>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <VideoIcon className="w-4 h-4 text-[#465A7D] dark:text-[#8CA4C8] shrink-0" />
                  <span>{channelMeta?.videoCountText || `${mergedVideos.length} video`}</span>
                </div>

                {channelMeta?.viewCountText && (
                  <div className="flex items-center gap-3">
                    <TrendingUp className="w-4 h-4 text-[#465A7D] dark:text-[#8CA4C8] shrink-0" />
                    <span>{channelMeta.viewCountText}</span>
                  </div>
                )}
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-2 border-t border-[#0B162C]/8 dark:border-white/10">
                <a
                  href={channelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="liquid-glass-orb min-h-[38px] px-4 rounded-full text-xs font-semibold text-[#145CF0] dark:text-[#38D4FF] inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Mở trên YouTube</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopyChannelUrl}
                  className="liquid-glass-orb min-h-[38px] px-4 rounded-full text-xs font-semibold text-[#0B162C] dark:text-white inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Chia sẻ kênh</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
