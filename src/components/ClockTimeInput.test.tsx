import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import {
  ClockTimeInput,
  formatClockSegmentOnBlur,
  normalizeClockHoursInput,
  normalizeClockMinutes,
  parseClockDuration,
} from './ClockTimeInput';

describe('ClockTimeInput', () => {
  it('renders separate hour and minute fields with a centered separator', () => {
    const markup = renderToStaticMarkup(
      <ClockTimeInput
        label={TRANSLATIONS.bg.columns.runDuration}
        value="01:05"
        hoursPlaceholder={TRANSLATIONS.bg.clockHoursPlaceholder}
        minutesPlaceholder={TRANSLATIONS.bg.clockMinutesPlaceholder}
        hoursLabel={TRANSLATIONS.bg.clockHoursLabel}
        minutesLabel={TRANSLATIONS.bg.clockMinutesLabel}
        onChange={() => undefined}
      />
    );

    expect(markup).toContain('role="group" aria-label="Тиражно време"');
    expect(markup).toContain('aria-label="Тиражно време, Часове"');
    expect(markup).toContain('aria-label="Тиражно време, Минути"');
    expect(markup).toContain('value="01"');
    expect(markup).toContain('value="05"');
    expect(markup).toContain('clock-time-separator');
  });

  it('converts valid clock text to hours and rejects invalid minutes', () => {
    expect(parseClockDuration('1:5')).toBeCloseTo(1 + 5 / 60);
    expect(parseClockDuration('01:05')).toBeCloseTo(1 + 5 / 60);
    expect(parseClockDuration('2')).toBe(2);
    expect(parseClockDuration('')).toBeNull();
    expect(parseClockDuration(':')).toBeNull();
    expect(parseClockDuration('1:60')).toBeUndefined();
  });

  it('keeps sequentially typed hour digits and pads a single digit only on blur', () => {
    const firstDigit = normalizeClockHoursInput('1');

    expect(firstDigit).toEqual({ digits: '1', shouldFocusMinutes: false });
    expect(normalizeClockHoursInput(`${firstDigit.digits}0`)).toEqual({
      digits: '10',
      shouldFocusMinutes: true,
    });
    expect(normalizeClockHoursInput(`${firstDigit.digits}1`).digits).toBe('11');
    expect(formatClockSegmentOnBlur(firstDigit.digits)).toBe('01');
    expect(formatClockSegmentOnBlur('11')).toBe('11');
    expect(formatClockSegmentOnBlur('')).toBe('');
  });

  it('clamps typed minutes over 59 and formats valid minutes on blur', () => {
    expect(normalizeClockMinutes('77')).toBe('59');
    expect(normalizeClockMinutes('7')).toBe('7');
    expect(formatClockSegmentOnBlur('7')).toBe('07');
    expect(formatClockSegmentOnBlur(normalizeClockMinutes('77'))).toBe('59');
  });
});
