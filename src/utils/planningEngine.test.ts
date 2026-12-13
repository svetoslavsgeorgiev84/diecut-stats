import { describe, expect, it } from 'vitest';
import type { NormalizedProductionRecord, PlanningInput } from '../types/production';
import { getItemsPerSheetBucket } from './metrics';
import {
  compareMachinesForJob,
  estimateProductionJob,
  roundHoursUpTo5Minutes,
} from './planningEngine';

function makeRecord(
  id: string,
  overrides: Partial<NormalizedProductionRecord> = {}
): NormalizedProductionRecord {
  const date = new Date('2026-03-16T12:00:00.000Z');
  return {
    id,
    rowNumber: 2,
    runNumberRaw: id,
    date,
    dateIso: '2026-03-16',
    monthKey: '2026-03',
    orderNumber: `ORDER-${id}`,
    sheets: 100,
    runDurationHours: 1,
    reportedDurationHours: 1,
    itemsPerSheet: 4,
    computedItems: 400,
    rowSpeedSheetsPerHour: 100,
    material: 'Картон',
    dieNumber: null,
    dieComplexity: null,
    materialId: null,
    machine: 'SH-1060SE',
    machineId: null,
    processId: null,
    processCode: null,
    processName: null,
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

function makeInput(overrides: Partial<PlanningInput> = {}): PlanningInput {
  return {
    jobName: 'Test job',
    machine: 'SH-1060SE',
    material: 'Картон',
    dieComplexity: 'standard',
    sheets: 10000,
    itemsPerSheet: 4,
    toolType: 'existing',
    hasPertinax: false,
    isLaminate: false,
    isPalletLoading: false,
    isWaste: false,
    ...overrides,
  };
}

function setupRecord(id: string, setupHours: number, material = 'Картон') {
  return makeRecord(id, {
    material,
    sheets: null,
    runDurationHours: 0.5,
    reportedDurationHours: setupHours,
    itemsPerSheet: 4,
    computedItems: null,
    rowSpeedSheetsPerHour: null,
    isMySetup: true,
    isSetupOnly: true,
  });
}

describe('v1.6 planning characterization', () => {
  it('uses the three established items-per-sheet buckets', () => {
    expect([2, 3, 8, 9].map(getItemsPerSheetBucket)).toEqual(['1-2', '3-8', '3-8', '9+']);
  });

  it('requires three exact observations before falling back through material then machine', () => {
    const exactAndCore = [
      makeRecord('exact-1'),
      makeRecord('exact-2'),
      makeRecord('other-flags', { isLaminate: true }),
    ];
    const materialFallback = estimateProductionJob(exactAndCore, makeInput());
    expect(materialFallback.confidence).toBe('material');
    expect(materialFallback.matchedRunCount).toBe(3);

    const machineFallback = estimateProductionJob(
      [
        makeRecord('one-material'),
        makeRecord('other-material-1', { material: 'Хартия' }),
        makeRecord('other-material-2', { material: 'Фолио' }),
      ],
      makeInput()
    );
    expect(machineFallback.confidence).toBe('machine');
    expect(machineFallback.matchedRunCount).toBe(3);

    expect(estimateProductionJob([makeRecord('exact-1'), makeRecord('exact-2'), makeRecord('exact-3')], makeInput()).confidence).toBe('core');
  });

  it('falls back from material bucket setup samples to machine bucket samples', () => {
    const estimate = estimateProductionJob(
      [
        setupRecord('paper-1', 0.2),
        setupRecord('paper-2', 0.2),
        setupRecord('board-1', 0.2, 'Хартия'),
        setupRecord('board-2', 0.2, 'Фолио'),
        setupRecord('board-3', 0.2, 'Кашон'),
      ],
      makeInput()
    );

    expect(estimate.setupBucketUsed).toBe('3-8');
    expect(estimate.matchedSetupCount).toBe(5);
  });

  it('uses P75 for new dies and P30 for existing dies with at least three setup samples', () => {
    const records = [setupRecord('setup-1', 0.1), setupRecord('setup-2', 0.2), setupRecord('setup-3', 0.5)];

    expect(estimateProductionJob(records, makeInput({ toolType: 'new' })).estimatedSetupHours).toBeCloseTo(25 / 60);
    expect(estimateProductionJob(records, makeInput({ toolType: 'existing' })).estimatedSetupHours).toBeCloseTo(10 / 60);
  });

  it('uses the current small-sample median multipliers', () => {
    const records = [setupRecord('setup-1', 0.1), setupRecord('setup-2', 0.3)];

    expect(estimateProductionJob(records, makeInput({ toolType: 'new' })).estimatedSetupHours).toBe(0.25);
    expect(estimateProductionJob(records, makeInput({ toolType: 'existing' })).estimatedSetupHours).toBeCloseTo(10 / 60);
  });

  it('uses known new-die setup samples first and falls back when the sample is too small', () => {
    const newDieSetups = [
      { ...setupRecord('new-1', 0.1), isNewDie: true },
      { ...setupRecord('new-2', 0.2), isNewDie: true },
      { ...setupRecord('new-3', 0.5), isNewDie: true },
    ];
    const existingSetups = [
      { ...setupRecord('existing-1', 0.8), isNewDie: false },
      { ...setupRecord('existing-2', 0.9), isNewDie: false },
      { ...setupRecord('existing-3', 1), isNewDie: false },
    ];

    const newEstimate = estimateProductionJob(
      [...newDieSetups, ...existingSetups],
      makeInput({ toolType: 'new' })
    );
    expect(newEstimate.matchedSetupCount).toBe(3);
    expect(newEstimate.estimatedSetupHours).toBeCloseTo(25 / 60);

    const legacyFallback = estimateProductionJob(
      [
        { ...newDieSetups[0]!, id: 'known-new-1' },
        { ...newDieSetups[1]!, id: 'known-new-2' },
        setupRecord('legacy-1', 0.3),
        setupRecord('legacy-2', 0.4),
        setupRecord('legacy-3', 0.5),
      ],
      makeInput({ toolType: 'new' })
    );
    expect(legacyFallback.matchedSetupCount).toBe(5);
  });

  it('prioritizes complexity-specific speed and setup samples when at least three match', () => {
    const records = [
      ...[
        makeRecord('complex-run-1', { dieComplexity: 'complex', sheets: 100, runDurationHours: 1 }),
        makeRecord('complex-run-2', { dieComplexity: 'complex', sheets: 200, runDurationHours: 1 }),
        makeRecord('complex-run-3', { dieComplexity: 'complex', sheets: 300, runDurationHours: 1 }),
      ],
      ...[
        makeRecord('standard-run-1', { dieComplexity: 'standard', sheets: 900, runDurationHours: 1 }),
        makeRecord('standard-run-2', { dieComplexity: 'standard', sheets: 1000, runDurationHours: 1 }),
        makeRecord('standard-run-3', { dieComplexity: 'standard', sheets: 1100, runDurationHours: 1 }),
      ],
      setupRecord('complex-setup-1', 0.1),
      setupRecord('complex-setup-2', 0.2),
      setupRecord('complex-setup-3', 0.3),
      setupRecord('standard-setup-1', 1),
      setupRecord('standard-setup-2', 1.1),
      setupRecord('standard-setup-3', 1.2),
    ].map((record) => ({
      ...record,
      dieComplexity: record.id.startsWith('complex-') ? 'complex' as const : 'standard' as const,
    }));

    const estimate = estimateProductionJob(records, makeInput({ dieComplexity: 'complex' }));

    expect(estimate.matchedRunCount).toBe(3);
    expect(estimate.weightedSpeed).toBe(200);
    expect(estimate.referenceRecords.map((record) => record.id)).toEqual(
      expect.arrayContaining(['complex-run-1', 'complex-run-2', 'complex-run-3'])
    );
    expect(estimate.referenceRecords.some((record) => record.id.startsWith('standard-run'))).toBe(false);
    expect(estimate.matchedSetupCount).toBe(3);
  });

  it('falls back to existing matching when fewer than three records have the requested complexity', () => {
    const records = [
      makeRecord('complex-run-1', { dieComplexity: 'complex', sheets: 100, runDurationHours: 1 }),
      makeRecord('complex-run-2', { dieComplexity: 'complex', sheets: 200, runDurationHours: 1 }),
      makeRecord('legacy-run-1', { dieComplexity: null, sheets: 300, runDurationHours: 1 }),
      makeRecord('legacy-run-2', { dieComplexity: null, sheets: 400, runDurationHours: 1 }),
      makeRecord('legacy-run-3', { dieComplexity: null, sheets: 500, runDurationHours: 1 }),
      setupRecord('complex-setup-1', 0.1),
      setupRecord('complex-setup-2', 0.2),
      setupRecord('legacy-setup-1', 0.3),
      setupRecord('legacy-setup-2', 0.4),
      setupRecord('legacy-setup-3', 0.5),
    ].map((record) => ({
      ...record,
      dieComplexity: record.id.startsWith('complex-') ? 'complex' as const : null,
    }));

    const estimate = estimateProductionJob(records, makeInput({ dieComplexity: 'complex' }));

    expect(estimate.matchedRunCount).toBe(5);
    expect(estimate.matchedSetupCount).toBe(5);
    expect(estimate.referenceRecords.some((record) => record.dieComplexity === null)).toBe(true);
  });

  it('matches pertinax at the exact speed level and excludes unknowns from that level', () => {
    const records = [
      makeRecord('pertinax-1', { hasPertinax: true }),
      makeRecord('pertinax-2', { hasPertinax: true }),
      makeRecord('pertinax-3', { hasPertinax: true }),
      makeRecord('no-pertinax-1', { hasPertinax: false }),
      makeRecord('no-pertinax-2', { hasPertinax: false }),
      makeRecord('no-pertinax-3', { hasPertinax: false }),
      makeRecord('unknown-1', { hasPertinax: null }),
      makeRecord('unknown-2', { hasPertinax: null }),
      makeRecord('unknown-3', { hasPertinax: null }),
    ];

    const withPertinax = estimateProductionJob(records, makeInput({ hasPertinax: true }));
    const withoutPertinax = estimateProductionJob(records, makeInput({ hasPertinax: false }));

    expect(withPertinax.confidence).toBe('exact');
    expect(withPertinax.matchedRunCount).toBe(3);
    expect(withoutPertinax.confidence).toBe('exact');
    expect(withoutPertinax.matchedRunCount).toBe(3);
  });

  it('rounds estimates upward to five-minute increments and keeps machine comparisons stable', () => {
    expect(roundHoursUpTo5Minutes(1)).toBe(1);
    expect(roundHoursUpTo5Minutes(61 / 60)).toBe(65 / 60);
    expect(roundHoursUpTo5Minutes(-1)).toBe(0);

    const comparison = compareMachinesForJob(
      [makeRecord('sh-run'), makeRecord('mt-run', { machine: 'МТ' })],
      makeInput()
    );
    expect(new Set(comparison.map((machine) => machine.machine))).toEqual(new Set(['МТ', 'SH-1060SE']));
  });
});
