import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import type { NormalizedProductionRecord } from '../types/production';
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
