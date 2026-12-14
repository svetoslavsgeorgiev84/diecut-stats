import type { Pool } from 'pg';
import { describe, expect, it } from 'vitest';
import { listCatalogs } from '../../src/repositories/catalogs';

describe('catalog ordering', () => {
  it('returns materials by weight and preferred operators before alphabetically sorted others', async () => {
    const materialRows = [
      { id: 'm-extra-z', name: 'Целофан' },
      { id: 'm-heavy', name: 'Мукава каширана' },
      { id: 'm-corrugated-double', name: 'Велпапе 2х каширано' },
      { id: 'm-craft', name: 'Картон крафт' },
      { id: 'm-corrugated-laminated', name: 'Велпапе каширано' },
      { id: 'm-double-micro', name: 'Микровелпапе 2х каширано' },
      { id: 'm-tape-cardboard', name: 'Картон с тиксо' },
      { id: 'm-corrugated', name: 'Велпапе' },
      { id: 'm-laminated-micro', name: 'Микровелпапе каширано' },
      { id: 'm-paper', name: 'Хартия' },
      { id: 'm-cardboard', name: 'Картон' },
      { id: 'm-micro', name: 'Микровелпапе' },
      { id: 'm-board', name: 'Мукава' },
    ];
    const operatorRows = [
      { id: 'operator-old', code: 'OP-1', displayName: 'Стар оператор', defaultShift: null },
      { id: 'operator-gi', code: 'Г.И.', displayName: 'Г.И.', defaultShift: null },
      { id: 'operator-sg', code: 'С.Г.', displayName: 'С.Г.', defaultShift: null },
      { id: 'operator-ab', code: 'OP-2', displayName: 'А.Б.', defaultShift: null },
    ];
    const client = {
      query: async (statement: string) => ({
        rows: statement.includes('FROM public.materials')
          ? materialRows
          : statement.includes('FROM public.operators')
            ? operatorRows
            : [],
      }),
      release: () => undefined,
    };
    const pool = { connect: async () => client } as unknown as Pool;

    const catalogs = await listCatalogs('admin', pool);

    expect(catalogs.materials.map((material) => material.name)).toEqual([
      'Хартия',
      'Картон',
      'Картон крафт',
      'Картон с тиксо',
      'Микровелпапе',
      'Микровелпапе каширано',
      'Микровелпапе 2х каширано',
      'Велпапе',
      'Велпапе каширано',
      'Велпапе 2х каширано',
      'Мукава',
      'Мукава каширана',
      'Целофан',
    ]);
    expect(catalogs.operators.map((operator) => operator.displayName)).toEqual([
      'С.Г.',
      'Г.И.',
      'А.Б.',
      'Стар оператор',
    ]);
  });
});
