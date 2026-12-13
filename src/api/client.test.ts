import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createSession,
  fetchCatalogs,
  fetchProductionRuns,
  getCurrentSession,
  loadSessionFromStorage,
  logout,
  saveSessionToStorage,
  type ApiProductionRunDto,
} from './client';
import type { AuthSession } from '../types/production';

const session: AuthSession = {
  token: 'signed-session-token',
  role: 'guest',
  expiresAt: '2027-01-01T00:00:00.000Z',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function runDto(overrides: Partial<ApiProductionRunDto> = {}): ApiProductionRunDto {
  return {
    id: 'run-1',
    rowNumber: 1,
    runNumberRaw: 'RUN-1',
    rawDate: '2027-01-03',
    dateIso: '2027-01-03',
    monthKey: '2027-01',
    processId: 'process-1',
    processCode: 'die_cutting',
    processName: 'Щанцоване',
    machineId: 'machine-1',
    machine: 'SH-1060SE',
    materialId: 'material-1',
    material: 'Картон',
    dieNumber: null,
    dieComplexity: null,
    operatorId: null,
    operator: null,
    sheets: 100,
    runDurationHours: 1,
    reportedDurationHours: 1.25,
    itemsPerSheet: 2,
    computedItems: 200,
    rowSpeedSheetsPerHour: 100,
    nRunValue: 1,
    isMySetup: false,
    isWaste: false,
    isLaminate: false,
    isPalletLoading: false,
    isSetupOnly: false,
    isNewDie: null,
    hasPertinax: null,
    shiftNumber: null,
    sourceType: 'csv_import',
    ocrConfidence: null,
    notes: null,
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('browser API client', () => {
  it('creates a server-backed session without storing the PIN', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(session));
    vi.stubGlobal('fetch', fetchMock);

    await expect(createSession('secret-pin')).resolves.toEqual(session);

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/login', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ pin: 'secret-pin' }),
    }));
  });

  it('validates a stored bearer session and preserves its token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      role: 'guest',
      expiresAt: session.expiresAt,
    }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getCurrentSession(session)).resolves.toEqual(session);
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/session', expect.objectContaining({
      headers: expect.objectContaining({ Authorization: `Bearer ${session.token}` }),
    }));
  });

  it('stores only the bearer session fields in session storage', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      },
    });

    saveSessionToStorage(session);

    const serialized = Array.from(values.values())[0] ?? '';
    expect(JSON.parse(serialized)).toEqual(session);
    expect(serialized).not.toContain('pin');
    expect(loadSessionFromStorage()).toEqual(session);
  });

  it('maps API records while keeping the guest projection free of order numbers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      records: [runDto()],
      totalRows: 1,
      minDateIso: '2027-01-03',
      maxDateIso: '2027-01-03',
      warnings: [],
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchProductionRuns({}, session);

    expect(fetchMock).toHaveBeenCalledWith('/api/runs', expect.objectContaining({
      headers: expect.objectContaining({ Authorization: `Bearer ${session.token}` }),
    }));
    expect(result.records[0]).toMatchObject({
      id: 'run-1',
      date: new Date('2027-01-03T00:00:00'),
      processId: 'process-1',
      isNewDie: null,
      hasPertinax: null,
    });
    expect(result.records[0]).not.toHaveProperty('orderNumber');
  });

  it('loads catalogs and clears server-backed sessions through the API', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ processes: [], machines: [], materials: [], operators: [] }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchCatalogs(session)).resolves.toEqual({
      processes: [], machines: [], materials: [], operators: [],
    });
    await expect(logout(session)).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/catalogs');
    expect(fetchMock.mock.calls[1]).toEqual(['/api/auth/logout', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ Authorization: `Bearer ${session.token}` }),
    })]);
  });

  it('returns a generic error for unauthorized requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: 'Forbidden internals' }, 401));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchCatalogs(session)).rejects.toMatchObject({ status: 401, message: 'Request failed.' });
  });
});
