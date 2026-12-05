import React, { useEffect, useState } from 'react';
import { Disc3 } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface ArtworkImageProps {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
}

export const ArtworkImage: React.FC<ArtworkImageProps> = ({
  src,
  alt,
  className = '',
  priority = false,
}) => {
  const { noEscapeActive, noEscapeStaticBurst, noEscapeGlitchTick } = useApp();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-primary-container via-surface-container-high to-tertiary-container flex items-center justify-center relative overflow-hidden ${className}`}
        role="img"
        aria-label={alt}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(125,211,252,0.28),transparent_60%)]" />
        <Disc3 className="w-1/3 h-1/3 text-primary/70 relative z-10" />
      </div>
    );
  }

  if (noEscapeActive) {
    const sliceOffset = noEscapeStaticBurst
      ? noEscapeGlitchTick % 2 === 0
        ? '-translate-x-2'
        : 'translate-x-2'
      : 'translate-x-0.5';

    return (
      <div className="relative w-full h-full overflow-hidden bg-black">
        <img
          src={src}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`${className} grayscale contrast-150 brightness-90`}
        />
        {/* Sliced B&W horizontal tear artifact across every album cover */}
        <img
          src={src}
          alt=""
          aria-hidden="true"
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          className={`${className} absolute inset-0 pointer-events-none grayscale contrast-200 opacity-75 ${sliceOffset}`}
          style={{
            clipPath: noEscapeStaticBurst
              ? 'inset(18% 0 46% 0)'
              : 'inset(62% 0 20% 0)',
          }}
        />
        {/* Subtle CRT scanline film */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none opacity-40"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(255,255,255,0.08) 0 1px, rgba(0,0,0,0.45) 1px 3px)',
          }}
        />
        {/* Crimson corner blood mark isolated from grayscale */}
        <svg
          viewBox="0 0 64 64"
          aria-hidden="true"
          className="no-escape-blood absolute top-0 right-0 w-7 h-7 sm:w-9 sm:h-9 pointer-events-none opacity-80"
          fill="none"
        >
          <path
            d="M42 0 L64 0 L64 26 C56 24, 52 17, 46 18 C40 19, 39 10, 42 0 Z"
            fill="#991b1b"
          />
          <circle cx="34" cy="11" r="2.2" fill="#dc2626" />
          <circle cx="53" cy="34" r="1.8" fill="#b91c1c" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
