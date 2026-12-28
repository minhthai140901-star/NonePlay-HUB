import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY?.trim() || '';

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const CHANNEL_HANDLE_REGEX = /^@[a-zA-Z0-9._-]{2,60}$/;
const CHANNEL_ID_REGEX = /^UC[a-zA-Z0-9_-]{22}$/;

const ALLOWED_IMAGE_HOSTS = new Set([
  'yt3.googleusercontent.com',
  'yt3.ggpht.com',
  'i.ytimg.com',
  'i9.ytimg.com',
]);

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
]);

function isPrivateOrLocalHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    h === 'localhost' ||
    h === '::1' ||
    h === '0.0.0.0' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.startsWith('fc') ||
    h.startsWith('fd') ||
    h.startsWith('fe80:')
  ) {
    return true;
  }
  const ipv4Match = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

class SlidingWindowRateLimiter {
  private buckets = new Map<string, { count: number; resetAt: number }>();
  private maxRequests: number;
  private windowMs: number;
  private maxTrackedIps: number;
  constructor(maxRequests: number, windowMs: number, maxTrackedIps = 2000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.maxTrackedIps = maxTrackedIps;
  }

  allow(ipKey: string): { ok: boolean; retryAfterSec: number } {
    const now = Date.now();
    const existing = this.buckets.get(ipKey);
    if (!existing || now > existing.resetAt) {
      if (this.buckets.size >= this.maxTrackedIps) {
        const oldest = this.buckets.keys().next().value;
        if (oldest !== undefined) this.buckets.delete(oldest);
      }
      this.buckets.set(ipKey, { count: 1, resetAt: now + this.windowMs });
      return { ok: true, retryAfterSec: 0 };
    }
    if (existing.count >= this.maxRequests) {
      return { ok: false, retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) };
    }
    existing.count += 1;
    return { ok: true, retryAfterSec: 0 };
  }
}

const ALLOWED_YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'music.youtube.com',
]);

interface CachedEntry<T> {
  value: T;
  expiresAt: number;
}

class BoundedCache<T> {
  private store = new Map<string, CachedEntry<T>>();
  private maxSize: number;
  private ttlMs: number;
  constructor(maxSize: number, ttlMs: number) {
    this.maxSize = maxSize;
    this.ttlMs = ttlMs;
  }

  get(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key: string, value: T): void {
    if (this.store.size >= this.maxSize) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }
}

interface ResolvedVideo {
  id: string;
  title: string;
  channelName: string;
  channelHandle?: string;
  channelId?: string;
  channelAvatar: string | null;
  viewsText: string;
  publishedText: string;
  durationText: string;
  thumbnail: string;
  description?: string;
}

interface ChannelExternalLink {
  title: string;
  url: string;
  displayUrl: string;
}

interface ResolvedChannelProfile {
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

const videoCache = new BoundedCache<ResolvedVideo>(250, 1000 * 60 * 60);
const avatarCache = new BoundedCache<string>(250, 1000 * 60 * 60 * 6);
const searchCache = new BoundedCache<ResolvedVideo[]>(100, 1000 * 60 * 15);
const channelProfileCache = new BoundedCache<ResolvedChannelProfile>(100, 1000 * 60 * 30);

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
};

function extractVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (VIDEO_ID_REGEX.test(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_YT_HOSTS.has(host)) return null;

    if (host === 'youtu.be') {
      const candidate = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      return VIDEO_ID_REGEX.test(candidate) ? candidate : null;
    }

    const vParam = parsed.searchParams.get('v');
    if (vParam && VIDEO_ID_REGEX.test(vParam)) return vParam;

    const segments = parsed.pathname.split('/').filter(Boolean);
    if (
      segments.length >= 2 &&
      (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live') &&
      VIDEO_ID_REGEX.test(segments[1])
    ) {
      return segments[1];
    }
  } catch {
    return null;
  }
  return null;
}

function isAllowedImageUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_IMAGE_HOSTS.has(host)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractBalancedJson(source: string, marker: string): unknown | null {
  const markerIndex = source.indexOf(marker);
  if (markerIndex === -1) return null;

  const startBrace = source.indexOf('{', markerIndex + marker.length);
  if (startBrace === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startBrace; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(source.slice(startBrace, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function normalizeImageUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  const cleaned = url.startsWith('//') ? `https:${url}` : url;
  return isAllowedImageUrl(cleaned) ? cleaned : null;
}

function extractText(obj: any): string {
  if (!obj) return '';
  if (typeof obj.simpleText === 'string') return obj.simpleText;
  if (Array.isArray(obj.runs)) {
    return obj.runs.map((r: any) => (typeof r?.text === 'string' ? r.text : '')).join('');
  }
  return '';
}

function formatVietnameseViews(countNum: number): string {
  if (!Number.isFinite(countNum) || countNum <= 0) return 'Đang cập nhật lượt xem';
  if (countNum >= 1_000_000) {
    return `${(countNum / 1_000_000).toFixed(1).replace('.0', '').replace('.', ',')} Tr lượt xem`;
  }
  if (countNum >= 1_000) {
    return `${Math.round(countNum / 1_000)} N lượt xem`;
  }
  return `${countNum} lượt xem`;
}

async function fetchChannelAvatarByHandleOrId(identifier: string): Promise<string | null> {
  const cached = avatarCache.get(identifier);
  if (cached) return cached;

  let targetUrl: string | null = null;
  if (CHANNEL_HANDLE_REGEX.test(identifier)) {
    targetUrl = `https://www.youtube.com/${encodeURIComponent(identifier)}`;
  } else if (CHANNEL_ID_REGEX.test(identifier)) {
    targetUrl = `https://www.youtube.com/channel/${encodeURIComponent(identifier)}`;
  }
  if (!targetUrl) return null;

  try {
    const resp = await fetch(targetUrl, {
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) return null;
    const html = await resp.text();
    const ogMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    const avatarUrl = normalizeImageUrl(ogMatch?.[1] ? decodeHtmlEntities(ogMatch[1]) : null);
    if (avatarUrl) {
      avatarCache.set(identifier, avatarUrl);
      return avatarUrl;
    }
  } catch {
    return null;
  }
  return null;
}

async function resolveVideoMetadata(videoId: string): Promise<ResolvedVideo> {
  const cached = videoCache.get(videoId);
  if (cached) return cached;

  // Prefer official YouTube Data API v3 when server key is configured
  if (YOUTUBE_API_KEY) {
    try {
      const apiUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
      apiUrl.searchParams.set('part', 'snippet,statistics,contentDetails');
      apiUrl.searchParams.set('id', videoId);
      apiUrl.searchParams.set('key', YOUTUBE_API_KEY);

      const vidResp = await fetch(apiUrl.toString(), { signal: AbortSignal.timeout(6000) });
      if (vidResp.ok) {
        const data: any = await vidResp.json();
        const item = data?.items?.[0];
        if (item?.snippet) {
          const channelId = item.snippet.channelId as string | undefined;
          let channelAvatar: string | null = null;
          if (channelId && CHANNEL_ID_REGEX.test(channelId)) {
            const chUrl = new URL('https://www.googleapis.com/youtube/v3/channels');
            chUrl.searchParams.set('part', 'snippet');
            chUrl.searchParams.set('id', channelId);
            chUrl.searchParams.set('key', YOUTUBE_API_KEY);
            const chResp = await fetch(chUrl.toString(), { signal: AbortSignal.timeout(5000) });
            if (chResp.ok) {
              const chData: any = await chResp.json();
              const thumb = chData?.items?.[0]?.snippet?.thumbnails;
              channelAvatar = normalizeImageUrl(thumb?.medium?.url || thumb?.default?.url);
              if (channelAvatar) avatarCache.set(channelId, channelAvatar);
            }
          }

          const resolved: ResolvedVideo = {
            id: videoId,
            title: item.snippet.title || 'Video YouTube',
            channelName: item.snippet.channelTitle || 'Kênh YouTube',
            channelId,
            channelAvatar,
            viewsText: formatVietnameseViews(Number(item.statistics?.viewCount || 0)),
            publishedText: item.snippet.publishedAt
              ? new Date(item.snippet.publishedAt).toLocaleDateString('vi-VN')
              : 'YouTube',
            durationText: '',
            thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          };
          videoCache.set(videoId, resolved);
          return resolved;
        }
      }
    } catch {
      // Fall through to watch-page metadata resolution
    }
  }

  let title = '';
  let channelName = '';
  let channelHandle: string | undefined;
  let channelId: string | undefined;
  let channelAvatar: string | null = null;
  let viewsText = '';
  let publishedText = '';
  let durationText = '';

  // Primary public resolution: YouTube watch page JSON payloads (gives real channel avatar!)
  try {
    const watchResp = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=vi`, {
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(8000),
    });
    if (watchResp.ok) {
      const html = await watchResp.text();
      const playerResponse: any = extractBalancedJson(html, 'var ytInitialPlayerResponse =');
      const initialData: any = extractBalancedJson(html, 'var ytInitialData =');

      const details = playerResponse?.videoDetails;
      if (details) {
        title = typeof details.title === 'string' ? details.title : '';
        channelName = typeof details.author === 'string' ? details.author : '';
        channelId = typeof details.channelId === 'string' ? details.channelId : undefined;
        if (details.viewCount) {
          viewsText = formatVietnameseViews(Number(details.viewCount));
        }
        const secs = Number(details.lengthSeconds || 0);
        if (secs > 0) {
          const h = Math.floor(secs / 3600);
          const m = Math.floor((secs % 3600) / 60);
          const s = secs % 60;
          durationText =
            h > 0
              ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
              : `${m}:${String(s).padStart(2, '0')}`;
        }
      }

      const contents =
        initialData?.contents?.twoColumnWatchNextResults?.results?.results?.contents || [];
      for (const block of contents) {
        const primary = block?.videoPrimaryInfoRenderer;
        if (primary) {
          if (!title) title = extractText(primary.title);
          const viewRenderer = primary.viewCount?.videoViewCountRenderer;
          const exactViews = extractText(viewRenderer?.shortViewCount) || extractText(viewRenderer?.viewCount);
          if (exactViews) viewsText = exactViews;
          const relDate = extractText(primary.relativeDateText) || extractText(primary.dateText);
          if (relDate) publishedText = relDate;
        }

        const owner = block?.videoSecondaryInfoRenderer?.owner?.videoOwnerRenderer;
        if (owner) {
          if (!channelName) channelName = extractText(owner.title);
          const thumbs = owner.thumbnail?.thumbnails;
          if (Array.isArray(thumbs) && thumbs.length > 0) {
            const best = thumbs[thumbs.length - 1]?.url || thumbs[0]?.url;
            channelAvatar = normalizeImageUrl(best);
          }
          const canonical = owner.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl;
          if (typeof canonical === 'string' && canonical.startsWith('/@')) {
            channelHandle = canonical.slice(1);
          }
          const browseId = owner.navigationEndpoint?.browseEndpoint?.browseId;
          if (!channelId && typeof browseId === 'string') {
            channelId = browseId;
          }
        }
      }

      if (!channelAvatar) {
        // Secondary regex check for yt3 avatar URL inside videoOwnerRenderer block
        const ownerIdx = html.indexOf('videoOwnerRenderer');
        if (ownerIdx !== -1) {
          const snippet = html.slice(ownerIdx, ownerIdx + 1800);
          const yt3Match = snippet.match(/https:\/\/yt3\.(?:googleusercontent|ggpht)\.com\/[^"\\]+/);
          if (yt3Match) {
            channelAvatar = normalizeImageUrl(yt3Match[0]);
          }
        }
      }
    }
  } catch {
    // Fall back to oEmbed below
  }

  // Fallback: YouTube oEmbed API for title/channelName/handle + channel og:image for real avatar
  if (!title || !channelName || !channelAvatar) {
    try {
      const oembedResp = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(
          `https://www.youtube.com/watch?v=${videoId}`
        )}&format=json`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (oembedResp.ok) {
        const oembed: any = await oembedResp.json();
        if (!title && typeof oembed.title === 'string') title = oembed.title;
        if (!channelName && typeof oembed.author_name === 'string') channelName = oembed.author_name;
        if (!channelHandle && typeof oembed.author_url === 'string') {
          const handleMatch = oembed.author_url.match(/\/(@[^/?#]+)/);
          if (handleMatch) channelHandle = handleMatch[1];
        }
      }
    } catch {
      // ignore
    }

    if (!channelAvatar && (channelHandle || channelId)) {
      channelAvatar = await fetchChannelAvatarByHandleOrId(channelHandle || channelId || '');
    }
  }

  if (channelAvatar && channelId) avatarCache.set(channelId, channelAvatar);
  if (channelAvatar && channelHandle) avatarCache.set(channelHandle, channelAvatar);

  const resolved: ResolvedVideo = {
    id: videoId,
    title: title || `Video YouTube (${videoId})`,
    channelName: channelName || 'Kênh YouTube',
    channelHandle,
    channelId,
    channelAvatar,
    viewsText: viewsText || 'YouTube Video',
    publishedText: publishedText || 'Đã phát',
    durationText,
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  };

  videoCache.set(videoId, resolved);
  return resolved;
}

function shuffleFreshList<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function searchYouTube(query: string, forceRefresh = false): Promise<ResolvedVideo[]> {
  const normalizedQuery = query.trim().toLowerCase();
  if (!forceRefresh) {
    const cached = searchCache.get(normalizedQuery);
    if (cached) return cached;
  }

  const results: ResolvedVideo[] = [];

  try {
    const searchResp = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=vi`,
      {
        headers: BROWSER_HEADERS,
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!searchResp.ok) return [];
    const html = await searchResp.text();
    const initialData: any = extractBalancedJson(html, 'var ytInitialData =');

    const sections =
      initialData?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
        ?.contents || [];

    for (const section of sections) {
      const items = section?.itemSectionRenderer?.contents || [];
      for (const item of items) {
        const vr = item?.videoRenderer;
        if (!vr?.videoId || !VIDEO_ID_REGEX.test(vr.videoId)) continue;

        const channelThumbs =
          vr?.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail
            ?.thumbnails;
        const rawAvatar =
          Array.isArray(channelThumbs) && channelThumbs.length > 0
            ? channelThumbs[channelThumbs.length - 1]?.url || channelThumbs[0]?.url
            : null;
        const channelAvatar = normalizeImageUrl(rawAvatar);

        const canonicalBaseUrl =
          vr?.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl;
        const channelHandle =
          typeof canonicalBaseUrl === 'string' && canonicalBaseUrl.startsWith('/@')
            ? canonicalBaseUrl.slice(1)
            : undefined;
        const channelId =
          vr?.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId;

        if (channelAvatar && channelId) avatarCache.set(channelId, channelAvatar);
        if (channelAvatar && channelHandle) avatarCache.set(channelHandle, channelAvatar);

        results.push({
          id: vr.videoId,
          title: extractText(vr.title) || 'Video YouTube',
          channelName: extractText(vr.ownerText) || extractText(vr.longBylineText) || 'Kênh YouTube',
          channelHandle,
          channelId,
          channelAvatar,
          viewsText: extractText(vr.shortViewCountText) || extractText(vr.viewCountText) || 'YouTube',
          publishedText: extractText(vr.publishedTimeText) || 'Gần đây',
          durationText: extractText(vr.lengthText) || '',
          thumbnail: `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`,
        });

        if (results.length >= 10) break;
      }
      if (results.length >= 10) break;
    }
  } catch {
    return [];
  }

  if (results.length > 0) {
    searchCache.set(normalizedQuery, results);
  }
  return results;
}

const shortsCache = new BoundedCache<ResolvedVideo[]>(30, 15 * 60 * 1000);

const SHORTS_TOPIC_QUERIES: Record<string, string> = {
  trending: 'shorts việt nam thịnh hành #shorts',
  music: 'nhạc việt remix cover #shorts',
  gaming: 'gaming highlight liên quân valorant #shorts',
  tech: 'công nghệ review điện thoại ai #shorts',
  comedy: 'hài hước vui nhộn #shorts',
  travel: 'du lịch thiên nhiên ẩm thực #shorts',
};

function parseDurationToSeconds(text: string): number | null {
  const clean = text.trim();
  if (!clean) return null;
  const parts = clean.split(':').map((n) => Number.parseInt(n, 10));
  if (parts.some((n) => !Number.isFinite(n))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function collectShortsFromNode(
  node: any,
  out: ResolvedVideo[],
  seen: Set<string>,
  depth = 0
): void {
  if (!node || typeof node !== 'object' || depth > 28 || out.length >= 20) return;

  if (Array.isArray(node)) {
    for (const item of node) {
      collectShortsFromNode(item, out, seen, depth + 1);
      if (out.length >= 20) break;
    }
    return;
  }

  // Pattern 1: Newer YouTube shortsLockupViewModel (vertical reels shelf)
  if (node.shortsLockupViewModel) {
    const vm = node.shortsLockupViewModel;
    const vid =
      vm?.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId ||
      vm?.entityId?.replace(/^shorts-shelf-item-/, '');
    if (typeof vid === 'string' && VIDEO_ID_REGEX.test(vid) && !seen.has(vid)) {
      seen.add(vid);
      const title =
        vm?.overlayMetadata?.primaryText?.content ||
        vm?.accessibilityText?.split(',')[0] ||
        'YouTube Shorts';
      const views = vm?.overlayMetadata?.secondaryText?.content || 'Shorts';
      const rawThumb =
        vm?.thumbnail?.sources?.[vm.thumbnail.sources.length - 1]?.url ||
        vm?.thumbnail?.sources?.[0]?.url;
      out.push({
        id: vid,
        title: String(title).slice(0, 140),
        channelName: 'YouTube Shorts',
        channelAvatar: null,
        viewsText: String(views).slice(0, 60),
        publishedText: 'Shorts',
        durationText: 'Shorts',
        thumbnail: normalizeImageUrl(rawThumb) || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      });
    }
  }

  // Pattern 2: Classic reelItemRenderer
  if (node.reelItemRenderer) {
    const ri = node.reelItemRenderer;
    const vid = ri?.videoId;
    if (typeof vid === 'string' && VIDEO_ID_REGEX.test(vid) && !seen.has(vid)) {
      seen.add(vid);
      const thumbs = ri?.thumbnail?.thumbnails;
      const rawThumb =
        Array.isArray(thumbs) && thumbs.length > 0
          ? thumbs[thumbs.length - 1]?.url || thumbs[0]?.url
          : null;
      out.push({
        id: vid,
        title: (extractText(ri?.headline) || 'YouTube Shorts').slice(0, 140),
        channelName: 'YouTube Shorts',
        channelAvatar: null,
        viewsText: extractText(ri?.viewCountText) || 'Shorts',
        publishedText: 'Shorts',
        durationText: 'Shorts',
        thumbnail: normalizeImageUrl(rawThumb) || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      });
    }
  }

  // Pattern 3: Short videoRenderer (<= 180 seconds or /shorts/ endpoint)
  if (node.videoRenderer) {
    const vr = node.videoRenderer;
    const vid = vr?.videoId;
    const durText = extractText(vr?.lengthText);
    const durSec = parseDurationToSeconds(durText);
    const isShortEndpoint = Boolean(vr?.navigationEndpoint?.reelWatchEndpoint);
    if (
      typeof vid === 'string' &&
      VIDEO_ID_REGEX.test(vid) &&
      !seen.has(vid) &&
      (isShortEndpoint || (durSec !== null && durSec > 0 && durSec <= 180))
    ) {
      seen.add(vid);
      const channelThumbs =
        vr?.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail
          ?.thumbnails;
      const rawAvatar =
        Array.isArray(channelThumbs) && channelThumbs.length > 0
          ? channelThumbs[channelThumbs.length - 1]?.url || channelThumbs[0]?.url
          : null;
      const canonicalBaseUrl =
        vr?.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl;
      const channelHandle =
        typeof canonicalBaseUrl === 'string' && canonicalBaseUrl.startsWith('/@')
          ? canonicalBaseUrl.slice(1)
          : undefined;
      const channelId = vr?.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId;

      out.push({
        id: vid,
        title: (extractText(vr.title) || 'YouTube Shorts').slice(0, 140),
        channelName: (
          extractText(vr.ownerText) ||
          extractText(vr.longBylineText) ||
          'Kênh YouTube'
        ).slice(0, 90),
        channelHandle,
        channelId,
        channelAvatar: normalizeImageUrl(rawAvatar),
        viewsText: extractText(vr.shortViewCountText) || extractText(vr.viewCountText) || 'Shorts',
        publishedText: extractText(vr.publishedTimeText) || 'Gần đây',
        durationText: durText || 'Shorts',
        thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      });
    }
  }

  for (const key of Object.keys(node)) {
    if (key === 'shortsLockupViewModel' || key === 'reelItemRenderer' || key === 'videoRenderer') {
      continue;
    }
    const child = node[key];
    if (child && typeof child === 'object') {
      collectShortsFromNode(child, out, seen, depth + 1);
      if (out.length >= 20) break;
    }
  }
}

async function fetchYouTubeShorts(topicKey: string, forceRefresh = false): Promise<ResolvedVideo[]> {
  const safeTopic = Object.prototype.hasOwnProperty.call(SHORTS_TOPIC_QUERIES, topicKey)
    ? topicKey
    : 'trending';
  if (!forceRefresh) {
    const cached = shortsCache.get(safeTopic);
    if (cached && cached.length > 0) return cached;
  }

  const query = SHORTS_TOPIC_QUERIES[safeTopic];
  const results: ResolvedVideo[] = [];
  const seen = new Set<string>();

  const candidateUrls = [
    `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=vi&gl=VN`,
    `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIYAQ%3D%3D&hl=vi&gl=VN`,
  ];

  for (const url of candidateUrls) {
    if (results.length >= 10) break;
    try {
      const resp = await fetch(url, {
        headers: BROWSER_HEADERS,
        signal: AbortSignal.timeout(9000),
      });
      if (resp.ok) {
        const html = await resp.text();
        const initialData: any = extractBalancedJson(html, 'var ytInitialData =');
        if (initialData) {
          collectShortsFromNode(initialData, results, seen);
        }
      }
    } catch {
      // try next candidate URL
    }
  }

  // Enrich Shorts missing real channel names or channel logos via fast resolve/avatar cache
  const needMeta = results
    .filter((r) => !r.channelAvatar || r.channelName === 'YouTube Shorts')
    .slice(0, 12);
  await Promise.all(
    needMeta.map(async (item) => {
      try {
        const meta = await resolveVideoMetadata(item.id);
        item.channelName = meta.channelName || item.channelName;
        item.channelHandle = meta.channelHandle || item.channelHandle;
        item.channelId = meta.channelId || item.channelId;
        item.channelAvatar = meta.channelAvatar || item.channelAvatar;
      } catch {
        // ignore
      }
    })
  );

  const finalResults = forceRefresh && results.length > 1 ? shuffleFreshList(results) : results;
  if (finalResults.length > 0) {
    shortsCache.set(safeTopic, finalResults);
  }
  return finalResults;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Defensive browser security headers (iframe-compatible for preview environments)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), usb=(), payment=()'
    );
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  // Per-IP sliding-window rate limiters to resist AI bot floods & upstream throttling
  const apiRateLimiter = new SlidingWindowRateLimiter(90, 60_000);
  const proxyRateLimiter = new SlidingWindowRateLimiter(200, 60_000);

  const applyRateLimit =
    (limiter: SlidingWindowRateLimiter) =>
    (req: express.Request, res: express.Response, next: express.NextFunction) => {
      const clientIp = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
      const check = limiter.allow(clientIp);
      if (!check.ok) {
        res.setHeader('Retry-After', String(check.retryAfterSec));
        res.status(429).json({
          error: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau vài giây.',
        });
        return;
      }
      next();
    };

  app.use('/api/youtube/avatar-proxy', applyRateLimit(proxyRateLimiter));
  app.use('/api/youtube', (req, res, next) => {
    if (req.path === '/avatar-proxy') {
      next();
      return;
    }
    applyRateLimit(apiRateLimiter)(req, res, next);
  });

  app.get('/api/youtube/resolve', async (req, res) => {
    const rawInput =
      typeof req.query.url === 'string'
        ? req.query.url
        : typeof req.query.input === 'string'
          ? req.query.input
          : typeof req.query.v === 'string'
            ? req.query.v
            : '';
    if (rawInput.length > 300) {
      res.status(400).json({ error: 'Đường dẫn quá dài.' });
      return;
    }
    const videoId = extractVideoId(rawInput);
    if (!videoId) {
      res.status(400).json({ error: 'Liên kết hoặc mã video YouTube không hợp lệ.' });
      return;
    }

    try {
      const video = await resolveVideoMetadata(videoId);
      res.json({ video, ...video });
    } catch {
      res.status(502).json({ error: 'Không thể tải thông tin video từ YouTube.' });
    }
  });

  app.get('/api/youtube/channel-avatar', async (req, res) => {
    const videoId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';
    const handle = typeof req.query.handle === 'string' ? req.query.handle.trim() : '';
    const channelId = typeof req.query.channelId === 'string' ? req.query.channelId.trim() : '';

    try {
      let avatarUrl: string | null = null;
      if (handle && CHANNEL_HANDLE_REGEX.test(handle)) {
        avatarUrl = await fetchChannelAvatarByHandleOrId(handle);
      }
      if (!avatarUrl && channelId && CHANNEL_ID_REGEX.test(channelId)) {
        avatarUrl = await fetchChannelAvatarByHandleOrId(channelId);
      }
      if (!avatarUrl && videoId && VIDEO_ID_REGEX.test(videoId)) {
        const meta = await resolveVideoMetadata(videoId);
        avatarUrl = meta.channelAvatar;
      }

      res.json({ avatarUrl });
    } catch {
      res.status(502).json({ avatarUrl: null });
    }
  });

  app.get('/api/youtube/shorts', async (req, res) => {
    const rawTopic = typeof req.query.topic === 'string' ? req.query.topic.trim().toLowerCase() : 'trending';
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    if (rawTopic.length > 32 || !/^[a-z0-9_-]*$/.test(rawTopic)) {
      res.status(400).json({ error: 'Chủ đề Shorts không hợp lệ.', shorts: [] });
      return;
    }
    try {
      const shorts = await fetchYouTubeShorts(rawTopic || 'trending', forceRefresh);
      res.json({ topic: rawTopic || 'trending', shorts });
    } catch {
      res.status(502).json({ topic: rawTopic || 'trending', shorts: [] });
    }
  });

  app.get('/api/youtube/avatar-proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (rawUrl.length > 600) {
      res.status(400).send('Invalid image URL');
      return;
    }
    const safeUrl = isAllowedImageUrl(rawUrl);
    if (!safeUrl) {
      res.status(400).send('Invalid image host');
      return;
    }

    try {
      const upstream = await fetch(safeUrl.toString(), {
        headers: {
          'User-Agent': BROWSER_HEADERS['User-Agent'],
          Accept: 'image/avif,image/webp,image/apng,image/jpeg,image/png,*/*;q=0.5',
        },
        redirect: 'error',
        signal: AbortSignal.timeout(6000),
      });

      if (!upstream.ok) {
        res.status(404).send('Avatar unavailable');
        return;
      }

      const rawContentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_IMAGE_MIME_TYPES.has(rawContentType)) {
        res.status(415).send('Unsupported image format');
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      if (arrayBuf.byteLength > 2 * 1024 * 1024) {
        res.status(413).send('Image too large');
        return;
      }

      res.setHeader('Content-Type', rawContentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(Buffer.from(arrayBuf));
    } catch {
      res.status(502).send('Failed to fetch avatar');
    }
  });

  app.get('/api/youtube/search', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!rawQ || rawQ.length > 120) {
      res.status(400).json({ error: 'Vui lòng nhập từ khóa tìm kiếm hợp lệ (1–120 ký tự).' });
      return;
    }

    // If user pasted a YouTube link directly into search box, resolve that video immediately
    const directId = extractVideoId(rawQ);
    if (directId) {
      try {
        const video = await resolveVideoMetadata(directId);
        res.json({ results: [video], directMatch: true });
        return;
      } catch {
        res.status(502).json({ error: 'Không thể phân giải liên kết YouTube này.' });
        return;
      }
    }

    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const rawResults = await searchYouTube(rawQ, forceRefresh);
    const results = forceRefresh && rawResults.length > 1 ? shuffleFreshList(rawResults) : rawResults;
    res.json({ results, directMatch: false });
  });

  app.get('/api/youtube/suggest', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!rawQ || rawQ.length > 100) {
      res.json({ suggestions: [] });
      return;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=vi&q=${encodeURIComponent(rawQ)}`;
      const upstream = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; NonePlay/1.0)',
          Accept: 'application/json',
        },
      });
      clearTimeout(timer);

      if (!upstream.ok) {
        res.json({ suggestions: [] });
        return;
      }

      const data = await upstream.json();
      const rawList = Array.isArray(data) && Array.isArray(data[1]) ? data[1] : [];
      const suggestions = rawList
        .filter((item: unknown): item is string => typeof item === 'string' && item.trim().length > 0)
        .slice(0, 10);

      res.json({ suggestions });
    } catch {
      res.json({ suggestions: [] });
    }
  });

  function findFirstNestedKey(root: unknown, targetKey: string, maxDepth = 16): any {
    if (!root || typeof root !== 'object' || maxDepth <= 0) return null;
    if (Object.prototype.hasOwnProperty.call(root, targetKey)) {
      return (root as Record<string, unknown>)[targetKey];
    }
    if (Array.isArray(root)) {
      for (const item of root) {
        const found = findFirstNestedKey(item, targetKey, maxDepth - 1);
        if (found) return found;
      }
      return null;
    }
    for (const val of Object.values(root as Record<string, unknown>)) {
      if (val && typeof val === 'object') {
        const found = findFirstNestedKey(val, targetKey, maxDepth - 1);
        if (found) return found;
      }
    }
    return null;
  }

  function extractSafeExternalUrl(raw: string | undefined | null): string | null {
    if (!raw || typeof raw !== 'string' || raw.length > 500) return null;
    try {
      const trimmed = raw.trim();
      const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      let parsed = new URL(withProto);
      // Unwrap YouTube redirect links safely
      if (
        (parsed.hostname === 'www.youtube.com' || parsed.hostname === 'youtube.com') &&
        parsed.pathname === '/redirect'
      ) {
        const q = parsed.searchParams.get('q');
        if (!q) return null;
        parsed = new URL(q);
      }
      if (parsed.protocol !== 'https:') return null;
      if (parsed.username || parsed.password) return null;
      if (isPrivateOrLocalHostname(parsed.hostname)) return null;
      return parsed.toString();
    } catch {
      return null;
    }
  }

  async function fetchChannelProfile(params: {
    handle?: string;
    channelId?: string;
    name?: string;
  }): Promise<ResolvedChannelProfile | null> {
    let handle = params.handle?.trim() || '';
    let channelId = params.channelId?.trim() || '';
    const fallbackName = params.name?.trim() || '';

    const cacheKey = `${handle.toLowerCase()}|${channelId}|${fallbackName.toLowerCase()}`;
    const cached = channelProfileCache.get(cacheKey);
    if (cached) return cached;

    // Discover real handle/channelId via YouTube search if not valid yet
    if (!CHANNEL_HANDLE_REGEX.test(handle) && !CHANNEL_ID_REGEX.test(channelId) && fallbackName) {
      const found = await searchYouTube(fallbackName);
      const normName = fallbackName.toLowerCase();
      const match =
        found.find((v) => v.channelName.toLowerCase() === normName) ||
        found.find((v) => v.channelName.toLowerCase().includes(normName)) ||
        found[0];
      if (match?.channelHandle && CHANNEL_HANDLE_REGEX.test(match.channelHandle)) {
        handle = match.channelHandle;
      }
      if (match?.channelId && CHANNEL_ID_REGEX.test(match.channelId)) {
        channelId = match.channelId;
      }
    }

    let baseUrl: string | null = null;
    if (CHANNEL_HANDLE_REGEX.test(handle)) {
      baseUrl = `https://www.youtube.com/${encodeURIComponent(handle)}`;
    } else if (CHANNEL_ID_REGEX.test(channelId)) {
      baseUrl = `https://www.youtube.com/channel/${encodeURIComponent(channelId)}`;
    }
    if (!baseUrl) return null;

    try {
      const resp = await fetch(`${baseUrl}/about`, {
        headers: BROWSER_HEADERS,
        signal: AbortSignal.timeout(7500),
      });
      if (!resp.ok) return null;
      const html = await resp.text();
      const initialData: any =
        extractBalancedJson(html, 'var ytInitialData =') ||
        extractBalancedJson(html, 'window["ytInitialData"] =');
      if (!initialData) return null;

      const meta = initialData?.metadata?.channelMetadataRenderer || {};
      const headerVM = initialData?.header?.pageHeaderRenderer?.content?.pageHeaderViewModel || {};
      const classicHeader = initialData?.header?.c4TabbedHeaderRenderer || {};
      const aboutVM = findFirstNestedKey(initialData, 'aboutChannelViewModel') || {};
      const classicAbout = findFirstNestedKey(initialData, 'channelAboutFullMetadataRenderer') || {};

      // Extract Banner
      const bannerSources: any[] =
        headerVM?.banner?.imageBannerViewModel?.image?.sources ||
        classicHeader?.banner?.thumbnails ||
        classicHeader?.mobileBanner?.thumbnails ||
        [];
      const rawBanner =
        bannerSources.length > 0 ? bannerSources[bannerSources.length - 1]?.url : null;
      const banner = normalizeImageUrl(rawBanner);

      // Extract Avatar
      const avatarSources: any[] =
        headerVM?.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel?.image?.sources ||
        meta?.avatar?.thumbnails ||
        classicHeader?.avatar?.thumbnails ||
        [];
      const rawAvatar =
        avatarSources.length > 0 ? avatarSources[avatarSources.length - 1]?.url : null;
      const avatar = normalizeImageUrl(rawAvatar);

      // Extract Handle, Subscribers, Video count from modern metadataRows
      let parsedHandle = handle;
      let subscriberCountText =
        aboutVM?.subscriberCountText ||
        extractText(classicHeader?.subscriberCountText) ||
        extractText(classicAbout?.subscriberCountText) ||
        '';
      let videoCountText =
        aboutVM?.videoCountText ||
        extractText(classicHeader?.videosCountText) ||
        '';

      const metadataRows: any[] = headerVM?.metadata?.contentMetadataViewModel?.metadataRows || [];
      for (const row of metadataRows) {
        const parts: any[] = Array.isArray(row?.metadataParts) ? row.metadataParts : [];
        for (const part of parts) {
          const text: string = part?.text?.content || '';
          if (!text) continue;
          if (text.startsWith('@') && CHANNEL_HANDLE_REGEX.test(text)) {
            parsedHandle = text;
          } else if (
            !subscriberCountText &&
            (/người đăng ký/i.test(text) || /subscriber/i.test(text))
          ) {
            subscriberCountText = text;
          } else if (!videoCountText && /video/i.test(text)) {
            videoCountText = text;
          }
        }
      }

      const name =
        headerVM?.title?.dynamicTextViewModel?.text?.content ||
        meta?.title ||
        classicHeader?.title ||
        fallbackName ||
        parsedHandle;

      const description =
        aboutVM?.description ||
        meta?.description ||
        extractText(classicAbout?.description) ||
        headerVM?.description?.descriptionPreviewViewModel?.description?.content ||
        '';

      const viewCountText =
        aboutVM?.viewCountText || extractText(classicAbout?.viewCountText) || '';

      const joinedDateText =
        aboutVM?.joinedDateText?.content ||
        extractText(classicAbout?.joinedDateText) ||
        '';

      const country =
        aboutVM?.country || extractText(classicAbout?.country) || '';

      const canonicalUrl =
        aboutVM?.canonicalChannelUrl ||
        meta?.vanityChannelUrl ||
        meta?.channelUrl ||
        baseUrl;

      // Extract Creator Links safely
      const links: ChannelExternalLink[] = [];
      const rawLinks: any[] = Array.isArray(aboutVM?.links) ? aboutVM.links : [];
      for (const entry of rawLinks) {
        const vm = entry?.channelExternalLinkViewModel;
        if (!vm) continue;
        const title = vm?.title?.content || '';
        const displayUrl = vm?.link?.content || '';
        const cmdUrl =
          vm?.link?.commandRuns?.[0]?.onTap?.innertubeCommand?.urlEndpoint?.url ||
          displayUrl;
        const safeUrl = extractSafeExternalUrl(cmdUrl) || extractSafeExternalUrl(displayUrl);
        if (safeUrl) {
          links.push({
            title: title || displayUrl,
            url: safeUrl,
            displayUrl: displayUrl || safeUrl.replace(/^https?:\/\//i, ''),
          });
        }
      }

      const isVerified = Boolean(
        headerVM?.title?.dynamicTextViewModel?.text?.attachmentRuns?.length ||
          classicHeader?.badges?.length ||
          subscriberCountText
      );

      const profile: ResolvedChannelProfile = {
        name,
        handle: parsedHandle || handle || `@${name.replace(/\s+/g, '')}`,
        channelId: meta?.externalId || channelId || undefined,
        avatar,
        banner,
        isVerified,
        subscriberCountText,
        videoCountText,
        viewCountText,
        joinedDateText,
        country,
        description,
        canonicalUrl,
        links: links.slice(0, 8),
      };

      channelProfileCache.set(cacheKey, profile);
      return profile;
    } catch {
      return null;
    }
  }

  app.get('/api/youtube/channel', async (req, res) => {
    const handle = typeof req.query.handle === 'string' ? req.query.handle.trim() : '';
    const channelId = typeof req.query.channelId === 'string' ? req.query.channelId.trim() : '';
    const name = typeof req.query.name === 'string' ? req.query.name.trim() : '';

    if (
      (!handle && !channelId && !name) ||
      handle.length > 80 ||
      channelId.length > 40 ||
      name.length > 100
    ) {
      res.status(400).json({ error: 'Thông tin kênh cần tra cứu không hợp lệ.' });
      return;
    }

    const profile = await fetchChannelProfile({ handle, channelId, name });
    if (!profile) {
      res.status(404).json({ error: 'Không tìm thấy thông tin chi tiết kênh.' });
      return;
    }
    res.json(profile);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NonePlay running on http://localhost:${PORT}`);
  });
}

startServer();
