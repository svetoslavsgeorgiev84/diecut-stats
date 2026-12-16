import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../src/app';
import { login, makeApiConfig, makeDependencies } from '../helpers';
import { sampleSheet } from '../worksheetFixture';
import { isWorksheet, orderNumber } from '../../../shared/worksheet';

describe('SH-1060SE V2', () => {
  it('пази номерата като текст и отказва невалидни или непотвърдени данни', () => {
    const sheet = sampleSheet();
    const [row] = sheet.rows;
    expect(isWorksheet(sheet)).toBe(true);
    expect(orderNumber(row)).toBe('007784 М1');
    expect(isWorksheet({ ...sheet, rows: [{ ...row, prefix: 'D' }] })).toBe(true);
    expect(isWorksheet({ ...sheet, rows: [{ ...row, setup: '', setupSheets: '', mySetup: false }] })).toBe(
      true
    );
    expect(isWorksheet({ ...sheet, rows: [{ ...row, setupOnly: true, run: '', sheets: '' }] })).toBe(true);
    for (const bad of [
      { rows: [] },
      { rows: [row, row] },
      { date: '2026-02-29' },
      { shift: '3' },
      { operator: 'x' },
      { sha256: 'bad' },
      { code: 'SH-1060SE' },
      { reviewed: false },
      { photo: 'data:' },
      { rows: [null] },
    ]) {
      expect(isWorksheet({ ...sheet, ...bad })).toBe(false);
    }
    for (const bad of [
      { line: 7 },
      { prefix: 'K' },
      { prefix: 'DD' },
      { order: '1A' },
      { setup: '00:60' },
      { run: '00:00' },
      { run: null },
      { sheets: '0' },
      { setupOnly: true },
      { setup: '' },
      { newDie: null },
      { confidence: 1.02 },
      { machineId: 'x' },
    ]) {
      expect(isWorksheet({ ...sheet, rows: [{ ...row, ...bad }] })).toBe(false);
    }
  });

  it('проверява сесията и входа преди импорта', async () => {
    const importWorksheet = vi.fn(async () => ({ status: 'saved' as const, count: 1 }));
    const app = await buildApp({
      config: makeApiConfig(),
      dependencies: makeDependencies({ importWorksheet }),
    });
    try {
      const guest = await login(app, 'guest-pin');
      const admin = await login(app, 'admin-pin');
      const post = (token?: string, payload: object = sampleSheet()) =>
        app.inject({
          method: 'POST',
          url: '/api/admin/ocr/import',
          payload,
          headers: token ? { authorization: 'Bearer ' + token } : {},
        });
      expect((await post()).statusCode).toBe(401);
      expect((await post(guest.body.token)).statusCode).toBe(403);
      expect((await post(admin.body.token, { ...sampleSheet(), image: 'wrong' })).statusCode).toBe(400);
      expect(importWorksheet).not.toHaveBeenCalled();
      expect((await post(admin.body.token)).statusCode).toBe(201);
      expect(importWorksheet).toHaveBeenCalledExactlyOnceWith(sampleSheet());
    } finally {
      await app.close();
    }
  });

  it('връща 503 за валиден импорт преди миграция 010', async () => {
    const app = await buildApp({
      config: makeApiConfig(),
      dependencies: makeDependencies({ importWorksheet: async () => ({ status: 'schemaNotReady' }) }),
    });
    try {
      const admin = await login(app, 'admin-pin');
      const response = await app.inject({
        method: 'POST',
        url: '/api/admin/ocr/import',
        payload: sampleSheet(),
        headers: { authorization: 'Bearer ' + admin.body.token },
      });
      expect(response.statusCode).toBe(503);
    } finally {
      await app.close();
    }
  });
});
