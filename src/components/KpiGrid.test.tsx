import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import { calculateMetrics } from '../utils/metrics';
import { KpiGrid } from './KpiGrid';

describe('technical indicator KPIs', () => {
  it('shows new-die, pertinax and machine/process cards in both locales', () => {
    for (const locale of ['bg', 'en'] as const) {
      const markup = renderToStaticMarkup(
        <KpiGrid metrics={calculateMetrics([])} locale={locale} t={TRANSLATIONS[locale]} />
      );
      expect(markup).toContain(TRANSLATIONS[locale].kpiNewDieTitle);
      expect(markup).toContain(TRANSLATIONS[locale].kpiPertinaxTitle);
      expect(markup).toContain(TRANSLATIONS[locale].kpiMachineProcessTitle);
      expect(markup).toContain(TRANSLATIONS[locale].kpiMachineProcessSub
        .replace('{machines}', '0')
        .replace('{processes}', '0'));
      expect(markup).toContain(
        locale === 'bg'
          ? 'Да: 0 · Не: 0 · Неизвестни: 0'
          : 'Yes: 0 · No: 0 · Unknown: 0'
      );
    }
  });
});
