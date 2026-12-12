import type { ManualProductionRunInput, ValidationWarning } from '../../../src/types/production';

export interface GuestProductionRunDto {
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
  readonly materialId: string | null;
  readonly operatorId: string | null;
  readonly sheets: number | null;
  readonly runDurationHours: number | null;
  readonly reportedDurationHours: number | null;
  readonly itemsPerSheet: number | null;
  readonly computedItems: number | null;
  readonly rowSpeedSheetsPerHour: number | null;
  readonly material: string | null;
  readonly machine: string | null;
  readonly nRunValue: number | null;
  readonly isMySetup: boolean;
  readonly isWaste: boolean;
  readonly isLaminate: boolean;
  readonly isPalletLoading: boolean;
  readonly isSetupOnly: boolean;
  readonly isNewDie: boolean | null;
  readonly hasPertinax: boolean | null;
  readonly sourceType: 'csv_import' | 'manual' | 'ocr';
  readonly ocrConfidence: number | null;
  readonly shiftNumber: 1 | 2 | null;
  readonly operator: string | null;
  readonly notes: string | null;
  readonly orderNumber: null;
}

export type AdminProductionRunDto = Omit<GuestProductionRunDto, 'orderNumber'> & {
  readonly orderNumber: string | null;
};

export type ProductionRunDto = GuestProductionRunDto | AdminProductionRunDto;

export interface ProductionRunFilters {
  readonly startDate?: string;
  readonly endDate?: string;
  readonly machineId?: string;
  readonly materialId?: string;
  readonly processId?: string;
  readonly isNewDie?: boolean;
  readonly hasPertinax?: boolean;
  readonly search?: string;
}

export type CreateManualProductionRunInput = ManualProductionRunInput;

export interface ProductionRunListResult {
  readonly records: readonly ProductionRunDto[];
  readonly totalRows: number;
  readonly minDateIso: string | null;
  readonly maxDateIso: string | null;
  readonly warnings: readonly ValidationWarning[];
}

export interface CatalogsDto {
  readonly processes: readonly { readonly id: string; readonly code: string; readonly name: string; readonly measurementUnit: string }[];
  readonly machines: readonly { readonly id: string; readonly processId: string; readonly name: string; readonly supportsPalletLoading: boolean | null; readonly supportsWaste: boolean | null; readonly sortOrder: number }[];
  readonly materials: readonly { readonly id: string; readonly name: string }[];
  readonly operators: readonly { readonly id: string; readonly code: string; readonly displayName: string; readonly defaultShift: 1 | 2 | null }[];
}

export interface ImportSummary {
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
}

export interface AdminImportResult extends ImportSummary {
  readonly warnings: readonly ValidationWarning[];
}
