import layout from './layout.json';
import { inkBox, normalize, thicken } from './glyph';
import { minutes, type WorksheetHeader, type WorksheetRow } from '../../shared/worksheet';

export type Field = keyof WorksheetRow | keyof WorksheetHeader;
export type ReadRow = { value: WorksheetRow; uncertain: Field[]; included: boolean; checked: boolean };
export interface Scan {
  header: WorksheetHeader;
  uncertain: Field[];
  rows: ReadRow[];
  sha256: string;
  previews: Blob[];
}

export function materialName(index: number, sides: number) {
  const name = ['Хартия', 'Картон', 'Микровелпапе', 'Велпапе', 'Мукава'][index];
  if (!name || sides < -1) return '';
  if (sides === -1) return name;
  if (index === 4 && sides === 0) return 'Мукава каширана';
  if (index === 2 || index === 3) return name + (sides ? ' 2х' : '') + ' каширано';
  return '';
}

type Predict = (pixels: Float32Array[], letter: boolean) => Promise<{ char: string; score: number }>;
type Boxes = number[][];

export async function recognize(
  ink: Uint8Array,
  scale: number,
  predict: Predict,
  materials: readonly { id: string; name: string }[]
) {
  function reader(offset: number) {
    const uncertain = new Set<Field>();
    let used = false;
    let confidence = 1;
    const crop = (rect: number[]) => inkBox(ink, layout.width * scale, scale, rect, offset);
    function marks(field: Field, boxes: Boxes, individual?: Field[]) {
      return boxes.map((rect, i) => {
        const { ratio } = crop(rect);
        if (ratio > 0.015) used = true;
        if (ratio > 0.015 && ratio < 0.095) uncertain.add(individual?.[i] ?? field);
        return ratio >= 0.07;
      });
    }
    function choice(field: Field, boxes: Boxes) {
      const flags = marks(field, boxes);
      if (flags.filter(Boolean).length > 1 || uncertain.has(field)) {
        uncertain.add(field);
        return -2;
      }
      return flags.indexOf(true);
    }
    async function read(field: Field, boxes: Boxes, length?: number) {
      let result = '';
      for (const rect of boxes) {
        const { ratio, data, width } = crop(rect);
        if (ratio < 0.012) {
          result += ' ';
          continue;
        }
        used = true;
        const letter = field === 'prefix';
        const inputs = [normalize(data, width, true)];
        if (!letter) {
          const { mask, stride } = thicken(data, width, ratio < 0.3 ? 2 : 1);
          inputs.push(...[18, 20, 22].map((n) => normalize(mask, stride, false, n)));
        }
        const { char, score } = await predict(inputs, letter);
        confidence = Math.min(confidence, score);
        if (letter || ratio < 0.045 || score < 0.95 || ratio > 0.62) uncertain.add(field);
        result += char;
      }
      // Едноцифрен час в дясното квадратче и две изрично написани минути.
      if ((field === 'setup' || field === 'run') && /^ \d{3}$/.test(result)) {
        uncertain.add(field);
        return '0' + result.slice(1);
      }
      const text = result.trim();
      if (text.includes(' ') || (text && length && text.length !== length)) uncertain.add(field);
      return text.replaceAll(' ', '?');
    }
    return {
      marks,
      choice,
      read,
      uncertain,
      get used() {
        return used;
      },
      get confidence() {
        return uncertain.size ? Math.min(confidence, 0.8) : confidence;
      },
    };
  }
  const h = reader(0);
  const date = await h.read('date', layout.header.date, 8);
  if (date.slice(4) !== String(new Date().getFullYear())) h.uncertain.add('date');
  const header = {
    date: date.length === 8 ? date.slice(4) + '-' + date.slice(2, 4) + '-' + date.slice(0, 2) : '',
    operator: ['С.Г.', 'Г.И.'][h.choice('operator', layout.header.operator)] ?? '',
    shift: ['1', '2'][h.choice('shift', layout.header.shift)] ?? '',
  };
  const rows: ReadRow[] = [];
  const boxes = layout.row;
  for (let i = 0; i < 6; i++) {
    const r = reader(i * layout.pitch);
    const clock = async (field: 'run' | 'setup') => {
      const raw = await r.read(field, boxes[field], 4);
      return raw.length === 4 ? raw.slice(0, 2) + ':' + raw.slice(2) : raw;
    };
    const mat = r.choice('materialId', boxes.material);
    const sides = r.choice('materialId', boxes.sides);
    const material = materialName(mat, sides);
    const complexity = r.choice('complexity', boxes.complexity);
    const [newDie, pertinax, pallet, laminate, waste, setupOnly] = r.marks('newDie', boxes.flags, [
      'newDie',
      'pertinax',
      'pallet',
      'laminate',
      'waste',
      'setupOnly',
    ]);
    const setup = await clock('setup');
    const value: WorksheetRow = {
      line: i + 1,
      order: await r.read('order', boxes.order),
      mount: await r.read('mount', boxes.mount),
      prefix: await r.read('prefix', boxes.prefix),
      die: await r.read('die', boxes.die),
      materialId: materials.find((m) => m.name.toLowerCase() === material.toLowerCase())?.id ?? '',
      items: await r.read('items', boxes.items),
      sheets: await r.read('sheets', boxes.sheets),
      setupSheets: await r.read('setupSheets', boxes.setupSheets),
      setup,
      run: await clock('run'),
      complexity: ['standard', 'complex'][complexity] ?? '',
      newDie: !!newDie,
      pertinax: !!pertinax,
      pallet: !!pallet,
      laminate: !!laminate,
      waste: !!waste,
      setupOnly: !!setupOnly,
      mySetup: !!minutes(setup),
      confidence: Math.min(h.confidence, r.confidence),
    };
    rows.push({ value, uncertain: [...r.uncertain], included: r.used, checked: false });
  }
  return { rows, header, uncertain: [...h.uncertain] };
}
