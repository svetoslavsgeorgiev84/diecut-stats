import { describe, expect, it, vi } from 'vitest';
import { materialName, recognize } from './recognize';
import layout from './layout.json';
import { template } from '../../shared/worksheet';
import { checkDigitShape, inkBox } from './glyph';

describe('Разчитане на работен лист V2', () => {
  it('намира изместена рамка и не я приема за ръкопис', () => {
    const ink = new Uint8Array(160 * 160);
    const box = [6, 6, 3.5, 6.5];
    const read = () => inkBox(ink, 160, 8, box, 0).ratio;
    for (let y = 55; y <= 107; y++) {
      for (let x = 59; x <= 87; x++) {
        if (x === 59 || x === 87 || y === 55 || y === 107) ink[y * 160 + x] = 255;
      }
    }
    expect(read()).toBe(0);
    for (let y = 64; y < 94; y++) ink.fill(255, y * 160 + 71, y * 160 + 75);
    expect(read()).toBeGreaterThan(0.08);
  });

  it('допълва нула само при празна първа позиция за часа и две написани минути', async () => {
    const width = layout.width * 8;
    const ink = new Uint8Array(width * layout.height * 8);
    for (const [field, positions] of [['run', [1, 2, 3]], ['setup', [0, 1, 2]]] as const) {
      for (const index of positions) {
        const [x, y] = layout.row[field][index]!;
        const start = Math.round(y! * 8 + 12) * width + Math.round(x! * 8 + 10);
        for (let j = 0; j < 20; j++) ink.fill(255, start + j * width, start + j * width + 5);
      }
    }
    const result = await recognize(ink, 8, async () => ({ char: '1', score: 1 }), []);
    expect(result.rows[0]!.value).toMatchObject({ run: '01:11', setup: '111' });
    expect(result.rows[0]!.uncertain).toEqual(expect.arrayContaining(['setup', 'run']));
  });

  it('различава горна примка с опашка от петицата с хоризонтална черта', () => {
    const pixels = new Float32Array(784);
    for (let y = 8; y <= 19; y++) {
      pixels.fill(1, y * 28 + 20, y * 28 + 24);
      if (y <= 12) pixels.fill(1, y * 28 + 4, y * 28 + 8);
    }
    expect(checkDigitShape(pixels, '5')).toBe('9');
    for (let y = 4; y <= 6; y++) pixels.fill(1, y * 28 + 4, y * 28 + 24);
    expect(checkDigitShape(pixels, '5')).toBe('5');
  });

  it('проверява координатите, пропуска празни редове и разделя отметките от цифрите', async () => {
    expect(layout.code).toBe(template);
    const scale = 8,
      width = layout.width * scale;
    const ink = new Uint8Array(width * layout.height * scale);
    const predict = vi.fn(async () => ({ char: '7', score: 0.99 }));
    const read = () => recognize(ink, scale, predict, [{ name: 'Микровелпапе 2х каширано', id: 'material' }]);
    const blank = await read();
    expect(blank.rows).toHaveLength(6);
    expect(blank.rows.some((r) => r.included)).toBe(false);
    expect(predict).not.toHaveBeenCalled();
    function mark(rect: number[], offset = 0) {
      const [x, y, w, h] = rect.map((n) => Math.round(n * scale));
      const center = (y! + offset * scale + Math.floor(h! / 2)) * width + x! + Math.floor(w! / 2);
      for (let j = -5; j <= 5; j++) ink.fill(255, center + j * width - 4, center + j * width + 5);
    }
    mark(layout.header.operator[1]!);
    mark(layout.header.shift[0]!);
    for (const box of [
      layout.row.order[0],
      layout.row.material[2],
      layout.row.sides[1],
      layout.row.flags[0],
      layout.row.flags[3],
    ])
      mark(box!, 5 * layout.pitch);
    const result = await read();
    expect(result.header).toMatchObject({ operator: 'Г.И.', shift: '1' });
    expect(result.rows.filter((r) => r.included).map((r) => r.value.line)).toEqual([6]);
    expect(result.rows[5]!.value).toMatchObject({
      order: '7',
      materialId: 'material',
      newDie: true,
      pertinax: false,
      laminate: true,
      pallet: false,
      setupOnly: false,
      mySetup: false,
    });
    expect(predict).toHaveBeenCalledTimes(1);
    mark(layout.row.material[1]!, 5 * layout.pitch);
    const ambiguous = (await read()).rows[5]!;
    expect(ambiguous.uncertain).toContain('materialId');
    expect(ambiguous.value.materialId).toBe('');
  });

  it('оставя непознатите комбинации за ръчен избор', () => {
    expect(materialName(0, -1)).toBe('Хартия');
    expect(materialName(1, -1)).toBe('Картон');
    expect(materialName(2, 0)).toBe('Микровелпапе каширано');
    expect(materialName(3, 1)).toBe('Велпапе 2х каширано');
    expect(materialName(4, 0)).toBe('Мукава каширана');
    expect(materialName(5, -1)).toBe('');
    expect(materialName(4, 1)).toBe('');
    expect(materialName(1, 0)).toBe('');
  });
});
