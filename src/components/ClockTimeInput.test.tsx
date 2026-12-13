import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import { ClockTimeInput, parseClockDuration } from './ClockTimeInput';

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
});
