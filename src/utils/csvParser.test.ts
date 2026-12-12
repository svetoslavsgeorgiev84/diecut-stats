import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseProductionCsv, repairCp1251Utf8Mojibake } from './csvParser';

const fixture = readFileSync(new URL('../test/fixtures/production-v1.csv', import.meta.url), 'utf8');

function parsedRecords() {
  const outcome = parseProductionCsv(fixture, 'production-v1.csv');
  if (!outcome.ok) {
    throw new Error(`Fixture failed to parse: ${JSON.stringify(outcome.error)}`);
  }
  return outcome.dataset;
}

describe('v1.6 CSV characterization', () => {
  it('skips blank-date rows and retains invalid nonblank dates with a warning', () => {
    const dataset = parsedRecords();

    expect(dataset.records.map((record) => record.runNumberRaw)).toEqual([
      'RUN-INVALID',
      'RUN-SETUP',
      'RUN-VALID',
    ]);
    expect(dataset.records[0]?.dateIso).toBeNull();
    expect(dataset.warnings).toContainEqual(
      expect.objectContaining({ rowNumber: 3, columnKey: 'date', reasonCode: 'INVALID_DATE' })
    );
  });

  it('parses comma and dot number formats and clock or decimal durations', () => {
    const { records } = parsedRecords();

    expect(records[0]).toMatchObject({
      sheets: 1234.5,
      itemsPerSheet: 2.5,
      runDurationHours: 1.5,
      reportedDurationHours: 2,
    });
    expect(records[2]).toMatchObject({
      sheets: 1234.5,
      itemsPerSheet: 4,
      runDurationHours: 0.5,
      reportedDurationHours: 1.5,
    });
  });

  it('treats a blank-sheet row with a valid date as setup-only', () => {
    const record = parsedRecords().records[1];

    expect(record).toMatchObject({
      dateIso: '2026-03-16',
      sheets: null,
      isSetupOnly: true,
    });
  });

  it('accepts only the exact v1.6 checkmark and extracts setup time by row type', async () => {
    const { records } = parsedRecords();
    const { extractSetupDurationHours } = await import('./metrics');

    expect(records.map((record) => [record.isMySetup, record.isWaste, record.isLaminate, record.isPalletLoading])).toEqual([
      [true, true, false, false],
      [true, false, false, false],
      [false, false, false, false],
    ]);
    expect(records.map(extractSetupDurationHours)).toEqual([0.5, 1, null]);
  });

  it('keeps new-die and pertinax CSV indicators tri-state', () => {
    const csv = [
      'Тиражи №,дата,Тираж (листи),Тиражно време,Изделия на лист,Материал,Машина,n – тираж №,Настройка от мен,Нова щанца,Пертинакс',
      'RUN-TRUE,2027-01-03,100,1,2,Картон,SH-1060SE,1,,☑,☐',
      'RUN-FALSE,2027-01-04,100,1,2,Картон,SH-1060SE,1,,☐,☑',
      'RUN-UNKNOWN,2027-01-05,100,1,2,Картон,SH-1060SE,1,,?,',
    ].join('\n');
    const outcome = parseProductionCsv(csv, 'indicators.csv');
    if (!outcome.ok) throw new Error(`Indicator fixture failed to parse: ${JSON.stringify(outcome.error)}`);

    expect(outcome.dataset.records.map((record) => [record.isNewDie, record.hasPertinax])).toEqual([
      [true, false],
      [false, true],
      [null, null],
    ]);
  });
});

describe('CSV text encoding recovery', () => {
  it('repairs double-encoded Cyrillic while preserving valid Bulgarian and Latin text', () => {
    expect(repairCp1251Utf8Mojibake('РљР°СЂС‚РѕРЅ')).toBe('Картон');
    expect(repairCp1251Utf8Mojibake('Велпапе 2х каширано')).toBe('Велпапе 2х каширано');
    expect(repairCp1251Utf8Mojibake('SH-1060SE')).toBe('SH-1060SE');
  });

  it('repairs mojibake in material, machine, and order number fields', () => {
    const csv = [
      'Тиражи №,дата,Поръчка №,Тираж (листи),Тиражно време,Изделия на лист,Материал,Машина,n – тираж №,Настройка от мен',
      'RUN-MOJIBAKE,2027-01-03,РљР°СЂС‚РѕРЅ,100,1,2,РљР°СЂС‚РѕРЅ,РљР°СЂС‚РѕРЅ,1,',
    ].join('\n');
    const outcome = parseProductionCsv(csv, 'mojibake.csv');
    if (!outcome.ok) throw new Error(`Mojibake fixture failed to parse: ${JSON.stringify(outcome.error)}`);

    expect(outcome.dataset.records[0]).toMatchObject({
      orderNumber: 'Картон',
      material: 'Картон',
      machine: 'Картон',
    });
  });
});
