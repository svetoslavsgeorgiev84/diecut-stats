import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import type { NormalizedProductionRecord } from '../types/production';
import { createDefaultFilters } from '../utils/filterState';
import { filterRecords } from '../utils/metrics';
import { ChartsSection } from './ChartsSection';

vi.mock('react-chartjs-2', () => ({
  Bar: ({
    data,
  }: {
    data: {
      labels?: readonly string[];
      datasets: readonly { data: readonly number[] }[];
    };
  }) => (
    <div
      data-chart-labels={data.labels?.join('|') ?? ''}
      data-chart-values={data.datasets[0]?.data.join('|') ?? ''}
    />
  ),
  Chart: () => null,
  Doughnut: () => null,
  Line: () => null,
}));

function makeRecord(id: string, isLaminate: boolean): NormalizedProductionRecord {
  return {
    id,
    rowNumber: 1,
    runNumberRaw: id,
    date: new Date('2027-01-03T00:00:00'),
    dateIso: '2027-01-03',
    monthKey: '2027-01',
    orderNumber: null,
    sheets: 100,
    runDurationHours: 2,
    reportedDurationHours: 2,
    itemsPerSheet: 2,
    computedItems: 200,
    rowSpeedSheetsPerHour: 50,
    material: 'Board',
    materialId: 'material-1',
    machine: 'SH-1060SE',
    machineId: 'machine-1',
    dieNumber: null,
    dieComplexity: null,
    processId: 'process-1',
    processCode: 'die_cutting',
    processName: 'Die cutting',
    operatorId: null,
    operator: null,
    shiftNumber: null,
    sourceType: 'manual',
    ocrConfidence: null,
    notes: null,
    nRunValue: 1,
    isMySetup: false,
    isWaste: false,
    isLaminate,
    isPalletLoading: false,
    isSetupOnly: false,
    isNewDie: null,
    hasPertinax: null,
  };
}

function renderCharts(records: readonly NormalizedProductionRecord[]): string {
  return renderToStaticMarkup(
    <ChartsSection
      records={records}
      machineColorMap={new Map()}
      locale="bg"
      t={TRANSLATIONS.bg}
    />
  );
}

describe('speed factor chart minimum sample size', () => {
  it('hides the factor chart when either side has fewer than ten production runs', () => {
    const records = Array.from({ length: 19 }, (_, index) =>
      makeRecord(`run-${index + 1}`, index < 9)
    );
    const markup = renderCharts(records);

    expect(markup).toContain(TRANSLATIONS.bg.chartsSectionTitle);
    expect(markup).not.toContain(TRANSLATIONS.bg.chartFactorImpactTitle);
  });

  it('shows the factor chart when both sides have ten production runs', () => {
    const records = Array.from({ length: 20 }, (_, index) =>
      makeRecord(`run-${index + 1}`, index < 10)
    );
    const markup = renderCharts(records);

    expect(markup).toContain(TRANSLATIONS.bg.chartFactorImpactTitle);
  });
});

describe('die complexity chart minimum sample size', () => {
  const title = TRANSLATIONS.bg.chartDieComplexityImpactTitle;
  const labels = TRANSLATIONS.bg.dieComplexityLabels;

  function makeComplexityRecords(standard: number, complex: number): NormalizedProductionRecord[] {
    return [
      ...Array.from({ length: standard }, (_, index) => ({
        ...makeRecord(`standard-${index}`, false),
        dieComplexity: 'standard' as const,
      })),
      ...Array.from({ length: complex }, (_, index) => ({
        ...makeRecord(`complex-${index}`, false),
        dieComplexity: 'complex' as const,
      })),
    ];
  }

  it.each([
    [0, 0],
    [50, 50],
    [99, 99],
  ])('hides the card with %i standard and %i complex runs', (standard, complex) => {
    const markup = renderCharts(makeComplexityRecords(standard, complex));

    expect(markup).not.toContain(title);
    expect(markup).not.toContain(`data-chart-labels="${labels.standard}|${labels.complex}"`);
  });

  it.each([
    [100, 0],
    [0, 100],
    [100, 15],
    [150, 80],
    [100, 100],
  ])('shows both categories with %i standard and %i complex runs', (standard, complex) => {
    const markup = renderCharts(makeComplexityRecords(standard, complex));

    expect(markup).toContain(title);
    expect(markup).toContain(
      `data-chart-labels="${labels.standard}|${labels.complex}" data-chart-values="${standard ? 50 : 0}|${complex ? 50 : 0}"`
    );
  });

  it.each<[string, Partial<NormalizedProductionRecord>]>([
    ['unknown historical complexity', { dieComplexity: null }],
    ['setup-only record', { isSetupOnly: true, isMySetup: true }],
    ['record from another machine', { machine: 'Other machine', machineId: 'machine-2' }],
    ['missing sheets', { sheets: null }],
    ['zero sheets', { sheets: 0 }],
    ['negative sheets', { sheets: -1 }],
    ['missing run time', { runDurationHours: null }],
    ['zero run time', { runDurationHours: 0 }],
    ['negative run time', { runDurationHours: -1 }],
  ])('excludes %s from the threshold', (_label, excludedFields) => {
    const records = makeComplexityRecords(99, 0);
    const excluded = { ...makeRecord('excluded', false), dieComplexity: 'standard' as const, ...excludedFields };

    expect(renderCharts([...records, excluded])).not.toContain(title);
  });

  it('hides below the threshold after filtering and reappears when the filter is cleared', () => {
    const records = [
      ...makeComplexityRecords(99, 15),
      { ...makeRecord('other-material', false), dieComplexity: 'standard' as const, material: 'Paper' },
    ];
    const defaultFilters = createDefaultFilters(null, null);
    const renderFiltered = (material: string) =>
      renderCharts(filterRecords(records, { ...defaultFilters, material }));

    expect(renderFiltered('')).toContain(title);
    expect(renderFiltered('Board')).not.toContain(title);
    expect(renderFiltered('')).toContain(title);
  });
});

describe('material sheets chart order', () => {
  it('sorts active materials by sheets descending, with Bulgarian alphabetical ties', () => {
    const records = [
      ['Мукава', 400],
      ['Велпапе каширано', 300],
      ['Картон', 700],
      ['Велпапе', 700],
      ['Хартия', 900],
      ['Мукава каширана', 100],
      ['Картон крафт', 0],
      ['Велпапе 2х каширано', 200],
      ['Микровелпапе', 500],
    ] as const;
    const markup = renderCharts(
      records.map(([material, sheets], index) => ({
        ...makeRecord(`material-${index}`, false),
        material,
        sheets,
      }))
    );

    expect(markup).toContain(
      'data-chart-labels="Хартия|Велпапе|Картон|Микровелпапе|Мукава|Велпапе каширано|Велпапе 2х каширано|Мукава каширана"'
    );
    expect(markup).toContain('data-chart-values="900|700|700|500|400|300|200|100"');
    expect(markup).toContain('style="height:332px"');
    expect(markup).not.toContain('Картон крафт');
  });
});
