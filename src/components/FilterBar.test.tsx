import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import type { FilterState, Locale } from '../types/production';
import { FilterBar } from './FilterBar';

const filters: FilterState = {
  startDate: '',
  endDate: '',
  machine: '',
  material: '',
  processId: '',
  newDieOnly: false,
  pertinaxOnly: false,
  searchQuery: '',
};

function renderFilters(locale: Locale) {
  const t = TRANSLATIONS[locale];
  return renderToStaticMarkup(
    <FilterBar
      filters={filters}
      availableMachines={['SH-1060SE']}
      availableMaterials={['Мукава каширана', 'Велпапе', 'Картон крафт', 'Хартия', 'Картон']}
      availableProcesses={[{ id: 'process-1', name: locale === 'bg' ? 'Щанцоване' : 'Die cutting' }]}
      minDateIso={null}
      maxDateIso={null}
      totalRows={3}
      filteredRows={3}
      locale={locale}
      t={t}
      onChange={() => undefined}
      onReset={() => undefined}
    />
  );
}

describe('technical analytics filters', () => {
  it('shows process, new-die and pertinax filters in Bulgarian', () => {
    const markup = renderFilters('bg');
    expect(markup).toContain(TRANSLATIONS.bg.filterProcess);
    expect(markup).toContain(TRANSLATIONS.bg.filterNewDie);
    expect(markup).toContain(TRANSLATIONS.bg.filterPertinax);
    expect(markup.match(/type="checkbox"/g)).toHaveLength(2);
    expect(markup.indexOf(`${TRANSLATIONS.bg.filterMaterial}</span>`)).toBeLessThan(
      markup.indexOf(`${TRANSLATIONS.bg.filterNewDie}</span>`)
    );
    expect(markup.indexOf(`${TRANSLATIONS.bg.filterNewDie}</span>`)).toBeLessThan(
      markup.indexOf(`${TRANSLATIONS.bg.filterPertinax}</span>`)
    );
    expect(markup.indexOf('>Хартия</option>')).toBeLessThan(markup.indexOf('>Картон</option>'));
    expect(markup.indexOf('>Картон</option>')).toBeLessThan(markup.indexOf('>Картон крафт</option>'));
    expect(markup.indexOf('>Картон крафт</option>')).toBeLessThan(
      markup.indexOf('>Мукава каширана</option>')
    );
    expect(markup).toContain('Щанцоване');
  });

  it('shows process, new-die and pertinax filters in English', () => {
    const markup = renderFilters('en');
    expect(markup).toContain(TRANSLATIONS.en.filterProcess);
    expect(markup).toContain(TRANSLATIONS.en.filterNewDie);
    expect(markup).toContain(TRANSLATIONS.en.filterPertinax);
    expect(markup.match(/type="checkbox"/g)).toHaveLength(2);
    expect(markup.indexOf(`${TRANSLATIONS.en.filterMaterial}</span>`)).toBeLessThan(
      markup.indexOf(`${TRANSLATIONS.en.filterNewDie}</span>`)
    );
    expect(markup.indexOf(`${TRANSLATIONS.en.filterNewDie}</span>`)).toBeLessThan(
      markup.indexOf(`${TRANSLATIONS.en.filterPertinax}</span>`)
    );
    expect(markup).toContain('Die cutting');
  });
});
