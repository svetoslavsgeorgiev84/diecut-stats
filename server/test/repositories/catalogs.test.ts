import type { Pool } from 'pg';
import { describe, expect, it } from 'vitest';
import { listCatalogs } from '../../src/repositories/catalogs';

describe('material catalog order', () => {
  it('returns known materials by weight and additional materials in Bulgarian order', async () => {
    const materialRows = [
      { id: 'm-extra-z', name: 'Целофан' },
      { id: 'm-heavy', name: 'Мукава каширана' },
      { id: 'm-craft', name: 'Картон крафт' },
      { id: 'm-extra-v', name: 'Велпапе' },
      { id: 'm-paper', name: 'Хартия' },
      { id: 'm-cardboard', name: 'Картон' },
    ];
    const client = {
      query: async (statement: string) => ({
        rows: statement.includes('FROM public.materials') ? materialRows : [],
      }),
      release: () => undefined,
    };
    const pool = { connect: async () => client } as unknown as Pool;

    const catalogs = await listCatalogs('admin', pool);

    expect(catalogs.materials.map((material) => material.name)).toEqual([
      'Хартия',
      'Картон',
      'Картон крафт',
      'Мукава каширана',
      'Велпапе',
      'Целофан',
    ]);
  });
});
