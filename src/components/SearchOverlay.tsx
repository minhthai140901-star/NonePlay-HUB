import React, { useState, useRef, useEffect } from 'react';
import { Search, Link2, X, Loader2, Play, AlertCircle } from 'lucide-react';
import type { VideoItem } from '../types/video';
import { ChannelAvatar } from './ChannelAvatar';

interface SearchOverlayProps {
  open: boolean;
  onClose: () => void;
  onSelectVideo: (video: VideoItem) => void;
}

export const SearchOverlay: React.FC<SearchOverlayProps> = ({
  open,
  onClose,
  onSelectVideo,
}) => {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<VideoItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    setLoading(true);
    setError(null);
    setHasSearched(true);

    try {
      const resp = await fetch(`/api/youtube/search?q=${encodeURIComponent(trimmed)}`);
      const data = await resp.json();

      if (!resp.ok) {
        setError(data?.error || 'Không thể tìm kiếm lúc này. Vui lòng thử lại.');
        setResults([]);
        return;
      }

      const list: VideoItem[] = Array.isArray(data?.results) ? data.results : [];
      if (data?.directMatch && list.length === 1) {
        onSelectVideo(list[0]);
        onClose();
        return;
      }

      setResults(list);
      if (list.length === 0) {
        setError('Không tìm thấy video phù hợp. Hãy thử từ khóa khác hoặc dán trực tiếp link YouTube.');
      }
    } catch {
      setError('Lỗi kết nối máy chủ tìm kiếm. Vui lòng thử lại.');
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const quickQueries = ['MixiGaming restream', 'Lofi chill học bài', 'Nhạc Việt acoustic', '4K HDR Nature'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Tìm kiếm hoặc dán liên kết YouTube"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#0D1527] border-t md:border border-slate-700/50 rounded-t-3xl md:rounded-3xl p-5 shadow-2xl shadow-black/75 max-h-[86vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-600/70 mx-auto mb-4 md:hidden" />

        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
              <Search className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Tìm kiếm hoặc dán link YouTube
              </h2>
              <p className="text-xs text-slate-400">
                Tự động lấy tiêu đề, lượt xem và logo kênh YouTube thật
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tìm kiếm"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#15223D] hover:bg-[#1D2D50] border border-slate-700/50 text-slate-300 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search / URL input */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2 mb-3">
          <div className="relative flex-1">
            <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Dán link youtube.com/watch?v=... hoặc gõ tên video, kênh..."
              className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[#111C33] border border-slate-700/60 focus:border-blue-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 disabled:opacity-50 text-sm font-semibold text-white flex items-center gap-2 whitespace-nowrap shrink-0 transition-all active:scale-95"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>Tìm / Mở</span>
          </button>
        </form>

        {/* Quick Search Chips (interactive buttons) */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-3">
          {quickQueries.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setQuery(item);
                inputRef.current?.focus();
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#142038] hover:bg-[#1B2B4B] border border-slate-700/50 text-xs font-medium text-slate-300 whitespace-nowrap shrink-0 transition-colors"
            >
              {item}
            </button>
          ))}
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
          {error && (
            <div className="flex items-center gap-2.5 rounded-xl bg-red-950/40 border border-red-500/30 p-3.5 text-xs text-red-200">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading && (
            <div className="space-y-3 py-2">
              {[1, 2, 3].map((n) => (
                <div key={n} className="flex gap-3 p-2.5 rounded-2xl bg-[#111C33] animate-pulse">
                  <div className="w-36 aspect-video rounded-xl bg-slate-800 shrink-0" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-4 bg-slate-800 rounded w-5/6" />
                    <div className="h-3 bg-slate-800 rounded w-1/2" />
                    <div className="h-3 bg-slate-800 rounded w-1/3" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && results.length > 0 && (
            <div className="space-y-2">
              {results.map((video) => (
                <button
                  key={video.id}
                  type="button"
                  onClick={() => {
                    onSelectVideo(video);
                    onClose();
                  }}
                  className="w-full text-left flex items-start gap-3 p-2.5 rounded-2xl bg-[#111C33] hover:bg-[#172645] border border-slate-700/35 transition-colors group"
                >
                  <div className="relative w-36 sm:w-40 aspect-video rounded-xl overflow-hidden bg-black shrink-0">
                    <img
                      src={video.thumbnail}
                      alt={video.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    {video.durationText && (
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono tabular-nums text-white">
                        {video.durationText}
                      </span>
                    )}
                    <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <Play className="w-7 h-7 text-white fill-white" />
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-100 line-clamp-2 leading-snug mb-1.5">
                      {video.title}
                    </p>
                    <div className="flex items-center gap-2 mb-1">
                      <ChannelAvatar
                        channelName={video.channelName}
                        avatarUrl={video.channelAvatar}
                        size="sm"
                      />
                      <span className="text-xs font-medium text-slate-300 truncate">
                        {video.channelName}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate">
                      {video.viewsText}
                      {video.publishedText ? ` • ${video.publishedText}` : ''}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {!loading && !hasSearched && (
            <div className="py-8 text-center text-xs text-slate-400">
              Dán liên kết video YouTube bất kỳ để mở phát ngay có tiếng, hoặc nhập từ khóa để tìm
              kiếm trực tiếp.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
