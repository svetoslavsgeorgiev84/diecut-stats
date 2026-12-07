import { useRef } from 'react';
import type { ChangeEvent } from 'react';
import type { LoadState, Locale, UserRole } from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';
import { formatInteger } from '../i18n/formatters';

interface FileUploadBarProps {
  readonly loadState: LoadState;
  readonly locale: Locale;
  readonly t: TranslationDictionary;
  readonly role: UserRole | null;
  readonly hasLocalCache: boolean;
  readonly onFileSelected: (file: File) => void;
  readonly onDownloadEncrypted: () => void;
  readonly onClearLocalCache: () => void;
}

export function FileUploadBar({
  loadState,
  locale,
  t,
  role,
  hasLocalCache,
  onFileSelected,
  onDownloadEncrypted,
  onClearLocalCache,
}: FileUploadBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleButtonClick = () => {
    inputRef.current?.click();
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onFileSelected(file);
    }
    event.target.value = '';
  };

  const isLoaded = loadState.status === 'ready';

  return (
    <section className="upload-bar" aria-label={t.chooseCsvButton}>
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
          onClick={handleButtonClick}
          disabled={loadState.status === 'loading'}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          <span>{isLoaded ? t.replaceCsvButton : t.chooseCsvButton}</span>
        </button>

        {role === 'admin' && isLoaded && (
          <button
            type="button"
            className="secondary-btn"
            onClick={onDownloadEncrypted}
          >
            {t.downloadEncryptedButton}
          </button>
        )}

        {hasLocalCache && isLoaded && (
          <button
            type="button"
            className="secondary-btn"
            onClick={onClearLocalCache}
          >
            {t.clearLocalCacheButton}
          </button>
        )}

        {loadState.status === 'loading' && (
          <span className="status-pill status-loading" role="status">
            {t.loadingFile} ({loadState.fileName})
          </span>
        )}
      </div>

      {loadState.status === 'ready' && (
        <div className="file-meta-grid">
          <div className="file-meta-item">
            <span className="file-meta-label">{t.loadedFileLabel}:</span>
            <strong className="file-meta-value" title={loadState.dataset.fileName}>
              {loadState.dataset.fileName}
            </strong>
          </div>
          <div className="file-meta-item">
            <span className="file-meta-label">{t.rowsReadLabel}:</span>
            <strong className="file-meta-value">
              {formatInteger(loadState.dataset.totalDataRows, locale)}
            </strong>
          </div>
          {loadState.dataset.warnings.length > 0 && (
            <div className="file-meta-item">
              <span className="file-meta-label">{t.warningsCountLabel}:</span>
              <strong className="file-meta-value text-warning">
                {formatInteger(loadState.dataset.warnings.length, locale)}
              </strong>
            </div>
          )}
        </div>
      )}
    </section>
  );
}