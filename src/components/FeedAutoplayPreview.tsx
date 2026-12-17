import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { FeedAutoplayMode } from '../types/video';

const VIDEO_ID_SAFE_REGEX = /^[a-zA-Z0-9_-]{11}$/;

interface NavigatorConnectionLike extends EventTarget {
  type?: string;
  effectiveType?: string;
  saveData?: boolean;
}

export interface NetworkAutoplayStatus {
  isCellular: boolean;
  isWifiLike: boolean;
  saveData: boolean;
  label: string;
  allowedForMode: (mode: FeedAutoplayMode) => boolean;
}

function readNetworkConnection(): NavigatorConnectionLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    connection?: NavigatorConnectionLike;
    mozConnection?: NavigatorConnectionLike;
    webkitConnection?: NavigatorConnectionLike;
  };
  return nav.connection || nav.mozConnection || nav.webkitConnection || null;
}

function evaluateNetwork(): Omit<NetworkAutoplayStatus, 'allowedForMode'> {
  const conn = readNetworkConnection();
  const type = (conn?.type || '').toLowerCase();
  const effective = (conn?.effectiveType || '').toLowerCase();
  const saveData = Boolean(conn?.saveData);

  const isExplicitCellular =
    type === 'cellular' ||
    type === 'wimax' ||
    (type === '' && (effective === '2g' || effective === 'slow-2g' || effective === '3g'));

  const isExplicitWifi = type === 'wifi' || type === 'ethernet';

  if (saveData) {
    return {
      isCellular: true,
      isWifiLike: false,
      saveData: true,
      label: 'Tiết kiệm dữ liệu (Di động)',
    };
  }
  if (isExplicitCellular) {
    return {
      isCellular: true,
      isWifiLike: false,
      saveData: false,
      label: effective ? `Dữ liệu di động (${effective.toUpperCase()})` : 'Dữ liệu di động',
    };
  }
  if (isExplicitWifi) {
    return {
      isCellular: false,
      isWifiLike: true,
      saveData: false,
      label: 'Wi-Fi / Mạng cáp',
    };
  }
  // Desktop or Safari browsers that omit connection.type are treated as broadband/Wi-Fi
  return {
    isCellular: false,
    isWifiLike: true,
    saveData: false,
    label: 'Wi-Fi / Mạng ổn định',
  };
}

/**
 * Live network state hook (Wi-Fi vs Mobile Data / Save-Data) so feed autoplay
 * honors the user's choice: Always (Wi-Fi + 4G/5G), Wi-Fi only, or Off.
 */
export function useNetworkAutoplayStatus(): NetworkAutoplayStatus {
  const [net, setNet] = useState(() => evaluateNetwork());

  useEffect(() => {
    const conn = readNetworkConnection();
    const update = () => setNet(evaluateNetwork());
    conn?.addEventListener?.('change', update);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      conn?.removeEventListener?.('change', update);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const allowedForMode = useCallback(
    (mode: FeedAutoplayMode) => {
      if (mode === 'off') return false;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
      if (mode === 'wifi') {
        return net.isWifiLike && !net.saveData;
      }
      // 'always' allows both Wi-Fi and Mobile Data (4G/5G)
      return true;
    },
    [net.isWifiLike, net.saveData]
  );

  return { ...net, allowedForMode };
}

/**
 * Tracks all rendered video card DOM nodes and smoothly selects the single
 * card closest to the mobile viewport focal zone (42% height) after a brief
 * scroll-settle debounce (~420ms), mirroring YouTube mobile's "Playback in feeds".
 */
export function useFeedAutoplayFocus(enabled: boolean, listSignature: string) {
  const [focusedVideoId, setFocusedVideoId] = useState<string | null>(null);
  const elementsRef = useRef<Map<string, HTMLElement>>(new Map());
  const ratiosRef = useRef<Map<string, number>>(new Map());
  const settleTimerRef = useRef<number | null>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);

  const pickBestVideo = useCallback(() => {
    if (!enabled || (typeof document !== 'undefined' && document.hidden)) {
      setFocusedVideoId(null);
      return;
    }

    const vh = window.innerHeight || 800;
    const focalY = vh * 0.42;
    let bestId: string | null = null;
    let bestScore = -Infinity;

    elementsRef.current.forEach((el, id) => {
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0 || rect.bottom <= 60 || rect.top >= vh - 60) return;

      const visibleTop = Math.max(rect.top, 52);
      const visibleBottom = Math.min(rect.bottom, vh - 56);
      const visibleH = Math.max(0, visibleBottom - visibleTop);
      const ratio = visibleH / rect.height;

      if (ratio < 0.55) return;

      const centerY = rect.top + rect.height / 2;
      const distNorm = Math.abs(centerY - focalY) / vh;
      const score = ratio * 1.4 - distNorm;
      if (score > bestScore) {
        bestScore = score;
        bestId = id;
      }
    });

    setFocusedVideoId((prev) => (prev === bestId ? prev : bestId));
  }, [enabled]);

  const schedulePick = useCallback(
    (delayMs = 420) => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      settleTimerRef.current = window.setTimeout(() => {
        settleTimerRef.current = null;
        pickBestVideo();
      }, delayMs);
    },
    [pickBestVideo]
  );

  useEffect(() => {
    if (!enabled) {
      setFocusedVideoId(null);
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const id = (entry.target as HTMLElement).dataset.autoplayVideoId;
          if (id) {
            ratiosRef.current.set(id, entry.intersectionRatio);
          }
        });
        schedulePick(380);
      },
      {
        threshold: [0, 0.35, 0.55, 0.75, 0.95],
      }
    );
    observerRef.current = observer;

    elementsRef.current.forEach((el) => observer.observe(el));

    const onScroll = () => schedulePick(420);
    const onVis = () => {
      if (document.hidden) {
        setFocusedVideoId(null);
      } else {
        schedulePick(350);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVis);

    // Trigger an initial pick shortly after feed mounts/changes
    schedulePick(520);

    return () => {
      observer.disconnect();
      observerRef.current = null;
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      document.removeEventListener('visibilitychange', onVis);
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
    };
  }, [enabled, listSignature, schedulePick]);

  const registerCardRef = useCallback(
    (videoId: string) => (node: HTMLElement | null) => {
      const map = elementsRef.current;
      const prev = map.get(videoId);
      if (prev && prev !== node) {
        observerRef.current?.unobserve(prev);
        map.delete(videoId);
      }
      if (node) {
        node.dataset.autoplayVideoId = videoId;
        map.set(videoId, node);
        observerRef.current?.observe(node);
      }
    },
    []
  );

  return {
    focusedVideoId: enabled ? focusedVideoId : null,
    registerCardRef,
  };
}

interface InlineFeedPreviewOverlayProps {
  videoId: string;
  title: string;
  muted: boolean;
  onToggleMute: () => void;
  onOpenFullVideo: () => void;
}

/**
 * YouTube-Mobile inline muted autoplay layer rendered inside the focused feed card's 16:9 frame.
 * Features a floating Liquid Glass Mute/Unmute button and tap-to-open player behavior.
 */
export const InlineFeedPreviewOverlay: React.FC<InlineFeedPreviewOverlayProps> = ({
  videoId,
  title,
  muted,
  onToggleMute,
  onOpenFullVideo,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [iframeLoaded, setIframeLoaded] = useState(false);

  // Sync mute state cleanly via YouTube iframe postMessage without reloading the video
  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || !iframeLoaded) return;
    try {
      win.postMessage(
        JSON.stringify({
          event: 'command',
          func: muted ? 'mute' : 'unMute',
          args: [],
        }),
        'https://www.youtube-nocookie.com'
      );
      if (!muted) {
        win.postMessage(
          JSON.stringify({
            event: 'command',
            func: 'setVolume',
            args: [85],
          }),
          'https://www.youtube-nocookie.com'
        );
      }
    } catch {
      // ignore cross-origin race
    }
  }, [muted, iframeLoaded]);

  if (!VIDEO_ID_SAFE_REGEX.test(videoId)) return null;

  const embedSrc =
    `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}` +
    `?autoplay=1&mute=1&controls=0&rel=0&modestbranding=1&playsinline=1` +
    `&enablejsapi=1&iv_load_policy=3&fs=0&disablekb=1&loop=1&playlist=${encodeURIComponent(videoId)}`;

  return (
    <div className="absolute inset-0 z-10 overflow-hidden bg-black">
      <iframe
        ref={iframeRef}
        src={embedSrc}
        title={`Xem trước: ${title}`}
        allow="autoplay; encrypted-media; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => setIframeLoaded(true)}
        className={`w-full h-full pointer-events-none scale-[1.03] transition-opacity duration-300 ${
          iframeLoaded ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Transparent click layer so tapping anywhere on the autoplaying preview opens NonePlay Player */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenFullVideo();
        }}
        aria-label={`Mở video ${title}`}
        className="absolute inset-0 z-10 cursor-pointer focus-visible:outline-none"
      />

      {/* Top-Left Live Autoplay Micro Pill */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 liquid-glass-hud px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold text-white flex items-center gap-1.5">
        <span className="w-1.5 h-1.5 rounded-full bg-[#38D4FF] animate-pulse" />
        <span>Tự phát</span>
      </div>

      {/* Top-Right YouTube-Mobile Floating Mute / Unmute Liquid Glass Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleMute();
        }}
        aria-label={muted ? 'Bật âm thanh xem trước' : 'Tắt âm thanh xem trước'}
        title={muted ? 'Bật tiếng' : 'Tắt tiếng'}
        className="absolute top-2.5 right-2.5 z-20 liquid-glass-hud w-8 h-8 rounded-full text-white flex items-center justify-center hover:brightness-125 active:scale-90 transition-all"
      >
        {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#38D4FF]" />}
      </button>

      {/* Bottom Live Animated Shimmer Bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[2.5px] bg-white/15 overflow-hidden"
      >
        <div className="h-full w-1/2 bg-gradient-to-r from-[#339BFF] via-[#38D4FF] to-[#339BFF] animate-pulse" />
      </div>
    </div>
  );
};
