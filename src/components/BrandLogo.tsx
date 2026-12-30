import React from 'react';
import {useBranding} from '../lib/branding';

interface BrandLogoProps {
  variant?: 'sidebar' | 'passport';
  showText?: boolean;
}

export const BrandMark: React.FC<{
  variant?: 'sidebar' | 'passport';
  size?: number;
}> = ({variant = 'sidebar', size = 38}) => {
  const {logoUrl} = useBranding();

  if (variant === 'passport') {
    return (
      <span
        aria-hidden="true"
        className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[9px] bg-white px-1.5 py-1 shadow-xs"
        style={{height: `${size}px`}}
      >
        <img
          src={logoUrl}
          alt=""
          className="h-full w-auto object-contain"
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center"
      style={{height: `${size}px`}}
    >
      <img
        src={logoUrl}
        alt=""
        className="h-full w-auto object-contain"
      />
    </span>
  );
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'sidebar',
  showText = true,
}) => {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <BrandMark variant={variant} size={variant === 'passport' ? 32 : 36} />
      {showText && (
        <span
          className={`font-display text-[23px] font-semibold tracking-tight whitespace-nowrap ${
            variant === 'passport' ? 'text-white' : 'text-[#4C1D95]'
          }`}
        >
          Kevord
        </span>
      )}
    </div>
  );
};
