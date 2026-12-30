import React from 'react';

export type ReactionId =
  | 'like'
  | 'celebrate'
  | 'support'
  | 'love'
  | 'insightful'
  | 'funny';

export interface ReactionMeta {
  id: ReactionId;
  label: string;
  color: string;
  bgTint: string;
  borderTint: string;
}

export const REACTION_ITEMS: ReactionMeta[] = [
  {
    id: 'like',
    label: 'Like',
    color: '#2563EB',
    bgTint: '#EFF6FF',
    borderTint: '#BFDBFE',
  },
  {
    id: 'celebrate',
    label: 'Celebrate',
    color: '#3F7A28',
    bgTint: '#F0FDF4',
    borderTint: '#BBF7D0',
  },
  {
    id: 'support',
    label: 'Support',
    color: '#6B4E9B',
    bgTint: '#F5F3FF',
    borderTint: '#DDD6FE',
  },
  {
    id: 'love',
    label: 'Love',
    color: '#C24D2C',
    bgTint: '#FFF1EE',
    borderTint: '#FECACA',
  },
  {
    id: 'insightful',
    label: 'Insightful',
    color: '#B4690E',
    bgTint: '#FFFBEB',
    borderTint: '#FDE68A',
  },
  {
    id: 'funny',
    label: 'Funny',
    color: '#128199',
    bgTint: '#ECFEFF',
    borderTint: '#A5F3FC',
  },
];

export const REACTION_BY_ID: Record<ReactionId, ReactionMeta> =
  REACTION_ITEMS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<ReactionId, ReactionMeta>
  );

const LEGACY_EMOJI_TO_ID: Record<string, ReactionId> = {
  '👍': 'like',
  '👏': 'celebrate',
  '🙏': 'support',
  '❤️': 'love',
  '🔥': 'insightful',
  '💡': 'insightful',
  '😂': 'funny',
  '😮': 'insightful',
};

export function normalizeReactionId(raw: string): ReactionId | null {
  if (raw in REACTION_BY_ID) return raw as ReactionId;
  if (raw in LEGACY_EMOJI_TO_ID) return LEGACY_EMOJI_TO_ID[raw];
  return null;
}

export const ReactionIcon: React.FC<{
  id: ReactionId;
  size?: number;
  className?: string;
}> = ({id, size = 32, className = ''}) => {
  switch (id) {
    case 'like':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <circle cx="18" cy="18" r="17.5" fill="#378FE9" />
          <path
            d="M12.5 16.5H10.2C9.54 16.5 9 17.04 9 17.7V25.3C9 25.96 9.54 26.5 10.2 26.5H12.5V16.5Z"
            fill="#DCEEFF"
            stroke="#174D8C"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M12.5 16.8L16.3 10.1C16.72 9.36 17.58 9.02 18.38 9.28C19.35 9.6 19.86 10.64 19.56 11.62L18.4 15.5H24.3C25.7 15.5 26.74 16.78 26.46 18.14L25.05 24.8C24.84 25.8 23.96 26.5 22.94 26.5H12.5V16.8Z"
            fill="#DCEEFF"
            stroke="#174D8C"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'celebrate':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <circle cx="18" cy="18" r="17.5" fill="#6DAE4F" />
          <path
            d="M16 9.2L15.1 6.8M19.8 9.4L20.9 7M12.8 11.2L10.8 9.7"
            stroke="#1E4D0E"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M12.2 19.2L10.2 17.2C9.5 16.5 9.5 15.4 10.2 14.7C10.9 14 12 14 12.7 14.7L14.5 16.5"
            fill="#DFF5D3"
            stroke="#1E4D0E"
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M11.6 15.8L16.5 11.5C17.2 10.9 18.3 11 18.9 11.7C19.5 12.4 19.4 13.5 18.7 14.1L16.8 15.8L20.4 12.6C21.1 12 22.2 12.1 22.8 12.8C23.4 13.5 23.3 14.6 22.6 15.2L19.1 18.3L22.3 15.7C23 15.1 24.1 15.2 24.7 15.9C25.3 16.6 25.2 17.7 24.5 18.3L20.8 21.5L23.8 19.5C24.5 19 25.4 19.2 25.9 19.9C26.4 20.6 26.2 21.5 25.5 22L20.5 25.8C18.3 27.4 15.2 27.1 13.4 25.1L10.8 22.2C9.6 20.9 9.7 18.8 11 17.5"
            fill="#DFF5D3"
            stroke="#1E4D0E"
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'support':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <circle cx="18" cy="18" r="17.5" fill="#C3B1DC" />
          <path
            d="M17.5 18.4C17.5 18.4 12.2 14.9 12.2 11.7C12.2 10.1 13.4 8.9 14.9 8.9C15.9 8.9 16.9 9.4 17.5 10.3C18.1 9.4 19.1 8.9 20.1 8.9C21.6 8.9 22.8 10.1 22.8 11.7C22.8 14.9 17.5 18.4 17.5 18.4Z"
            fill="#E07353"
            stroke="#6C2D18"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M7.5 23.2H11.8C12.8 23.2 13.7 22.6 14.6 22.1L17.9 20.3C18.8 19.8 19.9 20.1 20.4 20.9C20.8 21.6 20.6 22.6 19.8 23.1L16.8 24.9H21.2C22.4 24.9 23.4 24.4 24.4 23.8L26.5 22.4C27.2 21.9 28.2 22.1 28.7 22.8C29.1 23.5 28.9 24.5 28.2 25L23.9 27.9C22.7 28.7 21.2 29.1 19.7 29.1H7.5V23.2Z"
            fill="#F1E9FA"
            stroke="#42305A"
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'love':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <circle cx="18" cy="18" r="17.5" fill="#DF704D" />
          <path
            d="M18 26.8C18 26.8 9.2 21.1 9.2 14.7C9.2 11.7 11.5 9.4 14.3 9.4C16.1 9.4 17.3 10.4 18 11.6C18.7 10.4 19.9 9.4 21.7 9.4C24.5 9.4 26.8 11.7 26.8 14.7C26.8 21.1 18 26.8 18 26.8Z"
            fill="#FFF4EE"
            stroke="#732B16"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'insightful':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <circle cx="18" cy="18" r="17.5" fill="#F5C563" />
          <path
            d="M18 6.4V8.4M10.4 9.7L11.8 11.1M25.6 9.7L24.2 11.1M8.2 17.2H10.2M25.8 17.2H27.8"
            stroke="#6C4308"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M18 10.8C14.2 10.8 11.2 13.8 11.2 17.5C11.2 20 12.6 22.1 14.6 23.2V25C14.6 25.6 15.1 26.1 15.7 26.1H20.3C20.9 26.1 21.4 25.6 21.4 25V23.2C23.4 22.1 24.8 20 24.8 17.5C24.8 13.8 21.8 10.8 18 10.8Z"
            fill="#FFF9E6"
            stroke="#6C4308"
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
          <path
            d="M15.4 28.4H20.6"
            stroke="#6C4308"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'funny':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <circle cx="18" cy="18" r="17.5" fill="#42BDD6" />
          <circle
            cx="18"
            cy="18"
            r="9.8"
            fill="#E3F8FC"
            stroke="#135363"
            strokeWidth="1.55"
          />
          <path
            d="M12.6 16.2C13.1 15.1 14.6 15.1 15.2 16.2M20.8 16.2C21.3 15.1 22.8 15.1 23.4 16.2"
            stroke="#135363"
            strokeWidth="1.55"
            strokeLinecap="round"
          />
          <path
            d="M12.7 19.6H23.3C22.8 22.7 20.6 24.6 18 24.6C15.4 24.6 13.2 22.7 12.7 19.6Z"
            fill="#135363"
            stroke="#135363"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M14.3 20.7H21.7C21.2 21.8 19.8 22.4 18 22.4C16.2 22.4 14.8 21.8 14.3 20.7Z"
            fill="#FFFFFF"
          />
        </svg>
      );
  }
};

export const ReactionPickerBar: React.FC<{
  selectedId?: ReactionId | null;
  selectedIds?: Set<string>;
  onSelect: (id: ReactionId) => void;
  size?: number;
  className?: string;
}> = ({selectedId = null, selectedIds, onSelect, size = 34, className = ''}) => {
  return (
    <div
      role="menu"
      aria-label="Choose a reaction"
      onClick={(e) => e.stopPropagation()}
      className={`flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-2 py-1.5 shadow-[0_8px_28px_rgba(15,23,42,0.16)] ${className}`}
    >
      {REACTION_ITEMS.map((item) => {
        const isActive =
          selectedId === item.id || Boolean(selectedIds?.has(item.id));
        return (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            aria-label={item.label}
            title={item.label}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(item.id);
            }}
            className={`group/rx relative flex items-center justify-center rounded-full p-0.5 transition-transform duration-150 ease-out hover:-translate-y-1.5 hover:scale-125 focus-visible:scale-110 focus-visible:outline-none cursor-pointer ${
              isActive ? 'ring-2 ring-offset-1 ring-[#0F172A]' : ''
            }`}
          >
            <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 rounded-full bg-[#0F172A] px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white opacity-0 shadow-sm transition-opacity duration-100 group-hover/rx:opacity-100">
              {item.label}
            </span>
            <ReactionIcon id={item.id} size={size} />
          </button>
        );
      })}
    </div>
  );
};
