import React, { useState, useEffect } from 'react';

interface ChannelAvatarProps {
  channelName: string;
  avatarUrl: string | null;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
};

/**
 * Circular real YouTube channel avatar matching ChannelAvatar in Android VideoCards.kt
 * with direct yt3 loading, server allowlisted proxy fallback, and frosted cobalt monogram fallback.
 */
export const ChannelAvatar: React.FC<ChannelAvatarProps> = ({
  channelName,
  avatarUrl,
  size = 'md',
  loading = false,
}) => {
  const [stage, setStage] = useState<0 | 1 | 2>(avatarUrl ? 0 : 2);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (avatarUrl) {
      setStage(0);
      setLoaded(false);
    } else {
      setStage(2);
      setLoaded(false);
    }
  }, [avatarUrl]);

  const activeSrc =
    stage === 0 && avatarUrl
      ? avatarUrl
      : stage === 1 && avatarUrl
        ? `/api/youtube/avatar-proxy?url=${encodeURIComponent(avatarUrl)}`
        : null;

  const initial = (channelName.trim().charAt(0) || 'N').toUpperCase();

  return (
    <div
      className={`relative shrink-0 rounded-full overflow-hidden border border-[#BCE2FF]/45 bg-gradient-to-br from-[#339BFF]/30 to-[#1665F8]/20 flex items-center justify-center select-none ${SIZE_CLASSES[size]}`}
    >
      {loading && !activeSrc && (
        <div className="absolute inset-0 bg-[#171C28]/60 animate-pulse" aria-hidden="true" />
      )}

      {activeSrc && stage < 2 ? (
        <>
          {!loaded && (
            <div className="absolute inset-0 bg-[#171C28]/80 animate-pulse" aria-hidden="true" />
          )}
          <img
            src={activeSrc}
            alt={`Ảnh đại diện kênh ${channelName}`}
            referrerPolicy="no-referrer"
            loading="eager"
            onLoad={() => setLoaded(true)}
            onError={() => {
              setLoaded(false);
              setStage((prev) => (prev === 0 ? 1 : 2));
            }}
            className={`w-full h-full object-cover transition-opacity duration-200 ${
              loaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </>
      ) : (
        <span className="font-display font-bold text-[#145CF0] dark:text-[#3B95FF]">{initial}</span>
      )}
    </div>
  );
};
