import type {
  AggregatedMetrics,
  CategoryBucket,
  FilterState,
  MonthlyBucket,
  NormalizedProductionRecord,
} from '../types/production';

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

    if (query) {
      const haystack = [
        rec.runNumberRaw ?? '',
        ...(includeOrderNumber ? [rec.orderNumber ?? ''] : []),
        rec.material ?? '',
        rec.machine ?? '',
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

export function computeAggregatedMetrics(
  records: readonly NormalizedProductionRecord[]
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

  for (const rec of records) {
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
      if (rec.runDurationHours !== null && rec.runDurationHours > 0) {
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
    wasteCount,
    laminateCount,
    palletLoadingCount,
  };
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
