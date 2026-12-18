import { useState } from 'react';
import { Compass } from 'lucide-react';

interface ResilientImageProps {
  src: string;
  alt: string;
  fallbackTitle: string;
  fallbackSubtitle?: string;
  className?: string;
}

export function ResilientImage({
  src,
  alt,
  fallbackTitle,
  fallbackSubtitle,
  className = '',
}: ResilientImageProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#FBF9F4] via-[#EFE9DC] to-[#E0EAE2] p-8 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[#DCD4C6] bg-[#FBF9F4] text-[#35664C]">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="font-display text-base font-semibold text-[#1B2A36]">{fallbackTitle}</p>
        {fallbackSubtitle ? (
          <p className="mt-1 max-w-xs text-xs text-[#4F5B66]">{fallbackSubtitle}</p>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
