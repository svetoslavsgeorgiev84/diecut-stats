import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import type { NormalizedProductionRecord } from '../types/production';
import { getSafeRecordsPage, RecordsTable } from './RecordsTable';

const record: NormalizedProductionRecord = {
  id: 'run-1',
  rowNumber: 1,
  runNumberRaw: 'RUN-1',
  date: new Date('2027-01-03T00:00:00'),
  dateIso: '2027-01-03',
  monthKey: '2027-01',
  orderNumber: 'ORDER-1',
  sheets: 100,
  runDurationHours: 1,
  reportedDurationHours: 1.25,
  itemsPerSheet: 2,
  computedItems: 200,
  rowSpeedSheetsPerHour: 100,
  material: 'Картон',
  materialId: 'material-1',
  machine: 'SH-1060SE',
  machineId: 'machine-1',
  dieNumber: '4128',
  dieComplexity: 'complex',
  processId: 'process-1',
  processCode: 'die_cutting',
  processName: 'Щанцоване',
  operatorId: null,
  operator: null,
  shiftNumber: null,
  sourceType: 'manual',
  ocrConfidence: null,
  notes: null,
  nRunValue: 1,
  isMySetup: false,
  isWaste: false,
  isLaminate: false,
  isPalletLoading: false,
  isSetupOnly: false,
  isNewDie: true,
  hasPertinax: false,
};

function renderTable(
  role: 'guest' | 'admin',
  records: readonly NormalizedProductionRecord[] = [record]
) {
  return renderToStaticMarkup(
    <RecordsTable
      records={records}
      role={role}
      machineColorMap={new Map()}
      searchQuery=""
      onSearchChange={() => undefined}
      onResetFilters={() => undefined}
      locale="bg"
      t={TRANSLATIONS.bg}
    />
  );
}

describe('v1.6 record-table access', () => {
  it('keeps the active page after a refresh and backs up when the last page becomes empty', () => {
    expect(getSafeRecordsPage(2, 120)).toBe(2);
    expect(getSafeRecordsPage(3, 101)).toBe(3);
    expect(getSafeRecordsPage(3, 100)).toBe(2);
  });

  it('shows guest records without the order column and uses the guest search placeholder', () => {
    const markup = renderTable('guest');

    expect(markup).toContain(TRANSLATIONS.bg.tableTitle);
    expect(markup).toContain('RUN-1');
    expect(markup).toContain(TRANSLATIONS.bg.tableSearchPlaceholderGuest);
    expect(markup).not.toContain(TRANSLATIONS.bg.columns.orderNumber);
    expect(markup).not.toContain('ORDER-1');
    expect(markup).not.toContain(TRANSLATIONS.bg.tableActions);
    expect(markup).not.toContain(TRANSLATIONS.bg.editRecord);
    expect(markup).not.toContain(TRANSLATIONS.bg.deleteRecord);
    expect(markup).not.toContain(TRANSLATIONS.bg.exportCsvButton);
    expect(markup).not.toContain('export-csv-btn');
  });

  it('renders detailed records to admins', () => {
    const markup = renderTable('admin');
    expect(markup).toContain(TRANSLATIONS.bg.tableTitle);
    expect(markup).toContain(TRANSLATIONS.bg.columns.process);
    expect(markup).toContain(TRANSLATIONS.bg.columns.isNewDie);
    expect(markup).toContain(TRANSLATIONS.bg.columns.hasPertinax);
    expect(markup).toContain('Щанцоване');
    expect(markup).toContain(TRANSLATIONS.bg.dieNumberLabel);
    expect(markup).toContain(TRANSLATIONS.bg.dieComplexityLabel);
    expect(markup).toContain('4128');
    expect(markup).toContain(TRANSLATIONS.bg.dieComplexityLabels.complex);
    expect(markup).toContain('die-complexity-pill-complex');
    expect(markup).toContain(TRANSLATIONS.bg.indicatorTrue);
    expect(markup).toContain('<th>' + TRANSLATIONS.bg.tableActions + '</th>');
    expect(markup).toContain('aria-label="' + TRANSLATIONS.bg.editRecord + ' RUN-1"');
    expect(markup).toContain('title="' + TRANSLATIONS.bg.editRecord + ' RUN-1"');
    expect(markup).toContain('aria-label="' + TRANSLATIONS.bg.deleteRecord + ' RUN-1"');
    expect(markup).toContain('title="' + TRANSLATIONS.bg.deleteRecord + ' RUN-1"');
    expect(markup).toContain('>—</td>');
    expect(markup).toContain(TRANSLATIONS.bg.exportCsvButton + ' (1)');
    expect(markup).toContain('title="' + TRANSLATIONS.bg.exportCsvTooltip.replace('{count}', '1') + '"');
    expect(markup).toContain('export-csv-btn');
  });

  it('uses a check only for true die and pertinax values and a dash for false or unknown values', () => {
    const markup = renderTable('admin', [
      { ...record, hasPertinax: true, isNewDie: true },
      { ...record, id: 'run-2', hasPertinax: false, isNewDie: false },
      { ...record, id: 'run-3', hasPertinax: null, isNewDie: null },
    ]);
    const tableRows = Array.from(
      markup.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g),
      (match) => match[1] ?? ''
    );
    const indicatorCells = tableRows.slice(1).map((row) => {
      const cells = Array.from(
        row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g),
        (match) => match[1] ?? ''
      );
      return [
        cells[13]?.replace(/<[^>]*>/g, '') ?? '',
        cells[14]?.replace(/<[^>]*>/g, '') ?? '',
      ];
    });

    expect(indicatorCells).toEqual([
      ['✓', '✓'],
      ['—', '—'],
      ['—', '—'],
    ]);
  });

  it('renders the no-results message outside the horizontal table scroller and disables CSV export', () => {
    const markup = renderTable('admin', []);

    expect(markup).toContain('class="no-results-box"');
    expect(markup).toContain(TRANSLATIONS.bg.noFilterResultsTitle);
    expect(markup).toContain(TRANSLATIONS.bg.noFilterResultsDescription);
    expect(markup).toContain(TRANSLATIONS.bg.resetFilters);
    expect(markup).not.toContain('class="table-scroll"');
    expect(markup).toContain(TRANSLATIONS.bg.exportCsvButton + ' (0)');
    expect(markup).toMatch(/class="[^"]*export-csv-btn[^"]*"[^>]*disabled=""/);
  });
});
