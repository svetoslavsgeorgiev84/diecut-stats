import { describe, expect, it } from 'vitest';
import type { NormalizedProductionRecord } from '../types/production';
import { buildCsvExportFilename, exportRecordsToCsv } from './csvExport';
import { parseProductionCsv } from './csvParser';

const baseRecord: NormalizedProductionRecord = {
  id: 'run-1',
  rowNumber: 2,
  runNumberRaw: '1042',
  date: new Date('2027-01-15T12:00:00'),
  dateIso: '2027-01-15',
  monthKey: '2027-01',
  orderNumber: 'ORD-2027, "A"',
  sheets: 1500,
  runDurationHours: 1.5,
  reportedDurationHours: 2.25,
  itemsPerSheet: 4,
  computedItems: 6000,
  rowSpeedSheetsPerHour: 1000,
  material: 'Картон 300г',
  materialId: 'mat-1',
  machine: 'SH-1060SE',
  machineId: 'mach-1',
  dieNumber: 'K4128',
  dieComplexity: 'complex',
  processId: 'proc-1',
  processCode: 'die_cutting',
  processName: 'Щанцоване',
  operatorId: 'op-1',
  operator: 'Иван Петров',
  shiftNumber: 2,
  sourceType: 'manual',
  ocrConfidence: null,
  notes: 'Първи ред\nВтори ред с "кавички"',
  nRunValue: 1,
  isMySetup: true,
  isWaste: false,
  isLaminate: true,
  isPalletLoading: false,
  isSetupOnly: false,
  isNewDie: true,
  hasPertinax: false,
};

describe('csvExport', () => {
  it('starts with UTF-8 BOM and formats dates, durations, flags, and nulls', () => {
    const nullRecord: NormalizedProductionRecord = {
      ...baseRecord,
      id: 'run-2',
      runNumberRaw: null,
      date: null,
      dateIso: null,
      monthKey: null,
      orderNumber: null,
      sheets: null,
      runDurationHours: null,
      reportedDurationHours: null,
      itemsPerSheet: null,
      computedItems: null,
      material: null,
      machine: null,
      dieNumber: null,
      dieComplexity: null,
      processName: null,
      operator: null,
      shiftNumber: null,
      notes: null,
      nRunValue: null,
      isMySetup: false,
      isWaste: false,
      isLaminate: false,
      isPalletLoading: false,
      isNewDie: null,
      hasPertinax: null,
    };

    const csv = exportRecordsToCsv([baseRecord, nullRecord], 'bg');

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('15.01.2027');
    expect(csv).toContain('"ORD-2027, ""A"""');
    expect(csv).toContain('"Първи ред\nВтори ред с ""кавички"""');
    expect(csv).toContain('01:30');
    expect(csv).toContain('02:15');
    expect(csv).toContain(',☑,☑,,,Иван Петров,2,K4128,Сложна,Да,Не,');

    const lines = csv.replace(/^\uFEFF/, '').split('\r\n');
    expect(lines[lines.length - 1]).toBe(',,,,,,,,,,,,,,,,,,,,,,');
  });

  it('produces CSV that round-trips cleanly through parseProductionCsv', () => {
    const csv = exportRecordsToCsv([baseRecord], 'bg');
    const parsed = parseProductionCsv(csv, 'export.csv');

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.dataset.warnings).toHaveLength(0);
    expect(parsed.dataset.records).toHaveLength(1);
    expect(parsed.dataset.records[0]).toMatchObject({
      runNumberRaw: '1042',
      dateIso: '2027-01-15',
      orderNumber: 'ORD-2027, "A"',
      machine: 'SH-1060SE',
      processName: 'Щанцоване',
      material: 'Картон 300г',
      sheets: 1500,
      itemsPerSheet: 4,
      computedItems: 6000,
      runDurationHours: 1.5,
      reportedDurationHours: 2.25,
      nRunValue: 1,
      isMySetup: true,
      isLaminate: true,
      isPalletLoading: false,
      isWaste: false,
      isNewDie: true,
      hasPertinax: false,
    });
  });

  it('builds filename with YYYY-MM-DD date', () => {
    expect(buildCsvExportFilename(new Date('2026-12-15T18:30:00'))).toBe(
      'diecut-stats-export-2026-12-15.csv'
    );
  });
});
