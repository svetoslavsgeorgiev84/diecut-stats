export type Locale = 'bg' | 'en';

export type AppPage = 'analytics' | 'planning' | 'data' | 'entry';

export type UserRole = 'guest' | 'admin';

export const DIE_COMPLEXITY_OPTIONS = ['standard', 'complex'] as const;
export type DieComplexity = (typeof DIE_COMPLEXITY_OPTIONS)[number];

export interface AuthSession {
  readonly token: string;
  readonly role: UserRole;
  readonly expiresAt: string;
}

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
  readonly setupSheets?: number | null;
  readonly setupMinutes?: number | null;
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

export type DieToolType = 'new' | 'existing';

export type MatchConfidenceLevel = 'exact' | 'core' | 'material' | 'machine' | 'none';

export interface PlanningInput {
  readonly jobName: string;
  readonly machine: string;
  readonly material: string;
  readonly dieComplexity: DieComplexity;
  readonly sheets: number;
  readonly itemsPerSheet: number | null;
  readonly toolType: DieToolType;
  readonly hasPertinax: boolean;
  readonly isLaminate: boolean;
  readonly isPalletLoading: boolean;
  readonly isWaste: boolean;
}

export interface PlanningEstimate {
  readonly input: PlanningInput;
  readonly setupBucketUsed?: ItemsPerSheetBucketKey | null;
  readonly confidence: MatchConfidenceLevel;
  readonly matchedRunCount: number;
  readonly matchedSetupCount: number;
  readonly weightedSpeed: number;
  readonly optimisticSpeed: number;
  readonly conservativeSpeed: number;
  readonly estimatedSetupHours: number;
  readonly estimatedRunHours: number;
  readonly optimisticTotalHours: number;
  readonly expectedTotalHours: number;
  readonly conservativeTotalHours: number;
  readonly totalPieces: number | null;
  /** Up to 10 recent production runs used as references. */
  readonly referenceRecords: readonly NormalizedProductionRecord[];
}

export interface MachineComparisonItem {
  readonly machine: string;
  readonly weightedSpeed: number;
  readonly estimatedSetupHours: number;
  readonly estimatedRunHours: number;
  readonly expectedTotalHours: number;
  readonly matchedRunCount: number;
  readonly confidence: MatchConfidenceLevel;
}

export interface PlannedQueueItem {
  readonly id: string;
  readonly estimate: PlanningEstimate;
}

export type CsvErrorCode =
  | 'EMPTY_FILE'
  | 'PARSE_FAILED'
  | 'MISSING_REQUIRED_COLUMNS'
  | 'FILE_READ_ERROR'
  | 'API_LOAD_ERROR';

export interface CsvLoadError {
  readonly code: CsvErrorCode;
  readonly details?: string;
  readonly missingColumns?: readonly ExpectedColumnKey[];
}

export interface ParsedCsvDataset {
  readonly fileName: string;
  readonly loadedAt: Date;
  readonly totalDataRows: number;
  readonly records: readonly NormalizedProductionRecord[];
  readonly warnings: readonly ValidationWarning[];
  readonly availableMachines: readonly string[];
  readonly availableMaterials: readonly string[];
  readonly availableProcesses: readonly { readonly id: string; readonly code: string; readonly name: string }[];
  readonly minDateIso: string | null;
  readonly maxDateIso: string | null;
}

export type LoadState =
  | { readonly status: 'idle' }
  | { readonly status: 'loading'; readonly fileName: string }
  | { readonly status: 'error'; readonly fileName: string; readonly error: CsvLoadError }
  | { readonly status: 'ready'; readonly dataset: ParsedCsvDataset };

export interface FilterState {
  readonly startDate: string;
  readonly endDate: string;
  readonly machine: string;
  readonly material: string;
  readonly processId: string;
  readonly operator: string;
  readonly shift: '' | '1' | '2';
  readonly newDieOnly: boolean;
  readonly pertinaxOnly: boolean;
  readonly searchQuery: string;
}

export interface AggregatedMetrics {
  readonly totalRecords: number;
  readonly productionRecordsCount: number;
  readonly setupOnlyRecordsCount: number;
  readonly reportedRunsCount: number;
  readonly totalSheets: number;
  readonly totalItems: number;
  readonly totalProductionRunHours: number;
  readonly totalAllRunHours: number;
  readonly totalReportedHours: number;
  readonly weightedSpeedSheetsPerHour: number | null;
  readonly mySetupCount: number;
  readonly setupAnalyticsSummary: SetupAnalyticsSummary;
  readonly monthlySetupPoints: readonly MonthlySetupPoint[];
  readonly machineSetupPoints: readonly MachineSetupPoint[];
  readonly wasteCount: number;
  readonly laminateCount: number;
  readonly palletLoadingCount: number;
  readonly newDieCount: number;
  readonly notNewDieCount: number;
  readonly newDieUnknownCount: number;
  readonly pertinaxCount: number;
  readonly noPertinaxCount: number;
  readonly pertinaxUnknownCount: number;
  readonly distinctMachineCount: number;
  readonly distinctProcessCount: number;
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

export interface SetupAnalyticsSummary {
  readonly totalMeasuredSetupHours: number;
  readonly measuredSetupCount: number;
  readonly averageSetupHours: number | null;
  readonly setupToRunRatioPercent: number | null;
  readonly setupShareOfTotalPercent: number | null;
}

export interface MonthlySetupPoint {
  readonly monthKey: string;
  readonly label: string;
  readonly measuredSetupCount: number;
  readonly totalSetupHours: number;
  readonly averageSetupMinutes: number | null;
  readonly setupToRunRatioPercent: number | null;
}

export interface MachineSetupPoint {
  readonly machine: string;
  readonly measuredSetupCount: number;
  readonly totalSetupHours: number;
  readonly averageSetupMinutes: number | null;
  readonly setupToRunRatioPercent: number | null;
}

export interface DieComplexityStats {
  readonly complexity: DieComplexity;
  readonly runCount: number;
  readonly weightedSpeedSheetsPerHour: number | null;
  readonly setupCount: number;
  readonly averageSetupMinutes: number | null;
}

export type SpeedFactorKey = 'palletLoading' | 'laminate' | 'waste';

export interface SpeedFactorSideStats {
  readonly weightedSpeedSheetsPerHour: number | null;
  readonly runCount: number;
  readonly totalSheets: number;
  readonly totalRunDurationHours: number;
}

export interface SpeedFactorComparisonItem {
  readonly factor: SpeedFactorKey;
  readonly withoutFactor: SpeedFactorSideStats;
  readonly withFactor: SpeedFactorSideStats;
  readonly deltaPercent: number | null;
}

export type ItemsPerSheetBucketKey = '1-2' | '3-8' | '9+';

export interface ItemsPerSheetSpeedItem {
  readonly bucket: ItemsPerSheetBucketKey;
  readonly weightedSpeedSheetsPerHour: number | null;
  readonly runCount: number;
  readonly totalSheets: number;
  readonly totalRunDurationHours: number;
}

export interface MonthlyBucket {
  readonly monthKey: string;
  readonly sheets: number;
  readonly items: number;
  readonly productionRunHours: number;
  readonly weightedSpeed: number | null;
  readonly mySetups: number;
  readonly reportedRuns: number;
}

export interface CategoryBucket {
  readonly label: string;
  readonly reportedRuns: number;
  readonly sheets: number;
  readonly items: number;
  readonly mySetups: number;
  readonly weightedSpeed: number | null;
}

export type SetupChartDimension = 'month' | 'machine';
