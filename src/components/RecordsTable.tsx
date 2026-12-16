import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Locale, NormalizedProductionRecord, UserRole } from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';
import type { MachineColorEntry } from '../utils/machineColors';
import {
  formatDate,
  formatHoursAsClock,
  formatInteger,
} from '../i18n/formatters';
import { downloadRecordsCsv } from '../utils/csvExport';

interface RecordsTableProps {
  readonly records: readonly NormalizedProductionRecord[];
  readonly role: UserRole | null;
  readonly pageResetKey?: number;
  readonly onEditRecord?: (record: NormalizedProductionRecord) => void;
  readonly onDeleteRecord?: (record: NormalizedProductionRecord) => void;
  readonly onExportCsv?: () => void;
  readonly machineColorMap: ReadonlyMap<string, MachineColorEntry>;
  readonly searchQuery: string;
  readonly onSearchChange: (query: string) => void;
  readonly onResetFilters: () => void;
  readonly locale: Locale;
  readonly t: TranslationDictionary;
}

const PAGE_SIZE = 50;

export function getSafeRecordsPage(page: number, recordCount: number): number {
  const totalPages = Math.max(1, Math.ceil(recordCount / PAGE_SIZE));
  return Math.min(Math.max(1, page), totalPages);
}

function getMachineRowStyle(
  machine: string | null,
  machineColorMap: ReadonlyMap<string, MachineColorEntry>
): CSSProperties | undefined {
  const colors = machine ? machineColorMap.get(machine) : undefined;
  if (!colors) {
    return undefined;
  }

  return {
    '--row-bg': colors.rowBackgroundColor,
    '--row-hover-bg': colors.rowHoverBackgroundColor,
  } as CSSProperties;
}

export function RecordsTable({
  records,
  role,
  pageResetKey = 0,
  onEditRecord,
  onDeleteRecord,
  onExportCsv,
  machineColorMap,
  searchQuery,
  onSearchChange,
  onResetFilters,
  locale,
  t,
}: RecordsTableProps) {
  const [page, setPage] = useState<number>(1);
  const isAdmin = role === 'admin';
  const searchPlaceholder =
    role === 'admin' ? t.tableSearchPlaceholder : t.tableSearchPlaceholderGuest;

  useEffect(() => {
    setPage(1);
  }, [pageResetKey]);

  useEffect(() => {
    setPage((current) => getSafeRecordsPage(current, records.length));
  }, [records.length]);

  const safePage = getSafeRecordsPage(page, records.length);
  const totalPages = Math.max(1, Math.ceil(records.length / PAGE_SIZE));
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const endIndex = Math.min(startIndex + PAGE_SIZE, records.length);
  const pageRecords = records.slice(startIndex, endIndex);

  const showingText = t.tableShowingRange
    .replace('{from}', formatInteger(records.length === 0 ? 0 : startIndex + 1, locale))
    .replace('{to}', formatInteger(endIndex, locale))
    .replace('{total}', formatInteger(records.length, locale));
  const formattedCount = formatInteger(records.length, locale);
  const exportTooltip = t.exportCsvTooltip.replace('{count}', formattedCount);

  return (
    <section className="table-card" aria-label={t.tableTitle}>
      <div className="table-header">
        <div>
          <h2 className="section-title">{t.tableTitle}</h2>
        </div>

        <div className="table-controls">
          <input
            type="search"
            className="filter-input table-search"
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {isAdmin && (
            <button
              type="button"
              className="secondary-btn export-csv-btn"
              disabled={records.length === 0}
              title={exportTooltip}
              aria-label={exportTooltip}
              onClick={() => (onExportCsv ? onExportCsv() : downloadRecordsCsv(records, locale))}
            >
              {t.exportCsvButton} ({formattedCount})
            </button>
          )}
        </div>
      </div>

      {records.length === 0 ? (
        <div className="no-results-box">
          <h3>{t.noFilterResultsTitle}</h3>
          <p>{t.noFilterResultsDescription}</p>
          <button type="button" className="secondary-btn" onClick={onResetFilters}>
            {t.resetFilters}
          </button>
        </div>
      ) : (
        <div className="table-scroll">
            <table className="records-table">
              <thead>
                <tr>
                  <th>{t.columns.runNumber}</th>
                  <th>{t.columns.date}</th>
                  {isAdmin && <th>{t.columns.orderNumber}</th>}
                  <th className="num-col">{t.columns.sheets}</th>
                  <th className="num-col">{t.columns.runDuration}</th>
                  <th className="num-col">{t.columns.reportedDuration}</th>
                  <th className="num-col">{t.columns.itemsPerSheet}</th>
                  <th className="num-col">{t.columns.totalItemsFormula}</th>
                  <th className="num-col">{t.columns.speedFormula}</th>
                  <th>{t.columns.material}</th>
                  <th className="die-tool-heading">
                    <span>{t.dieNumberLabel}</span>
                    <span>{t.dieComplexityLabel}</span>
                  </th>
                  <th>{t.columns.process}</th>
                  <th>{t.columns.machine}</th>
                  <th className="center-col">{t.columns.isNewDie}</th>
                  <th className="center-col">{t.columns.hasPertinax}</th>
                  {/* <th className="num-col">{t.columns.nRunCount}</th> */}
                  <th className="center-col">{t.columns.mySetup}</th>
                  {/* <th className="center-col">{t.columns.waste}</th> */}
                  <th className="center-col">{t.columns.laminate}</th>
                  <th className="center-col">{t.columns.palletLoading}</th>
                  {isAdmin && <th>{t.tableActions}</th>}
                </tr>
              </thead>
              <tbody>
                {pageRecords.map((rec) => {
                  const editLabel = t.editRecord + ' ' + (rec.runNumberRaw ?? t.unknownValue);
                  const deleteLabel = t.deleteRecord + ' ' + (rec.runNumberRaw ?? t.unknownValue);
                  return (
                  <tr key={rec.id} style={getMachineRowStyle(rec.machine, machineColorMap)}>
                    <td>{rec.runNumberRaw ?? t.unknownValue}</td>
                    <td className="nowrap">{formatDate(rec.date, locale, t.unknownValue)}</td>
                    {isAdmin && <td>{rec.orderNumber ?? t.unknownValue}</td>}
                    <td className="num-col">
                      {rec.isSetupOnly ? (
                        <span className="setup-only-pill">{t.badgeSetupOnly}</span>
                      ) : (
                        formatInteger(rec.sheets, locale, t.unknownValue)
                      )}
                    </td>
                    <td className="num-col nowrap">
                      {formatHoursAsClock(rec.runDurationHours, t.unknownValue)}
                    </td>
                    <td className="num-col nowrap">
                      {formatHoursAsClock(rec.reportedDurationHours, t.unknownValue)}
                      {isAdmin && rec.setupMinutes != null && <div><small>
                        {locale === 'bg' ? 'Подг.' : 'Setup'} {formatHoursAsClock(rec.setupMinutes / 60, t.unknownValue)}
                        {rec.setupSheets != null && ' · ' + rec.setupSheets + (locale === 'bg' ? ' л.' : ' sheets')}
                      </small></div>}
                    </td>
                    <td className="num-col">
                      {formatInteger(rec.itemsPerSheet, locale, t.unknownValue)}
                    </td>
                    <td className="num-col">
                      {formatInteger(rec.computedItems, locale, t.unknownValue)}
                    </td>
                    <td className="num-col">
                      {formatInteger(rec.rowSpeedSheetsPerHour, locale, t.unknownValue)}
                    </td>
                    <td>{rec.material ?? t.unknownValue}</td>
                    <td className="die-tool-cell">
                      <span className="die-tool-number">{rec.dieNumber ?? t.unknownValue}</span>
                      <span className={`die-complexity-pill ${rec.dieComplexity === 'complex' ? 'die-complexity-pill-complex' : ''}`}>
                        {rec.dieComplexity === null ? t.unknownValue : t.dieComplexityLabels[rec.dieComplexity]}
                      </span>
                    </td>
                    <td>{rec.processName ?? t.unknownValue}</td>
                    <td className="nowrap">{rec.machine ?? t.unknownValue}</td>
                    <td className="center-col">
                      {rec.isNewDie === true ? '✓' : '—'}
                    </td>
                    <td className="center-col">
                      {rec.hasPertinax === true ? '✓' : '—'}
                    </td>
                    {/* <td className="num-col">
                      {formatInteger(rec.nRunValue, locale, t.unknownValue)}
                    </td> */}
                    <td className="center-col">{rec.isMySetup ? '☑' : t.unknownValue}</td>
                    {/* <td className="center-col">{rec.isWaste ? '☑' : t.unknownValue}</td> */}
                    <td className="center-col">{rec.isLaminate ? '☑' : t.unknownValue}</td>
                    <td className="center-col">{rec.isPalletLoading ? '☑' : t.unknownValue}</td>
                    {isAdmin && (
                      <td className="record-actions-cell">
                        <div className="record-actions">
                          <button
                            type="button"
                            className="record-action-btn"
                            aria-label={editLabel}
                            title={editLabel}
                            onClick={() => onEditRecord?.(rec)}
                          >
                            {t.editRecord}
                          </button>
                          <button
                            type="button"
                            className="record-action-btn record-action-delete"
                            aria-label={deleteLabel}
                            title={deleteLabel}
                            onClick={() => onDeleteRecord?.(rec)}
                          >
                            {t.deleteRecord}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                  );
                })}
              </tbody>
            </table>
        </div>
      )}

          {records.length > 0 && (
            <div className="pagination-bar">
            <span className="pagination-info">{showingText}</span>
            <div className="pagination-buttons">
              <button
                type="button"
                className="secondary-btn"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {t.tablePrevPage}
              </button>
              <span className="pagination-page-indicator">
                {formatInteger(safePage, locale)} / {formatInteger(totalPages, locale)}
              </span>
              <button
                type="button"
                className="secondary-btn"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                {t.tableNextPage}
              </button>
            </div>
            </div>
          )}
    </section>
  );
}
