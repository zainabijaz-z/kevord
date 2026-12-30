import {useEffect, useState} from 'react';

export interface BrandingState {
  logoUrl: string;
  faviconUrl: string;
}

export const DEFAULT_BRANDING: BrandingState = {
  logoUrl: '/assets/branding/kevord-logo.png',
  faviconUrl: '/assets/branding/kevord-favicon.png?v=2',
};

let currentBranding: BrandingState = {...DEFAULT_BRANDING};
let initialized = false;
const listeners = new Set<() => void>();

function isSafeClientBrandUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    (trimmed.startsWith('/') && !trimmed.startsWith('//'))
  ) {
    return true;
  }
  const lower = trimmed.toLowerCase();
  return (
    lower.startsWith('data:image/png;base64,') ||
    lower.startsWith('data:image/jpeg;base64,') ||
    lower.startsWith('data:image/jpg;base64,') ||
    lower.startsWith('data:image/webp;base64,') ||
    lower.startsWith('data:image/gif;base64,') ||
    lower.startsWith('data:image/x-icon;base64,') ||
    lower.startsWith('data:image/vnd.microsoft.icon;base64,')
  );
}

function applyFavicon(faviconUrl: string): void {
  if (typeof document === 'undefined' || !isSafeClientBrandUrl(faviconUrl)) {
    return;
  }
  const selectors = ['link[rel="icon"]', 'link[rel="apple-touch-icon"]'];
  for (const selector of selectors) {
    let el = document.querySelector<HTMLLinkElement>(selector);
    if (!el) {
      el = document.createElement('link');
      el.rel = selector.includes('apple') ? 'apple-touch-icon' : 'icon';
      document.head.appendChild(el);
    }
    if (el.getAttribute('href') !== faviconUrl) {
      el.setAttribute('href', faviconUrl);
    }
  }
}

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function initBranding(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  void fetch('/api/branding')
    .then(async (res) => {
      if (!res.ok) return;
      const data = (await res.json()) as {
        logoUrl?: unknown;
        faviconUrl?: unknown;
      };
      const nextLogo = isSafeClientBrandUrl(data.logoUrl)
        ? data.logoUrl
        : DEFAULT_BRANDING.logoUrl;
      const nextFavicon = isSafeClientBrandUrl(data.faviconUrl)
        ? data.faviconUrl
        : DEFAULT_BRANDING.faviconUrl;
      if (
        nextLogo !== currentBranding.logoUrl ||
        nextFavicon !== currentBranding.faviconUrl
      ) {
        currentBranding = {logoUrl: nextLogo, faviconUrl: nextFavicon};
        applyFavicon(nextFavicon);
        notify();
      }
    })
    .catch(() => {
      // Keep local fallback branding when offline or unavailable
    });
}

export function useBranding(): BrandingState {
  const [state, setState] = useState<BrandingState>(currentBranding);

  useEffect(() => {
    const handleChange = () => setState(currentBranding);
    listeners.add(handleChange);
    setState(currentBranding);
    return () => {
      listeners.delete(handleChange);
    };
  }, []);

  return state;
}
