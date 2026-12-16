export const template = 'SH-1060SE:V2';

export interface WorksheetHeader {
  date: string;
  operator: string;
  shift: string;
}

export interface WorksheetRow {
  line: number;
  order: string;
  mount: string;
  prefix: string;
  die: string;
  materialId: string;
  items: string;
  setupSheets: string;
  setup: string;
  sheets: string;
  run: string;
  complexity: string;
  newDie: boolean;
  pertinax: boolean;
  pallet: boolean;
  laminate: boolean;
  waste: boolean;
  setupOnly: boolean;
  mySetup: boolean;
  confidence: number;
}

export interface WorksheetImport extends WorksheetHeader {
  code: string;
  sha256: string;
  rows: WorksheetRow[];
  reviewed: true;
  acceptDuplicates: boolean;
}

export type ImportOutcome =
  | { status: 'saved'; count: number }
  | { status: 'duplicates'; lines: number[] }
  | { status: 'alreadySaved' | 'invalidCatalog' };

export function orderNumber(row: Pick<WorksheetRow, 'order' | 'mount'>): string {
  return row.order + (row.mount ? ' М' + row.mount : '');
}

export function minutes(time: string): number | null {
  if (!/^\d\d:[0-5]\d$/.test(time)) return null;
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

export function validHeader(header: WorksheetHeader): boolean {
  const { date, operator, shift } = header;
  return (
    typeof date === 'string' &&
    /^[1-9]\d{3}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date &&
    (operator === 'С.Г.' || operator === 'Г.И.') &&
    (shift === '1' || shift === '2')
  );
}

const patterns = {
  order: /^\d{1,6}$/,
  mount: /^\d{0,2}$/,
  prefix: /^[А-ЯD]?$/,
  die: /^\d{0,5}$/,
  materialId: /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i,
  items: /^\d{0,3}$/,
  setupSheets: /^\d{0,3}$/,
  sheets: /^\d{0,5}$/,
  setup: /^(?:\d\d:[0-5]\d)?$/,
  run: /^(?:\d\d:[0-5]\d)?$/,
  complexity: /^(?:standard|complex)?$/,
};
const flags = ['newDie', 'pertinax', 'pallet', 'laminate', 'waste', 'setupOnly', 'mySetup'] as const;

export function invalidFields(row: WorksheetRow): Set<keyof WorksheetRow> {
  const errors = new Set<keyof WorksheetRow>();
  for (const key of Object.keys(patterns) as (keyof typeof patterns)[]) {
    if (typeof row[key] !== 'string' || !patterns[key].test(row[key])) errors.add(key);
  }
  for (const key of flags) if (typeof row[key] !== 'boolean') errors.add(key);
  if (!Number.isInteger(row.line) || row.line < 1 || row.line > 6) errors.add('line');
  if (!Number.isFinite(row.confidence) || row.confidence < 0 || row.confidence > 1) errors.add('confidence');
  if (errors.size) return errors;
  if (row.prefix && !row.die) errors.add('die');
  if (row.items && !Number(row.items)) errors.add('items');
  if ((row.setupOnly || row.setupSheets || row.setup) && !minutes(row.setup)) errors.add('setup');
  if (row.setupOnly) {
    if (row.sheets) errors.add('sheets');
    if (row.run) errors.add('run');
  } else {
    if (!Number(row.sheets)) errors.add('sheets');
    if (!minutes(row.run)) errors.add('run');
  }
  return errors;
}

export function isWorksheet(input: unknown): input is WorksheetImport {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  const sheet = input as WorksheetImport;
  if (
    Object.keys(sheet).length !== 8 ||
    sheet.code !== template ||
    sheet.reviewed !== true ||
    typeof sheet.acceptDuplicates !== 'boolean' ||
    !validHeader(sheet) ||
    typeof sheet.sha256 !== 'string' ||
    !/^[0-9a-f]{64}$/.test(sheet.sha256) ||
    !Array.isArray(sheet.rows) ||
    !sheet.rows.length ||
    sheet.rows.length > 6
  )
    return false;
  const fieldCount = Object.keys(patterns).length + flags.length + 2;
  return (
    sheet.rows.every(
      (row) =>
        row &&
        typeof row === 'object' &&
        !Array.isArray(row) &&
        Object.keys(row).length === fieldCount &&
        !invalidFields(row).size
    ) && new Set(sheet.rows.map((row) => row.line)).size === sheet.rows.length
  );
}
