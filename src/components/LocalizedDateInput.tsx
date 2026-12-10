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

function formatIsoDate(value: string, locale: Locale): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return '';
  }

  const [, year, month, day] = match;
  if (!year || !month || !day) {
    return '';
  }

  return locale === 'bg'
    ? `${day}.${month}.${year}`
    : `${day}/${month}/${year}`;
}

function clampIsoDate(value: string, min?: string, max?: string): string {
  if (min !== undefined && value < min) {
    return min;
  }
  if (max !== undefined && value > max) {
    return max;
  }
  return value;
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
  return (
    <div className="date-input-wrapper">
      <span className="date-display-text">{formatIsoDate(value, locale)}</span>
      <span className="date-calendar-trigger" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <rect x="3.5" y="5" width="17" height="16" rx="2" />
          <path d="M7.5 3.5v3M16.5 3.5v3M3.5 9.5h17" />
        </svg>
      </span>
      <input
        type="date"
        id={id}
        value={value}
        min={min}
        max={max}
        aria-label={calendarButtonLabel}
        className="date-native-overlay"
        onClick={(event) => {
          try {
            event.currentTarget.showPicker?.();
          } catch {
            // Ignore unsupported or unavailable native picker calls.
          }
        }}
        onChange={(event) => {
          const selectedValue = event.currentTarget.value;
          onChange(
            selectedValue === ''
              ? fallbackValue
              : clampIsoDate(selectedValue, min, max)
          );
        }}
      />
    </div>
  );
}
