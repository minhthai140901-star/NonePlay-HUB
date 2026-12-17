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
  constructor(private maxSize: number, private ttlMs: number) {}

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

const videoCache = new BoundedCache<ResolvedVideo>(250, 1000 * 60 * 60);
const avatarCache = new BoundedCache<string>(250, 1000 * 60 * 60 * 6);
const searchCache = new BoundedCache<ResolvedVideo[]>(100, 1000 * 60 * 15);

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

async function searchYouTube(query: string): Promise<ResolvedVideo[]> {
  const normalizedQuery = query.trim().toLowerCase();
  const cached = searchCache.get(normalizedQuery);
  if (cached) return cached;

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

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/youtube/resolve', async (req, res) => {
    const rawInput =
      typeof req.query.input === 'string'
        ? req.query.input
        : typeof req.query.v === 'string'
          ? req.query.v
          : '';
    const videoId = extractVideoId(rawInput);
    if (!videoId) {
      res.status(400).json({ error: 'Liên kết hoặc mã video YouTube không hợp lệ.' });
      return;
    }

    try {
      const video = await resolveVideoMetadata(videoId);
      res.json({ video });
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

  app.get('/api/youtube/avatar-proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const safeUrl = isAllowedImageUrl(rawUrl);
    if (!safeUrl) {
      res.status(400).send('Invalid image host');
      return;
    }

    try {
      const upstream = await fetch(safeUrl.toString(), {
        headers: {
          'User-Agent': BROWSER_HEADERS['User-Agent'],
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(6000),
      });

      if (!upstream.ok) {
        res.status(404).send('Avatar unavailable');
        return;
      }

      const contentType = upstream.headers.get('content-type') || '';
      if (!contentType.startsWith('image/')) {
        res.status(415).send('Unsupported media type');
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      if (arrayBuf.byteLength > 2 * 1024 * 1024) {
        res.status(413).send('Image too large');
        return;
      }

      res.setHeader('Content-Type', contentType);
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

    const results = await searchYouTube(rawQ);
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

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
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
