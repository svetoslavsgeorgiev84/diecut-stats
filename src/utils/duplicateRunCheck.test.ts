import { describe, expect, it } from 'vitest';
import type { NormalizedProductionRecord } from '../types/production';
import { findMatchingRunsByDateOrderOperator } from './duplicateRunCheck';

function createRecord(overrides: Partial<NormalizedProductionRecord> = {}): NormalizedProductionRecord {
  return {
    id: 'run-1',
    rowNumber: 1,
    runNumberRaw: '10',
    date: new Date('2026-12-15T00:00:00'),
    dateIso: '2026-12-15',
    monthKey: '2026-12',
    orderNumber: 'ORD-100',
    sheets: 1000,
    runDurationHours: 1.5,
    reportedDurationHours: 1.5,
    itemsPerSheet: 4,
    computedItems: 4000,
    rowSpeedSheetsPerHour: 667,
    material: 'Картон',
    materialId: 'mat-1',
    machine: 'SH-1060SE',
    machineId: 'mach-1',
    dieNumber: 'D-10',
    dieComplexity: 'standard',
    processId: 'proc-1',
    processCode: 'die_cutting',
    processName: 'Щанцоване',
    operatorId: 'op-sg',
    operator: 'С.Г.',
    shiftNumber: 1,
    sourceType: 'manual',
    ocrConfidence: null,
    notes: null,
    nRunValue: 1,
    isMySetup: true,
    isWaste: false,
    isLaminate: false,
    isPalletLoading: false,
    isSetupOnly: false,
    isNewDie: false,
    hasPertinax: false,
    ...overrides,
  };
}

describe('findMatchingRunsByDateOrderOperator', () => {
  it('matches records with the same date, order number, and operatorId, sorted by runNumber', () => {
    const records: NormalizedProductionRecord[] = [
      createRecord({ id: 'run-b', rowNumber: 2, runNumberRaw: '12' }),
      createRecord({ id: 'run-a', rowNumber: 1, runNumberRaw: '2' }),
      createRecord({ id: 'run-other-date', dateIso: '2026-12-14', runNumberRaw: '1' }),
    ];

    const matches = findMatchingRunsByDateOrderOperator(records, {
      runDate: '2026-12-15',
      orderNumber: 'ORD-100',
      operatorId: 'op-sg',
      operatorCode: 'С.Г.',
      operatorName: 'С.Г.',
    });

    expect(matches.map((record) => record.id)).toEqual(['run-a', 'run-b']);
  });

  it('ignores empty or null order numbers in both candidate and stored records', () => {
    const records: NormalizedProductionRecord[] = [
      createRecord({ id: 'run-empty', orderNumber: '   ' }),
      createRecord({ id: 'run-null', orderNumber: null }),
    ];

    expect(
      findMatchingRunsByDateOrderOperator(records, {
        runDate: '2026-12-15',
        orderNumber: '   ',
        operatorId: 'op-sg',
      })
    ).toEqual([]);

    expect(
      findMatchingRunsByDateOrderOperator(records, {
        runDate: '2026-12-15',
        orderNumber: null,
        operatorId: 'op-sg',
      })
    ).toEqual([]);

    expect(
      findMatchingRunsByDateOrderOperator(records, {
        runDate: '2026-12-15',
        orderNumber: 'ORD-100',
        operatorId: 'op-sg',
      })
    ).toEqual([]);
  });

  it('does not match when operator or date differs', () => {
    const records: NormalizedProductionRecord[] = [
      createRecord({ id: 'run-diff-op', operatorId: 'op-gi', operator: 'Г.И.' }),
      createRecord({ id: 'run-diff-date', dateIso: '2026-12-16' }),
    ];

    const matches = findMatchingRunsByDateOrderOperator(records, {
      runDate: '2026-12-15',
      orderNumber: 'ORD-100',
      operatorId: 'op-sg',
      operatorCode: 'С.Г.',
      operatorName: 'С.Г.',
    });

    expect(matches).toEqual([]);
  });

  it('compares order numbers case-insensitively and trims whitespace', () => {
    const records: NormalizedProductionRecord[] = [
      createRecord({ id: 'run-case', orderNumber: '  ord-100  ' }),
    ];

    const matches = findMatchingRunsByDateOrderOperator(records, {
      runDate: '2026-12-15',
      orderNumber: ' ORD-100 ',
      operatorId: 'op-sg',
    });

    expect(matches.map((record) => record.id)).toEqual(['run-case']);
  });

  it('matches historical records without operatorId by normalized operator code or name', () => {
    const records: NormalizedProductionRecord[] = [
      createRecord({ id: 'run-hist', operatorId: null, operator: ' с.г. ' }),
    ];

    const matches = findMatchingRunsByDateOrderOperator(records, {
      runDate: '2026-12-15',
      orderNumber: 'ord-100',
      operatorId: 'op-sg',
      operatorCode: 'С.Г.',
      operatorName: 'С.Г.',
    });

    expect(matches.map((record) => record.id)).toEqual(['run-hist']);
  });
});
