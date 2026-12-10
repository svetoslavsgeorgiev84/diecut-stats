import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppPage, AuthSession, FilterState, LoadState, Locale } from './types/production';
import { TRANSLATIONS } from './i18n/translations';
import { parseProductionCsv } from './utils/csvParser';
import { calculateMetrics, filterRecords } from './utils/metrics';
import { buildMachineColorMap } from './utils/machineColors';
import type { MachineColorEntry } from './utils/machineColors';
import {
  clearCachedArchiveFromLocalStorage,
  decryptCsvArchive,
  encryptCsvArchive,
  getRoleFromSession,
  loadCachedArchiveFromLocalStorage,
  loadSessionFromStorage,
  saveCachedArchiveToLocalStorage,
  saveSessionToStorage,
} from './utils/cryptoArchive';
import { Header } from './components/Header';
import { FileUploadBar } from './components/FileUploadBar';
import { EmptyState } from './components/EmptyState';
import { WarningsPanel } from './components/WarningsPanel';
import { FilterBar } from './components/FilterBar';
import { KpiGrid } from './components/KpiGrid';
import { RecordsTable } from './components/RecordsTable';
import { PinGateModal } from './components/PinGateModal';
import { CreditsPhotoModal } from './components/CreditsPhotoModal';
import './App.css';

const PlanningPage = lazy(async () => {
  const module = await import('./components/PlanningPage');
  return { default: module.PlanningPage };
});
const ChartsSection = lazy(async () => {
  const module = await import('./components/ChartsSection');
  return { default: module.ChartsSection };
});

const LOCALE_STORAGE_KEY = 'diecut-stats.locale';
const CREDITS_NAMES = 'Svetoslav Georgiev, Gemini Hydrogen & GPT Luna';

function createDefaultFilters(
  minDateIso: string | null,
  maxDateIso: string | null
): FilterState {
  return {
    startDate: minDateIso ?? '',
    endDate: maxDateIso ?? '',
    machine: '',
    material: '',
    searchQuery: '',
  };
}

const INITIAL_FILTERS = createDefaultFilters(null, null);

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

function parsePageFromHash(hash: string): AppPage | null {
  if (hash === '#/planning') {
    return 'planning';
  }
  if (hash === '#/data') {
    return 'data';
  }
  if (hash === '#/analytics') {
    return 'analytics';
  }
  return null;
}

interface RawCsvSource {
  readonly csvText: string;
  readonly fileName: string;
}

export default function App() {
  const [locale, setLocale] = useState<Locale>(getInitialLocale);
  const [activePage, setActivePage] = useState<AppPage>(() =>
    parsePageFromHash(window.location.hash) ?? 'analytics'
  );
  const [authSession, setAuthSession] = useState<AuthSession | null>(loadSessionFromStorage);
  const [loadState, setLoadState] = useState<LoadState>({ status: 'idle' });
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [hasLocalCache, setHasLocalCache] = useState<boolean>(
    () => loadCachedArchiveFromLocalStorage() !== null
  );
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [isCreditsPhotoOpen, setIsCreditsPhotoOpen] = useState<boolean>(false);

  const rawCsvRef = useRef<RawCsvSource | null>(null);
  const t = TRANSLATIONS[locale];
  const role = getRoleFromSession(authSession);

  useEffect(() => {
    const syncPageFromHash = () => {
      const page = parsePageFromHash(window.location.hash);
      if (page !== null) {
        setActivePage(page);
        return;
      }

      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}#/analytics`
      );
      setActivePage('analytics');
    };

    syncPageFromHash();
    window.addEventListener('hashchange', syncPageFromHash);
    return () => window.removeEventListener('hashchange', syncPageFromHash);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t.appTitle;
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage write errors
    }
  }, [locale, t.appTitle]);

  const handleUnlocked = useCallback((session: AuthSession) => {
    saveSessionToStorage(session);
    setAuthSession(session);
  }, []);

  const closeCreditsPhoto = useCallback(() => {
    setIsCreditsPhotoOpen(false);
  }, []);

  useEffect(() => {
    if (!authSession) {
      return;
    }

    let cancelled = false;

    const loadInitialDataset = async () => {
      // 1. Try locally cached encrypted archive in localStorage first
      const cachedEnvelope = loadCachedArchiveFromLocalStorage();
      if (cachedEnvelope !== null) {
        try {
          const decrypted = await decryptCsvArchive(cachedEnvelope, authSession);
          if (cancelled) {
            return;
          }
          const outcome = parseProductionCsv(decrypted.csvText, decrypted.fileName);
          if (outcome.ok) {
            rawCsvRef.current = {
              csvText: decrypted.csvText,
              fileName: decrypted.fileName,
            };
            setFilters(
              createDefaultFilters(
                outcome.dataset.minDateIso,
                outcome.dataset.maxDateIso
              )
            );
            setHasLocalCache(true);
            setLoadState({ status: 'ready', dataset: outcome.dataset });
            return;
          }
        } catch {
          clearCachedArchiveFromLocalStorage();
          if (!cancelled) {
            setHasLocalCache(false);
          }
        }
      }

      // 2. Fallback to pre-encrypted public/tiraji.enc hosted alongside the app
      try {
        const response = await fetch('./tiraji.enc', { cache: 'no-cache' });
        if (!response.ok) {
          if (!cancelled) {
            rawCsvRef.current = null;
            setLoadState({ status: 'idle' });
          }
          return;
        }
        const encText = await response.text();
        if (cancelled) {
          return;
        }
        const decrypted = await decryptCsvArchive(encText, authSession);
        if (cancelled) {
          return;
        }
        const outcome = parseProductionCsv(decrypted.csvText, decrypted.fileName);
        if (outcome.ok) {
          rawCsvRef.current = {
            csvText: decrypted.csvText,
            fileName: decrypted.fileName,
          };
          setFilters(
            createDefaultFilters(
              outcome.dataset.minDateIso,
              outcome.dataset.maxDateIso
            )
          );
          setHasLocalCache(false);
          setLoadState({ status: 'ready', dataset: outcome.dataset });
        }
      } catch {
        if (!cancelled) {
          rawCsvRef.current = null;
          setLoadState({ status: 'idle' });
        }
      }
    };

    void loadInitialDataset();

    return () => {
      cancelled = true;
    };
  }, [authSession, reloadNonce]);

  const handleFileSelected = useCallback(
    (file: File) => {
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

        rawCsvRef.current = {
          csvText: content,
          fileName: file.name,
        };
        setFilters(
          createDefaultFilters(
            outcome.dataset.minDateIso,
            outcome.dataset.maxDateIso
          )
        );
        setLoadState({
          status: 'ready',
          dataset: outcome.dataset,
        });

        const adminPin =
          authSession && authSession.role === 'admin' ? authSession.pin : null;
        void encryptCsvArchive(content, file.name, adminPin)
          .then((serialized) => {
            saveCachedArchiveToLocalStorage(serialized);
            setHasLocalCache(true);
          })
          .catch(() => {
            // Ignore local cache encryption errors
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
    },
    [authSession]
  );

  const handleDownloadEncrypted = useCallback(() => {
    const source = rawCsvRef.current;
    if (!source || !authSession || authSession.role !== 'admin') {
      return;
    }

    void encryptCsvArchive(source.csvText, source.fileName, authSession.pin).then(
      (serialized) => {
        const blob = new Blob([serialized], {
          type: 'application/json;charset=utf-8',
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'tiraji.enc';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
    );
  }, [authSession]);

  const handleClearLocalCache = useCallback(() => {
    clearCachedArchiveFromLocalStorage();
    rawCsvRef.current = null;
    setHasLocalCache(false);
    setFilters(INITIAL_FILTERS);
    setReloadNonce((n) => n + 1);
  }, []);

  const handleResetFilters = useCallback(() => {
    if (loadState.status === 'ready') {
      setFilters(
        createDefaultFilters(
          loadState.dataset.minDateIso,
          loadState.dataset.maxDateIso
        )
      );
      return;
    }
    setFilters(INITIAL_FILTERS);
  }, [loadState]);

  const filteredRecords = useMemo(() => {
    if (loadState.status !== 'ready') {
      return [];
    }
    return filterRecords(loadState.dataset.records, filters, role === 'admin');
  }, [loadState, filters, role]);

  const machineColorMap = useMemo<ReadonlyMap<string, MachineColorEntry>>(() => {
    if (loadState.status !== 'ready') {
      return new Map<string, MachineColorEntry>();
    }
    return buildMachineColorMap(loadState.dataset.records);
  }, [loadState]);

  const aggregatedMetrics = useMemo(
    () => calculateMetrics(filteredRecords, locale, t.unspecifiedCategory),
    [filteredRecords, locale, t.unspecifiedCategory]
  );

  return (
    <div className="app-shell">
      {authSession === null && (
        <PinGateModal
          locale={locale}
          onLocaleChange={setLocale}
          t={t}
          onUnlocked={handleUnlocked}
        />
      )}

      <div
        className={authSession === null ? 'app-locked-blur' : undefined}
        aria-hidden={authSession === null}
      >
        <Header
          locale={locale}
          activePage={activePage}
          onLocaleChange={setLocale}
          t={t}
        />

        <main className="app-main">
          {role === 'admin' && (
            <FileUploadBar
              loadState={loadState}
              locale={locale}
              t={t}
              role={role}
              hasLocalCache={hasLocalCache}
              onFileSelected={handleFileSelected}
              onDownloadEncrypted={handleDownloadEncrypted}
              onClearLocalCache={handleClearLocalCache}
            />
          )}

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
            activePage === 'planning' ? (
              <Suspense fallback={<div className="module-loading" role="status">{t.planningLoading}</div>}>
                <PlanningPage
                  records={loadState.dataset.records}
                  availableMachines={loadState.dataset.availableMachines}
                  availableMaterials={loadState.dataset.availableMaterials}
                  role={role}
                  locale={locale}
                  t={t}
                />
              </Suspense>
            ) : activePage === 'data' ? (
              <>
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

                <RecordsTable
                  records={filteredRecords}
                  role={role}
                  machineColorMap={machineColorMap}
                  searchQuery={filters.searchQuery}
                  onSearchChange={(searchQuery) =>
                    setFilters((prev) => ({ ...prev, searchQuery }))
                  }
                  onResetFilters={handleResetFilters}
                  locale={locale}
                  t={t}
                />
              </>
            ) : (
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

                <Suspense fallback={<div className="module-loading" role="status">{t.analyticsChartsLoading}</div>}>
                  <ChartsSection
                    records={filteredRecords}
                    machineColorMap={machineColorMap}
                    locale={locale}
                    t={t}
                  />
                </Suspense>

              </>
            )
          )}
        </main>

        <footer className="app-footer">
          <p>
            {t.footerNoticePrefix}
            <button
              type="button"
              className="credits-link-btn"
              onClick={() => setIsCreditsPhotoOpen(true)}
            >
              {CREDITS_NAMES}
            </button>
            {t.footerNoticeSuffix}
          </p>
        </footer>
      </div>
      {isCreditsPhotoOpen && <CreditsPhotoModal onClose={closeCreditsPhoto} />}
    </div>
  );
}
