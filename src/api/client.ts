import type { ImportOutcome, WorksheetImport } from '../../shared/worksheet';
import type {
  AuthSession,
  DieComplexity,
  ManualProductionRunInput,
  NormalizedProductionRecord,
  ValidationWarning,
} from '../types/production';

export interface ApiProductionFilters {
  readonly startDate?: string;
  readonly endDate?: string;
  readonly machineId?: string;
  readonly materialId?: string;
  readonly processId?: string;
  readonly isNewDie?: boolean;
  readonly hasPertinax?: boolean;
  readonly search?: string;
}

export type UpdateProductionRunInput = Omit<ManualProductionRunInput, 'processId' | 'reportedRunCount'>;

export interface ApiProductionRunDto {
  readonly id: string;
  readonly rowNumber: number | null;
  readonly runNumberRaw: string | null;
  readonly rawDate: string | null;
  readonly dateIso: string | null;
  readonly monthKey: string | null;
  readonly processId: string;
  readonly processCode: string;
  readonly processName: string;
  readonly machineId: string;
  readonly machine: string;
  readonly materialId: string | null;
  readonly material: string | null;
  readonly dieNumber: string | null;
  readonly dieComplexity: DieComplexity | null;
  readonly operatorId: string | null;
  readonly operator: string | null;
  readonly shiftNumber: 1 | 2 | null;
  readonly sheets: number | null;
  readonly runDurationHours: number | null;
  readonly reportedDurationHours: number | null;
  readonly itemsPerSheet: number | null;
  readonly computedItems: number | null;
  readonly rowSpeedSheetsPerHour: number | null;
  readonly nRunValue: number | null;
  readonly isMySetup: boolean;
  readonly isWaste: boolean;
  readonly isLaminate: boolean;
  readonly isPalletLoading: boolean;
  readonly isSetupOnly: boolean;
  readonly isNewDie: boolean | null;
  readonly hasPertinax: boolean | null;
  readonly sourceType: 'csv_import' | 'manual' | 'ocr';
  readonly setupSheets?: number | null;
  readonly setupMinutes?: number | null;
  readonly ocrConfidence: number | null;
  readonly notes: string | null;
  readonly orderNumber?: string | null;
}

export interface ApiProductionRunListResponse {
  readonly records: readonly ApiProductionRunDto[];
  readonly totalRows: number;
  readonly minDateIso: string | null;
  readonly maxDateIso: string | null;
  readonly warnings: readonly ValidationWarning[];
}

export interface ApiCatalogs {
  readonly processes: readonly {
    readonly id: string;
    readonly code: string;
    readonly name: string;
    readonly measurementUnit: string;
  }[];
  readonly machines: readonly {
    readonly id: string;
    readonly processId: string;
    readonly name: string;
    readonly supportsPalletLoading: boolean | null;
    readonly supportsWaste: boolean | null;
    readonly sortOrder: number;
  }[];
  readonly materials: readonly { readonly id: string; readonly name: string }[];
  readonly operators: readonly {
    readonly id: string;
    readonly code: string;
    readonly displayName: string;
    readonly defaultShift: 1 | 2 | null;
  }[];
}

export interface ApiImportSummary {
  readonly fileName: string;
  readonly sourceSha256: string;
  readonly parsedRows: number;
  readonly insertedRows: number;
  readonly skippedRows: number;
  readonly warningCount: number;
  readonly minDateIso: string | null;
  readonly maxDateIso: string | null;
  readonly totalSheets: number;
  readonly totalProductionHours: number;
  readonly weightedSpeed: number | null;
  readonly duplicate: boolean;
  readonly dryRun: boolean;
  readonly warnings: readonly ValidationWarning[];
}

export class ApiError extends Error {
  constructor(readonly status: number, message = 'Request failed.') {
    super(message);
    this.name = 'ApiError';
  }
}

async function requestJson<T>(
  path: string,
  options: {
    readonly method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    readonly session?: AuthSession;
    readonly body?: string;
    readonly headers?: Readonly<Record<string, string>>;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = { ...options.headers };
  if (options.session) headers.Authorization = `Bearer ${options.session.token}`;
  if (options.body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    ...(options.body === undefined ? {} : { body: options.body }),
  });
  if (!response.ok) throw new ApiError(response.status);
  if (response.status === 204) return undefined as T;
  try {
    return await response.json() as T;
  } catch {
    throw new ApiError(response.status);
  }
}

function isSession(value: unknown): value is AuthSession {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.token === 'string' && candidate.token.length > 0 &&
    (candidate.role === 'guest' || candidate.role === 'admin') &&
    typeof candidate.expiresAt === 'string' && Number.isFinite(Date.parse(candidate.expiresAt));
}

export async function createSession(pin: string): Promise<AuthSession> {
  const response = await requestJson<unknown>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
  if (!isSession(response)) throw new ApiError(500);
  return response;
}

export async function getCurrentSession(session: AuthSession): Promise<AuthSession> {
  const response = await requestJson<unknown>('/api/auth/session', { session });
  if (typeof response !== 'object' || response === null) throw new ApiError(500);
  const candidate = response as Record<string, unknown>;
  if ((candidate.role !== 'guest' && candidate.role !== 'admin') ||
      typeof candidate.expiresAt !== 'string' || !Number.isFinite(Date.parse(candidate.expiresAt))) {
    throw new ApiError(500);
  }
  return { token: session.token, role: candidate.role, expiresAt: candidate.expiresAt };
}

export async function logout(session: AuthSession): Promise<void> {
  await requestJson<void>('/api/auth/logout', { method: 'POST', session });
}

export async function fetchProductionRuns(
  filters: ApiProductionFilters,
  session: AuthSession
): Promise<Omit<ApiProductionRunListResponse, 'records'> & { readonly records: readonly NormalizedProductionRecord[] }> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  const queryString = query.size > 0 ? `?${query.toString()}` : '';
  const result = await requestJson<ApiProductionRunListResponse>(`/api/runs${queryString}`, { session });
  const records = result.records.map((dto): NormalizedProductionRecord => {
    const date = dto.dateIso === null ? null : new Date(`${dto.dateIso}T00:00:00`);
    const base: NormalizedProductionRecord = {
      id: dto.id,
      rowNumber: dto.rowNumber,
      runNumberRaw: dto.runNumberRaw,
      date,
      dateIso: dto.dateIso,
      monthKey: dto.monthKey,
      sheets: dto.sheets,
      runDurationHours: dto.runDurationHours,
      reportedDurationHours: dto.reportedDurationHours,
      itemsPerSheet: dto.itemsPerSheet,
      computedItems: dto.computedItems,
      rowSpeedSheetsPerHour: dto.rowSpeedSheetsPerHour,
      material: dto.material,
      materialId: dto.materialId,
      dieNumber: dto.dieNumber,
      dieComplexity: dto.dieComplexity,
      machine: dto.machine,
      machineId: dto.machineId,
      processId: dto.processId,
      processCode: dto.processCode,
      processName: dto.processName,
      operatorId: dto.operatorId,
      operator: dto.operator,
      shiftNumber: dto.shiftNumber,
      sourceType: dto.sourceType,
      ocrConfidence: dto.ocrConfidence,
      notes: dto.notes,
      nRunValue: dto.nRunValue,
      isMySetup: dto.isMySetup,
      isWaste: dto.isWaste,
      isLaminate: dto.isLaminate,
      isPalletLoading: dto.isPalletLoading,
      isSetupOnly: dto.isSetupOnly,
      isNewDie: dto.isNewDie,
      hasPertinax: dto.hasPertinax,
    };
    return session.role === 'admin'
      ? { ...base, orderNumber: dto.orderNumber ?? null, setupSheets: dto.setupSheets, setupMinutes: dto.setupMinutes }
      : base;
  });
  return { ...result, records };
}

export async function fetchCatalogs(session: AuthSession): Promise<ApiCatalogs> {
  return requestJson<ApiCatalogs>('/api/catalogs', { session });
}

export async function createManualRun(
  input: ManualProductionRunInput,
  session: AuthSession
): Promise<{ readonly id: string }> {
  return requestJson('/api/runs', { method: 'POST', session, body: JSON.stringify(input) });
}

export async function updateProductionRun(
  id: string,
  payload: UpdateProductionRunInput,
  session: AuthSession
): Promise<void> {
  await requestJson<void>(`/api/production-runs/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    session,
    body: JSON.stringify(payload),
  });
}

export async function deleteProductionRun(id: string, session: AuthSession): Promise<void> {
  await requestJson<void>(`/api/production-runs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    session,
  });
}

export function importWorksheet(sheet: WorksheetImport, session: AuthSession): Promise<ImportOutcome> {
  return requestJson('/api/admin/ocr/import', { method: 'POST', session, body: JSON.stringify(sheet) });
}

export async function importCsv(file: File, session: AuthSession): Promise<ApiImportSummary> {
  return requestJson<ApiImportSummary>('/api/admin/import-csv', {
    method: 'POST',
    session,
    body: await file.text(),
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'X-File-Name': encodeURIComponent(file.name),
    },
  });
}

const SESSION_STORAGE_KEY = 'diecut-stats.session';

export function loadSessionFromStorage(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isSession(parsed) || Date.parse(parsed.expiresAt) <= Date.now()) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveSessionToStorage(session: AuthSession): void {
  try {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Keep the active session in memory if browser storage is restricted.
  }
}

export function clearSessionFromStorage(): void {
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Storage can be unavailable in private or restricted browser contexts.
  }
}
