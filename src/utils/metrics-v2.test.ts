import { describe, expect, it } from 'vitest';
import type { FilterState, NormalizedProductionRecord } from '../types/production';
import { calculateMetrics, filterRecords } from './metrics';

function record(
  id: string,
  overrides: Partial<NormalizedProductionRecord> = {}
): NormalizedProductionRecord {
  return {
    id,
    rowNumber: 1,
    runNumberRaw: id,
    date: new Date('2027-01-03T00:00:00'),
    dateIso: '2027-01-03',
    monthKey: '2027-01',
    orderNumber: `ORDER-${id}`,
    sheets: 100,
    runDurationHours: 2,
    reportedDurationHours: 2,
    itemsPerSheet: 2,
    computedItems: 200,
    rowSpeedSheetsPerHour: 50,
    material: 'Картон',
    materialId: 'material-1',
    machine: 'SH-1060SE',
    machineId: 'machine-1',
    processId: 'process-1',
    processCode: 'die_cutting',
    processName: 'Щанцоване',
    operatorId: null,
    operator: null,
    shiftNumber: null,
    sourceType: 'csv_import',
    ocrConfidence: null,
    notes: null,
    nRunValue: 1,
    isMySetup: false,
    isWaste: false,
    isLaminate: false,
    isPalletLoading: false,
    isSetupOnly: false,
    isNewDie: null,
    hasPertinax: null,
    ...overrides,
  };
}

const allFilters: FilterState = {
  startDate: '',
  endDate: '',
  machine: '',
  material: '',
  processId: '',
  isNewDie: '',
  hasPertinax: '',
  searchQuery: '',
};

describe('nullable 2027 technical indicators', () => {
  const records = [
    record('new-pertinax', { isNewDie: true, hasPertinax: true }),
    record('existing-no-pertinax', { isNewDie: false, hasPertinax: false }),
    record('legacy-unknown', { processId: 'process-2', processCode: 'offset', isNewDie: null, hasPertinax: null }),
  ];

  it('filters new-die and pertinax true/false values without matching unknowns', () => {
    expect(filterRecords(records, allFilters)).toHaveLength(3);
    expect(filterRecords(records, { ...allFilters, isNewDie: 'true' }).map((item) => item.id))
      .toEqual(['new-pertinax']);
    expect(filterRecords(records, { ...allFilters, isNewDie: 'false' }).map((item) => item.id))
      .toEqual(['existing-no-pertinax']);
    expect(filterRecords(records, { ...allFilters, hasPertinax: 'true' }).map((item) => item.id))
      .toEqual(['new-pertinax']);
    expect(filterRecords(records, { ...allFilters, hasPertinax: 'false' }).map((item) => item.id))
      .toEqual(['existing-no-pertinax']);
  });

  it('filters by process and reset restores all records', () => {
    expect(filterRecords(records, { ...allFilters, processId: 'process-2' }).map((item) => item.id))
      .toEqual(['legacy-unknown']);
    expect(filterRecords(records, allFilters)).toHaveLength(records.length);
  });

  it('keeps historical KPI totals while reporting indicator unknowns explicitly', () => {
    const legacy = records.map((item) => ({ ...item, isNewDie: null, hasPertinax: null }));
    const metrics = calculateMetrics(legacy);

    expect(metrics).toMatchObject({
      totalRecords: 3,
      totalSheets: 300,
      totalProductionRunHours: 6,
      weightedSpeedSheetsPerHour: 50,
      newDieCount: 0,
      newDieUnknownCount: 3,
      pertinaxCount: 0,
      pertinaxUnknownCount: 3,
      distinctMachineCount: 1,
      distinctProcessCount: 2,
    });
  });
});
