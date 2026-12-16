import type { AdminProductionRunDto, GuestProductionRunDto } from '../types/api.ts';
import type { DieComplexity } from '../types/api.ts';

export interface ProductionRunRow {
  readonly id: string;
  readonly source_row_number: number | string | null;
  readonly run_number: string | null;
  readonly raw_date: string | null;
  readonly production_date: string | null;
  readonly process_id: string;
  readonly process_code: string;
  readonly process_name: string;
  readonly machine_id: string;
  readonly material_id: string | null;
  readonly die_number: string | null;
  readonly die_complexity: DieComplexity | null;
  readonly operator_id: string | null;
  readonly order_number?: string | null;
  readonly setup_sheets?: number | null;
  readonly setup_minutes?: number | null;
  readonly sheets: number | string | null;
  readonly run_duration_hours: number | string | null;
  readonly reported_duration_hours: number | string | null;
  readonly items_per_sheet: number | string | null;
  readonly is_setup_only: boolean;
  readonly is_new_die: boolean | null;
  readonly has_pertinax: boolean | null;
  readonly source_type: 'csv_import' | 'manual' | 'ocr';
  readonly ocr_confidence: number | string | null;
  readonly is_my_setup: boolean;
  readonly has_waste: boolean;
  readonly is_laminate: boolean;
  readonly is_pallet_loading: boolean;
  readonly shift_number: number | null;
  readonly operator_name: string | null;
  readonly machine_name: string | null;
  readonly material_name: string | null;
  readonly reported_run_count: number | string | null;
  readonly notes: string | null;
  readonly import_batch_id: string | null;
}

function nullableNumber(value: number | string | null): number | null {
  if (value === null) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function mapProductionRunRow(row: ProductionRunRow, role: 'guest'): GuestProductionRunDto;
export function mapProductionRunRow(row: ProductionRunRow, role: 'admin'): AdminProductionRunDto;
export function mapProductionRunRow(row: ProductionRunRow, role: 'guest' | 'admin'): GuestProductionRunDto | AdminProductionRunDto;
export function mapProductionRunRow(
  row: ProductionRunRow,
  role: 'guest' | 'admin'
): GuestProductionRunDto | AdminProductionRunDto {
  const sheets = nullableNumber(row.sheets);
  const runDurationHours = nullableNumber(row.run_duration_hours);
  const reportedDurationHours = nullableNumber(row.reported_duration_hours);
  const itemsPerSheet = nullableNumber(row.items_per_sheet);
  const dateIso = row.production_date;
  const base: GuestProductionRunDto = {
    id: row.id,
    rowNumber: row.source_row_number === null ? null : Number(row.source_row_number),
    runNumberRaw: row.run_number,
    rawDate: row.raw_date,
    dateIso,
    monthKey: dateIso ? dateIso.slice(0, 7) : null,
    processId: row.process_id,
    processCode: row.process_code,
    processName: row.process_name,
    machineId: row.machine_id,
    materialId: row.material_id,
    dieNumber: row.die_number,
    dieComplexity: row.die_complexity,
    operatorId: row.operator_id,
    sheets,
    runDurationHours,
    reportedDurationHours,
    itemsPerSheet,
    computedItems: sheets !== null && itemsPerSheet !== null ? sheets * itemsPerSheet : null,
    rowSpeedSheetsPerHour:
      sheets !== null && sheets > 0 && runDurationHours !== null && runDurationHours > 0
        ? sheets / runDurationHours
        : null,
    material: row.material_name,
    machine: row.machine_name,
    nRunValue: nullableNumber(row.reported_run_count),
    isMySetup: row.is_my_setup,
    isWaste: row.has_waste,
    isLaminate: row.is_laminate,
    isPalletLoading: row.is_pallet_loading,
    isSetupOnly: row.is_setup_only,
    isNewDie: row.is_new_die,
    hasPertinax: row.has_pertinax,
    sourceType: row.source_type,
    ocrConfidence: role === 'admin' ? nullableNumber(row.ocr_confidence) : null,
    shiftNumber: row.shift_number === 1 || row.shift_number === 2 ? row.shift_number : null,
    operator: row.operator_name,
    notes: row.notes,
    orderNumber: null,
  };

  return role === 'admin'
    ? { ...base, orderNumber: row.order_number ?? null,
        ...(row.source_type === 'ocr' && { setupSheets: row.setup_sheets ?? null, setupMinutes: row.setup_minutes ?? null }) }
    : base;
}
