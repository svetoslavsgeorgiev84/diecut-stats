import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import type { NormalizedProductionRecord } from '../types/production';
import { ChartsSection } from './ChartsSection';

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
