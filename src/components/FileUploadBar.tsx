import { useRef } from 'react';
import type { ChangeEvent } from 'react';
import type { Locale } from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';
import type { ApiImportSummary } from '../api/client';
import { formatDate, formatDecimal, formatInteger } from '../i18n/formatters';

interface FileUploadBarProps {
  readonly locale: Locale;
  readonly t: TranslationDictionary;
  readonly isUploading: boolean;
  readonly summary: ApiImportSummary | null;
  readonly error: string;
  readonly onFileSelected: (file: File) => void;
}

export function FileUploadBar({
  locale,
  t,
  isUploading,
  summary,
  error,
  onFileSelected,
}: FileUploadBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) onFileSelected(file);
    event.target.value = '';
  };

  return (
    <section className="upload-bar" aria-label={t.uploadCsvButton}>
      <div className="upload-controls">
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="visually-hidden"
          onChange={handleInputChange}
        />
        <button
          type="button"
          className="primary-btn"
          onClick={() => inputRef.current?.click()}
          disabled={isUploading}
        >
          {isUploading ? t.uploadingCsv : t.uploadCsvButton}
        </button>
      </div>

      {error && <p className="pin-gate-error" role="alert">{error}</p>}

      {summary && (
        <div className="file-meta-grid" role="status" aria-label={t.importSummaryTitle}>
          <strong className="file-meta-value">{t.importSummaryTitle}: {summary.fileName}</strong>
          <span>{t.importParsedRows}: {formatInteger(summary.parsedRows, locale)}</span>
          <span>{t.importInsertedRows}: {formatInteger(summary.insertedRows, locale)}</span>
          <span>{t.importSkippedRows}: {formatInteger(summary.skippedRows, locale)}</span>
          <span>{t.importWarningCount}: {formatInteger(summary.warningCount, locale)}</span>
          <span>
            {t.importDateRange}:{' '}
            {summary.minDateIso && summary.maxDateIso
              ? `${formatDate(new Date(`${summary.minDateIso}T00:00:00`), locale)} – ${formatDate(new Date(`${summary.maxDateIso}T00:00:00`), locale)}`
              : t.unknownValue}
          </span>
          <span>{t.importTotalSheets}: {formatInteger(summary.totalSheets, locale)}</span>
          <span>{t.importRunHours}: {formatDecimal(summary.totalProductionHours, locale, 2)}</span>
          <span>
            {t.importWeightedSpeed}:{' '}
            {summary.weightedSpeed === null ? t.unknownValue : formatDecimal(summary.weightedSpeed, locale, 2)}
          </span>
          {summary.duplicate && <span>{t.importDuplicate}</span>}
        </div>
      )}
    </section>
  );
}
