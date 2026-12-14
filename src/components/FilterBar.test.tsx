import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import type { FilterState, Locale, NormalizedProductionRecord } from '../types/production';
import { FilterBar } from './FilterBar';

const filters: FilterState = {
  startDate: '',
  endDate: '',
  machine: '',
  material: '',
  processId: '',
  operator: '',
  shift: '',
  newDieOnly: false,
  pertinaxOnly: false,
  searchQuery: '',
};

function makeRecord(id: string, operator: string | null): NormalizedProductionRecord {
  return {
    id,
    rowNumber: null,
    runNumberRaw: null,
    date: null,
    dateIso: null,
    monthKey: null,
    sheets: null,
    runDurationHours: null,
    reportedDurationHours: null,
    itemsPerSheet: null,
    computedItems: null,
    rowSpeedSheetsPerHour: null,
    material: null,
    materialId: null,
    machine: null,
    machineId: null,
    dieNumber: null,
    dieComplexity: null,
    processId: null,
    processCode: null,
    processName: null,
    operatorId: null,
    operator,
    shiftNumber: null,
    sourceType: 'manual',
    ocrConfidence: null,
    notes: null,
    nRunValue: null,
    isMySetup: false,
    isWaste: false,
    isLaminate: false,
    isPalletLoading: false,
    isSetupOnly: false,
    isNewDie: null,
    hasPertinax: null,
  };
}

const records = [
  makeRecord('operator-z', 'Я.Я.'),
  makeRecord('operator-gi', 'Г.И.'),
  makeRecord('operator-aa', 'А.А.'),
  makeRecord('operator-sg', 'С.Г.'),
  makeRecord('operator-missing', null),
];

function renderFilters(locale: Locale) {
  const t = TRANSLATIONS[locale];
  return renderToStaticMarkup(
    <FilterBar
      filters={filters}
      availableMachines={['SH-1060SE']}
      availableMaterials={['Мукава каширана', 'Велпапе', 'Картон крафт', 'Хартия', 'Картон']}
      availableProcesses={[{ id: 'process-1', name: locale === 'bg' ? 'Щанцоване' : 'Die cutting' }]}
      records={records}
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

describe('shared analytics and data filters', () => {
  it('shows filters in the requested order and sorts operators in Bulgarian', () => {
    const markup = renderFilters('bg');
    const orderedLabels = [
      TRANSLATIONS.bg.filterStartDate,
      TRANSLATIONS.bg.filterEndDate,
      TRANSLATIONS.bg.filterMachine,
      TRANSLATIONS.bg.filterProcess,
      TRANSLATIONS.bg.filterMaterial,
      TRANSLATIONS.bg.filterOperator,
      TRANSLATIONS.bg.filterShift,
      TRANSLATIONS.bg.filterNewDie,
      TRANSLATIONS.bg.filterPertinax,
    ].map((label) => markup.indexOf(label));
    expect(orderedLabels.every((position) => position >= 0)).toBe(true);
    expect(orderedLabels).toEqual([...orderedLabels].sort((left, right) => left - right));
    expect(markup).toContain(TRANSLATIONS.bg.allOperators);
    expect(markup).toContain(TRANSLATIONS.bg.allShifts);
    expect(markup).toContain(TRANSLATIONS.bg.shift1);
    expect(markup).toContain(TRANSLATIONS.bg.shift2);
    expect(markup.match(/type="checkbox"/g)).toHaveLength(2);
    expect(markup.indexOf('>С.Г.</option>')).toBeLessThan(markup.indexOf('>Г.И.</option>'));
    expect(markup.indexOf('>Г.И.</option>')).toBeLessThan(markup.indexOf('>А.А.</option>'));
    expect(markup.indexOf('>А.А.</option>')).toBeLessThan(markup.indexOf('>Я.Я.</option>'));
    expect(markup.indexOf('>Хартия</option>')).toBeLessThan(markup.indexOf('>Картон</option>'));
    expect(markup.indexOf('>Картон</option>')).toBeLessThan(markup.indexOf('>Картон крафт</option>'));
    expect(markup.indexOf('>Картон крафт</option>')).toBeLessThan(
      markup.indexOf('>Мукава каширана</option>')
    );
    expect(markup).toContain('Щанцоване');
  });

  it('shows the operator and shift filters in English', () => {
    const markup = renderFilters('en');
    expect(markup).toContain(TRANSLATIONS.en.filterOperator);
    expect(markup).toContain(TRANSLATIONS.en.filterShift);
    expect(markup).toContain(TRANSLATIONS.en.allOperators);
    expect(markup).toContain(TRANSLATIONS.en.allShifts);
    expect(markup).toContain(TRANSLATIONS.en.shift1);
    expect(markup).toContain(TRANSLATIONS.en.shift2);
    expect(markup.match(/type="checkbox"/g)).toHaveLength(2);
    expect(markup).toContain('Die cutting');
  });
});
