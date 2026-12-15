import { formatHoursAsClock } from '../i18n/formatters';
import { TRANSLATIONS } from '../i18n/translations';
import type { Locale, NormalizedProductionRecord } from '../types/production';

const UTF8_BOM = '\uFEFF';

const CSV_HEADERS: readonly string[] = [
  'Тираж №',
  'Дата',
  'Поръчка №',
  'Машина',
  'Процес',
  'Материал',
  'Тираж (листи)',
  'Изделия на лист',
  'Общо изделия',
  'Тиражно време',
  'Отчетно време',
  'N – Тираж №',
  'Настройка от мен',
  'Ламинат',
  'Палетно зареждане',
  'Отпадна',
  'Оператор',
  'Смяна',
  'Щанца №',
  'Сложност',
  'Нова щанца',
  'Пертинакс',
  'Бележки',
];

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatDateDdMmYyyy(record: NormalizedProductionRecord): string {
  if (record.dateIso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(record.dateIso);
    if (match && match[1] && match[2] && match[3]) {
      return `${match[3]}.${match[2]}.${match[1]}`;
    }
  }
  if (record.date && !Number.isNaN(record.date.getTime())) {
    const day = String(record.date.getDate()).padStart(2, '0');
    const month = String(record.date.getMonth() + 1).padStart(2, '0');
    const year = String(record.date.getFullYear()).padStart(4, '0');
    return `${day}.${month}.${year}`;
  }
  return '';
}

function formatNumericCell(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '';
  }
  return String(value);
}

function formatStrictCheckmarkCell(value: boolean): string {
  return value ? '☑' : '';
}

function formatTriStateCell(value: boolean | null, locale: Locale): string {
  if (value === null) {
    return '';
  }
  const t = TRANSLATIONS[locale];
  return value ? t.indicatorTrue : t.indicatorFalse;
}

function recordToCsvRow(record: NormalizedProductionRecord, locale: Locale): readonly string[] {
  const t = TRANSLATIONS[locale];
  const complexity =
    record.dieComplexity === null ? '' : t.dieComplexityLabels[record.dieComplexity];

  return [
    record.runNumberRaw ?? '',
    formatDateDdMmYyyy(record),
    record.orderNumber ?? '',
    record.machine ?? '',
    record.processName ?? '',
    record.material ?? '',
    formatNumericCell(record.sheets),
    formatNumericCell(record.itemsPerSheet),
    formatNumericCell(record.computedItems),
    formatHoursAsClock(record.runDurationHours, ''),
    formatHoursAsClock(record.reportedDurationHours, ''),
    formatNumericCell(record.nRunValue),
    formatStrictCheckmarkCell(record.isMySetup),
    formatStrictCheckmarkCell(record.isLaminate),
    formatStrictCheckmarkCell(record.isPalletLoading),
    formatStrictCheckmarkCell(record.isWaste),
    record.operator ?? '',
    record.shiftNumber === null ? '' : String(record.shiftNumber),
    record.dieNumber ?? '',
    complexity,
    formatTriStateCell(record.isNewDie, locale),
    formatTriStateCell(record.hasPertinax, locale),
    record.notes ?? '',
  ];
}

export function exportRecordsToCsv(
  records: readonly NormalizedProductionRecord[],
  locale: Locale
): string {
  const headerLine = CSV_HEADERS.map(escapeCsvCell).join(',');
  const dataLines = records.map((record) =>
    recordToCsvRow(record, locale).map(escapeCsvCell).join(',')
  );
  return UTF8_BOM + [headerLine, ...dataLines].join('\r\n');
}

export function buildCsvExportFilename(now: Date = new Date()): string {
  const year = String(now.getFullYear()).padStart(4, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `diecut-stats-export-${year}-${month}-${day}.csv`;
}

export function downloadRecordsCsv(
  records: readonly NormalizedProductionRecord[],
  locale: Locale,
  now: Date = new Date()
): void {
  const csvContent = exportRecordsToCsv(records, locale);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = buildCsvExportFilename(now);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
