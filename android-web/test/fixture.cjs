// Fake YouTube, used instead of the network by both the original server and the in-app one.
const thumbs = (u) => ({ thumbnails: [{ url: u }] });
const nav = (h, id) => ({ runs: [{ text: 'Kênh ' + h, navigationEndpoint: { browseEndpoint: { canonicalBaseUrl: '/@' + h, browseId: id } } }] });
const CH = 'UC' + 'a'.repeat(22);
const vr = (i, len = '12:3' + (i % 10)) => ({ videoRenderer: { videoId: 'vid' + String(i).padStart(8, '0'), title: { runs: [{ text: `Video thử "số ${i}" {ngoặc}` }] }, ownerText: nav('kenh' + i, CH), lengthText: { simpleText: len }, shortViewCountText: { simpleText: i + ' N lượt xem' }, publishedTimeText: { simpleText: '2 ngày trước' }, channelThumbnailSupportedRenderers: { channelThumbnailWithLinkRenderer: { thumbnail: thumbs('https://yt3.ggpht.com/a' + i) } } } });
const page = (o) => `<html><script>var ytInitialData = ${JSON.stringify(o)};</script></html>`;
exports.answer = (raw) => {
  const u = new URL(raw);
  if (u.hostname === 'suggestqueries.google.com') return ['application/json', JSON.stringify([u.searchParams.get('q'), ['nhạc trẻ', 'nhạc chill']])];
  if (u.pathname === '/results') {
    const short = u.searchParams.get('search_query').includes('#shorts');
    return ['text/html', page({ contents: { twoColumnSearchResultsRenderer: { primaryContents: { sectionListRenderer: { contents: [{ itemSectionRenderer: { contents: Array.from({ length: 12 }, (_, i) => vr(i, short ? '0:4' + (i % 10) : undefined)) } }] } } } } })];
  }
  if (u.pathname === '/watch') return ['text/html', `<script>var ytInitialPlayerResponse = ${JSON.stringify({ videoDetails: { title: 'Tiêu đề \\ "x"', author: 'Kênh A', channelId: CH, viewCount: '1234567', lengthSeconds: '3725' } })};</script>` + page({ contents: { twoColumnWatchNextResults: { results: { results: { contents: [{ videoPrimaryInfoRenderer: { relativeDateText: { simpleText: '3 ngày trước' } } }, { videoSecondaryInfoRenderer: { owner: { videoOwnerRenderer: { title: nav('a', CH), thumbnail: thumbs('https://yt3.ggpht.com/z'), navigationEndpoint: { browseEndpoint: { canonicalBaseUrl: '/@kenhA', browseId: CH } } } } } }] } } } } })];
  if (u.pathname.endsWith('/about')) return ['text/html', page({ metadata: { channelMetadataRenderer: { title: 'Kênh A', externalId: CH, avatar: thumbs('https://yt3.ggpht.com/z'), description: 'mô tả' } }, x: { aboutChannelViewModel: { subscriberCountText: '1 Tr người đăng ký', links: [{ channelExternalLinkViewModel: { title: { content: 'FB' }, link: { content: 'facebook.com/a' } } }, { channelExternalLinkViewModel: { title: { content: 'LAN' }, link: { content: '192.168.1.1' } } }] } } })];
  return ['text/html', '<meta property="og:image" content="https://yt3.ggpht.com/og">'];
};
