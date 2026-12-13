import Papa from 'papaparse';
import type {
  CsvLoadError,
  ExpectedColumnKey,
  NormalizedProductionRecord,
  ParsedCsvDataset,
  ValidationWarning,
} from '../types/production';

const COLUMN_ALIASES: Readonly<Record<ExpectedColumnKey, readonly string[]>> = {
  runNumber: ['тиражи №', 'тираж №', 'тиражи no', 'тиражи #'],
  process: ['процес', 'process'],
  isNewDie: ['нова щанца', 'нова щанцова форма', 'new die'],
  hasPertinax: ['пертинакс', 'има пертинакс', 'pertinax'],
  date: ['дата'],
  orderNumber: ['поръчка №', 'поръчка no', 'поръчка #'],
  sheets: ['тираж (листи)', 'тираж листи'],
  runDuration: ['тиражно време'],
  reportedDuration: ['отчетно време'],
  itemsPerSheet: ['изделия на лист'],
  totalItemsFormula: ['общо изделия'],
  speedFormula: ['скорост (листи/час)', 'скорост листи/час'],
  material: ['материал'],
  machine: ['машина'],
  nRunCount: ['n – тираж №', 'n - тираж №', 'n — тираж №', 'n-тираж №', 'n–тираж №'],
  mySetup: ['настройка от мен'],
  waste: ['отпадна'],
  laminate: ['ламинат'],
  palletLoading: ['палетно зареждане'],
};

const REQUIRED_COLUMNS: readonly ExpectedColumnKey[] = [
  'date',
  'sheets',
  'runDuration',
  'itemsPerSheet',
  'material',
  'machine',
  'nRunCount',
  'mySetup',
];

const CP1251_CONTINUATION_CHARACTERS = [
  '\u0402', '\u0403', '\u201A', '\u0453', '\u201E', '\u2026', '\u2020', '\u2021',
  '\u20AC', '\u2030', '\u0409', '\u2039', '\u040A', '\u040C', '\u040B', '\u040F',
  '\u0452', '\u2018', '\u2019', '\u201C', '\u201D', '\u2022', '\u2013', '\u2014', '\u0098',
  '\u2122', '\u0459', '\u203A', '\u045A', '\u045C', '\u045B', '\u045F', '\u00A0',
  '\u040E', '\u045E', '\u0408', '\u00A4', '\u0490', '\u00A6', '\u00A7', '\u0401',
  '\u00A9', '\u0404', '\u00AB', '\u00AC', '\u00AD', '\u00AE', '\u0407', '\u00B0', '\u00B1',
  '\u0406', '\u0456', '\u0491', '\u00B5', '\u00B6', '\u00B7', '\u0451', '\u2116',
  '\u0454', '\u00BB', '\u0458', '\u0405', '\u0455', '\u0457',
];

const CP1251_CONTINUATION_BYTE_BY_CHARACTER = new Map(
  CP1251_CONTINUATION_CHARACTERS.map((character, index) => [character, index + 0x80])
);

export function repairCp1251Utf8Mojibake(value: string): string {
  let repaired = '';
  let index = 0;

  while (index < value.length) {
    const firstByte = value[index] === 'Р' ? 0xD0 : value[index] === 'С' ? 0xD1 : null;
    const secondByte = CP1251_CONTINUATION_BYTE_BY_CHARACTER.get(value[index + 1] ?? '');

    if (firstByte !== null && secondByte !== undefined) {
      let end = index;
      let decoded = '';
      while (end < value.length) {
        const leadByte = value[end] === 'Р' ? 0xD0 : value[end] === 'С' ? 0xD1 : null;
        const continuationByte = CP1251_CONTINUATION_BYTE_BY_CHARACTER.get(value[end + 1] ?? '');
        if (leadByte === null || continuationByte === undefined) break;

        const codePoint = leadByte === 0xD0
          ? 0x0400 + (continuationByte & 0x3F)
          : 0x0440 + (continuationByte & 0x3F);
        decoded += String.fromCharCode(codePoint);
        end += 2;
      }

      if (end - index >= 4) {
        repaired += decoded;
        index = end;
        continue;
      }
    }

    repaired += value[index];
    index += 1;
  }

  return repaired;
}

function stripBomAndNormalizeSpaces(input: string): string {
  return input
    .replace(/^﻿/, '')
    .replace(/ /g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeHeaderKey(rawHeader: string): string {
  return stripBomAndNormalizeSpaces(rawHeader)
    .toLowerCase()
    .replace(/[–—]/g, '-');
}

function resolveColumnMap(
  headers: readonly string[]
): Partial<Record<ExpectedColumnKey, string>> {
  const normalizedLookup = new Map<string, string>();
  for (const header of headers) {
    const norm = normalizeHeaderKey(header);
    if (norm && !normalizedLookup.has(norm)) {
      normalizedLookup.set(norm, header);
    }
  }

  const resolved: Partial<Record<ExpectedColumnKey, string>> = {};
  (Object.keys(COLUMN_ALIASES) as ExpectedColumnKey[]).forEach((key) => {
    const aliases = COLUMN_ALIASES[key];
    for (const alias of aliases) {
      const normalizedAlias = alias.replace(/[–—]/g, '-');
      const matchedHeader = normalizedLookup.get(normalizedAlias);
      if (matchedHeader !== undefined) {
        resolved[key] = matchedHeader;
        break;
      }
    }
  });

  return resolved;
}

function getCell(
  row: Record<string, string>,
  columnMap: Partial<Record<ExpectedColumnKey, string>>,
  key: ExpectedColumnKey
): string {
  const actualHeader = columnMap[key];
  if (!actualHeader) {
    return '';
  }
  const value = row[actualHeader];
  if (typeof value !== 'string') {
    return '';
  }
  return value.replace(/^﻿/, '').trim();
}

interface ParsedDateResult {
  readonly date: Date | null;
  readonly dateIso: string | null;
  readonly monthKey: string | null;
  readonly isValid: boolean;
}

function parseFlexibleDate(raw: string): ParsedDateResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { date: null, dateIso: null, monthKey: null, isValid: true };
  }

  const cleaned = trimmed.replace(/\s*г\.?$/i, '').trim();

  let year: number | null = null;
  let month: number | null = null;
  let day: number | null = null;

  const isoMatch = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(cleaned);
  if (isoMatch && isoMatch[1] && isoMatch[2] && isoMatch[3]) {
    year = Number.parseInt(isoMatch[1], 10);
    month = Number.parseInt(isoMatch[2], 10);
    day = Number.parseInt(isoMatch[3], 10);
  } else {
    const dmyMatch = /^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/.exec(cleaned);
    if (dmyMatch && dmyMatch[1] && dmyMatch[2] && dmyMatch[3]) {
      day = Number.parseInt(dmyMatch[1], 10);
      month = Number.parseInt(dmyMatch[2], 10);
      year = Number.parseInt(dmyMatch[3], 10);
    }
  }

  if (year === null || month === null || day === null) {
    return { date: null, dateIso: null, monthKey: null, isValid: false };
  }

  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return { date: null, dateIso: null, monthKey: null, isValid: false };
  }

  const candidate = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return { date: null, dateIso: null, monthKey: null, isValid: false };
  }

  const yyyy = String(year).padStart(4, '0');
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');

  return {
    date: candidate,
    dateIso: `${yyyy}-${mm}-${dd}`,
    monthKey: `${yyyy}-${mm}`,
    isValid: true,
  };
}

interface ParsedNumberResult {
  readonly value: number | null;
  readonly error: 'INVALID_NUMBER' | 'NEGATIVE_NUMBER' | null;
}

function parseFlexibleNumber(raw: string): ParsedNumberResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: null, error: null };
  }

  let normalized = trimmed.replace(/[\s ]/g, '');

  const lastComma = normalized.lastIndexOf(',');
  const lastDot = normalized.lastIndexOf('.');
  if (lastComma !== -1 && lastDot !== -1) {
    if (lastComma > lastDot) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    normalized = normalized.replace(',', '.');
  }

  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(normalized)) {
    return { value: null, error: 'INVALID_NUMBER' };
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return { value: null, error: 'INVALID_NUMBER' };
  }

  if (parsed < 0) {
    return { value: null, error: 'NEGATIVE_NUMBER' };
  }

  return { value: parsed, error: null };
}

interface ParsedDurationResult {
  readonly hours: number | null;
  readonly error: 'INVALID_DURATION' | 'NEGATIVE_DURATION' | null;
}

function parseDurationToHours(raw: string): ParsedDurationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { hours: null, error: null };
  }

  if (trimmed.startsWith('-')) {
    return { hours: null, error: 'NEGATIVE_DURATION' };
  }

  const clockMatch = /^(\d{1,3}):(\d{1,2})(?::(\d{1,2}))?$/.exec(trimmed);
  if (clockMatch && clockMatch[1] && clockMatch[2]) {
    const hrs = Number.parseInt(clockMatch[1], 10);
    const mins = Number.parseInt(clockMatch[2], 10);
    const secs = clockMatch[3] ? Number.parseInt(clockMatch[3], 10) : 0;

    if (mins >= 60 || secs >= 60) {
      return { hours: null, error: 'INVALID_DURATION' };
    }

    return {
      hours: hrs + mins / 60 + secs / 3600,
      error: null,
    };
  }

  const numResult = parseFlexibleNumber(trimmed);
  if (numResult.error === 'NEGATIVE_NUMBER') {
    return { hours: null, error: 'NEGATIVE_DURATION' };
  }
  if (numResult.error === 'INVALID_NUMBER' || numResult.value === null) {
    return { hours: null, error: 'INVALID_DURATION' };
  }

  return { hours: numResult.value, error: null };
}

function isStrictCheckmark(raw: string): boolean {
  return raw.trim() === '☑';
}

function parseTriStateIndicator(raw: string): boolean | null {
  const value = raw.trim().toLocaleLowerCase();
  if (value === '☑' || value === 'да' || value === 'yes' || value === 'true' || value === '1') return true;
  if (value === '☐' || value === 'не' || value === 'no' || value === 'false' || value === '0') return false;
  return null;
}

export type ParseCsvOutcome =
  | { readonly ok: true; readonly dataset: ParsedCsvDataset }
  | { readonly ok: false; readonly error: CsvLoadError };

export function parseProductionCsv(csvText: string, fileName: string): ParseCsvOutcome {
  const cleanText = csvText.replace(/^﻿/, '');
  if (!cleanText.trim()) {
    return {
      ok: false,
      error: { code: 'EMPTY_FILE' },
    };
  }

  const parsed = Papa.parse<Record<string, string>>(cleanText, {
    header: true,
    skipEmptyLines: 'greedy',
    delimitersToGuess: [',', ';', '	'],
    transformHeader: (header: string) => stripBomAndNormalizeSpaces(header),
  });

  const headers = parsed.meta.fields ?? [];
  if (headers.length === 0) {
    return {
      ok: false,
      error: { code: 'EMPTY_FILE' },
    };
  }

  const columnMap = resolveColumnMap(headers);
  const missingColumns = REQUIRED_COLUMNS.filter((colKey) => columnMap[colKey] === undefined);

  if (missingColumns.length > 0) {
    return {
      ok: false,
      error: {
        code: 'MISSING_REQUIRED_COLUMNS',
        missingColumns,
      },
    };
  }

  if (parsed.data.length === 0) {
    return {
      ok: false,
      error: { code: 'EMPTY_FILE' },
    };
  }

  const records: NormalizedProductionRecord[] = [];
  const warnings: ValidationWarning[] = [];
  const machineSet = new Set<string>();
  const materialSet = new Set<string>();

  let minDateIso: string | null = null;
  let maxDateIso: string | null = null;

  parsed.data.forEach((rawRow, index) => {
    const csvRowNumber = index + 2;

    const runNumberRaw = getCell(rawRow, columnMap, 'runNumber') || null;
    const dateRaw = getCell(rawRow, columnMap, 'date');

    if (dateRaw === '') { return; }

    const orderNumber = repairCp1251Utf8Mojibake(getCell(rawRow, columnMap, 'orderNumber')) || null;
    const sheetsRaw = getCell(rawRow, columnMap, 'sheets');
    const runDurationRaw = getCell(rawRow, columnMap, 'runDuration');
    const reportedDurationRaw = getCell(rawRow, columnMap, 'reportedDuration');
    const itemsPerSheetRaw = getCell(rawRow, columnMap, 'itemsPerSheet');
    const material = repairCp1251Utf8Mojibake(getCell(rawRow, columnMap, 'material')) || null;
    const machine = repairCp1251Utf8Mojibake(getCell(rawRow, columnMap, 'machine')) || null;
    const processName = getCell(rawRow, columnMap, 'process') || null;
    const newDieRaw = getCell(rawRow, columnMap, 'isNewDie');
    const pertinaxRaw = getCell(rawRow, columnMap, 'hasPertinax');
    const nRunRaw = getCell(rawRow, columnMap, 'nRunCount');
    const mySetupRaw = getCell(rawRow, columnMap, 'mySetup');
    const wasteRaw = getCell(rawRow, columnMap, 'waste');
    const laminateRaw = getCell(rawRow, columnMap, 'laminate');
    const palletLoadingRaw = getCell(rawRow, columnMap, 'palletLoading');

    const dateParsed = parseFlexibleDate(dateRaw);
    if (!dateParsed.isValid) {
      warnings.push({
        id: `w-${csvRowNumber}-date`,
        rowNumber: csvRowNumber,
        columnKey: 'date',
        rawValue: dateRaw,
        reasonCode: 'INVALID_DATE',
      });
    }

    if (dateParsed.dateIso !== null) {
      if (minDateIso === null || dateParsed.dateIso < minDateIso) {
        minDateIso = dateParsed.dateIso;
      }
      if (maxDateIso === null || dateParsed.dateIso > maxDateIso) {
        maxDateIso = dateParsed.dateIso;
      }
    }

    const sheetsParsed = parseFlexibleNumber(sheetsRaw);
    if (sheetsParsed.error !== null) {
      warnings.push({
        id: `w-${csvRowNumber}-sheets`,
        rowNumber: csvRowNumber,
        columnKey: 'sheets',
        rawValue: sheetsRaw,
        reasonCode: sheetsParsed.error,
      });
    }

    const runDurationParsed = parseDurationToHours(runDurationRaw);
    if (runDurationParsed.error !== null) {
      warnings.push({
        id: `w-${csvRowNumber}-runDuration`,
        rowNumber: csvRowNumber,
        columnKey: 'runDuration',
        rawValue: runDurationRaw,
        reasonCode: runDurationParsed.error,
      });
    }

    const reportedDurationParsed = parseDurationToHours(reportedDurationRaw);
    if (reportedDurationParsed.error !== null) {
      warnings.push({
        id: `w-${csvRowNumber}-reportedDuration`,
        rowNumber: csvRowNumber,
        columnKey: 'reportedDuration',
        rawValue: reportedDurationRaw,
        reasonCode: reportedDurationParsed.error,
      });
    }

    const itemsPerSheetParsed = parseFlexibleNumber(itemsPerSheetRaw);
    if (itemsPerSheetParsed.error !== null) {
      warnings.push({
        id: `w-${csvRowNumber}-itemsPerSheet`,
        rowNumber: csvRowNumber,
        columnKey: 'itemsPerSheet',
        rawValue: itemsPerSheetRaw,
        reasonCode: itemsPerSheetParsed.error,
      });
    }

    const nRunParsed = parseFlexibleNumber(nRunRaw);
    if (nRunParsed.error !== null) {
      warnings.push({
        id: `w-${csvRowNumber}-nRunCount`,
        rowNumber: csvRowNumber,
        columnKey: 'nRunCount',
        rawValue: nRunRaw,
        reasonCode: nRunParsed.error,
      });
    }

    const sheets = sheetsParsed.value;
    const runDurationHours = runDurationParsed.hours;
    const reportedDurationHours = reportedDurationParsed.hours;
    const itemsPerSheet = itemsPerSheetParsed.value;
    const nRunValue = nRunParsed.value;

    const isSetupOnly = dateParsed.date !== null && sheets === null && sheetsRaw === '';

    let computedItems: number | null = null;
    if (sheets !== null) {
      if (itemsPerSheet !== null) {
        computedItems = sheets * itemsPerSheet;
      } else if (sheets > 0 && itemsPerSheetParsed.error === null) {
        warnings.push({
          id: `w-${csvRowNumber}-missing-ips`,
          rowNumber: csvRowNumber,
          columnKey: 'itemsPerSheet',
          rawValue: itemsPerSheetRaw,
          reasonCode: 'MISSING_ITEMS_PER_SHEET',
        });
      }
    }

    let rowSpeedSheetsPerHour: number | null = null;
    if (sheets !== null && sheets > 0) {
      if (runDurationHours !== null && runDurationHours > 0) {
        rowSpeedSheetsPerHour = sheets / runDurationHours;
      } else if (runDurationParsed.error === null) {
        warnings.push({
          id: `w-${csvRowNumber}-zero-dur`,
          rowNumber: csvRowNumber,
          columnKey: 'runDuration',
          rawValue: runDurationRaw,
          reasonCode: 'ZERO_DURATION_WITH_SHEETS',
        });
      }
    }

    if (machine !== null) {
      machineSet.add(machine);
    }
    if (material !== null) {
      materialSet.add(material);
    }

    records.push({
      id: `rec-${csvRowNumber}`,
      rowNumber: csvRowNumber,
      runNumberRaw,
      date: dateParsed.date,
      dateIso: dateParsed.dateIso,
      monthKey: dateParsed.monthKey,
      orderNumber,
      sheets,
      runDurationHours,
      reportedDurationHours,
      itemsPerSheet,
      computedItems,
      rowSpeedSheetsPerHour,
      material,
      materialId: null,
      machine,
      machineId: null,
      dieNumber: null,
      dieComplexity: null,
      processId: null,
      processCode: null,
      processName,
      operatorId: null,
      operator: null,
      shiftNumber: null,
      sourceType: 'csv_import',
      ocrConfidence: null,
      notes: null,
      nRunValue,
      isMySetup: isStrictCheckmark(mySetupRaw),
      isWaste: isStrictCheckmark(wasteRaw),
      isLaminate: isStrictCheckmark(laminateRaw),
      isPalletLoading: isStrictCheckmark(palletLoadingRaw),
      isSetupOnly,
      isNewDie: parseTriStateIndicator(newDieRaw),
      hasPertinax: parseTriStateIndicator(pertinaxRaw),
    });
  });

  const availableMachines = Array.from(machineSet).sort((a, b) => a.localeCompare(b, 'bg'));
  const availableMaterials = Array.from(materialSet).sort((a, b) => a.localeCompare(b, 'bg'));

  return {
    ok: true,
    dataset: {
      fileName,
      loadedAt: new Date(),
      totalDataRows: records.length,
      records,
      warnings,
      availableMachines,
      availableMaterials,
      availableProcesses: [],
      minDateIso,
      maxDateIso,
    },
  };
}
