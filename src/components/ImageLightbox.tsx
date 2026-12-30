import React, {useEffect} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {getSafeImageUrl} from '../utils/safeImageUrl';

interface ImageLightboxProps {
  src: string | null | undefined;
  alt: string;
  caption?: string;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  src,
  alt,
  caption,
  onClose,
}) => {
  const safeSrc = getSafeImageUrl(src);

  useEffect(() => {
    if (!safeSrc) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [safeSrc, onClose]);

  if (!safeSrc || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={caption || alt || 'Image preview'}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#020617]/95 p-4"
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        aria-label="Close image preview"
        className="fixed top-4 right-4 z-[125] flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-[#0F172A]/85 text-white shadow-lg transition-colors hover:bg-white hover:text-[#0F172A] cursor-pointer"
      >
        <X size={20} />
      </button>

      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] max-w-[94vw] flex-col items-center gap-3"
      >
        <img
          src={safeSrc}
          alt={alt}
          className="max-h-[84vh] max-w-[94vw] rounded-[10px] object-contain shadow-2xl"
        />
        {caption && (
          <p className="max-w-[90vw] truncate rounded-full bg-white/10 px-4 py-1.5 text-[12.5px] font-medium text-white/95 backdrop-blur-sm">
            {caption}
          </p>
        )}
      </div>
    </div>,
    document.body
  );
};
