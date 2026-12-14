import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';

interface ClockTimeInputProps {
  readonly label: string;
  readonly value: string;
  readonly hoursPlaceholder: string;
  readonly minutesPlaceholder: string;
  readonly hoursLabel: string;
  readonly minutesLabel: string;
  readonly onChange: (value: string) => void;
}

function splitClockValue(value: string): { readonly hours: string; readonly minutes: string } {
  const separatorIndex = value.indexOf(':');
  if (separatorIndex < 0) return { hours: value, minutes: '' };
  return {
    hours: value.slice(0, separatorIndex),
    minutes: value.slice(separatorIndex + 1),
  };
}

function joinClockValue(hours: string, minutes: string): string {
  if (hours === '' && minutes === '') return '';
  if (minutes === '') return hours;
  return `${hours}:${minutes}`;
}

export function normalizeClockHours(value: string): string {
  return value.replace(/\D/g, '').slice(0, 2);
}

export function normalizeClockHoursInput(value: string): {
  readonly digits: string;
  readonly shouldFocusMinutes: boolean;
} {
  const digits = normalizeClockHours(value);
  return { digits, shouldFocusMinutes: digits.length === 2 };
}

export function normalizeClockMinutes(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 2);
  return digits !== '' && Number(digits) > 59 ? '59' : digits;
}

export function formatClockSegmentOnBlur(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 2);
  return digits === '' ? '' : digits.padStart(2, '0');
}

export function parseClockDuration(value: string): number | null | undefined {
  if (value === '') return null;
  const { hours, minutes } = splitClockValue(value);
  if ((hours !== '' && !/^\d{1,2}$/.test(hours)) ||
      (minutes !== '' && !/^\d{1,2}$/.test(minutes))) return undefined;

  const hourCount = hours === '' ? 0 : Number(hours);
  const minuteCount = minutes === '' ? 0 : Number(minutes);
  if (minuteCount > 59) return undefined;
  if (hours === '' && minutes === '') return null;
  return hourCount + minuteCount / 60;
}

export function ClockTimeInput({
  label,
  value,
  hoursPlaceholder,
  minutesPlaceholder,
  hoursLabel,
  minutesLabel,
  onChange,
}: ClockTimeInputProps) {
  const hoursInput = useRef<HTMLInputElement>(null);
  const minutesInput = useRef<HTMLInputElement>(null);
  const focusMinutesAfterHoursChange = useRef(false);
  const { hours, minutes } = splitClockValue(value);
  const minutesAreValid = minutes === '' || (/^\d{1,2}$/.test(minutes) && Number(minutes) <= 59);

  useEffect(() => {
    if (!focusMinutesAfterHoursChange.current) return;
    focusMinutesAfterHoursChange.current = false;
    minutesInput.current?.focus();
  }, [hours]);

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>, field: 'hours' | 'minutes') => {
    if ((event.key === ':' || event.key === 'ArrowRight') && field === 'hours') {
      event.preventDefault();
      minutesInput.current?.focus();
    } else if (event.key === 'ArrowLeft' && field === 'minutes') {
      event.preventDefault();
      hoursInput.current?.focus();
    } else if (event.key === 'Backspace' && field === 'minutes' && minutes === '') {
      event.preventDefault();
      hoursInput.current?.focus();
    }
  };

  const handleHoursBlur = () => {
    const paddedHours = formatClockSegmentOnBlur(hours);
    onChange(joinClockValue(paddedHours, minutes));
  };

  const handleMinutesBlur = () => {
    const paddedMinutes = formatClockSegmentOnBlur(normalizeClockMinutes(minutes));
    onChange(joinClockValue(hours, paddedMinutes));
  };

  const handleHoursChange = (nextValue: string) => {
    const { digits, shouldFocusMinutes } = normalizeClockHoursInput(nextValue);
    focusMinutesAfterHoursChange.current = shouldFocusMinutes && digits !== hours;
    onChange(joinClockValue(digits, minutes));
  };

  const handleMinutesChange = (nextValue: string) => {
    const digits = normalizeClockMinutes(nextValue);
    onChange(joinClockValue(hours, digits));
  };

  return (
    <div className="clock-time-input" role="group" aria-label={label}>
      <input
        ref={hoursInput}
        className="filter-input clock-time-segment"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={2}
        pattern="[0-9]{0,2}"
        aria-label={`${label}, ${hoursLabel}`}
        placeholder={hoursPlaceholder}
        value={hours}
        onChange={(event) => handleHoursChange(event.target.value)}
        onKeyDown={(event) => handleKeyDown(event, 'hours')}
        onBlur={handleHoursBlur}
      />
      <span className="clock-time-separator" aria-hidden="true">:</span>
      <input
        ref={minutesInput}
        className="filter-input clock-time-segment"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={2}
        pattern="[0-9]{0,2}"
        aria-label={`${label}, ${minutesLabel}`}
        aria-invalid={!minutesAreValid}
        placeholder={minutesPlaceholder}
        value={minutes}
        onChange={(event) => handleMinutesChange(event.target.value)}
        onKeyDown={(event) => handleKeyDown(event, 'minutes')}
        onBlur={handleMinutesBlur}
      />
    </div>
  );
}
