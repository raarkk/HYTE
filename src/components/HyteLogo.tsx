import React from 'react';

interface RaarkkLogoProps {
  className?: string;
}

export const RaarkkLogo: React.FC<RaarkkLogoProps> = ({ className = 'w-7 h-7' }) => {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="8" width="4.5" height="16" rx="2.25" fill="currentColor" />
      <rect x="9.5" y="13.5" width="4.5" height="9" rx="2.25" fill="currentColor" opacity="0.88" />
      <rect x="16" y="6" width="4.5" height="20" rx="2.25" fill="currentColor" />
      <rect x="22.5" y="12" width="4.5" height="12" rx="2.25" fill="currentColor" opacity="0.85" />
    </svg>
  );
};

export const HyteLogo = RaarkkLogo;
