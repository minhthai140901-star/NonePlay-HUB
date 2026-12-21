import React from 'react';
import { Bookmark, BookmarkCheck, ChevronRight } from 'lucide-react';
import type { VideoItem } from '../types/video';
import { ChannelAvatar } from './ChannelAvatar';
import { HorizontalDragStrip } from './VideoFeedView';

interface HomeShortsShelfProps {
  shorts: VideoItem[];
  loading: boolean;
  savedIds: string[];
  onOpenShort: (short: VideoItem) => void;
  onOpenAllShorts: () => void;
  onToggleSave: (videoId: string) => void;
}

const ShortsShelfLogo: React.FC = () => (
  <span
    aria-hidden="true"
    className="w-7 h-7 rounded-[9px] bg-gradient-to-br from-[#FF3B5C] via-[#FF1F4B] to-[#D90429] shadow-[0_4px_12px_rgba(255,31,75,0.35)] flex items-center justify-center shrink-0"
  >
    <svg className="w-4 h-4 text-white" viewBox="0 0 24 24" fill="currentColor">
      <path d="M17.77 10.32c-.77-.32-1.2-.5-1.2-.5L18 9.06c1.84-.96 2.53-3.23 1.56-5.06s-3.24-2.53-5.07-1.56L6 6.94c-1.29.68-2.07 2.04-2 3.49.07 1.42.93 2.67 2.22 3.25.03.01 1.2.5 1.2.5L6 14.93c-1.83.97-2.53 3.24-1.56 5.07.97 1.83 3.24 2.53 5.07 1.56l8.5-4.5c1.29-.68 2.06-2.04 1.99-3.49-.07-1.42-.94-2.68-2.23-3.25zM10 14.65v-5.3L15 12l-5 2.65z" />
    </svg>
  </span>
);

export const HomeShortsShelf: React.FC<HomeShortsShelfProps> = ({
  shorts,
  loading,
  savedIds,
  onOpenShort,
  onOpenAllShorts,
  onToggleSave,
}) => {
  if (!loading && shorts.length === 0) {
    return null;
  }

  const mobileShorts = shorts.slice(0, 4);
  const desktopShorts = shorts.slice(0, 10);

  const renderCard = (short: VideoItem, className: string) => {
    const isSaved = savedIds.includes(short.id);
    const metaParts = [
      short.channelName && short.channelName !== 'YouTube Shorts' ? short.channelName : null,
      short.viewsText || null,
    ].filter(Boolean);

    return (
      <article
        key={`home-short-${short.id}`}
        className={`relative aspect-[9/16] rounded-[16px] overflow-hidden bg-[#0A101E] liquid-glass-card group ${className}`}
      >
        <button
          type="button"
          onClick={() => onOpenShort(short)}
          aria-label={`Xem Shorts: ${short.title}`}
          className="absolute inset-0 w-full h-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3B95FF]"
        >
          <img
            src={short.thumbnail}
            alt={short.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
          />

          {/* Subtle top & strong bottom readability scrim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-transparent via-45% to-black/90"
          />

          {/* Bottom title + real channel avatar/name + views */}
          <div className="absolute inset-x-0 bottom-0 p-2.5 sm:p-3 flex flex-col gap-1.5">
            <h3 className="text-[12.5px] sm:text-[13px] font-semibold leading-[1.3] text-white line-clamp-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
              {short.title}
            </h3>
            <div className="flex items-center gap-1.5 min-w-0 text-[11px] text-white/85 font-medium">
              <ChannelAvatar
                channelName={short.channelName}
                avatarUrl={short.channelAvatar}
                size="xs"
              />
              <span className="truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]">
                {metaParts.join(' · ') || 'Shorts'}
              </span>
            </div>
          </div>
        </button>

        {/* Quick Save to Watch Later button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(short.id);
          }}
          aria-label={isSaved ? `Bỏ lưu ${short.title}` : `Lưu ${short.title} vào Xem sau`}
          title={isSaved ? 'Đã lưu' : 'Xem sau'}
          className={`absolute top-2 right-2 z-10 w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center transition-all active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B95FF] ${
            isSaved
              ? 'bg-[#1665F8]/90 text-white border-white/45 shadow-[0_4px_12px_rgba(22,101,248,0.45)]'
              : 'bg-black/45 text-white/90 border-white/20 hover:bg-black/65'
          }`}
        >
          {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
        </button>
      </article>
    );
  };

  return (
    <section
      aria-label="YouTube Shorts trên Trang chủ"
      className="py-3 sm:py-4 border-y border-black/[0.06] dark:border-white/[0.08] bg-white/[0.22] dark:bg-white/[0.018]"
    >
      {/* Shelf Header matching YouTube Mobile */}
      <div className="px-3 sm:px-4 md:px-6 mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShortsShelfLogo />
          <h2 className="font-display text-[17px] sm:text-[18px] font-bold tracking-tight text-[#0B162C] dark:text-[#F2F7FF]">
            Shorts
          </h2>
        </div>

        <button
          type="button"
          onClick={onOpenAllShorts}
          className="liquid-glass-orb min-h-[36px] px-3.5 rounded-full text-xs font-semibold text-[#145CF0] dark:text-[#7FD9FF] inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all shrink-0"
        >
          <span>Xem tất cả</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Loading skeleton */}
      {loading && shorts.length === 0 ? (
        <div className="px-3 sm:px-4 md:px-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className={`aspect-[9/16] rounded-[16px] bg-[#D6E4FA] dark:bg-[#171C28] animate-pulse ${
                  n > 4 ? 'hidden lg:block' : ''
                }`}
              />
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Mobile (< 640px): Authentic YouTube Mobile 2x2 vertical Shorts grid */}
          <div className="sm:hidden px-3 space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              {mobileShorts.map((short) => renderCard(short, 'w-full'))}
            </div>
            {shorts.length > 4 && (
              <button
                type="button"
                onClick={onOpenAllShorts}
                className="w-full min-h-[42px] rounded-full liquid-glass-orb text-xs font-semibold text-[#0B162C] dark:text-[#E6F0FF] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
              >
                <span>Xem thêm video Shorts</span>
                <ChevronRight className="w-3.5 h-3.5 text-[#339BFF]" />
              </button>
            )}
          </div>

          {/* Tablet & Desktop (sm+): Smooth horizontal swipeable 9:16 Shorts shelf */}
          <div className="hidden sm:block">
            <HorizontalDragStrip className="flex items-stretch gap-3 md:gap-3.5 px-4 md:px-6 py-0.5">
              {desktopShorts.map((short) =>
                renderCard(short, 'w-[168px] md:w-[184px] lg:w-[196px] shrink-0')
              )}
            </HorizontalDragStrip>
          </div>
        </>
      )}
    </section>
  );
};
