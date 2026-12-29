'use client';

import React, { useEffect, useState } from 'react';
import { buildFigureFallbackDataUri } from '@/lib/hcunits-normalize';

interface FigureThumbnailProps {
  src?: string | null;
  name: string;
  code?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isKO?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<FigureThumbnailProps['size']>, string> = {
  xs: 'w-8 h-8 rounded-lg p-0.5',
  sm: 'w-11 h-11 rounded-xl p-1',
  md: 'w-14 h-14 rounded-xl p-1',
  lg: 'w-16 h-16 sm:w-20 sm:h-20 rounded-2xl p-1.5',
};

export const FigureThumbnail = React.memo(function FigureThumbnail({
  src,
  name,
  code,
  size = 'sm',
  isKO = false,
  className = '',
}: FigureThumbnailProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const effectiveSrc =
    !src || failed ? buildFigureFallbackDataUri(name, code || '') : src;

  return (
    <div
      className={`relative shrink-0 overflow-hidden border border-surface-700/80 bg-[radial-gradient(circle_at_50%_45%,#1e293b_0%,#0f172a_70%,#090b10_100%)] flex items-center justify-center ${
        SIZE_CLASSES[size]
      } ${isKO ? 'grayscale opacity-60 border-rose-800/70' : ''} ${className}`}
    >
      <img
        src={effectiveSrc}
        alt={name}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-contain drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]"
      />
    </div>
  );
});
