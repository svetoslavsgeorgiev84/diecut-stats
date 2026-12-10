import { useEffect, useRef, useState } from 'react';
import { TRANSLATIONS } from '../i18n/translations';
import type { Locale } from '../types/production';

interface LocalizedDateInputProps {
  readonly id: string;
  readonly value: string;
  readonly min?: string;
  readonly max?: string;
  readonly fallbackValue: string;
  readonly locale: Locale;
  readonly calendarButtonLabel: string;
  readonly onChange: (isoDate: string) => void;
}

function parseIsoDate(value: string): { readonly year: number; readonly month: number; readonly day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);

  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }

  return { year, month: month - 1, day };
}

function toIsoDate(year: number, month: number, day: number): string {
  const date = new Date(year, month, day);
  const monthText = String(date.getMonth() + 1).padStart(2, '0');
  const dayText = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${monthText}-${dayText}`;
}

function getTodayIsoDate(): string {
  const today = new Date();
  return toIsoDate(today.getFullYear(), today.getMonth(), today.getDate());
}

function formatIsoDate(value: string, locale: Locale): string {
  const parts = parseIsoDate(value);
  if (!parts) {
    return '';
  }

  const year = String(parts.year).padStart(4, '0');
  const month = String(parts.month + 1).padStart(2, '0');
  const day = String(parts.day).padStart(2, '0');
  return locale === 'bg' ? `${day}.${month}.${year}` : `${day}/${month}/${year}`;
}

export function LocalizedDateInput({
  id,
  value,
  min,
  max,
  fallbackValue,
  locale,
  calendarButtonLabel,
  onChange,
}: LocalizedDateInputProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [viewYear, setViewYear] = useState(new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(new Date().getMonth());
  const localeTag = locale === 'bg' ? 'bg-BG' : 'en-GB';
  const previousMonthLabel = TRANSLATIONS[locale].calendarPrevMonthLabel;
  const nextMonthLabel = TRANSLATIONS[locale].calendarNextMonthLabel;
  const todayIsoDate = getTodayIsoDate();

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const activeDate = value || fallbackValue;
  const activeDateParts = parseIsoDate(activeDate) ?? parseIsoDate(todayIsoDate);
  const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const leadingDays = (firstDayOfMonth.getDay() + 6) % 7;
  const days = Array.from({ length: daysInMonth }, (_, index) => index + 1);
  const weekdayLabels = locale === 'bg'
    ? ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд']
    : ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  const monthTitle = new Intl.DateTimeFormat(localeTag, {
    month: 'long',
    year: 'numeric',
  }).format(firstDayOfMonth);
  const capitalizedMonthTitle = monthTitle.charAt(0).toLocaleUpperCase(localeTag) + monthTitle.slice(1);
  const previousMonthLastDate = toIsoDate(viewYear, viewMonth, 0);
  const nextMonthFirstDate = toIsoDate(viewYear, viewMonth + 1, 1);
  const isPreviousMonthDisabled = min !== undefined && previousMonthLastDate < min;
  const isNextMonthDisabled = max !== undefined && nextMonthFirstDate > max;

  const openCalendar = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    if (activeDateParts) {
      setViewYear(activeDateParts.year);
      setViewMonth(activeDateParts.month);
    }
    setIsOpen(true);
  };

  const changeMonth = (amount: number) => {
    const nextMonth = new Date(viewYear, viewMonth + amount, 1);
    setViewYear(nextMonth.getFullYear());
    setViewMonth(nextMonth.getMonth());
  };

  return (
    <div className="date-input-wrapper" ref={containerRef}>
      <button
        type="button"
        id={id}
        ref={triggerRef}
        className="date-picker-trigger"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={calendarButtonLabel}
        onClick={openCalendar}
      >
        <span className="date-display-text">{formatIsoDate(value, locale)}</span>
        <span className="date-calendar-trigger" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <rect x="3.5" y="5" width="17" height="16" rx="2" />
            <path d="M7.5 3.5v3M16.5 3.5v3M3.5 9.5h17" />
          </svg>
        </span>
      </button>
      {isOpen && (
        <div className="date-popover" role="dialog" aria-label={calendarButtonLabel}>
          <div className="date-calendar-header">
            <button
              type="button"
              className="date-calendar-nav"
              aria-label={previousMonthLabel}
              disabled={isPreviousMonthDisabled}
              onClick={() => changeMonth(-1)}
            >
              ‹
            </button>
            <div className="date-calendar-month" aria-live="polite">{capitalizedMonthTitle}</div>
            <button
              type="button"
              className="date-calendar-nav"
              aria-label={nextMonthLabel}
              disabled={isNextMonthDisabled}
              onClick={() => changeMonth(1)}
            >
              ›
            </button>
          </div>
          <div className="date-calendar-grid">
            {weekdayLabels.map((weekday) => (
              <span className="date-calendar-weekday" key={weekday}>{weekday}</span>
            ))}
            {Array.from({ length: leadingDays }, (_, index) => (
              <span className="date-calendar-empty" aria-hidden="true" key={`empty-${index}`} />
            ))}
            {days.map((day) => {
              const dayIso = toIsoDate(viewYear, viewMonth, day);
              const isDisabled = (min !== undefined && dayIso < min) || (max !== undefined && dayIso > max);
              const isSelected = dayIso === value;
              const isToday = dayIso === todayIsoDate;
              const dayClassName = [
                'date-calendar-day',
                isSelected ? 'is-selected' : '',
                isToday ? 'is-today' : '',
              ].filter(Boolean).join(' ');

              return (
                <button
                  type="button"
                  className={dayClassName}
                  key={dayIso}
                  disabled={isDisabled}
                  aria-pressed={isSelected}
                  aria-current={isToday ? 'date' : undefined}
                  onClick={() => {
                    onChange(dayIso);
                    setIsOpen(false);
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
