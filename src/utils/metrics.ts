import type {
  AggregatedMetrics,
  CategoryBucket,
  DieComplexityStats,
  FilterState,
  ItemsPerSheetBucketKey,
  ItemsPerSheetSpeedItem,
  Locale,
  MachineSetupPoint,
  MonthlySetupPoint,
  MonthlyBucket,
  NormalizedProductionRecord,
  SpeedFactorComparisonItem,
  SpeedFactorKey,
  SpeedFactorSideStats,
  SetupAnalyticsSummary,
} from '../types/production';
import { DIE_COMPLEXITY_OPTIONS } from '../types/production';
import { formatMonthLabel } from '../i18n/formatters';

type MaterialSortItem =
  | string
  | { readonly name: string }
  | { readonly label: string };

const MATERIAL_WEIGHT_ORDER = [
  'Хартия',
  'Картон',
  'Картон крафт',
  'Картон с тиксо',
  'Микровелпапе',
  'Микровелпапе каширано',
  'Микровелпапе 2х каширано',
  'Велпапе',
  'Велпапе каширано',
  'Велпапе 2х каширано',
  'Мукава',
  'Мукава каширана',
] as const;

function getMaterialLabel(item: MaterialSortItem): string {
  if (typeof item === 'string') return item;
  return 'name' in item ? item.name : item.label;
}

function getMaterialRank(label: string): number {
  const normalizedLabel = label.toLocaleLowerCase('bg-BG');
  return MATERIAL_WEIGHT_ORDER.findIndex(
    (material) => material.toLocaleLowerCase('bg-BG') === normalizedLabel
  );
}

export function sortMaterialsByWeight<T extends MaterialSortItem>(
  materials: readonly T[]
): T[] {
  return [...materials].sort((left, right) => {
    const leftLabel = getMaterialLabel(left);
    const rightLabel = getMaterialLabel(right);
    const leftRank = getMaterialRank(leftLabel);
    const rightRank = getMaterialRank(rightLabel);
    const leftIsKnown = leftRank >= 0;
    const rightIsKnown = rightRank >= 0;

    if (leftIsKnown && rightIsKnown) return leftRank - rightRank;
    if (leftIsKnown) return -1;
    if (rightIsKnown) return 1;
    return leftLabel.localeCompare(rightLabel, 'bg');
  });
}

export function sortMaterialBucketsForChart(
  materialBuckets: readonly CategoryBucket[]
): CategoryBucket[] {
  return sortMaterialsByWeight(materialBuckets.filter((bucket) => bucket.sheets > 0));
}

interface SetupTimeAccumulator {
  measuredSetupCount: number;
  totalSetupHours: number;
  productionRunHours: number;
}

interface SetupAnalytics {
  readonly summary: SetupAnalyticsSummary;
  readonly monthlyPoints: readonly MonthlySetupPoint[];
  readonly machinePoints: readonly MachineSetupPoint[];
}

function isFiniteNumber(value: number | null): value is number {
  return value !== null && Number.isFinite(value);
}

function isPositiveFiniteNumber(value: number | null): value is number {
  return isFiniteNumber(value) && value > 0;
}

export function extractSetupDurationHours(
  record: NormalizedProductionRecord
): number | null {
  if (!record.isMySetup) {
    return null;
  }

  if (record.isSetupOnly) {
    const duration = record.reportedDurationHours ?? record.runDurationHours;
    return isPositiveFiniteNumber(duration) ? duration : null;
  }

  if (
    !isFiniteNumber(record.reportedDurationHours) ||
    !isFiniteNumber(record.runDurationHours)
  ) {
    return null;
  }

  const setupHours = record.reportedDurationHours - record.runDurationHours;
  return Number.isFinite(setupHours) && setupHours > 0 ? setupHours : null;
}

function createSetupTimeAccumulator(): SetupTimeAccumulator {
  return {
    measuredSetupCount: 0,
    totalSetupHours: 0,
    productionRunHours: 0,
  };
}

function getRatioPercent(setupHours: number, runHours: number): number | null {
  return runHours > 0 ? (setupHours / runHours) * 100 : null;
}

function calculateSetupAnalytics(
  records: readonly NormalizedProductionRecord[],
  totalProductionRunHours: number,
  locale: Locale,
  unspecifiedMachineLabel: string
): SetupAnalytics {
  let measuredSetupCount = 0;
  let totalMeasuredSetupHours = 0;
  const monthMap = new Map<string, SetupTimeAccumulator>();
  const machineMap = new Map<string, SetupTimeAccumulator>();

  for (const record of records) {
    let monthEntry: SetupTimeAccumulator | undefined;
    if (record.monthKey !== null) {
      monthEntry = monthMap.get(record.monthKey);
      if (!monthEntry) {
        monthEntry = createSetupTimeAccumulator();
        monthMap.set(record.monthKey, monthEntry);
      }
    }

    const machineName = record.machine?.trim() || unspecifiedMachineLabel;
    let machineEntry = machineMap.get(machineName);
    if (!machineEntry) {
      machineEntry = createSetupTimeAccumulator();
      machineMap.set(machineName, machineEntry);
    }

    if (
      !record.isSetupOnly &&
      record.sheets !== null &&
      isPositiveFiniteNumber(record.runDurationHours)
    ) {
      if (monthEntry) {
        monthEntry.productionRunHours += record.runDurationHours;
      }
      machineEntry.productionRunHours += record.runDurationHours;
    }

    const setupHours = extractSetupDurationHours(record);
    if (setupHours === null) {
      continue;
    }

    measuredSetupCount += 1;
    totalMeasuredSetupHours += setupHours;
    if (monthEntry) {
      monthEntry.measuredSetupCount += 1;
      monthEntry.totalSetupHours += setupHours;
    }
    machineEntry.measuredSetupCount += 1;
    machineEntry.totalSetupHours += setupHours;
  }

  const totalSetupAndRunHours = totalMeasuredSetupHours + totalProductionRunHours;
  const summary: SetupAnalyticsSummary = {
    totalMeasuredSetupHours,
    measuredSetupCount,
    averageSetupHours:
      measuredSetupCount > 0 ? totalMeasuredSetupHours / measuredSetupCount : null,
    setupToRunRatioPercent: getRatioPercent(
      totalMeasuredSetupHours,
      totalProductionRunHours
    ),
    setupShareOfTotalPercent:
      totalSetupAndRunHours > 0
        ? (totalMeasuredSetupHours / totalSetupAndRunHours) * 100
        : null,
  };

  const monthlyPoints: readonly MonthlySetupPoint[] = Array.from(monthMap.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([monthKey, data]) => ({
      monthKey,
      label: formatMonthLabel(monthKey, locale),
      measuredSetupCount: data.measuredSetupCount,
      totalSetupHours: data.totalSetupHours,
      averageSetupMinutes:
        data.measuredSetupCount > 0
          ? (data.totalSetupHours / data.measuredSetupCount) * 60
          : null,
      setupToRunRatioPercent: getRatioPercent(
        data.totalSetupHours,
        data.productionRunHours
      ),
    }));

  const machinePoints: readonly MachineSetupPoint[] = Array.from(machineMap.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([machine, data]) => ({
      machine,
      measuredSetupCount: data.measuredSetupCount,
      totalSetupHours: data.totalSetupHours,
      averageSetupMinutes:
        data.measuredSetupCount > 0
          ? (data.totalSetupHours / data.measuredSetupCount) * 60
          : null,
      setupToRunRatioPercent: getRatioPercent(
        data.totalSetupHours,
        data.productionRunHours
      ),
    }));

  return { summary, monthlyPoints, machinePoints };
}

export function filterRecords(
  records: readonly NormalizedProductionRecord[],
  filters: FilterState,
  includeOrderNumber = false
): readonly NormalizedProductionRecord[] {
  const query = filters.searchQuery.trim().toLowerCase();

  return records.filter((rec) => {
    if (filters.startDate) {
      if (!rec.dateIso || rec.dateIso < filters.startDate) {
        return false;
      }
    }

    if (filters.endDate) {
      if (!rec.dateIso || rec.dateIso > filters.endDate) {
        return false;
      }
    }

    if (filters.machine) {
      if (rec.machine !== filters.machine) {
        return false;
      }
    }

    if (filters.material) {
      if (rec.material !== filters.material) {
        return false;
      }
    }

    if (filters.processId && rec.processId !== filters.processId) return false;
    if (filters.operator !== '' && rec.operator !== filters.operator) return false;
    if (filters.shift !== '' && rec.shiftNumber !== Number(filters.shift)) return false;
    if (filters.newDieOnly && rec.isNewDie !== true) return false;
    if (filters.pertinaxOnly && rec.hasPertinax !== true) return false;

    if (query) {
      const haystack = [
        rec.runNumberRaw ?? '',
        ...(includeOrderNumber ? [rec.orderNumber ?? ''] : []),
        rec.dieNumber ?? '',
        rec.material ?? '',
        rec.machine ?? '',
        rec.processName ?? '',
        rec.dateIso ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }

    return true;
  });
}

export function calculateMetrics(
  records: readonly NormalizedProductionRecord[],
  locale: Locale = 'bg',
  unspecifiedMachineLabel = '(Непосочено)'
): AggregatedMetrics {
  let productionRecordsCount = 0;
  let setupOnlyRecordsCount = 0;
  let reportedRunsCount = 0;
  let totalSheets = 0;
  let totalItems = 0;
  let totalProductionRunHours = 0;
  let totalAllRunHours = 0;
  let totalReportedHours = 0;
  let mySetupCount = 0;
  let wasteCount = 0;
  let laminateCount = 0;
  let palletLoadingCount = 0;
  let newDieCount = 0;
  let notNewDieCount = 0;
  let newDieUnknownCount = 0;
  let pertinaxCount = 0;
  let noPertinaxCount = 0;
  let pertinaxUnknownCount = 0;
  const machines = new Set<string>();
  const processes = new Set<string>();

  for (const rec of records) {
    if (rec.machineId || rec.machine) machines.add(rec.machineId ?? rec.machine!);
    if (rec.processId || rec.processCode || rec.processName) {
      processes.add(rec.processId ?? rec.processCode ?? rec.processName!);
    }
    if (rec.isNewDie === true) newDieCount += 1;
    else if (rec.isNewDie === false) notNewDieCount += 1;
    else if (rec.isNewDie === null) newDieUnknownCount += 1;
    if (rec.hasPertinax === true) pertinaxCount += 1;
    else if (rec.hasPertinax === false) noPertinaxCount += 1;
    else if (rec.hasPertinax === null) pertinaxUnknownCount += 1;
    if (rec.isSetupOnly) {
      setupOnlyRecordsCount += 1;
    } else {
      productionRecordsCount += 1;
    }

    if (rec.nRunValue !== null) {
      reportedRunsCount += rec.nRunValue;
    }

    if (!rec.isSetupOnly && rec.sheets !== null) {
      totalSheets += rec.sheets;
      if (isPositiveFiniteNumber(rec.runDurationHours)) {
        totalProductionRunHours += rec.runDurationHours;
      }
    }

    if (!rec.isSetupOnly && rec.computedItems !== null) {
      totalItems += rec.computedItems;
    }

    if (rec.runDurationHours !== null) {
      totalAllRunHours += rec.runDurationHours;
    }

    if (rec.reportedDurationHours !== null) {
      totalReportedHours += rec.reportedDurationHours;
    }

    if (rec.isMySetup) {
      mySetupCount += 1;
    }
    if (rec.isWaste) {
      wasteCount += 1;
    }
    if (rec.isLaminate) {
      laminateCount += 1;
    }
    if (rec.isPalletLoading) {
      palletLoadingCount += 1;
    }
  }

  const weightedSpeedSheetsPerHour =
    totalProductionRunHours > 0 ? totalSheets / totalProductionRunHours : null;
  const setupAnalytics = calculateSetupAnalytics(
    records,
    totalProductionRunHours,
    locale,
    unspecifiedMachineLabel
  );

  return {
    totalRecords: records.length,
    productionRecordsCount,
    setupOnlyRecordsCount,
    reportedRunsCount,
    totalSheets,
    totalItems,
    totalProductionRunHours,
    totalAllRunHours,
    totalReportedHours,
    weightedSpeedSheetsPerHour,
    mySetupCount,
    setupAnalyticsSummary: setupAnalytics.summary,
    monthlySetupPoints: setupAnalytics.monthlyPoints,
    machineSetupPoints: setupAnalytics.machinePoints,
    wasteCount,
    laminateCount,
    palletLoadingCount,
    newDieCount,
    notNewDieCount,
    newDieUnknownCount,
    pertinaxCount,
    noPertinaxCount,
    pertinaxUnknownCount,
    distinctMachineCount: machines.size,
    distinctProcessCount: processes.size,
  };
}

export function computeAggregatedMetrics(
  records: readonly NormalizedProductionRecord[],
  locale: Locale = 'bg',
  unspecifiedMachineLabel = '(Непосочено)'
): AggregatedMetrics {
  return calculateMetrics(records, locale, unspecifiedMachineLabel);
}

export function computeDieComplexityStats(
  records: readonly NormalizedProductionRecord[],
  machine: string
): readonly DieComplexityStats[] {
  return DIE_COMPLEXITY_OPTIONS.map((complexity) => {
    let runCount = 0;
    let totalSheets = 0;
    let totalRunHours = 0;
    let setupCount = 0;
    let totalSetupMinutes = 0;

    for (const record of records) {
      if (record.machine !== machine || record.dieComplexity !== complexity) continue;

      if (
        !record.isSetupOnly &&
        isPositiveFiniteNumber(record.sheets) &&
        isPositiveFiniteNumber(record.runDurationHours)
      ) {
        runCount += 1;
        totalSheets += record.sheets;
        totalRunHours += record.runDurationHours;
      }

      const setupDurationHours = extractSetupDurationHours(record);
      if (setupDurationHours !== null) {
        setupCount += 1;
        totalSetupMinutes += setupDurationHours * 60;
      }
    }

    return {
      complexity,
      runCount,
      weightedSpeedSheetsPerHour: totalRunHours > 0 ? totalSheets / totalRunHours : null,
      setupCount,
      averageSetupMinutes: setupCount > 0 ? totalSetupMinutes / setupCount : null,
    };
  });
}

const SPEED_FACTOR_KEYS: readonly SpeedFactorKey[] = [
  'palletLoading',
  'laminate',
  'waste',
];

function recordHasSpeedFactor(
  record: NormalizedProductionRecord,
  factor: SpeedFactorKey
): boolean {
  switch (factor) {
    case 'palletLoading':
      return record.isPalletLoading;
    case 'laminate':
      return record.isLaminate;
    case 'waste':
      return record.isWaste;
  }
}

function summarizeSpeedFactorRecords(
  records: readonly NormalizedProductionRecord[]
): SpeedFactorSideStats {
  let totalSheets = 0;
  let totalRunDurationHours = 0;

  for (const record of records) {
    if (isPositiveFiniteNumber(record.sheets)) {
      totalSheets += record.sheets;
    }
    if (isPositiveFiniteNumber(record.runDurationHours)) {
      totalRunDurationHours += record.runDurationHours;
    }
  }

  return {
    weightedSpeedSheetsPerHour:
      totalRunDurationHours > 0 ? totalSheets / totalRunDurationHours : null,
    runCount: records.length,
    totalSheets,
    totalRunDurationHours,
  };
}

export function computeSpeedFactorComparisons(
  records: readonly NormalizedProductionRecord[],
  machine: string
): readonly SpeedFactorComparisonItem[] {
  const validProductionRecords = records.filter(
    (record) =>
      record.machine === machine &&
      !record.isSetupOnly &&
      isPositiveFiniteNumber(record.sheets) &&
      isPositiveFiniteNumber(record.runDurationHours)
  );

  return SPEED_FACTOR_KEYS.map((factor) => {
    const recordsWithoutFactor: NormalizedProductionRecord[] = [];
    const recordsWithFactor: NormalizedProductionRecord[] = [];

    for (const record of validProductionRecords) {
      if (recordHasSpeedFactor(record, factor)) {
        recordsWithFactor.push(record);
      } else {
        recordsWithoutFactor.push(record);
      }
    }

    const withoutFactor = summarizeSpeedFactorRecords(recordsWithoutFactor);
    const withFactor = summarizeSpeedFactorRecords(recordsWithFactor);
    const withoutSpeed = withoutFactor.weightedSpeedSheetsPerHour;
    const withSpeed = withFactor.weightedSpeedSheetsPerHour;

    return {
      factor,
      withoutFactor,
      withFactor,
      deltaPercent:
        withoutSpeed !== null &&
        withSpeed !== null &&
        withoutSpeed > 0
          ? ((withSpeed - withoutSpeed) / withoutSpeed) * 100
          : null,
    };
  });
}

export function getItemsPerSheetBucket(
  itemsPerSheet: number
): ItemsPerSheetBucketKey {
  if (itemsPerSheet <= 2) {
    return '1-2';
  }
  if (itemsPerSheet <= 8) {
    return '3-8';
  }
  return '9+';
}

interface ItemsPerSheetSpeedAccumulator {
  runCount: number;
  totalSheets: number;
  totalRunDurationHours: number;
}

const ITEMS_PER_SHEET_BUCKETS: readonly ItemsPerSheetBucketKey[] = [
  '1-2',
  '3-8',
  '9+',
];

export function computeItemsPerSheetSpeed(
  records: readonly NormalizedProductionRecord[],
  machine: string
): readonly ItemsPerSheetSpeedItem[] {
  const accumulators: Record<ItemsPerSheetBucketKey, ItemsPerSheetSpeedAccumulator> = {
    '1-2': { runCount: 0, totalSheets: 0, totalRunDurationHours: 0 },
    '3-8': { runCount: 0, totalSheets: 0, totalRunDurationHours: 0 },
    '9+': { runCount: 0, totalSheets: 0, totalRunDurationHours: 0 },
  };

  for (const record of records) {
    if (
      record.machine !== machine ||
      record.isSetupOnly ||
      !isPositiveFiniteNumber(record.sheets) ||
      !isPositiveFiniteNumber(record.runDurationHours) ||
      !isPositiveFiniteNumber(record.itemsPerSheet)
    ) {
      continue;
    }

    const bucket = getItemsPerSheetBucket(record.itemsPerSheet);
    const accumulator = accumulators[bucket];
    accumulator.runCount += 1;
    accumulator.totalSheets += record.sheets;
    accumulator.totalRunDurationHours += record.runDurationHours;
  }

  return ITEMS_PER_SHEET_BUCKETS.map((bucket) => {
    const accumulator = accumulators[bucket];
    return {
      bucket,
      weightedSpeedSheetsPerHour:
        accumulator.totalRunDurationHours > 0
          ? accumulator.totalSheets / accumulator.totalRunDurationHours
          : null,
      runCount: accumulator.runCount,
      totalSheets: accumulator.totalSheets,
      totalRunDurationHours: accumulator.totalRunDurationHours,
    };
  });
}

export function groupByMonth(
  records: readonly NormalizedProductionRecord[]
): readonly MonthlyBucket[] {
  const map = new Map<
    string,
    {
      sheets: number;
      items: number;
      productionRunHours: number;
      mySetups: number;
      reportedRuns: number;
    }
  >();

  for (const rec of records) {
    if (!rec.monthKey) {
      continue;
    }
    let entry = map.get(rec.monthKey);
    if (!entry) {
      entry = {
        sheets: 0,
        items: 0,
        productionRunHours: 0,
        mySetups: 0,
        reportedRuns: 0,
      };
      map.set(rec.monthKey, entry);
    }

    if (!rec.isSetupOnly && rec.sheets !== null) {
      entry.sheets += rec.sheets;
      if (rec.runDurationHours !== null && rec.runDurationHours > 0) {
        entry.productionRunHours += rec.runDurationHours;
      }
    }

    if (!rec.isSetupOnly && rec.computedItems !== null) {
      entry.items += rec.computedItems;
    }

    if (rec.isMySetup) {
      entry.mySetups += 1;
    }

    if (rec.nRunValue !== null) {
      entry.reportedRuns += rec.nRunValue;
    }
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, data]) => ({
      monthKey,
      sheets: data.sheets,
      items: data.items,
      productionRunHours: data.productionRunHours,
      weightedSpeed:
        data.productionRunHours > 0 ? data.sheets / data.productionRunHours : null,
      mySetups: data.mySetups,
      reportedRuns: data.reportedRuns,
    }));
}

export function groupByCategory(
  records: readonly NormalizedProductionRecord[],
  selector: (rec: NormalizedProductionRecord) => string | null,
  unspecifiedLabel: string
): readonly CategoryBucket[] {
  const map = new Map<
    string,
    {
      reportedRuns: number;
      sheets: number;
      items: number;
      mySetups: number;
      productionRunHours: number;
    }
  >();

  for (const rec of records) {
    const rawKey = selector(rec);
    const label = rawKey !== null && rawKey.trim() !== '' ? rawKey : unspecifiedLabel;
    let entry = map.get(label);
    if (!entry) {
      entry = {
        reportedRuns: 0,
        sheets: 0,
        items: 0,
        mySetups: 0,
        productionRunHours: 0,
      };
      map.set(label, entry);
    }

    if (rec.nRunValue !== null) {
      entry.reportedRuns += rec.nRunValue;
    }

    if (!rec.isSetupOnly && rec.sheets !== null) {
      entry.sheets += rec.sheets;
      if (rec.runDurationHours !== null && rec.runDurationHours > 0) {
        entry.productionRunHours += rec.runDurationHours;
      }
    }

    if (!rec.isSetupOnly && rec.computedItems !== null) {
      entry.items += rec.computedItems;
    }

    if (rec.isMySetup) {
      entry.mySetups += 1;
    }
  }

  return Array.from(map.entries())
    .map(([label, data]) => ({
      label,
      reportedRuns: data.reportedRuns,
      sheets: data.sheets,
      items: data.items,
      mySetups: data.mySetups,
      weightedSpeed:
        data.productionRunHours > 0 ? data.sheets / data.productionRunHours : null,
    }))
    .sort((a, b) => b.sheets - a.sheets || b.reportedRuns - a.reportedRuns);
}
