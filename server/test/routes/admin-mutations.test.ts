import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../src/app';
import type { ManualProductionRunInput } from '../../../src/types/production';
import { makeApiConfig, makeDependencies, login } from '../helpers';

const apps: Array<{ close: () => Promise<void> }> = [];

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

function manualRun(overrides: Partial<ManualProductionRunInput> = {}): ManualProductionRunInput {
  return {
    processId: '11111111-1111-4111-8111-111111111111',
    machineId: '22222222-2222-4222-8222-222222222222',
    materialId: '33333333-3333-4333-8333-333333333333',
    dieNumber: null,
    dieComplexity: null,
    operatorId: null,
    productionDate: '2027-01-03',
    orderNumber: null,
    sheets: 1200,
    runDurationHours: 1.5,
    reportedDurationHours: 2,
    itemsPerSheet: 4,
    reportedRunCount: 1,
    isSetupOnly: false,
    isNewDie: true,
    hasPertinax: false,
    isMySetup: false,
    isWaste: false,
    isLaminate: false,
    isPalletLoading: false,
    shiftNumber: null,
    notes: null,
    ...overrides,
  };
}

describe('admin production mutations', () => {
  it('rejects guest manual writes without invoking the repository', async () => {
    const createProductionRun = vi.fn(async () => ({ id: 'manual-1' }));
    const app = await buildApp({
      config: makeApiConfig(),
      dependencies: makeDependencies({ createProductionRun }),
    });
    apps.push(app);
    const guest = await login(app, 'guest-pin');

    const response = await app.inject({
      method: 'POST',
      url: '/api/runs',
      headers: { authorization: `Bearer ${guest.body.token}` },
      payload: manualRun(),
    });

    expect(response.statusCode).toBe(403);
    expect(createProductionRun).not.toHaveBeenCalled();
  });

  it('validates manual fields and writes a manual run for an admin', async () => {
    const createProductionRun = vi.fn(async () => ({ id: 'manual-1' }));
    const app = await buildApp({
      config: makeApiConfig(),
      dependencies: makeDependencies({ createProductionRun }),
    });
    apps.push(app);
    const admin = await login(app, 'admin-pin');

    const invalid = await app.inject({
      method: 'POST',
      url: '/api/runs',
      headers: { authorization: `Bearer ${admin.body.token}` },
      payload: manualRun({ shiftNumber: 3 as 1 }),
    });
    const manualNumber = await app.inject({
      method: 'POST',
      url: '/api/runs',
      headers: { authorization: `Bearer ${admin.body.token}` },
      payload: { ...manualRun(), runNumber: 'user-supplied' },
    });
    const invalidMinutes = await app.inject({
      method: 'POST',
      url: '/api/runs',
      headers: { authorization: `Bearer ${admin.body.token}` },
      payload: manualRun({ runDurationHours: 0.99999999999 }),
    });
    const invalidItemsPerSheet = await app.inject({
      method: 'POST',
      url: '/api/runs',
      headers: { authorization: `Bearer ${admin.body.token}` },
      payload: manualRun({ itemsPerSheet: 1.5 }),
    });
    const accepted = await app.inject({
      method: 'POST',
      url: '/api/production-runs',
      headers: { authorization: `Bearer ${admin.body.token}` },
      payload: manualRun({ reportedRunCount: 0, dieNumber: '  4128  ', dieComplexity: 'complex' }),
    });
    const emptyDieNumber = await app.inject({
      method: 'POST',
      url: '/api/production-runs',
      headers: { authorization: `Bearer ${admin.body.token}` },
      payload: manualRun({ dieNumber: '   ', dieComplexity: undefined }),
    });
    const invalidComplexity = await app.inject({
      method: 'POST',
      url: '/api/production-runs',
      headers: { authorization: `Bearer ${admin.body.token}` },
      payload: { ...manualRun(), dieComplexity: 'blanker' },
    });

    expect(invalid.statusCode).toBe(400);
    expect(manualNumber.statusCode).toBe(400);
    expect(invalidMinutes.statusCode).toBe(400);
    expect(invalidItemsPerSheet.statusCode).toBe(400);
    expect(accepted.statusCode).toBe(201);
    expect(accepted.json()).toEqual({ id: 'manual-1' });
    expect(emptyDieNumber.statusCode).toBe(201);
    expect(invalidComplexity.statusCode).toBe(400);
    expect(createProductionRun).toHaveBeenNthCalledWith(1, manualRun({
      reportedRunCount: 1,
      dieNumber: '4128',
      dieComplexity: 'complex',
    }));
    expect(createProductionRun).toHaveBeenNthCalledWith(2, manualRun());
  });

  it('accepts CSV uploads through the admin import path and returns warning totals', async () => {
    const importCsv = vi.fn(async () => ({
      fileName: 'production.csv',
      sourceSha256: 'a'.repeat(64),
      parsedRows: 4,
      insertedRows: 3,
      skippedRows: 1,
      warningCount: 2,
      minDateIso: '2027-01-03',
      maxDateIso: '2027-01-04',
      totalSheets: 1200,
      totalProductionHours: 1.5,
      weightedSpeed: 800,
      duplicate: false,
      dryRun: false,
      warnings: [{
        id: 'warning-missing-machine',
        rowNumber: 2,
        columnKey: 'machine' as const,
        rawValue: '',
        reasonCode: 'MISSING_MACHINE' as const,
      }],
    }));
    const app = await buildApp({
      config: makeApiConfig(),
      dependencies: makeDependencies({ importCsv }),
    });
    apps.push(app);
    const admin = await login(app, 'admin-pin');

    const response = await app.inject({
      method: 'POST',
      url: '/api/admin/import-csv',
      headers: {
        authorization: `Bearer ${admin.body.token}`,
        'content-type': 'text/csv; charset=utf-8',
        'x-file-name': 'production.csv',
      },
      payload: 'date,sheets\n2027-01-03,1200',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      parsedRows: 4,
      insertedRows: 3,
      warningCount: 2,
      warnings: [{ rowNumber: 2, columnKey: 'machine', reasonCode: 'MISSING_MACHINE' }],
    });
    expect(importCsv).toHaveBeenCalledWith('production.csv', 'date,sheets\n2027-01-03,1200');
  });
});
