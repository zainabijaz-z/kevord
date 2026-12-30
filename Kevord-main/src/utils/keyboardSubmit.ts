import type React from 'react';

function isDesktopViewport(): boolean {
  if (typeof window === 'undefined') return true;
  return window.innerWidth > 700 && !window.matchMedia('(pointer: coarse)').matches;
}

/**
 * In desktop mode:
 * - Plain Enter submits the parent form immediately.
 * - Ctrl+Enter (or Cmd+Enter) inserts a newline at the current caret position.
 * On mobile/touch devices, default textarea Enter behavior is preserved.
 */
export function handleDesktopEnterToSend(
  e: React.KeyboardEvent<HTMLTextAreaElement>,
  onChangeValue: (nextValue: string) => void
): void {
  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
  if (!isDesktopViewport()) return;

  if (e.ctrlKey || e.metaKey) {
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const nextValue = `${el.value.slice(0, start)}\n${el.value.slice(end)}`;
    onChangeValue(nextValue);
    window.requestAnimationFrame(() => {
      el.selectionStart = start + 1;
      el.selectionEnd = start + 1;
    });
    return;
  }

  if (!e.shiftKey) {
    e.preventDefault();
    e.currentTarget.form?.requestSubmit();
  }
}
