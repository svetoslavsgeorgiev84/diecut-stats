import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FilterState, LoadState, Locale } from './types/production';
import { TRANSLATIONS } from './i18n/translations';
import { parseProductionCsv } from './utils/csvParser';
import { computeAggregatedMetrics, filterRecords } from './utils/metrics';
import { Header } from './components/Header';
import { FileUploadBar } from './components/FileUploadBar';
import { EmptyState } from './components/EmptyState';
import { WarningsPanel } from './components/WarningsPanel';
import { FilterBar } from './components/FilterBar';
import { KpiGrid } from './components/KpiGrid';
import { ChartsSection } from './components/ChartsSection';
import { RecordsTable } from './components/RecordsTable';
import './App.css';

const LOCALE_STORAGE_KEY = 'diecut-stats.locale';

const INITIAL_FILTERS: FilterState = {
  startDate: '',
  endDate: '',
  machine: '',
  material: '',
  searchQuery: '',
};

function getInitialLocale(): Locale {
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'bg' || saved === 'en') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'bg';
}

export default function App() {
  const [locale, setLocale] = useState<Locale>(getInitialLocale);
  const [loadState, setLoadState] = useState<LoadState>({ status: 'idle' });
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);

  const t = TRANSLATIONS[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t.appTitle;
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage write errors
    }
  }, [locale, t.appTitle]);

  const handleFileSelected = useCallback((file: File) => {
    setLoadState({ status: 'loading', fileName: file.name });

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const outcome = parseProductionCsv(content, file.name);
      if (!outcome.ok) {
        setLoadState({
          status: 'error',
          fileName: file.name,
          error: outcome.error,
        });
        return;
      }

      setFilters(INITIAL_FILTERS);
      setLoadState({
        status: 'ready',
        dataset: outcome.dataset,
      });
    };

    reader.onerror = () => {
      setLoadState({
        status: 'error',
        fileName: file.name,
        error: { code: 'FILE_READ_ERROR' },
      });
    };

    reader.readAsText(file, 'UTF-8');
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS);
  }, []);

  const filteredRecords = useMemo(() => {
    if (loadState.status !== 'ready') {
      return [];
    }
    return filterRecords(loadState.dataset.records, filters);
  }, [loadState, filters]);

  const aggregatedMetrics = useMemo(
    () => computeAggregatedMetrics(filteredRecords),
    [filteredRecords]
  );

  return (
    <div className="app-shell">
      <Header locale={locale} onLocaleChange={setLocale} t={t} />

      <main className="app-main">
        <FileUploadBar
          loadState={loadState}
          locale={locale}
          t={t}
          onFileSelected={handleFileSelected}
        />

        {loadState.status === 'error' && (
          <section className="error-card" role="alert">
            <h2 className="error-title">
              {t.errorMessages[loadState.error.code]} ({loadState.fileName})
            </h2>
            {loadState.error.missingColumns && loadState.error.missingColumns.length > 0 && (
              <ul className="error-missing-list">
                {loadState.error.missingColumns.map((colKey) => (
                  <li key={colKey}>{t.columns[colKey]}</li>
                ))}
              </ul>
            )}
          </section>
        )}

        {loadState.status === 'idle' && <EmptyState t={t} />}

        {loadState.status === 'ready' && (
          <>
            <WarningsPanel
              warnings={loadState.dataset.warnings}
              locale={locale}
              t={t}
            />

            <FilterBar
              filters={filters}
              availableMachines={loadState.dataset.availableMachines}
              availableMaterials={loadState.dataset.availableMaterials}
              minDateIso={loadState.dataset.minDateIso}
              maxDateIso={loadState.dataset.maxDateIso}
              totalRows={loadState.dataset.totalDataRows}
              filteredRows={filteredRecords.length}
              locale={locale}
              t={t}
              onChange={setFilters}
              onReset={handleResetFilters}
            />

            <KpiGrid metrics={aggregatedMetrics} locale={locale} t={t} />

            <ChartsSection records={filteredRecords} locale={locale} t={t} />

            <RecordsTable
              records={filteredRecords}
              searchQuery={filters.searchQuery}
              onSearchChange={(searchQuery) =>
                setFilters((prev) => ({ ...prev, searchQuery }))
              }
              onResetFilters={handleResetFilters}
              locale={locale}
              t={t}
            />
          </>
        )}
      </main>

      <footer className="app-footer">
        <p>{t.footerNotice}</p>
      </footer>
    </div>
  );
}
