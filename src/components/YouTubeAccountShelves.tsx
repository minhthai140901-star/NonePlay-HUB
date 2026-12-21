import React, { useState } from 'react';
import {
  History,
  ListVideo,
  ThumbsUp,
  Bookmark,
  RefreshCw,
  AlertCircle,
  Loader2,
  Play,
  X,
  Lock,
  Tv,
  ChevronRight,
} from 'lucide-react';
import type { VideoItem } from '../types/video';
import type {
  YouTubeAccountSnapshot,
  YouTubeUserPlaylist,
  WatchedVideoRecord,
} from '../lib/youtubeAccount';
import type { ChannelTarget } from './ChannelProfileView';
import { ChannelAvatar } from './ChannelAvatar';

interface YouTubeSyncPromptBarProps {
  syncing: boolean;
  needsReauth: boolean;
  error: string | null;
  hasSyncedData: boolean;
  onSync: () => void;
}

/**
 * Compact status/reconnect bar shown to signed-in users when their in-memory
 * YouTube access token needs refreshing (e.g. after reload or 401) or on API error.
 */
export const YouTubeSyncPromptBar: React.FC<YouTubeSyncPromptBarProps> = ({
  syncing,
  needsReauth,
  error,
  hasSyncedData,
  onSync,
}) => {
  if (!syncing && !needsReauth && !error) return null;

  if (syncing && !hasSyncedData) {
    return (
      <div className="liquid-glass-surface rounded-2xl p-3.5 flex items-center gap-3">
        <Loader2 className="w-4 h-4 animate-spin text-[#38D4FF] shrink-0" />
        <p className="text-xs font-medium text-[#0B162C] dark:text-[#DCEBFF]">
          Đang tải kênh đăng ký, video đã thích và danh sách phát từ YouTube...
        </p>
      </div>
    );
  }

  return (
    <div className="liquid-glass-surface rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
      <div className="flex items-start gap-2.5 min-w-0">
        {error ? (
          <AlertCircle className="w-4 h-4 text-[#FF6B7A] shrink-0 mt-0.5" />
        ) : (
          <RefreshCw className="w-4 h-4 text-[#38D4FF] shrink-0 mt-0.5" />
        )}
        <p className="text-xs text-[#0B162C] dark:text-[#DCEBFF] leading-relaxed">
          {error ||
            'Kết nối lại với YouTube để hiển thị kênh đã đăng ký, video đã thích và danh sách phát của tài khoản.'}
        </p>
      </div>
      <button
        type="button"
        disabled={syncing}
        onClick={onSync}
        className="min-h-[36px] px-3.5 rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm active:scale-95 transition-all disabled:opacity-60"
      >
        {syncing ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <RefreshCw className="w-3.5 h-3.5" />
        )}
        <span>{needsReauth ? 'Đồng bộ YouTube' : 'Thử lại'}</span>
      </button>
    </div>
  );
};

interface YouTubeMobileAccountShelvesProps {
  watchHistory: WatchedVideoRecord[];
  savedVideos: VideoItem[];
  ytData: YouTubeAccountSnapshot | null;
  ytSyncing: boolean;
  ytNeedsReauth: boolean;
  ytError: string | null;
  onSyncYouTube: () => void;
  onSelectVideo: (video: VideoItem) => void;
  onOpenChannel: (channel: ChannelTarget) => void;
  onRemoveHistoryItem: (videoId: string) => void;
  onViewAllHistory: () => void;
  onViewAllSaved: () => void;
  onViewAllLiked: () => void;
  onViewAllSubscriptions: () => void;
  onOpenPlaylist: (playlist: YouTubeUserPlaylist) => void;
  selectedPlaylist: YouTubeUserPlaylist | null;
  selectedPlaylistVideos: VideoItem[];
  selectedPlaylistLoading: boolean;
  onClosePlaylist: () => void;
}

/**
 * YouTube Mobile "Bạn" (You) Account Hub Shelves:
 * 1. Video đã xem (Horizontal History Carousel)
 * 2. Kênh đã đăng ký (Real YouTube Subscriptions Strip)
 * 3. Danh sách phát (Xem sau + Video đã thích + Real YouTube Playlists + Inline Playlist Drawer)
 */
export const YouTubeMobileAccountShelves: React.FC<YouTubeMobileAccountShelvesProps> = ({
  watchHistory,
  savedVideos,
  ytData,
  ytSyncing,
  ytNeedsReauth,
  ytError,
  onSyncYouTube,
  onSelectVideo,
  onOpenChannel,
  onRemoveHistoryItem,
  onViewAllHistory,
  onViewAllSaved,
  onViewAllLiked,
  onViewAllSubscriptions,
  onOpenPlaylist,
  selectedPlaylist,
  selectedPlaylistVideos,
  selectedPlaylistLoading,
  onClosePlaylist,
}) => {
  const [playlistCollapsed] = useState(false);
  const subscriptions = ytData?.subscriptions ?? [];
  const likedVideos = ytData?.likedVideos ?? [];
  const playlists = ytData?.playlists ?? [];

  return (
    <div className="space-y-5">
      <YouTubeSyncPromptBar
        syncing={ytSyncing}
        needsReauth={ytNeedsReauth}
        error={ytError}
        hasSyncedData={Boolean(ytData)}
        onSync={onSyncYouTube}
      />

      {/* 1. Video đã xem (YouTube Mobile History Horizontal Carousel) */}
      <section aria-label="Video đã xem" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <History className="w-4 h-4 text-[#38D4FF] shrink-0" />
            <h2 className="font-display text-[15px] font-bold text-[#0B162C] dark:text-[#F2F7FF] truncate">
              Video đã xem
            </h2>
            <span className="text-xs text-[#465A7D] dark:text-[#9EB5D6] font-mono tabular-nums">
              ({watchHistory.length})
            </span>
          </div>
          {watchHistory.length > 0 && (
            <button
              type="button"
              onClick={onViewAllHistory}
              className="liquid-glass-orb min-h-[30px] px-3 rounded-full text-[11.5px] font-semibold text-[#145CF0] dark:text-[#7FD9FF] flex items-center gap-0.5 shrink-0 active:scale-95 transition-transform"
            >
              <span>Xem tất cả</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {watchHistory.length === 0 ? (
          <div className="liquid-glass-surface rounded-2xl px-4 py-6 text-center">
            <p className="text-xs font-medium text-[#465A7D] dark:text-[#9EB5D6]">
              Các video bạn xem trên tài khoản này sẽ hiển thị tại đây.
            </p>
          </div>
        ) : (
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 snap-x">
            {watchHistory.slice(0, 14).map(({ video }) => (
              <div
                key={`hist-shelf-${video.id}`}
                className="liquid-glass-card relative w-[176px] sm:w-[196px] shrink-0 snap-start rounded-[16px] overflow-hidden group"
              >
                <button
                  type="button"
                  onClick={() => onSelectVideo(video)}
                  className="w-full text-left block focus-visible:outline-none"
                >
                  <div className="relative w-full aspect-video bg-[#0A0B10] overflow-hidden">
                    <img
                      src={video.thumbnail}
                      alt={video.title}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    {video.durationText && (
                      <span className="liquid-glass-hud absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold text-white">
                        {video.durationText}
                      </span>
                    )}
                    {/* Watched indicator bar */}
                    <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/25">
                      <div className="h-full w-4/5 bg-gradient-to-r from-[#38D4FF] to-[#1665F8]" />
                    </div>
                  </div>
                  <div className="p-2.5">
                    <p className="text-xs font-semibold text-[#0B162C] dark:text-[#F2F7FF] line-clamp-2 leading-snug">
                      {video.title}
                    </p>
                    <p className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6] truncate mt-1">
                      {video.channelName}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveHistoryItem(video.id);
                  }}
                  aria-label={`Xóa ${video.title} khỏi lịch sử`}
                  title="Xóa khỏi lịch sử"
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/65 text-white/90 hover:bg-black/85 flex items-center justify-center opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Kênh đã đăng ký trên YouTube */}
      <section aria-label="Kênh đã đăng ký" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <Tv className="w-4 h-4 text-[#38D4FF] shrink-0" />
            <h2 className="font-display text-[15px] font-bold text-[#0B162C] dark:text-[#F2F7FF] truncate">
              Kênh đã đăng ký
            </h2>
            {ytData && (
              <span className="text-xs text-[#465A7D] dark:text-[#9EB5D6] font-mono tabular-nums">
                ({subscriptions.length})
              </span>
            )}
          </div>
          {subscriptions.length > 0 && (
            <button
              type="button"
              onClick={onViewAllSubscriptions}
              className="liquid-glass-orb min-h-[30px] px-3 rounded-full text-[11.5px] font-semibold text-[#145CF0] dark:text-[#7FD9FF] flex items-center gap-0.5 shrink-0 active:scale-95 transition-transform"
            >
              <span>Xem tất cả</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {ytSyncing && !ytData ? (
          <div className="flex gap-3 overflow-hidden">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="w-16 shrink-0 flex flex-col items-center gap-1.5 animate-pulse">
                <div className="w-12 h-12 rounded-full bg-[#D6E4FA] dark:bg-[#171C28]" />
                <div className="w-12 h-2.5 rounded bg-[#D6E4FA] dark:bg-[#171C28]" />
              </div>
            ))}
          </div>
        ) : subscriptions.length === 0 ? (
          <div className="liquid-glass-surface rounded-2xl px-4 py-5 flex items-center justify-between gap-3">
            <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6]">
              {ytData
                ? 'Tài khoản YouTube này chưa đăng ký kênh công khai nào.'
                : 'Nhấn Đồng bộ YouTube để tải danh sách kênh đã đăng ký của bạn.'}
            </p>
            {!ytData && (
              <button
                type="button"
                onClick={onSyncYouTube}
                className="liquid-glass-orb min-h-[32px] px-3 rounded-full text-[11px] font-semibold text-[#145CF0] dark:text-[#7FD9FF] shrink-0"
              >
                Đồng bộ
              </button>
            )}
          </div>
        ) : (
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {subscriptions.slice(0, 20).map((ch) => (
              <button
                key={`yt-sub-${ch.channelId}`}
                type="button"
                onClick={() => onOpenChannel(ch)}
                className="flex flex-col items-center gap-1.5 w-[68px] shrink-0 group active:scale-95 transition-transform"
              >
                <div className="relative">
                  <ChannelAvatar channelName={ch.name} avatarUrl={ch.avatar} size="lg" />
                  {ch.newItemCount > 0 && (
                    <span
                      title={`${ch.newItemCount} video mới`}
                      className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#339BFF] ring-2 ring-[#0E182B]"
                    />
                  )}
                </div>
                <span className="text-[11px] font-medium text-[#33486B] dark:text-[#C4D8F2] group-hover:text-[#145CF0] dark:group-hover:text-white truncate w-full text-center">
                  {ch.name}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 3. Danh sách phát (Xem sau + Video đã thích + YouTube Playlists) */}
      {!playlistCollapsed && (
        <section aria-label="Danh sách phát" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <ListVideo className="w-4 h-4 text-[#38D4FF] shrink-0" />
              <h2 className="font-display text-[15px] font-bold text-[#0B162C] dark:text-[#F2F7FF] truncate">
                Danh sách phát
              </h2>
            </div>
          </div>

          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 snap-x">
            {/* Built-in Playlist Card: Xem sau */}
            <button
              type="button"
              onClick={onViewAllSaved}
              className="liquid-glass-card w-[166px] sm:w-[184px] shrink-0 snap-start rounded-[16px] overflow-hidden text-left group active:scale-[0.98] transition-transform"
            >
              <div className="relative w-full aspect-video bg-gradient-to-br from-[#1665F8]/40 to-[#0A162D] overflow-hidden flex items-center justify-center">
                {savedVideos[0]?.thumbnail ? (
                  <img
                    src={savedVideos[0].thumbnail}
                    alt="Xem sau"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <Bookmark className="w-7 h-7 text-[#7FD9FF]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                <span className="liquid-glass-hud absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-mono font-bold text-white flex items-center gap-1">
                  <Bookmark className="w-3 h-3" />
                  <span>{savedVideos.length}</span>
                </span>
              </div>
              <div className="p-2.5">
                <p className="text-xs font-bold text-[#0B162C] dark:text-[#F2F7FF] truncate">
                  Xem sau
                </p>
                <p className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6] truncate mt-0.5">
                  {savedVideos.length} video đã lưu
                </p>
              </div>
            </button>

            {/* Built-in Playlist Card: Video đã thích (Real YouTube Data) */}
            <button
              type="button"
              onClick={onViewAllLiked}
              className="liquid-glass-card w-[166px] sm:w-[184px] shrink-0 snap-start rounded-[16px] overflow-hidden text-left group active:scale-[0.98] transition-transform"
            >
              <div className="relative w-full aspect-video bg-gradient-to-br from-[#38D4FF]/35 to-[#0D1E3B] overflow-hidden flex items-center justify-center">
                {likedVideos[0]?.thumbnail ? (
                  <img
                    src={likedVideos[0].thumbnail}
                    alt="Video đã thích"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <ThumbsUp className="w-7 h-7 text-[#38D4FF]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                <span className="liquid-glass-hud absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-mono font-bold text-white flex items-center gap-1">
                  <ThumbsUp className="w-3 h-3" />
                  <span>{likedVideos.length}</span>
                </span>
              </div>
              <div className="p-2.5">
                <p className="text-xs font-bold text-[#0B162C] dark:text-[#F2F7FF] truncate">
                  Video đã thích
                </p>
                <p className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6] truncate mt-0.5">
                  {ytData ? `${likedVideos.length} video YouTube` : 'Đồng bộ từ YouTube'}
                </p>
              </div>
            </button>

            {/* User's Real YouTube Playlists */}
            {playlists.map((pl) => {
              const isOpen = selectedPlaylist?.id === pl.id;
              return (
                <button
                  key={`yt-pl-${pl.id}`}
                  type="button"
                  onClick={() => onOpenPlaylist(pl)}
                  className={`liquid-glass-card w-[166px] sm:w-[184px] shrink-0 snap-start rounded-[16px] overflow-hidden text-left group active:scale-[0.98] transition-all ${
                    isOpen ? 'ring-2 ring-[#38D4FF]' : ''
                  }`}
                >
                  <div className="relative w-full aspect-video bg-[#0A0F1D] overflow-hidden flex items-center justify-center">
                    {pl.thumbnail ? (
                      <img
                        src={pl.thumbnail}
                        alt={pl.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <ListVideo className="w-7 h-7 text-[#7FD9FF]" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                    <span className="liquid-glass-hud absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-mono font-bold text-white flex items-center gap-1">
                      <ListVideo className="w-3 h-3" />
                      <span>{pl.itemCount}</span>
                    </span>
                  </div>
                  <div className="p-2.5">
                    <p className="text-xs font-bold text-[#0B162C] dark:text-[#F2F7FF] truncate">
                      {pl.title}
                    </p>
                    <p className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6] truncate mt-0.5 flex items-center gap-1">
                      {pl.privacyStatus === 'private' && <Lock className="w-2.5 h-2.5 shrink-0" />}
                      <span>{pl.itemCount} video</span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Inline Expanded Playlist Viewer */}
          {selectedPlaylist && (
            <div className="liquid-glass-surface rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-[#0B162C] dark:text-[#F2F7FF] truncate">
                    {selectedPlaylist.title}
                  </p>
                  <p className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6]">
                    {selectedPlaylist.itemCount} video trong danh sách phát YouTube
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClosePlaylist}
                  aria-label="Đóng danh sách phát"
                  className="liquid-glass-orb w-8 h-8 rounded-full flex items-center justify-center text-[#0B162C] dark:text-white shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {selectedPlaylistLoading ? (
                <div className="flex items-center justify-center py-6 gap-2 text-xs text-[#465A7D] dark:text-[#9EB5D6]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#38D4FF]" />
                  <span>Đang tải video trong danh sách phát...</span>
                </div>
              ) : selectedPlaylistVideos.length === 0 ? (
                <p className="text-xs text-[#465A7D] dark:text-[#9EB5D6] py-4 text-center">
                  Danh sách phát này hiện chưa có video khả dụng.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                  {selectedPlaylistVideos.map((vid) => (
                    <button
                      key={`pl-vid-${vid.id}`}
                      type="button"
                      onClick={() => onSelectVideo(vid)}
                      className="flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-white/10 transition-colors text-left group"
                    >
                      <div className="relative w-28 aspect-video rounded-lg overflow-hidden bg-black shrink-0">
                        <img
                          src={vid.thumbnail}
                          alt={vid.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {vid.durationText && (
                          <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/75 text-[9.5px] font-mono text-white">
                            {vid.durationText}
                          </span>
                        )}
                        <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-black/35 transition-opacity">
                          <Play className="w-4 h-4 fill-white text-white" />
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#0B162C] dark:text-[#F2F7FF] line-clamp-2 leading-snug">
                          {vid.title}
                        </p>
                        <p className="text-[11px] text-[#465A7D] dark:text-[#9EB5D6] truncate mt-0.5">
                          {vid.channelName}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
