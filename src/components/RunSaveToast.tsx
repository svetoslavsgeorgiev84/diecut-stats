import { useEffect, useLayoutEffect, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { formatInteger } from '../i18n/formatters';
import { TRANSLATIONS } from '../i18n/translations';
import type { Locale } from '../types/production';

const DISPLAY_MS = 4000;
const EXIT_MS = 220;

interface SaveNotice {
  readonly id: number;
  readonly count: number;
  readonly closing: boolean;
}

interface ToastContext {
  readonly locale: Locale;
  readonly headerRef: RefObject<HTMLElement | null>;
}

interface RunSaveToastProps extends ToastContext {
  readonly notice: SaveNotice | null;
  readonly onClose: () => void;
}

export function RunSaveToast({ locale, headerRef, notice, onClose }: RunSaveToastProps) {
  const [headerBottom, setHeaderBottom] = useState(0);
  const hasNotice = notice !== null;

  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!hasNotice || !header) return;

    const updatePosition = () => setHeaderBottom(Math.max(0, header.getBoundingClientRect().bottom));
    const observer = new ResizeObserver(updatePosition);
    observer.observe(header);
    window.addEventListener('scroll', updatePosition, { passive: true });
    updatePosition();
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', updatePosition);
    };
  }, [hasNotice, headerRef]);

  const t = TRANSLATIONS[locale];
  const message = notice === null
    ? ''
    : notice.count === 1
      ? t.productionRunSaved
      : t.productionRunsSaved.replace('{count}', formatInteger(notice.count, locale));

  return (
    <>
      <div className="visually-hidden" role="status">
        {notice && !notice.closing && <span key={notice.id}>{message}</span>}
      </div>
      {notice && (
        <div
          className="run-save-toast"
          style={{ top: `calc(${headerBottom}px + 0.75rem)` }}
          data-closing={notice.closing || undefined}
          aria-hidden={notice.closing || undefined}
        >
          <span className="run-save-toast-icon" aria-hidden="true">✓</span>
          <span aria-hidden="true">{message}</span>
          <button type="button" aria-label={t.closeNotification} onClick={onClose} disabled={notice.closing}>
            ×
          </button>
        </div>
      )}
    </>
  );
}

interface RunSaveFeedbackProps extends ToastContext {
  readonly children: (showSaved: (count: number) => void) => ReactNode;
}

export function RunSaveFeedback({ locale, headerRef, children }: RunSaveFeedbackProps) {
  const [notice, setNotice] = useState<SaveNotice | null>(null);

  useEffect(() => {
    if (notice === null) return;
    const timerId = window.setTimeout(() => {
      setNotice((current) => {
        if (current !== notice) return current;
        return notice.closing ? null : { ...notice, closing: true };
      });
    }, notice.closing ? EXIT_MS : DISPLAY_MS);
    return () => window.clearTimeout(timerId);
  }, [notice]);

  function showSaved(count: number) {
    setNotice((current) => ({ id: (current?.id ?? 0) + 1, count, closing: false }));
  }

  function close() {
    setNotice((current) => current && { ...current, closing: true });
  }

  return (
    <>
      {children(showSaved)}
      <RunSaveToast locale={locale} headerRef={headerRef} notice={notice} onClose={close} />
    </>
  );
}
