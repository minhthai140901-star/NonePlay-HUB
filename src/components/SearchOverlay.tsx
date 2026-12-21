import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowUpLeft,
  Search,
  History,
  X,
  Mic,
  MicOff,
  Link2,
  Bookmark,
  BookmarkCheck,
  AlertCircle,
  Play,
  RotateCcw,
  Compass,
} from 'lucide-react';
import { NONEPLAY_CATEGORIES, type VideoItem } from '../types/video';
import { ChannelAvatar } from './ChannelAvatar';
import { HorizontalDragStrip } from './VideoFeedView';

interface SearchOverlayProps {
  open: boolean;
  onClose: () => void;
  onSelectVideo: (video: VideoItem) => void;
  savedIds?: string[];
  onToggleSave?: (videoId: string) => void;
}

type ResultFilter = 'all' | 'video' | 'live' | 'long' | 'short';

const RECENT_STORAGE_KEY = 'noneplay_recent_searches_v1';

function isYouTubeLink(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (/^[a-zA-Z0-9_-]{11}$/.test(t) && !/\s/.test(t)) return false;
  return /(?:youtube\.com\/(?:watch|shorts|live|embed)|youtu\.be\/)/i.test(t);
}

function parseDurationSeconds(durationText?: string): number | null {
  if (!durationText) return null;
  const clean = durationText.trim().toLowerCase();
  if (!clean || clean === 'live' || clean.includes('trực tiếp')) return null;
  const parts = clean.split(':').map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => Number.isNaN(n))) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return null;
}

function isLiveVideo(video: VideoItem): boolean {
  const dur = (video.durationText || '').toLowerCase();
  const pub = (video.publishedText || '').toLowerCase();
  return dur.includes('live') || dur.includes('trực tiếp') || pub.includes('đang phát') || pub.includes('trực tiếp');
}

function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 12);
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function saveRecentSearches(items: string[]) {
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(items.slice(0, 12)));
  } catch {
    // ignore storage errors
  }
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export const SearchOverlay: React.FC<SearchOverlayProps> = ({
  open,
  onClose,
  onSelectVideo,
  savedIds = [],
  onToggleSave,
}) => {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [mode, setMode] = useState<'suggest' | 'results'>('suggest');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<VideoItem[]>([]);
  const [activeFilter, setActiveFilter] = useState<ResultFilter>('all');

  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const [remoteSuggestions, setRemoteSuggestions] = useState<string[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // Focus input when overlay opens
  useEffect(() => {
    if (!open) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    if (mode === 'suggest') {
      const id = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [open, mode]);

  // Escape key closes search cleanly
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  // Live YouTube autocomplete suggestions (debounced)
  useEffect(() => {
    if (!open || mode !== 'suggest') return;
    const trimmed = query.trim();
    if (!trimmed || isYouTubeLink(trimmed)) {
      setRemoteSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const resp = await fetch(`/api/youtube/suggest?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!resp.ok) return;
        const data = await resp.json();
        if (Array.isArray(data?.suggestions)) {
          setRemoteSuggestions(data.suggestions);
        }
      } catch {
        // Ignore abort / network errors silently
      }
    }, 140);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, mode, query]);

  const recordRecent = useCallback((term: string) => {
    const clean = term.trim();
    if (!clean || isYouTubeLink(clean)) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 12);
      saveRecentSearches(next);
      return next;
    });
  }, []);

  const removeRecent = useCallback((term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== term);
      saveRecentSearches(next);
      return next;
    });
  }, []);

  const clearAllRecent = useCallback(() => {
    setRecentSearches([]);
    saveRecentSearches([]);
  }, []);

  const executeSearch = useCallback(
    async (rawTerm: string) => {
      const trimmed = rawTerm.trim();
      if (!trimmed) return;

      setQuery(trimmed);
      setSubmittedQuery(trimmed);
      setMode('results');
      setActiveFilter('all');
      setLoading(true);
      setError(null);
      setVoiceNotice(null);
      inputRef.current?.blur();
      recordRecent(trimmed);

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
    },
    [onClose, onSelectVideo, recordRecent]
  );

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSearch(query);
  };

  const handleVoiceToggle = () => {
    setVoiceNotice(null);
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      setVoiceNotice('Trình duyệt hiện tại không hỗ trợ tìm kiếm bằng giọng nói.');
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = 'vi-VN';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        const latest = event.results[event.results.length - 1];
        const transcript = latest?.[0]?.transcript?.trim() || '';
        if (transcript) {
          setQuery(transcript);
          setMode('suggest');
          if (latest.isFinal) {
            setIsListening(false);
            executeSearch(transcript);
          }
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
        setVoiceNotice('Không nghe rõ giọng nói hoặc chưa cấp quyền micro.');
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceNotice('Không thể khởi động micro trên thiết bị này.');
    }
  };

  const handleFillQuery = (text: string) => {
    setQuery(text);
    setMode('suggest');
    window.setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.setSelectionRange(text.length, text.length);
      }
    }, 10);
  };

  const handleBack = () => {
    if (mode === 'results' && results.length > 0 && document.activeElement === inputRef.current) {
      inputRef.current?.blur();
      return;
    }
    onClose();
  };

  // Merge recent matches + live YouTube autocomplete suggestions (100% real data only)
  const suggestionRows = useMemo(() => {
    const trimmed = query.trim();
    const lower = trimmed.toLowerCase();
    const seen = new Set<string>();
    const rows: Array<{ text: string; type: 'history' | 'suggest' }> = [];

    if (!trimmed) {
      for (const item of recentSearches) {
        const key = item.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          rows.push({ text: item, type: 'history' });
        }
      }
      return rows.slice(0, 12);
    }

    // Matching recent searches first (exact YouTube behavior)
    for (const item of recentSearches) {
      const key = item.toLowerCase();
      if (key.includes(lower) && !seen.has(key)) {
        seen.add(key);
        rows.push({ text: item, type: 'history' });
      }
    }

    // Live YouTube autocomplete results
    for (const item of remoteSuggestions) {
      const key = item.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        rows.push({ text: item, type: 'suggest' });
      }
    }

    return rows.slice(0, 12);
  }, [query, recentSearches, remoteSuggestions]);

  // Filter search results client-side
  const filteredResults = useMemo(() => {
    if (activeFilter === 'all') return results;
    return results.filter((video) => {
      const live = isLiveVideo(video);
      const secs = parseDurationSeconds(video.durationText);
      if (activeFilter === 'live') return live;
      if (activeFilter === 'video') return !live;
      if (activeFilter === 'long') return !live && secs !== null && secs >= 20 * 60;
      if (activeFilter === 'short') return !live && secs !== null && secs <= 10 * 60;
      return true;
    });
  }, [results, activeFilter]);

  if (!open) return null;

  const trimmedQuery = query.trim();
  const pastedUrl = isYouTubeLink(trimmedQuery);

  const filterOptions: Array<{ id: ResultFilter; label: string }> = [
    { id: 'all', label: 'Tất cả' },
    { id: 'video', label: 'Video' },
    { id: 'live', label: 'Trực tiếp' },
    { id: 'long', label: 'Trên 20 phút' },
    { id: 'short', label: 'Dưới 10 phút' },
  ];

  const renderHighlightedSuggestion = (text: string) => {
    if (!trimmedQuery) return <span className="font-normal">{text}</span>;
    const idx = text.toLowerCase().indexOf(trimmedQuery.toLowerCase());
    if (idx !== 0) {
      return <span className="font-medium">{text}</span>;
    }
    const prefix = text.slice(0, trimmedQuery.length);
    const suffix = text.slice(trimmedQuery.length);
    return (
      <>
        <span className="font-normal">{prefix}</span>
        <span className="font-semibold">{suffix}</span>
      </>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col liquid-glass-canvas text-[#0B162C] dark:text-[#F2F7FF]"
      role="dialog"
      aria-modal="true"
      aria-label="Tìm kiếm trên NonePlay"
    >
      {/* ==================== YOUTUBE iOS 26 LIQUID GLASS TOP SEARCH BAR ==================== */}
      <header className="shrink-0 pt-[env(safe-area-inset-top)] liquid-glass-bar border-b border-white/50 dark:border-white/12">
        <div className="max-w-5xl mx-auto h-[58px] px-2 sm:px-3 flex items-center gap-2">
          {/* Left Back Button */}
          <button
            type="button"
            onClick={handleBack}
            aria-label="Quay lại"
            className="liquid-glass-orb w-10 h-10 min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#0B162C] dark:text-[#F2F7FF] hover:brightness-110 active:scale-90 transition-all shrink-0"
          >
            <ArrowLeft className="w-[20px] h-[20px]" />
          </button>

          {/* Center Liquid Glass Capsule Search Bar */}
          <form
            onSubmit={handleFormSubmit}
            className="liquid-glass-surface flex-1 min-w-0 flex items-center h-[42px] rounded-full focus-within:ring-2 focus-within:ring-[#339BFF]/60 pl-3.5 pr-1 transition-all"
          >
            <Search className="hidden sm:block w-4 h-4 text-[#5A6D90] dark:text-[#8A98B3] mr-2.5 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onFocus={() => {
                if (mode === 'results') {
                  setMode('suggest');
                }
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                if (mode !== 'suggest') setMode('suggest');
              }}
              placeholder="Tìm kiếm trên NonePlay"
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              className="flex-1 min-w-0 bg-transparent text-[15px] leading-none text-[#0B162C] dark:text-[#F2F7FF] placeholder:text-[#5C7093] dark:placeholder:text-[#8694AE] focus:outline-none"
            />

            {query.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setMode('suggest');
                  setError(null);
                  window.setTimeout(() => inputRef.current?.focus(), 10);
                }}
                aria-label="Xóa từ khóa"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#4A5E82] dark:text-[#A3B1CA] hover:bg-white/20 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                <X className="w-[18px] h-[18px]" />
              </button>
            )}

            {/* Desktop inline Search submit icon */}
            <button
              type="submit"
              aria-label="Tìm kiếm"
              className="hidden sm:flex w-9 h-8 rounded-full items-center justify-center text-[#0B162C] dark:text-[#E5EEFF] hover:bg-white/20 dark:hover:bg-white/10 transition-colors shrink-0 ml-0.5"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>
          </form>

          {/* Right Voice Search Button (Liquid Glass Orb) */}
          <button
            type="button"
            onClick={handleVoiceToggle}
            aria-label={isListening ? 'Dừng tìm kiếm giọng nói' : 'Tìm kiếm bằng giọng nói'}
            className={`w-10 h-10 min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center transition-all active:scale-90 shrink-0 ${
              isListening
                ? 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white border border-white/60 shadow-md shadow-[#2980FF]/45'
                : 'liquid-glass-orb text-[#0B162C] dark:text-[#F2F7FF] hover:brightness-110'
            }`}
          >
            {isListening ? <MicOff className="w-[19px] h-[19px]" /> : <Mic className="w-[19px] h-[19px]" />}
          </button>
        </div>

        {/* Voice listening status strip */}
        {(isListening || voiceNotice) && (
          <div className="max-w-5xl mx-auto px-4 pb-2.5 flex items-center justify-between gap-2 text-xs">
            <span className={isListening ? 'text-[#145CF0] dark:text-[#38D4FF] font-semibold' : 'text-[#5A6D90] dark:text-[#9AA8C2]'}>
              {isListening ? 'Đang nghe... hãy nói tên video hoặc kênh bạn muốn tìm' : voiceNotice}
            </span>
            <button
              type="button"
              onClick={() => {
                recognitionRef.current?.stop();
                setIsListening(false);
                setVoiceNotice(null);
              }}
              className="liquid-glass-orb px-2.5 py-0.5 rounded-full text-[#33486B] dark:text-white/85 font-semibold whitespace-nowrap shrink-0"
            >
              Đóng
            </button>
          </div>
        )}

        {/* ==================== LIQUID GLASS FILTER CHIPS (RESULTS MODE) ==================== */}
        {mode === 'results' && !loading && results.length > 0 && (
          <div className="max-w-5xl mx-auto px-3 pb-2.5 pt-0.5">
            <HorizontalDragStrip className="flex items-center gap-2 py-0.5">
              {filterOptions.map((chip) => {
                const active = activeFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setActiveFilter(chip.id)}
                    className={`h-8 px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap shrink-0 transition-all active:scale-95 ${
                      active
                        ? 'liquid-glass-pill text-[#0B4FD6] dark:text-white font-bold'
                        : 'liquid-glass-orb text-[#33486B] dark:text-white/80 hover:brightness-110'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </HorizontalDragStrip>
          </div>
        )}
      </header>

      {/* ==================== MAIN SCROLLABLE CONTENT ==================== */}
      <div className="flex-1 overflow-y-auto overscroll-contain pb-[max(20px,env(safe-area-inset-bottom))]">
        {/* -------------------- MODE 1: YOUTUBE SUGGESTIONS & RECENT HISTORY -------------------- */}
        {mode === 'suggest' && (
          <div className="max-w-3xl mx-auto px-2.5 sm:px-4 py-3">
            <div className="liquid-glass-surface rounded-[24px] overflow-hidden">
            {/* Instant 1-tap open if user pasted a YouTube link */}
            {pastedUrl && (
              <button
                type="button"
                onClick={() => executeSearch(trimmedQuery)}
                className="w-full min-h-[54px] px-4 py-2.5 flex items-center gap-3.5 text-left hover:bg-[#0B162C]/5 dark:hover:bg-white/6 border-b border-[#0B162C]/6 dark:border-white/6 transition-colors"
              >
                <div className="w-9 h-9 rounded-full bg-[#2980FF]/14 dark:bg-[#2980FF]/22 text-[#1967D2] dark:text-[#66B2FF] flex items-center justify-center shrink-0">
                  <Link2 className="w-[18px] h-[18px]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-semibold text-[#0B162C] dark:text-[#F2F7FF] truncate">
                    Mở ngay video từ liên kết đã dán
                  </p>
                  <p className="text-xs text-[#5A6D90] dark:text-[#8E9CB6] truncate">{trimmedQuery}</p>
                </div>
                <Play className="w-4 h-4 text-[#2980FF] dark:text-[#66B2FF] shrink-0" />
              </button>
            )}

            {/* Direct search row when user typed text */}
            {trimmedQuery && !pastedUrl && (
              <button
                type="button"
                onClick={() => executeSearch(trimmedQuery)}
                className="w-full min-h-[48px] px-3.5 sm:px-4 flex items-center gap-4 text-left hover:bg-[#0B162C]/5 dark:hover:bg-white/6 transition-colors"
              >
                <Search className="w-[19px] h-[19px] text-[#2980FF] dark:text-[#66B2FF] shrink-0 ml-1" />
                <span className="flex-1 min-w-0 text-[15px] font-medium text-[#0B162C] dark:text-[#F2F7FF] truncate">
                  {trimmedQuery}
                </span>
                <span className="text-xs font-medium text-[#2980FF] dark:text-[#66B2FF] pr-1 whitespace-nowrap shrink-0">
                  Tìm ngay
                </span>
              </button>
            )}

            {/* Clear history row (only when input is empty and history exists) */}
            {!trimmedQuery && recentSearches.length > 0 && (
              <div className="flex items-center justify-between px-4 pt-2.5 pb-1">
                <span className="text-xs font-medium text-[#5A6D90] dark:text-[#8E9CB6]">
                  Tìm kiếm gần đây
                </span>
                <button
                  type="button"
                  onClick={clearAllRecent}
                  className="text-xs font-medium text-[#1D6CE0] dark:text-[#66B2FF] hover:underline px-1.5 py-1"
                >
                  Xóa lịch sử
                </button>
              </div>
            )}

            {/* Suggestion / Recent History List */}
            {suggestionRows.length > 0 && (
              <ul role="listbox" aria-label="Gợi ý tìm kiếm">
                {suggestionRows.map((row) => (
                  <li
                    key={`${row.type}-${row.text}`}
                    className="flex items-center min-h-[48px] pl-3.5 sm:pl-4 pr-1 hover:bg-[#0B162C]/5 dark:hover:bg-white/6 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => executeSearch(row.text)}
                      className="flex-1 min-w-0 min-h-[48px] flex items-center gap-4 text-left py-2"
                    >
                      {row.type === 'history' ? (
                        <History className="w-[19px] h-[19px] text-[#55698B] dark:text-[#9AA8C2] shrink-0 ml-1" />
                      ) : (
                        <Search className="w-[19px] h-[19px] text-[#55698B] dark:text-[#9AA8C2] shrink-0 ml-1" />
                      )}
                      <span className="flex-1 min-w-0 text-[15px] text-[#0B162C] dark:text-[#F2F7FF] truncate">
                        {renderHighlightedSuggestion(row.text)}
                      </span>
                    </button>

                    {row.type === 'history' && !trimmedQuery && (
                      <button
                        type="button"
                        onClick={() => removeRecent(row.text)}
                        aria-label={`Xóa "${row.text}" khỏi lịch sử`}
                        className="w-10 h-10 rounded-full flex items-center justify-center text-[#6C7F9F] dark:text-[#7E8CA6] hover:text-[#0B162C] dark:hover:text-white hover:bg-[#0B162C]/8 dark:hover:bg-white/10 transition-colors shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}

                    {/* Diagonal fill arrow (copies text into search input without submitting, identical to YouTube) */}
                    <button
                      type="button"
                      onClick={() => handleFillQuery(row.text)}
                      aria-label={`Điền "${row.text}" vào ô tìm kiếm`}
                      className="w-11 h-11 rounded-full flex items-center justify-center text-[#55698B] dark:text-[#9AA8C2] hover:text-[#0B162C] dark:hover:text-white hover:bg-[#0B162C]/8 dark:hover:bg-white/10 transition-colors shrink-0"
                    >
                      <ArrowUpLeft className="w-[19px] h-[19px]" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {/* Quick Category Explore (when input is empty — derived cleanly from NONEPLAY_CATEGORIES, zero hardcoded/fake queries) */}
            {!trimmedQuery && (
              <div
                className={`p-4 space-y-3 ${
                  recentSearches.length > 0 ? 'border-t border-[#0B162C]/8 dark:border-white/10' : ''
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#5A6D90] dark:text-[#9AA8C2]">
                  <Compass className="w-4 h-4 text-[#339BFF]" />
                  <span>Khám phá nhanh theo chủ đề</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {NONEPLAY_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => executeSearch(cat.label)}
                      className="liquid-glass-orb min-h-[40px] px-4 rounded-full text-[13px] font-semibold text-[#0B162C] dark:text-[#E6F0FF] hover:brightness-110 active:scale-95 transition-all"
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11.5px] text-[#5C7093] dark:text-[#8694AE] pt-0.5">
                  Nhập từ khóa để nhận gợi ý trực tiếp từ YouTube hoặc dán đường dẫn video để phát ngay.
                </p>
              </div>
            )}
            </div>
          </div>
        )}

        {/* -------------------- MODE 2: YOUTUBE SEARCH RESULTS FEED -------------------- */}
        {mode === 'results' && (
          <div className="max-w-5xl mx-auto">
            {/* Loading Skeletons (matches mobile vertical + desktop horizontal YouTube layout) */}
            {loading && (
              <div className="md:px-4 md:py-4 space-y-5 md:space-y-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="animate-pulse flex flex-col md:flex-row md:gap-4">
                    <div className="w-full md:w-[320px] lg:w-[360px] aspect-video md:rounded-xl bg-[#D6E4FA] dark:bg-[#171C28] shrink-0" />
                    <div className="flex-1 flex gap-3 px-3 pt-3 md:px-0 md:pt-1">
                      <div className="w-9 h-9 rounded-full bg-[#D6E4FA] dark:bg-[#171C28] shrink-0 md:hidden" />
                      <div className="flex-1 space-y-2.5">
                        <div className="h-4 bg-[#D6E4FA] dark:bg-[#171C28] rounded w-11/12" />
                        <div className="h-4 bg-[#D6E4FA] dark:bg-[#171C28] rounded w-3/5" />
                        <div className="h-3 bg-[#D6E4FA] dark:bg-[#171C28] rounded w-2/5" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Error State */}
            {!loading && error && (
              <div className="px-4 py-12 max-w-md mx-auto">
                <div className="liquid-glass-surface rounded-[24px] p-6 text-center">
                  <div className="w-12 h-12 rounded-full bg-red-500/15 text-red-500 dark:text-red-400 flex items-center justify-center mx-auto mb-3">
                    <AlertCircle className="w-6 h-6" />
                  </div>
                  <p className="text-sm text-[#35496B] dark:text-[#B9C5DB] mb-4">{error}</p>
                  <button
                    type="button"
                    onClick={() => executeSearch(submittedQuery || query)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-br from-[#339BFF] to-[#0A39D6] border border-white/50 text-white text-sm font-semibold shadow-md transition-transform active:scale-95"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Thử lại</span>
                  </button>
                </div>
              </div>
            )}

            {/* Empty after client-side filter */}
            {!loading && !error && results.length > 0 && filteredResults.length === 0 && (
              <div className="px-4 py-12 max-w-md mx-auto">
                <div className="liquid-glass-surface rounded-[24px] p-6 text-center">
                  <p className="text-sm text-[#4A5E82] dark:text-[#9AA8C2] mb-3">
                    Không có video nào khớp với bộ lọc hiện tại.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveFilter('all')}
                    className="liquid-glass-orb px-4 py-2 rounded-full text-[#0B162C] dark:text-white text-xs font-semibold hover:brightness-110 transition-all"
                  >
                    Xem tất cả kết quả ({results.length})
                  </button>
                </div>
              </div>
            )}

            {/* Results List: Liquid Glass Cards */}
            {!loading && !error && filteredResults.length > 0 && (
              <div className="px-3 sm:px-4 py-3 sm:py-4 space-y-3 sm:space-y-4">
                {filteredResults.map((video) => {
                  const isSaved = savedIds.includes(video.id);
                  const live = isLiveVideo(video);

                  return (
                    <article
                      key={video.id}
                      className="liquid-glass-card group flex flex-col md:flex-row md:items-start md:gap-4 rounded-[20px] overflow-hidden md:p-2.5 cursor-pointer hover:brightness-105 transition-all"
                      onClick={() => {
                        onSelectVideo(video);
                        onClose();
                      }}
                    >
                      {/* 16:9 Thumbnail */}
                      <div className="relative w-full md:w-[320px] lg:w-[360px] aspect-video md:rounded-[14px] overflow-hidden bg-black shrink-0">
                        <img
                          src={video.thumbnail}
                          alt={video.title}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                        {live ? (
                          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-[#E11D48]/90 backdrop-blur-md border border-white/30 text-[11px] font-semibold tracking-wide text-white">
                            TRỰC TIẾP
                          </span>
                        ) : video.durationText ? (
                          <span className="liquid-glass-hud absolute bottom-2 right-2 px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold tabular-nums text-white">
                            {video.durationText}
                          </span>
                        ) : null}
                      </div>

                      {/* Metadata */}
                      <div className="flex-1 min-w-0 px-3 py-2.5 md:px-0 md:py-0.5 flex items-start gap-3">
                        {/* Mobile Channel Avatar */}
                        <div className="md:hidden pt-0.5 shrink-0">
                          <ChannelAvatar
                            channelName={video.channelName}
                            avatarUrl={video.channelAvatar}
                            size="md"
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <h3 className="text-[14.5px] md:text-[17px] font-semibold text-[#0B162C] dark:text-[#F2F7FF] line-clamp-2 leading-[1.35] md:leading-[1.3]">
                            {video.title}
                          </h3>

                          {/* Mobile combined metadata line */}
                          <p className="md:hidden mt-1 text-[12px] text-[#55698B] dark:text-[#9AA8C2] line-clamp-1">
                            {video.channelName}
                            {video.viewsText ? ` · ${video.viewsText}` : ''}
                            {video.publishedText ? ` · ${video.publishedText}` : ''}
                          </p>

                          {/* Desktop views/time line */}
                          <p className="hidden md:block mt-1 text-[12.5px] text-[#55698B] dark:text-[#9AA8C2]">
                            {video.viewsText}
                            {video.publishedText ? ` · ${video.publishedText}` : ''}
                          </p>

                          {/* Desktop channel avatar + name row */}
                          <div className="hidden md:flex items-center gap-2.5 mt-3">
                            <ChannelAvatar
                              channelName={video.channelName}
                              avatarUrl={video.channelAvatar}
                              size="sm"
                            />
                            <span className="text-[13px] font-medium text-[#44587A] dark:text-[#A9B7D0] truncate">
                              {video.channelName}
                            </span>
                          </div>
                        </div>

                        {/* Liquid Glass Bookmark Action */}
                        {onToggleSave && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleSave(video.id);
                            }}
                            aria-label={isSaved ? 'Bỏ lưu video' : 'Lưu video vào thư viện'}
                            className={`w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-90 shrink-0 ${
                              isSaved
                                ? 'bg-gradient-to-br from-[#339BFF] to-[#0A39D6] text-white border border-white/55 shadow-sm'
                                : 'liquid-glass-orb text-[#4A5E82] dark:text-white/80 hover:brightness-110'
                            }`}
                          >
                            {isSaved ? (
                              <BookmarkCheck className="w-[17px] h-[17px]" />
                            ) : (
                              <Bookmark className="w-[17px] h-[17px]" />
                            )}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
