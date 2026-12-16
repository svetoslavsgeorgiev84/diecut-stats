export type UserRole = 'guest' | 'admin';

export const DIE_COMPLEXITY_OPTIONS = ['standard', 'complex'] as const;
export type DieComplexity = (typeof DIE_COMPLEXITY_OPTIONS)[number];

export type ExpectedColumnKey =
  | 'runNumber'
  | 'process'
  | 'isNewDie'
  | 'hasPertinax'
  | 'date'
  | 'orderNumber'
  | 'sheets'
  | 'runDuration'
  | 'reportedDuration'
  | 'itemsPerSheet'
  | 'totalItemsFormula'
  | 'speedFormula'
  | 'material'
  | 'machine'
  | 'nRunCount'
  | 'mySetup'
  | 'waste'
  | 'laminate'
  | 'palletLoading';

export type WarningReasonCode =
  | 'INVALID_DATE'
  | 'INVALID_NUMBER'
  | 'NEGATIVE_NUMBER'
  | 'INVALID_DURATION'
  | 'NEGATIVE_DURATION'
  | 'ZERO_DURATION_WITH_SHEETS'
  | 'MISSING_ITEMS_PER_SHEET'
  | 'MISSING_MACHINE';

export interface ValidationWarning {
  readonly id: string;
  readonly rowNumber: number;
  readonly columnKey: ExpectedColumnKey;
  readonly rawValue: string;
  readonly reasonCode: WarningReasonCode;
}

export interface NormalizedProductionRecord {
  readonly id: string;
  readonly rowNumber: number | null;
  readonly runNumberRaw: string | null;
  readonly date: Date | null;
  readonly dateIso: string | null;
  readonly monthKey: string | null;
  readonly orderNumber?: string | null;
  readonly sheets: number | null;
  readonly runDurationHours: number | null;
  readonly reportedDurationHours: number | null;
  readonly itemsPerSheet: number | null;
  readonly computedItems: number | null;
  readonly rowSpeedSheetsPerHour: number | null;
  readonly material: string | null;
  readonly materialId: string | null;
  readonly machine: string | null;
  readonly machineId: string | null;
  readonly dieNumber: string | null;
  readonly dieComplexity: DieComplexity | null;
  readonly processId: string | null;
  readonly processCode: string | null;
  readonly processName: string | null;
  readonly operatorId: string | null;
  readonly operator: string | null;
  readonly shiftNumber: 1 | 2 | null;
  readonly sourceType: 'csv_import' | 'manual' | 'ocr';
  readonly ocrConfidence: number | null;
  readonly notes: string | null;
  readonly nRunValue: number | null;
  readonly isMySetup: boolean;
  readonly isWaste: boolean;
  readonly isLaminate: boolean;
  readonly isPalletLoading: boolean;
  readonly isSetupOnly: boolean;
  readonly isNewDie: boolean | null;
  readonly hasPertinax: boolean | null;
}

export interface ManualProductionRunInput {
  readonly processId: string;
  readonly machineId: string;
  readonly materialId: string;
  readonly dieNumber?: string | null;
  readonly dieComplexity?: DieComplexity | null;
  readonly operatorId: string | null;
  readonly productionDate: string;
  readonly orderNumber: string | null;
  readonly sheets: number | null;
  readonly runDurationHours: number | null;
  readonly reportedDurationHours: number | null;
  readonly itemsPerSheet: number | null;
  readonly reportedRunCount: 0 | 1;
  readonly isSetupOnly: boolean;
  readonly isNewDie: boolean | null;
  readonly hasPertinax: boolean | null;
  readonly isMySetup: boolean;
  readonly isWaste: boolean;
  readonly isLaminate: boolean;
  readonly isPalletLoading: boolean;
  readonly shiftNumber: 1 | 2 | null;
  readonly notes: string | null;
}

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
  readonly dieNumber: string | null;
  readonly dieComplexity: DieComplexity | null;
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
  readonly setupSheets?: number | null;
  readonly setupMinutes?: number | null;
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

export type UpdateProductionRunInput = Omit<ManualProductionRunInput, 'processId' | 'reportedRunCount'>;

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
