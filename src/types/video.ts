export type FitMode = 'fit' | 'fill';
export type PlayerMode = 'standard' | 'full';
export type ContentTab = 'upnext' | 'comments';

// Matches NonePlay MainTab: HOME, SHORTS, SUBSCRIPTIONS, YOU
export type MainNavTab = 'home' | 'shorts' | 'subscriptions' | 'you';

// Matches NonePlay Android VideoCategories.all
export type FeedCategory =
  | 'trending'
  | 'music'
  | 'lofi'
  | 'tech'
  | 'podcast'
  | 'science'
  | 'coding'
  | 'travel';

export interface VideoCategoryMeta {
  id: FeedCategory;
  label: string;
  query: string;
}

export const NONEPLAY_CATEGORIES: VideoCategoryMeta[] = [
  { id: 'trending', label: 'Nổi bật', query: 'vlog giải trí công nghệ việt nam mới nhất' },
  { id: 'music', label: 'Âm nhạc', query: 'nhạc việt acoustic chill hay nhất' },
  { id: 'lofi', label: 'Nhạc thư giãn', query: 'lofi hip hop study beats chill' },
  { id: 'tech', label: 'Công nghệ', query: 'đánh giá công nghệ smartphone ai việt nam' },
  { id: 'podcast', label: 'Podcast', query: 'podcast tiếng việt truyền cảm hứng' },
  { id: 'science', label: 'Khoa học', query: 'kiến thức khoa học vũ trụ thú vị' },
  { id: 'coding', label: 'Học tập', query: 'lập trình android kotlin công nghệ' },
  { id: 'travel', label: 'Khám phá', query: 'du lịch khám phá thiên nhiên 4k' },
];

export interface VideoComment {
  id: string;
  author: string;
  timeAgo: string;
  text: string;
  likes: string;
}

export interface VideoItem {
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
  category?: FeedCategory;
  comments?: VideoComment[];
}

export type VideoQualityPreference =
  | 'max'
  | 'highres'
  | 'hd2160'
  | 'hd1440'
  | 'hd1080'
  | 'hd720'
  | 'large'
  | 'medium'
  | 'auto';

export type RefreshRateMode = 'adaptive' | '60' | '90' | '120' | '144';

export interface PlayerPreferences {
  playbackRate: number;
  volume: number;
  userMuted: boolean;
  fitMode: FitMode;
  playerMode: PlayerMode;
  autoplayNext: boolean;
  videoQuality: VideoQualityPreference;
}

export interface EqSettings {
  enabled: boolean;
  preset: 'flat' | 'bass' | 'vocal' | 'pop' | 'rock' | 'cinema' | 'custom';
  bands: [number, number, number, number, number]; // -12..+12 dB visual steps
  bassBoost: number; // 0..100
  loudness: number; // 0..100
}

export type FeedAutoplayMode = 'always' | 'wifi' | 'off';

export interface ShieldPreferences {
  adBlockerEnabled: boolean;
  cosmeticFilterEnabled: boolean;
  hideShorts: boolean;
  focusMode: boolean;
  preferWebPlayer: boolean;
  backgroundPlayEnabled: boolean;
  ecoModeEnabled: boolean;
  darkMode: boolean;
  shortcutBubbleOpacityPercent: number;
  brightnessPercent: number;
  biometricLockEnabled: boolean;
  blurOnAppSwitch: boolean;
  feedAutoplayMode: FeedAutoplayMode;
  refreshRateMode: RefreshRateMode;
}
