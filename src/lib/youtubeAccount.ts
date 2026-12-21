import type { VideoItem } from '../types/video';
import type { ChannelTarget } from '../components/ChannelProfileView';

export interface YouTubeMyChannel {
  channelId: string;
  title: string;
  customUrl: string | null;
  avatar: string | null;
  subscriberCountText: string | null;
  videoCount: number;
}

export interface YouTubeSubscribedChannel extends ChannelTarget {
  channelId: string;
  description?: string;
  newItemCount: number;
  totalItemCount: number;
}

export interface YouTubeUserPlaylist {
  id: string;
  title: string;
  thumbnail: string | null;
  itemCount: number;
  privacyStatus?: string;
}

export interface YouTubeAccountSnapshot {
  myChannel: YouTubeMyChannel | null;
  subscriptions: YouTubeSubscribedChannel[];
  subscriptionVideos: VideoItem[];
  likedVideos: VideoItem[];
  playlists: YouTubeUserPlaylist[];
  syncedAt: number;
}

export interface WatchedVideoRecord {
  video: VideoItem;
  watchedAt: number;
}

export class YouTubeAuthExpiredError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'YouTubeAuthExpiredError';
    this.status = status;
  }
}

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';
const ALLOWED_IMAGE_HOSTS = new Set([
  'i.ytimg.com',
  'i9.ytimg.com',
  'img.youtube.com',
  'yt3.ggpht.com',
  'yt3.googleusercontent.com',
  'lh3.googleusercontent.com',
]);

function sanitizeImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > 600) return null;
  if (raw.startsWith('/api/youtube/avatar-proxy?url=')) return raw;
  try {
    const parsed = new URL(raw);
    if (
      parsed.protocol === 'https:' &&
      !parsed.username &&
      !parsed.password &&
      ALLOWED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function pickBestThumbnail(
  thumbnails?: Record<string, { url?: string }>
): string | null {
  if (!thumbnails || typeof thumbnails !== 'object') return null;
  const order = ['maxres', 'standard', 'high', 'medium', 'default'];
  for (const key of order) {
    const candidate = sanitizeImageUrl(thumbnails[key]?.url);
    if (candidate) return candidate;
  }
  return null;
}

export function formatIsoDuration(iso?: string): string {
  if (!iso || typeof iso !== 'string') return '';
  if (iso === 'P0D' || iso === 'PT0S') return 'LIVE';
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return '';
  const hours = Number.parseInt(match[1] || '0', 10);
  const minutes = Number.parseInt(match[2] || '0', 10);
  const seconds = Number.parseInt(match[3] || '0', 10);
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function formatVietnameseCount(rawCount?: string | number): string {
  const num = typeof rawCount === 'number' ? rawCount : Number.parseInt(String(rawCount || ''), 10);
  if (!Number.isFinite(num) || num < 0) return '';
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')} Tỷ`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')} Tr`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')} N`;
  return String(num);
}

export function formatRelativeVietnameseDate(isoDate?: string): string {
  if (!isoDate) return '';
  const ts = Date.parse(isoDate);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} ngày trước`;
  const diffWeek = Math.floor(diffDay / 7);
  if (diffWeek < 5) return `${diffWeek} tuần trước`;
  const diffMonth = Math.floor(diffDay / 30);
  if (diffMonth < 12) return `${diffMonth} tháng trước`;
  const diffYear = Math.floor(diffDay / 365);
  return `${diffYear} năm trước`;
}

async function ytFetchJson<T>(
  path: string,
  params: Record<string, string>,
  accessToken: string,
  signal?: AbortSignal
): Promise<T> {
  const url = new URL(`${YT_API_BASE}/${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 12000);
  const onParentAbort = () => controller.abort();
  signal?.addEventListener('abort', onParentAbort, { once: true });

  try {
    const resp = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (resp.status === 401) {
      throw new YouTubeAuthExpiredError(
        401,
        'Phiên kết nối YouTube đã hết hạn. Vui lòng đồng bộ lại tài khoản Google.'
      );
    }

    if (!resp.ok) {
      let reason = '';
      try {
        const errBody = await resp.json();
        reason =
          errBody?.error?.errors?.[0]?.reason ||
          errBody?.error?.message ||
          '';
      } catch {
        // ignore JSON parse failure
      }
      if (resp.status === 403) {
        if (reason.toLowerCase().includes('insufficient') || reason.toLowerCase().includes('scope')) {
          throw new YouTubeAuthExpiredError(
            403,
            'Tài khoản chưa cấp quyền đọc dữ liệu YouTube. Nhấn đồng bộ để cấp quyền.'
          );
        }
        throw new Error(
          'Không thể đọc dữ liệu YouTube lúc này (vui lòng kiểm tra quyền YouTube Data API hoặc thử lại sau).'
        );
      }
      throw new Error(`Lỗi YouTube API (${resp.status}).`);
    }

    return (await resp.json()) as T;
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

interface RawYouTubeListResponse<T> {
  items?: T[];
}

function isValidVideoId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(id);
}

/**
 * Enrich a list of video IDs with duration, view counts, and clean metadata in 1 batched API call.
 */
async function enrichVideosById(
  videoIds: string[],
  accessToken: string,
  channelAvatarMap: Map<string, string | null>,
  signal?: AbortSignal
): Promise<Map<string, { durationText: string; viewsText: string; channelAvatar: string | null }>> {
  const uniqueIds = Array.from(new Set(videoIds.filter(isValidVideoId))).slice(0, 50);
  const result = new Map<string, { durationText: string; viewsText: string; channelAvatar: string | null }>();
  if (uniqueIds.length === 0) return result;

  try {
    const data = await ytFetchJson<
      RawYouTubeListResponse<{
        id?: string;
        snippet?: { channelId?: string };
        contentDetails?: { duration?: string };
        statistics?: { viewCount?: string };
      }>
    >(
      'videos',
      {
        part: 'snippet,contentDetails,statistics',
        id: uniqueIds.join(','),
        maxResults: String(uniqueIds.length),
      },
      accessToken,
      signal
    );

    (data.items || []).forEach((item) => {
      if (!isValidVideoId(item.id)) return;
      const views = formatVietnameseCount(item.statistics?.viewCount);
      result.set(item.id, {
        durationText: formatIsoDuration(item.contentDetails?.duration),
        viewsText: views ? `${views} lượt xem` : '',
        channelAvatar: item.snippet?.channelId
          ? channelAvatarMap.get(item.snippet.channelId) ?? null
          : null,
      });
    });
  } catch {
    // Non-fatal: still return playlist items without duration/views
  }
  return result;
}

export async function fetchYouTubePlaylistVideos(
  accessToken: string,
  playlistId: string,
  signal?: AbortSignal
): Promise<VideoItem[]> {
  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(playlistId)) {
    return [];
  }

  const data = await ytFetchJson<
    RawYouTubeListResponse<{
      snippet?: {
        title?: string;
        publishedAt?: string;
        videoOwnerChannelTitle?: string;
        videoOwnerChannelId?: string;
        channelTitle?: string;
        channelId?: string;
        thumbnails?: Record<string, { url?: string }>;
        resourceId?: { videoId?: string };
      };
      contentDetails?: {
        videoId?: string;
        videoPublishedAt?: string;
      };
    }>
  >(
    'playlistItems',
    {
      part: 'snippet,contentDetails',
      playlistId,
      maxResults: '25',
    },
    accessToken,
    signal
  );

  const rawItems = (data.items || []).filter((item) => {
    const vid = item.contentDetails?.videoId || item.snippet?.resourceId?.videoId;
    const title = item.snippet?.title || '';
    return (
      isValidVideoId(vid) &&
      title !== 'Private video' &&
      title !== 'Deleted video'
    );
  });

  const ids = rawItems
    .map((i) => i.contentDetails?.videoId || i.snippet?.resourceId?.videoId || '')
    .filter(isValidVideoId);

  const detailsMap = await enrichVideosById(ids, accessToken, new Map(), signal);

  return rawItems.map((item) => {
    const vid = (item.contentDetails?.videoId || item.snippet?.resourceId?.videoId) as string;
    const snippet = item.snippet || {};
    const detail = detailsMap.get(vid);
    const publishedIso = item.contentDetails?.videoPublishedAt || snippet.publishedAt;
    const thumb =
      pickBestThumbnail(snippet.thumbnails) ||
      `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;

    return {
      id: vid,
      title: (snippet.title || 'Video YouTube').slice(0, 160),
      channelName: (
        snippet.videoOwnerChannelTitle ||
        snippet.channelTitle ||
        'YouTube'
      ).slice(0, 100),
      channelId: snippet.videoOwnerChannelId || snippet.channelId,
      channelAvatar: detail?.channelAvatar ?? null,
      viewsText: detail?.viewsText || '',
      publishedText: formatRelativeVietnameseDate(publishedIso),
      durationText: detail?.durationText || '',
      thumbnail: thumb,
    };
  });
}

export async function fetchYouTubeAccountData(
  accessToken: string,
  signal?: AbortSignal
): Promise<YouTubeAccountSnapshot> {
  const [channelRes, subsRes, likedRes, playlistsRes] = await Promise.all([
    ytFetchJson<
      RawYouTubeListResponse<{
        id?: string;
        snippet?: {
          title?: string;
          customUrl?: string;
          thumbnails?: Record<string, { url?: string }>;
        };
        statistics?: {
          subscriberCount?: string;
          hiddenSubscriberCount?: boolean;
          videoCount?: string;
        };
      }>
    >(
      'channels',
      { part: 'snippet,statistics', mine: 'true' },
      accessToken,
      signal
    ).catch((err) => {
      if (err instanceof YouTubeAuthExpiredError) throw err;
      return { items: [] };
    }),

    ytFetchJson<
      RawYouTubeListResponse<{
        snippet?: {
          title?: string;
          description?: string;
          resourceId?: { channelId?: string };
          thumbnails?: Record<string, { url?: string }>;
        };
        contentDetails?: {
          newItemCount?: number;
          totalItemCount?: number;
        };
      }>
    >(
      'subscriptions',
      {
        part: 'snippet,contentDetails',
        mine: 'true',
        maxResults: '50',
        order: 'relevance',
      },
      accessToken,
      signal
    ),

    ytFetchJson<
      RawYouTubeListResponse<{
        id?: string;
        snippet?: {
          title?: string;
          channelTitle?: string;
          channelId?: string;
          publishedAt?: string;
          thumbnails?: Record<string, { url?: string }>;
        };
        contentDetails?: { duration?: string };
        statistics?: { viewCount?: string };
      }>
    >(
      'videos',
      {
        part: 'snippet,contentDetails,statistics',
        myRating: 'like',
        maxResults: '24',
      },
      accessToken,
      signal
    ).catch((err) => {
      if (err instanceof YouTubeAuthExpiredError) throw err;
      return { items: [] };
    }),

    ytFetchJson<
      RawYouTubeListResponse<{
        id?: string;
        snippet?: {
          title?: string;
          thumbnails?: Record<string, { url?: string }>;
        };
        contentDetails?: { itemCount?: number };
        status?: { privacyStatus?: string };
      }>
    >(
      'playlists',
      {
        part: 'snippet,contentDetails,status',
        mine: 'true',
        maxResults: '20',
      },
      accessToken,
      signal
    ).catch((err) => {
      if (err instanceof YouTubeAuthExpiredError) throw err;
      return { items: [] };
    }),
  ]);

  // 1. User's own YouTube channel profile
  const rawChannel = channelRes.items?.[0];
  const myChannel: YouTubeMyChannel | null = rawChannel?.id
    ? {
        channelId: rawChannel.id,
        title: (rawChannel.snippet?.title || 'Kênh của bạn').slice(0, 100),
        customUrl: rawChannel.snippet?.customUrl || null,
        avatar: pickBestThumbnail(rawChannel.snippet?.thumbnails),
        subscriberCountText:
          rawChannel.statistics?.hiddenSubscriberCount || !rawChannel.statistics?.subscriberCount
            ? null
            : `${formatVietnameseCount(rawChannel.statistics.subscriberCount)} người đăng ký`,
        videoCount: Number.parseInt(rawChannel.statistics?.videoCount || '0', 10) || 0,
      }
    : null;

  // 2. Real Subscribed Channels
  const channelAvatarMap = new Map<string, string | null>();
  const subscriptions: YouTubeSubscribedChannel[] = [];
  for (const item of subsRes.items || []) {
    const channelId = item.snippet?.resourceId?.channelId;
    const name = item.snippet?.title?.trim();
    if (!channelId || !name) continue;
    const avatar = pickBestThumbnail(item.snippet?.thumbnails);
    channelAvatarMap.set(channelId, avatar);
    subscriptions.push({
      channelId,
      name: name.slice(0, 100),
      avatar,
      description: item.snippet?.description?.slice(0, 200),
      newItemCount: Number(item.contentDetails?.newItemCount || 0),
      totalItemCount: Number(item.contentDetails?.totalItemCount || 0),
    });
  }

  // 3. Real Liked Videos
  const likedVideos: VideoItem[] = (likedRes.items || [])
    .filter((item) => isValidVideoId(item.id))
    .map((item) => {
      const id = item.id as string;
      const snippet = item.snippet || {};
      const views = formatVietnameseCount(item.statistics?.viewCount);
      return {
        id,
        title: (snippet.title || 'Video đã thích').slice(0, 160),
        channelName: (snippet.channelTitle || 'YouTube').slice(0, 100),
        channelId: snippet.channelId,
        channelAvatar: snippet.channelId ? channelAvatarMap.get(snippet.channelId) ?? null : null,
        viewsText: views ? `${views} lượt xem` : '',
        publishedText: formatRelativeVietnameseDate(snippet.publishedAt),
        durationText: formatIsoDuration(item.contentDetails?.duration),
        thumbnail:
          pickBestThumbnail(snippet.thumbnails) || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      };
    });

  // 4. Real Playlists
  const playlists: YouTubeUserPlaylist[] = (playlistsRes.items || [])
    .filter((p) => typeof p.id === 'string' && p.id.length > 0)
    .map((p) => ({
      id: p.id as string,
      title: (p.snippet?.title || 'Danh sách phát').slice(0, 120),
      thumbnail: pickBestThumbnail(p.snippet?.thumbnails),
      itemCount: Number(p.contentDetails?.itemCount || 0),
      privacyStatus: p.status?.privacyStatus,
    }));

  // 5. Latest uploads from up to 10 subscribed channels (fast 1-quota-unit UU playlists)
  const uploadCandidates = subscriptions
    .filter((s) => /^UC[a-zA-Z0-9_-]{22}$/.test(s.channelId))
    .slice(0, 10);

  const rawUploadBatches = await Promise.all(
    uploadCandidates.map(async (sub) => {
      const uploadsPlaylistId = `UU${sub.channelId.slice(2)}`;
      try {
        const res = await ytFetchJson<
          RawYouTubeListResponse<{
            snippet?: {
              title?: string;
              publishedAt?: string;
              thumbnails?: Record<string, { url?: string }>;
              resourceId?: { videoId?: string };
            };
            contentDetails?: {
              videoId?: string;
              videoPublishedAt?: string;
            };
          }>
        >(
          'playlistItems',
          {
            part: 'snippet,contentDetails',
            playlistId: uploadsPlaylistId,
            maxResults: '3',
          },
          accessToken,
          signal
        );

        return (res.items || [])
          .map((item): { publishedMs: number; video: VideoItem } | null => {
            const vid = item.contentDetails?.videoId || item.snippet?.resourceId?.videoId;
            if (!isValidVideoId(vid)) return null;
            const publishedIso = item.contentDetails?.videoPublishedAt || item.snippet?.publishedAt || '';
            const publishedMs = Date.parse(publishedIso) || 0;
            const video: VideoItem = {
              id: vid,
              title: (item.snippet?.title || 'Video mới').slice(0, 160),
              channelName: sub.name,
              channelId: sub.channelId,
              channelAvatar: sub.avatar,
              viewsText: '',
              publishedText: formatRelativeVietnameseDate(publishedIso),
              durationText: '',
              thumbnail:
                pickBestThumbnail(item.snippet?.thumbnails) ||
                `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            };
            return { publishedMs, video };
          })
          .filter((x): x is { publishedMs: number; video: VideoItem } => x !== null);
      } catch {
        return [];
      }
    })
  );

  const flatUploads = rawUploadBatches
    .flat()
    .sort((a, b) => b.publishedMs - a.publishedMs);

  // Deduplicate by videoId & enrich with views + duration
  const seenUploadIds = new Set<string>();
  const uniqueUploadVideos: VideoItem[] = [];
  for (const entry of flatUploads) {
    if (seenUploadIds.has(entry.video.id)) continue;
    seenUploadIds.add(entry.video.id);
    uniqueUploadVideos.push(entry.video);
    if (uniqueUploadVideos.length >= 28) break;
  }

  const enrichedUploads = await enrichVideosById(
    uniqueUploadVideos.map((v) => v.id),
    accessToken,
    channelAvatarMap,
    signal
  );

  const subscriptionVideos: VideoItem[] = uniqueUploadVideos.map((v) => {
    const info = enrichedUploads.get(v.id);
    return {
      ...v,
      durationText: info?.durationText || v.durationText,
      viewsText: info?.viewsText || v.viewsText,
      channelAvatar: v.channelAvatar || info?.channelAvatar || null,
    };
  });

  return {
    myChannel,
    subscriptions,
    subscriptionVideos,
    likedVideos,
    playlists,
    syncedAt: Date.now(),
  };
}

// ============================================================================
// Per-Account Watch History & Watch Later Persistence (scoped by Google UID)
// ============================================================================

function safeUidKey(uid: string | null | undefined): string {
  if (!uid) return 'guest';
  return uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'guest';
}

export function getAccountHistoryKey(uid: string | null | undefined): string {
  return `noneplay_acct_history_v2_${safeUidKey(uid)}`;
}

export function getAccountSavedKey(uid: string | null | undefined): string {
  return `noneplay_acct_saved_v2_${safeUidKey(uid)}`;
}

function sanitizeStoredVideo(raw: unknown): VideoItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!isValidVideoId(obj.id) || typeof obj.title !== 'string') return null;
  return {
    id: obj.id,
    title: obj.title.slice(0, 180),
    channelName: typeof obj.channelName === 'string' ? obj.channelName.slice(0, 100) : 'YouTube',
    channelHandle: typeof obj.channelHandle === 'string' ? obj.channelHandle.slice(0, 64) : undefined,
    channelId: typeof obj.channelId === 'string' ? obj.channelId.slice(0, 40) : undefined,
    channelAvatar: sanitizeImageUrl(obj.channelAvatar),
    viewsText: typeof obj.viewsText === 'string' ? obj.viewsText.slice(0, 60) : '',
    publishedText: typeof obj.publishedText === 'string' ? obj.publishedText.slice(0, 60) : '',
    durationText: typeof obj.durationText === 'string' ? obj.durationText.slice(0, 20) : '',
    thumbnail:
      sanitizeImageUrl(obj.thumbnail) || `https://i.ytimg.com/vi/${obj.id}/hqdefault.jpg`,
  };
}

export function readAccountWatchHistory(uid: string | null | undefined): WatchedVideoRecord[] {
  try {
    const raw = window.localStorage.getItem(getAccountHistoryKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: WatchedVideoRecord[] = [];
    for (const entry of parsed) {
      const video = sanitizeStoredVideo(entry?.video);
      if (!video) continue;
      out.push({
        video,
        watchedAt: typeof entry?.watchedAt === 'number' ? entry.watchedAt : Date.now(),
      });
      if (out.length >= 60) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function writeAccountWatchHistory(
  uid: string | null | undefined,
  records: WatchedVideoRecord[]
): void {
  try {
    window.localStorage.setItem(
      getAccountHistoryKey(uid),
      JSON.stringify(records.slice(0, 60))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function readAccountSavedVideos(uid: string | null | undefined): VideoItem[] {
  try {
    const raw = window.localStorage.getItem(getAccountSavedKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => sanitizeStoredVideo(item))
      .filter((v): v is VideoItem => Boolean(v))
      .slice(0, 80);
  } catch {
    return [];
  }
}

export function writeAccountSavedVideos(
  uid: string | null | undefined,
  items: VideoItem[]
): void {
  try {
    window.localStorage.setItem(getAccountSavedKey(uid), JSON.stringify(items.slice(0, 80)));
  } catch {
    // ignore storage quota errors
  }
}
