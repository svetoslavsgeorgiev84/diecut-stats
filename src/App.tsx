import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppPage, AuthSession, FilterState, LoadState, Locale, ManualProductionRunInput, ParsedCsvDataset } from './types/production';
import { TRANSLATIONS } from './i18n/translations';
import { calculateMetrics, filterRecords } from './utils/metrics';
import { buildMachineColorMap } from './utils/machineColors';
import { createDefaultFilters, filtersAfterApiLoad } from './utils/filterState';
import type { MachineColorEntry } from './utils/machineColors';
import {
  ApiError,
  clearSessionFromStorage,
  createManualRun,
  fetchCatalogs,
  fetchProductionRuns,
  getCurrentSession,
  importCsv,
  loadSessionFromStorage,
  logout,
  saveSessionToStorage,
} from './api/client';
import type { ApiCatalogs, ApiImportSummary } from './api/client';
import { Header } from './components/Header';
import { FileUploadBar } from './components/FileUploadBar';
import { WarningsPanel } from './components/WarningsPanel';
import { FilterBar } from './components/FilterBar';
import { KpiGrid } from './components/KpiGrid';
import { RecordsTable } from './components/RecordsTable';
import { PinGateModal } from './components/PinGateModal';
import { ProductionRunForm } from './components/ProductionRunForm';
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

const INITIAL_FILTERS = createDefaultFilters(null, null);

function getInitialLocale(): Locale {
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'bg' || saved === 'en') return saved;
  } catch {
    // Ignore storage access errors.
  }
  return 'bg';
}

function parsePageFromHash(hash: string): AppPage | null {
  if (hash === '#/planning') return 'planning';
  if (hash === '#/data') return 'data';
  if (hash === '#/entry') return 'entry';
  if (hash === '#/analytics') return 'analytics';
  return null;
}

export function resolvePageFromHash(
  hash: string,
  role: AuthSession['role'] | null = null
): { readonly page: AppPage; readonly needsRedirect: boolean } {
  const page = parsePageFromHash(hash);
  return page === null || (page === 'entry' && role !== 'admin')
    ? { page: 'analytics', needsRedirect: true }
    : { page, needsRedirect: false };
}

function uniqueNames(values: readonly (string | null)[]): string[] {
  return Array.from(new Set(values.filter((value): value is string => Boolean(value?.trim()))))
    .sort((left, right) => left.localeCompare(right, 'bg'));
}

function createApiDataset(
  runs: Awaited<ReturnType<typeof fetchProductionRuns>>,
  catalogs: ApiCatalogs
): ParsedCsvDataset {
  return {
    fileName: 'API',
    loadedAt: new Date(),
    totalDataRows: runs.totalRows,
    records: runs.records,
    warnings: runs.warnings,
    availableMachines: catalogs.machines.length > 0
      ? catalogs.machines.map((machine) => machine.name)
      : uniqueNames(runs.records.map((record) => record.machine)),
    availableMaterials: catalogs.materials.length > 0
      ? catalogs.materials.map((material) => material.name)
      : uniqueNames(runs.records.map((record) => record.material)),
    availableProcesses: catalogs.processes.map(({ id, code, name }) => ({ id, code, name })),
    minDateIso: runs.minDateIso,
    maxDateIso: runs.maxDateIso,
  };
}

export default function App() {
  const [locale, setLocale] = useState<Locale>(getInitialLocale);
  const [authSession, setAuthSession] = useState<AuthSession | null>(loadSessionFromStorage);
  const [activePage, setActivePage] = useState<AppPage>(() =>
    resolvePageFromHash(window.location.hash, authSession?.role ?? null).page
  );
  const filterSessionToken = useRef<string | null>(null);
  const [loadState, setLoadState] = useState<LoadState>({ status: 'idle' });
  const [catalogs, setCatalogs] = useState<ApiCatalogs | null>(null);
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [importSummary, setImportSummary] = useState<ApiImportSummary | null>(null);
  const [importError, setImportError] = useState('');
  const [isSavingManualRun, setIsSavingManualRun] = useState(false);
  const [manualRunMessage, setManualRunMessage] = useState('');
  const [manualRunError, setManualRunError] = useState('');
  const [isCreditsPhotoOpen, setIsCreditsPhotoOpen] = useState(false);

  const t = TRANSLATIONS[locale];
  const role = authSession?.role ?? null;

  useEffect(() => {
    const syncPageFromHash = () => {
      const resolution = resolvePageFromHash(window.location.hash, authSession?.role ?? null);
      if (resolution.needsRedirect) {
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${window.location.search}#/analytics`
        );
      }
      setActivePage(resolution.page);
    };

    syncPageFromHash();
    window.addEventListener('hashchange', syncPageFromHash);
    return () => window.removeEventListener('hashchange', syncPageFromHash);
  }, [authSession?.role]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t.appTitle;
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage write errors.
    }
  }, [locale, t.appTitle]);

  const handleUnlocked = useCallback((session: AuthSession) => {
    saveSessionToStorage(session);
    setAuthSession(session);
  }, []);

  const clearExpiredSession = useCallback(() => {
    clearSessionFromStorage();
    setAuthSession(null);
    setCatalogs(null);
    setLoadState({ status: 'idle' });
  }, []);

  useEffect(() => {
    if (!authSession) return;
    const remainingMs = Date.parse(authSession.expiresAt) - Date.now();
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
      clearExpiredSession();
      return;
    }
    const timerId = window.setTimeout(clearExpiredSession, remainingMs);
    return () => window.clearTimeout(timerId);
  }, [authSession, clearExpiredSession]);

  useEffect(() => {
    if (!authSession) {
      setLoadState({ status: 'idle' });
      setCatalogs(null);
      return;
    }

    let cancelled = false;
    setLoadState({ status: 'loading', fileName: 'API' });

    const loadInitialDataset = async () => {
      try {
        const validSession = await getCurrentSession(authSession);
        if (cancelled) return;
        saveSessionToStorage(validSession);
        setAuthSession((current) => current?.token === validSession.token &&
          current.role === validSession.role && current.expiresAt === validSession.expiresAt
          ? current
          : validSession);

        const [runs, catalogData] = await Promise.all([
          fetchProductionRuns({}, validSession),
          fetchCatalogs(validSession),
        ]);
        if (cancelled) return;

        const dataset = createApiDataset(runs, catalogData);
        setCatalogs(catalogData);
        const isFirstLoadForSession = filterSessionToken.current !== validSession.token;
        filterSessionToken.current = validSession.token;
        setFilters((current) => filtersAfterApiLoad(
          current,
          isFirstLoadForSession,
          dataset.minDateIso,
          dataset.maxDateIso
        ));
        setLoadState({ status: 'ready', dataset });
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401) {
          clearExpiredSession();
          return;
        }
        setLoadState({
          status: 'error',
          fileName: 'API',
          error: { code: 'API_LOAD_ERROR' },
        });
      }
    };

    void loadInitialDataset();
    return () => { cancelled = true; };
  }, [authSession, reloadNonce, clearExpiredSession]);

  const handleLogout = useCallback(async () => {
    if (authSession) {
      try {
        await logout(authSession);
      } catch {
        // Clear the browser credential even if the API is currently unavailable.
      }
    }
    clearExpiredSession();
  }, [authSession, clearExpiredSession]);

  const handleFileSelected = useCallback(async (file: File) => {
    if (!authSession || authSession.role !== 'admin') return;
    setIsUploading(true);
    setImportError('');
    setImportSummary(null);
    try {
      const summary = await importCsv(file, authSession);
      setImportSummary(summary);
      setReloadNonce((nonce) => nonce + 1);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) clearExpiredSession();
      else setImportError(t.importUploadError);
    } finally {
      setIsUploading(false);
    }
  }, [authSession, clearExpiredSession, t.importUploadError]);

  const handleManualRun = useCallback(async (input: ManualProductionRunInput) => {
    if (!authSession || authSession.role !== 'admin') return;
    setIsSavingManualRun(true);
    setImportSummary(null);
    setManualRunMessage('');
    setManualRunError('');
    try {
      await createManualRun(input, authSession);
      setManualRunMessage(t.manualRunSaved);
      setReloadNonce((nonce) => nonce + 1);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) clearExpiredSession();
      else setManualRunError(t.manualRunError);
    } finally {
      setIsSavingManualRun(false);
    }
  }, [authSession, clearExpiredSession, t.manualRunError, t.manualRunSaved]);

  const handleResetFilters = useCallback(() => {
    if (loadState.status === 'ready') {
      setFilters(createDefaultFilters(loadState.dataset.minDateIso, loadState.dataset.maxDateIso));
      return;
    }
    setFilters(INITIAL_FILTERS);
  }, [loadState]);

  const filteredRecords = useMemo(() => {
    if (loadState.status !== 'ready') return [];
    return filterRecords(loadState.dataset.records, filters, role === 'admin');
  }, [loadState, filters, role]);

  const machineColorMap = useMemo<ReadonlyMap<string, MachineColorEntry>>(() => {
    if (loadState.status !== 'ready') return new Map<string, MachineColorEntry>();
    return buildMachineColorMap(loadState.dataset.records);
  }, [loadState]);

  const aggregatedMetrics = useMemo(
    () => calculateMetrics(filteredRecords, locale, t.unspecifiedCategory),
    [filteredRecords, locale, t.unspecifiedCategory]
  );
  const dataWarnings = importSummary?.warnings ?? (
    loadState.status === 'ready' ? loadState.dataset.warnings : []
  );

  const closeCreditsPhoto = useCallback(() => setIsCreditsPhotoOpen(false), []);

  return (
    <div className="app-shell">
      {authSession === null && (
        <PinGateModal locale={locale} onLocaleChange={setLocale} t={t} onUnlocked={handleUnlocked} />
      )}

      <div className={authSession === null ? 'app-locked-blur' : undefined} aria-hidden={authSession === null}>
        <Header
          locale={locale}
          activePage={activePage}
          onLocaleChange={setLocale}
          t={t}
          role={role}
          onLogout={() => { void handleLogout(); }}
        />

        <main className="app-main">
          {activePage === 'entry' && role === 'admin' && (
            <FileUploadBar
              locale={locale}
              t={t}
              isUploading={isUploading}
              summary={importSummary}
              error={importError}
              onFileSelected={(file) => { void handleFileSelected(file); }}
            />
          )}
          {activePage === 'entry' && role === 'admin' && dataWarnings.length > 0 && (
            <WarningsPanel warnings={dataWarnings} locale={locale} t={t} />
          )}
          {activePage === 'entry' && role === 'admin' && catalogs && (
            <ProductionRunForm
              catalogs={catalogs}
              locale={locale}
              t={t}
              isSaving={isSavingManualRun}
              message={manualRunMessage}
              error={manualRunError}
              onSubmit={handleManualRun}
            />
          )}
          {loadState.status === 'loading' && <div className="module-loading" role="status">{t.planningLoading}</div>}

          {loadState.status === 'error' && (
            <section className="error-card" role="alert">
              <h2 className="error-title">{t.errorMessages[loadState.error.code]}</h2>
            </section>
          )}

          {loadState.status === 'ready' && activePage === 'planning' && (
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
          )}

          {loadState.status === 'ready' && activePage === 'data' && (
            <>
              <FilterBar
                filters={filters}
                availableMachines={loadState.dataset.availableMachines}
                availableMaterials={loadState.dataset.availableMaterials}
                availableProcesses={loadState.dataset.availableProcesses}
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
                onSearchChange={(searchQuery) => setFilters((prev) => ({ ...prev, searchQuery }))}
                onResetFilters={handleResetFilters}
                locale={locale}
                t={t}
              />
            </>
          )}

          {loadState.status === 'ready' && activePage === 'analytics' && (
            <>
              {role === 'admin' && loadState.dataset.warnings.length > 0 && (
                <WarningsPanel warnings={loadState.dataset.warnings} locale={locale} t={t} />
              )}
              <FilterBar
                filters={filters}
                availableMachines={loadState.dataset.availableMachines}
                availableMaterials={loadState.dataset.availableMaterials}
                availableProcesses={loadState.dataset.availableProcesses}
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
          )}
        </main>

        <footer className="app-footer">
          <p>
            {t.footerNoticePrefix}
            <button type="button" className="credits-link-btn" onClick={() => setIsCreditsPhotoOpen(true)}>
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
