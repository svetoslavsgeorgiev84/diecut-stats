import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../src/app';
import type { UserRole } from '../../../src/types/production';
import type { GuestProductionRunDto, ProductionRunFilters, ProductionRunListResult } from '../../src/types/api';
import { makeApiConfig, makeDependencies, makeImportSummary, login } from '../helpers';

const apps: Array<{ close: () => Promise<void> }> = [];

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

describe('production run and catalog routes', () => {
  it('requires a session before routing edit and delete mutations', async () => {
    const app = await buildApp({ config: makeApiConfig(), dependencies: makeDependencies() });
    apps.push(app);

    const patch = await app.inject({
      method: 'PATCH',
      url: '/api/production-runs/11111111-1111-4111-8111-111111111111',
      payload: {},
    });
    const remove = await app.inject({
      method: 'DELETE',
      url: '/api/production-runs/11111111-1111-4111-8111-111111111111',
    });

    expect(patch.statusCode).toBe(401);
    expect(remove.statusCode).toBe(401);
  });

  it('accepts the /api/runs alias and validates process filters', async () => {
    const listProductionRuns = vi.fn(async (_filters: ProductionRunFilters, role: UserRole): Promise<ProductionRunListResult> => ({
      records: role === 'admin' ? [{ ...runDto(), orderNumber: 'ORDER-SECRET' }] : [runDto()],
      totalRows: 1,
      minDateIso: '2027-01-03',
      maxDateIso: '2027-01-03',
      warnings: [],
    }));
    const app = await buildApp({ config: makeApiConfig(), dependencies: makeDependencies({ listProductionRuns }) });
    apps.push(app);
    const guest = await login(app, 'guest-pin');

    const response = await app.inject({
      method: 'GET',
      url: '/api/runs?processId=11111111-1111-4111-8111-111111111111&hasPertinax=true',
      headers: { authorization: `Bearer ${guest.body.token}` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().records[0]).toHaveProperty('orderNumber', null);
    expect(listProductionRuns).toHaveBeenCalledWith({
      processId: '11111111-1111-4111-8111-111111111111',
      hasPertinax: true,
    }, 'guest');
  });

  it('returns no order number to guests and includes it for admins', async () => {
    const listProductionRuns = vi.fn(async (_filters: ProductionRunFilters): Promise<ProductionRunListResult> => ({
      records: [{ ...runDto(), orderNumber: 'ORDER-SECRET' }],
      totalRows: 1,
      minDateIso: '2026-03-16',
      maxDateIso: '2026-03-16',
      warnings: [],
    }));
    const app = await buildApp({
      config: makeApiConfig(),
      dependencies: makeDependencies({ listProductionRuns }),
    });
    apps.push(app);
    const guest = await login(app, 'guest-pin');
    const admin = await login(app, 'admin-pin');

    const guestResponse = await app.inject({
      method: 'GET',
      url: '/api/production-runs?startDate=2026-03-01&isNewDie=false&search=run',
      headers: { authorization: `Bearer ${guest.body.token}` },
    });
    const adminResponse = await app.inject({
      method: 'GET',
      url: '/api/production-runs',
      headers: { authorization: `Bearer ${admin.body.token}` },
    });

    expect(guestResponse.statusCode).toBe(200);
    expect(guestResponse.json()).toMatchObject({ records: [{ id: 'run-1', sheets: 10, orderNumber: null }] });
    expect(guestResponse.json().records[0]).toHaveProperty('orderNumber', null);
    expect(guestResponse.json().records[0]).toMatchObject({ dieNumber: '4128', dieComplexity: 'complex' });
    expect(JSON.stringify(guestResponse.json())).not.toContain('ORDER-SECRET');
    expect(adminResponse.json().records[0]).toHaveProperty('orderNumber', 'ORDER-SECRET');
    expect(adminResponse.json().records[0]).toMatchObject({ dieNumber: '4128', dieComplexity: 'complex' });
    expect(listProductionRuns).toHaveBeenNthCalledWith(1, expect.objectContaining({ startDate: '2026-03-01', isNewDie: false, search: 'run' }), 'guest');
    expect(listProductionRuns).toHaveBeenNthCalledWith(2, expect.any(Object), 'admin');
  });

  it('rejects invalid filters instead of passing them to the repository', async () => {
    const listProductionRuns = vi.fn();
    const app = await buildApp({
      config: makeApiConfig(),
      dependencies: makeDependencies({ listProductionRuns }),
    });
    apps.push(app);
    const guest = await login(app, 'guest-pin');

    const response = await app.inject({
      method: 'GET',
      url: '/api/production-runs?isNewDie=maybe',
      headers: { authorization: `Bearer ${guest.body.token}` },
    });

    expect(response.statusCode).toBe(400);
    expect(listProductionRuns).not.toHaveBeenCalled();
  });

  it('blocks guest CSV imports without invoking the importer', async () => {
    const importCsv = vi.fn(async () => makeImportSummary());
    const app = await buildApp({
      config: makeApiConfig(),
      dependencies: makeDependencies({ importCsv }),
    });
    apps.push(app);
    const guest = await login(app, 'guest-pin');

    const response = await app.inject({
      method: 'POST',
      url: '/api/admin/imports/csv',
      headers: {
        authorization: `Bearer ${guest.body.token}`,
        'content-type': 'text/csv',
        'x-file-name': 'production.csv',
      },
      payload: 'date,sheets\n2026-03-16,100',
    });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({ error: 'Forbidden' });
    expect(importCsv).not.toHaveBeenCalled();
  });

  it('accepts a validated CSV upload from an admin and returns only its summary', async () => {
    const importCsv = vi.fn(async () => makeImportSummary());
    const app = await buildApp({
      config: makeApiConfig(),
      dependencies: makeDependencies({ importCsv }),
    });
    apps.push(app);
    const admin = await login(app, 'admin-pin');

    const response = await app.inject({
      method: 'POST',
      url: '/api/admin/imports/csv',
      headers: {
        authorization: `Bearer ${admin.body.token}`,
        'content-type': 'text/csv',
        'x-file-name': 'production.csv',
      },
      payload: 'date,sheets\n2026-03-16,100',
    });

    expect(response.statusCode).toBe(200);
    expect(importCsv).toHaveBeenCalledWith('production.csv', 'date,sheets\n2026-03-16,100');
    expect(response.json()).toMatchObject({ fileName: 'test.csv', sourceSha256: '0'.repeat(64) });
    expect(JSON.stringify(response.json())).not.toContain('ORDER-');
  });

  it('rejects unsafe CSV filenames before invoking the importer', async () => {
    const importCsv = vi.fn(async () => makeImportSummary());
    const app = await buildApp({
      config: makeApiConfig(),
      dependencies: makeDependencies({ importCsv }),
    });
    apps.push(app);
    const admin = await login(app, 'admin-pin');

    const response = await app.inject({
      method: 'POST',
      url: '/api/admin/imports/csv',
      headers: {
        authorization: `Bearer ${admin.body.token}`,
        'content-type': 'text/csv',
        'x-file-name': '..\\secret.csv',
      },
      payload: 'date,sheets\n2026-03-16,100',
    });

    expect(response.statusCode).toBe(400);
    expect(importCsv).not.toHaveBeenCalled();
  });

  it('returns safe catalog options for an authenticated guest', async () => {
    const listCatalogs = vi.fn(async () => ({
      processes: [{ id: 'process-1', code: 'die_cutting', name: 'Die cutting', measurementUnit: 'sheets' }],
      machines: [{ id: 'machine-1', name: 'SH-1060SE', processId: 'process-1', supportsPalletLoading: null, supportsWaste: null, sortOrder: 0 }],
      materials: [],
      operators: [{ id: 'operator-1', code: 'OP-1', displayName: 'Operator 1', defaultShift: null }],
    }));
    const app = await buildApp({
      config: makeApiConfig(),
      dependencies: makeDependencies({ listCatalogs }),
    });
    apps.push(app);
    const guest = await login(app, 'guest-pin');

    const response = await app.inject({
      method: 'GET',
      url: '/api/catalogs',
      headers: { authorization: `Bearer ${guest.body.token}` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().machines[0]).toMatchObject({ id: 'machine-1', name: 'SH-1060SE' });
    expect(listCatalogs).toHaveBeenCalledWith('guest');
  });
});

function runDto(): GuestProductionRunDto {
  return {
    id: 'run-1',
    rowNumber: 1,
    runNumberRaw: 'RUN-1',
    rawDate: '2026-03-16',
    dateIso: '2026-03-16',
    monthKey: '2026-03',
    processId: 'process-1',
    processCode: 'die_cutting',
    processName: 'Die cutting',
    machineId: 'machine-1',
    materialId: null,
    dieNumber: '4128',
    dieComplexity: 'complex',
    operatorId: null,
    sheets: 10,
    runDurationHours: 1,
    reportedDurationHours: 1,
    itemsPerSheet: 1,
    computedItems: 10,
    rowSpeedSheetsPerHour: 10,
    material: null,
    machine: 'SH-1060SE',
    nRunValue: 1,
    isMySetup: false,
    isWaste: false,
    isLaminate: false,
    isPalletLoading: false,
    isSetupOnly: false,
    isNewDie: null,
    hasPertinax: null,
    orderNumber: null,
    sourceType: 'csv_import' as const,
    ocrConfidence: null,
    shiftNumber: null,
    operator: null,
    notes: null,
  };
}
