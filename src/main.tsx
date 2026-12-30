import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {initBranding} from './lib/branding';

initBranding();

if (import.meta.env.PROD) {
  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    const isCtrlOrMeta = e.ctrlKey || e.metaKey;
    const isDevToolsShortcut =
      e.key === 'F12' ||
      (e.ctrlKey && e.shiftKey && (key === 'i' || key === 'j' || key === 'c')) ||
      (e.metaKey && e.altKey && (key === 'i' || key === 'j' || key === 'c' || key === 'u')) ||
      (isCtrlOrMeta && !e.shiftKey && !e.altKey && key === 'u');
    if (isDevToolsShortcut) {
      e.preventDefault();
      e.stopPropagation();
    }
  });

  window.addEventListener('contextmenu', (e) => {
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'input, textarea, select, [contenteditable="true"], [data-allow-context-menu]'
      )
    ) {
      return;
    }
    e.preventDefault();
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      void navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
}

createRoot(document.getElementById('root')!).render(<App />);

// Load optional color emoji stylesheet after the app is interactive so it never slows first paint
window.addEventListener(
  'load',
  () => {
    const schedule =
      typeof window.requestIdleCallback === 'function'
        ? window.requestIdleCallback
        : (cb: () => void) => window.setTimeout(cb, 1200);
    schedule(() => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href =
        'https://tetunori.github.io/fluent-emoji-webfont/dist/FluentEmojiColor.css';
      document.head.appendChild(link);
    });
  },
  {once: true}
);
