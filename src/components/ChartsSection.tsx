import { useMemo, useState } from 'react';
import { Bar, Chart, Doughnut, Line } from 'react-chartjs-2';
import '../utils/chartSetup';
import type { ChartData, ChartOptions, ChartType, Plugin, TooltipItem } from 'chart.js';
import type {
  Locale,
  ItemsPerSheetBucketKey,
  ItemsPerSheetSpeedItem,
  MachineSetupPoint,
  MonthlySetupPoint,
  NormalizedProductionRecord,
  DieComplexityStats,
  SpeedFactorComparisonItem,
  SpeedFactorKey,
  SetupChartDimension,
} from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';
import {
  formatDecimal,
  formatHoursAsClock,
  formatInteger,
  formatMonthLabel,
} from '../i18n/formatters';
import {
  calculateMetrics,
  computeDieComplexityStats,
  computeItemsPerSheetSpeed,
  computeSpeedFactorComparisons,
  groupByCategory,
  groupByMonth,
  sortMaterialBucketsForChart,
} from '../utils/metrics';
import { MACHINE_PALETTE } from '../utils/machineColors';
import type { MachineColorEntry } from '../utils/machineColors';

declare module 'chart.js' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface PluginOptionsByType<TType extends ChartType> {
    barValueLabels?: {
      readonly locale: Locale;
    };
    speedLineAnnotations?: {
      readonly locale: Locale;
      readonly averageSpeed: number | null;
      readonly averagePrefix: string;
      readonly unitLabel: string;
    };
    doughnutCenterTotal?: {
      readonly locale: Locale;
      readonly unitLabel: string;
    };
  }
}

const CHART_LABEL_FONT_FAMILY =
  'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const SPEED_FACTOR_MACHINE = 'SH-1060SE';
const MIN_DIE_COMPLEXITY_RUN_COUNT = 100;

const barValueLabelsPlugin: Plugin<'bar'> = {
  id: 'barValueLabels',
  afterDatasetsDraw(chart, _args, pluginOptions) {
    if (!pluginOptions?.locale) {
      return;
    }

    const isHorizontal = chart.options.indexAxis === 'y';
    const { ctx } = chart;
    ctx.save();
    ctx.font = `700 11px ${CHART_LABEL_FONT_FAMILY}`;
    ctx.fillStyle = '#0F172A';
    ctx.textAlign = isHorizontal ? 'left' : 'center';
    ctx.textBaseline = isHorizontal ? 'middle' : 'bottom';

    chart.data.datasets.forEach((dataset, datasetIndex) => {
      const meta = chart.getDatasetMeta(datasetIndex);
      if (meta.hidden) {
        return;
      }

      meta.data.forEach((element, dataIndex) => {
        const raw = dataset.data[dataIndex];
        const value = typeof raw === 'number' ? raw : null;
        if (value === null || !Number.isFinite(value) || value <= 0) {
          return;
        }

        const formatted = formatInteger(value, pluginOptions.locale, '');
        if (!formatted) {
          return;
        }

        if (isHorizontal) {
          ctx.fillText(formatted, element.x + 6, element.y);
        } else {
          ctx.fillText(formatted, element.x, element.y - 6);
        }
      });
    });

    ctx.restore();
  },
};

const setupClockLabelsPlugin: Plugin<'bar' | 'line'> = {
  id: 'setupClockLabels',
  afterDatasetsDraw(chart) {
    const lineDatasetIndex = chart.data.datasets.findIndex(
      (dataset) => dataset.type === 'line'
    );
    const datasetIndex = lineDatasetIndex >= 0 ? lineDatasetIndex : 0;
    const dataset = chart.data.datasets[datasetIndex];
    const meta = chart.getDatasetMeta(datasetIndex);
    if (!dataset || meta.hidden) {
      return;
    }

    const { ctx } = chart;
    ctx.save();
    ctx.font = `700 11px ${CHART_LABEL_FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fillStyle = '#0F172A';

    meta.data.forEach((element, dataIndex) => {
      const raw = dataset.data[dataIndex];
      const minutes = typeof raw === 'number' ? raw : null;
      if (minutes === null || !Number.isFinite(minutes)) {
        return;
      }

      const label = formatHoursAsClock(minutes / 60, '');
      if (!label) {
        return;
      }

      ctx.strokeText(label, element.x, element.y - 8);
      ctx.fillText(label, element.x, element.y - 8);
    });

    ctx.restore();
  },
};

const speedLineAnnotationsPlugin: Plugin<'line'> = {
  id: 'speedLineAnnotations',
  afterDatasetsDraw(chart, _args, pluginOptions) {
    if (!pluginOptions?.locale) {
      return;
    }

    const { ctx, chartArea } = chart;
    ctx.save();

    const yScale = chart.scales['y'];
    if (
      pluginOptions.averageSpeed !== null &&
      Number.isFinite(pluginOptions.averageSpeed) &&
      yScale
    ) {
      const yPos = yScale.getPixelForValue(pluginOptions.averageSpeed);
      if (yPos >= chartArea.top && yPos <= chartArea.bottom) {
        ctx.beginPath();
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.8)';
        ctx.moveTo(chartArea.left, yPos);
        ctx.lineTo(chartArea.right, yPos);
        ctx.stroke();
        ctx.setLineDash([]);

        const avgText = `${pluginOptions.averagePrefix}: ${formatInteger(
          pluginOptions.averageSpeed,
          pluginOptions.locale
        )} ${pluginOptions.unitLabel}`;
        const placeBelow = yPos - 18 < chartArea.top;
        const labelY = placeBelow ? yPos + 5 : yPos - 5;

        ctx.font = `600 11px ${CHART_LABEL_FONT_FAMILY}`;
        ctx.textAlign = 'right';
        ctx.textBaseline = placeBelow ? 'top' : 'bottom';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.strokeText(avgText, chartArea.right - 6, labelY);
        ctx.fillStyle = '#475569';
        ctx.fillText(avgText, chartArea.right - 6, labelY);
      }
    }

    ctx.font = `700 11px ${CHART_LABEL_FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fillStyle = '#0F172A';

    chart.data.datasets.forEach((dataset, datasetIndex) => {
      const meta = chart.getDatasetMeta(datasetIndex);
      if (meta.hidden) {
        return;
      }

      meta.data.forEach((element, dataIndex) => {
        const raw = dataset.data[dataIndex];
        const value = typeof raw === 'number' ? raw : null;
        if (value === null || !Number.isFinite(value)) {
          return;
        }

        const formatted = formatInteger(value, pluginOptions.locale, '');
        if (!formatted) {
          return;
        }

        const labelY = element.y - 8;
        ctx.strokeText(formatted, element.x, labelY);
        ctx.fillText(formatted, element.x, labelY);
      });
    });

    ctx.restore();
  },
};

const doughnutCenterTotalPlugin: Plugin<'doughnut'> = {
  id: 'doughnutCenterTotal',
  afterDatasetsDraw(chart, _args, pluginOptions) {
    if (!pluginOptions?.locale) {
      return;
    }

    const dataset = chart.data.datasets[0];
    if (!dataset) {
      return;
    }

    let total = 0;
    for (let i = 0; i < dataset.data.length; i += 1) {
      if (!chart.getDataVisibility(i)) {
        continue;
      }
      const value = dataset.data[i];
      if (typeof value === 'number' && Number.isFinite(value)) {
        total += value;
      }
    }

    const meta = chart.getDatasetMeta(0);
    const firstArc = meta.data[0];
    const centerX = firstArc
      ? firstArc.x
      : (chart.chartArea.left + chart.chartArea.right) / 2;
    const centerY = firstArc
      ? firstArc.y
      : (chart.chartArea.top + chart.chartArea.bottom) / 2;

    const { ctx } = chart;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = `700 24px ${CHART_LABEL_FONT_FAMILY}`;
    ctx.fillStyle = '#0F172A';
    ctx.fillText(formatInteger(total, pluginOptions.locale), centerX, centerY - 8);

    ctx.font = `500 12px ${CHART_LABEL_FONT_FAMILY}`;
    ctx.fillStyle = '#64748B';
    ctx.fillText(pluginOptions.unitLabel, centerX, centerY + 14);

    ctx.restore();
  },
};

interface ChartsSectionProps {
  readonly records: readonly NormalizedProductionRecord[];
  readonly machineColorMap: ReadonlyMap<string, MachineColorEntry>;
  readonly locale: Locale;
  readonly t: TranslationDictionary;
}

function getCurrentMonthKey(): string {
  const now = new Date();
  const yyyy = String(now.getFullYear()).padStart(4, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

function formatCompactAxisTick(value: string | number, locale: Locale): string {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return '';
  }

  const isCompactViewport = typeof window !== 'undefined' && window.innerWidth < 600;
  if (isCompactViewport && Math.abs(num) >= 1000) {
    const intlLocale = locale === 'bg' ? 'bg-BG' : 'en-GB';
    const scaled = new Intl.NumberFormat(intlLocale, {
      maximumFractionDigits: 1,
    }).format(num / 1000);
    return `${scaled}k`;
  }

  return formatInteger(num, locale, '');
}

function buildMonthlyBarColors(
  count: number,
  baseColor: string,
  currentMonthColor: string,
  highlightLastAsCurrent: boolean
): string[] {
  return Array.from({ length: count }, (_, idx) =>
    highlightLastAsCurrent && idx === count - 1 ? currentMonthColor : baseColor
  );
}

function buildMonthlyTooltipTitle(
  items: TooltipItem<'bar'>[],
  highlightLastAsCurrent: boolean,
  lastIndex: number,
  currentMonthNote: string
): string {
  const item = items[0];
  if (!item) {
    return '';
  }
  if (highlightLastAsCurrent && item.dataIndex === lastIndex) {
    return `${item.label} ${currentMonthNote}`;
  }
  return item.label;
}

function getSpeedFactorLabel(
  factor: SpeedFactorKey,
  t: TranslationDictionary
): string {
  switch (factor) {
    case 'palletLoading':
      return t.factorImpactPalletLoading;
    case 'laminate':
      return t.factorImpactLaminate;
    case 'waste':
      return t.factorImpactWaste;
  }
}

function getItemsPerSheetBucketLabel(
  bucket: ItemsPerSheetBucketKey,
  t: TranslationDictionary
): string {
  switch (bucket) {
    case '1-2':
      return t.chartItemsPerSheetBucketOneTwo;
    case '3-8':
      return t.chartItemsPerSheetBucketThreeEight;
    case '9+':
      return t.chartItemsPerSheetBucketNinePlus;
  }
}

function formatSignedPercent(value: number | null, locale: Locale): string {
  if (value === null || !Number.isFinite(value)) {
    return '—';
  }
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}${formatDecimal(Math.abs(value), locale, 1)}%`;
}

function getSpeedFactorStateTitle(
  factor: SpeedFactorKey,
  withFactor: boolean,
  t: TranslationDictionary
): string {
  switch (factor) {
    case 'palletLoading':
      return withFactor ? t.factorWithPalletLoading : t.factorWithoutPalletLoading;
    case 'laminate':
      return withFactor ? t.factorWithLaminate : t.factorWithoutLaminate;
    case 'waste':
      return withFactor ? t.factorWithWaste : t.factorWithoutWaste;
  }
}

export function ChartsSection({ records, machineColorMap, locale, t }: ChartsSectionProps) {
  const [setupDimension, setSetupDimension] = useState<SetupChartDimension>('month');
  const [setupAnalysisDimension, setSetupAnalysisDimension] =
    useState<SetupChartDimension>('month');
  const speedFactorComparisons: readonly SpeedFactorComparisonItem[] = useMemo(
    () =>
      computeSpeedFactorComparisons(records, SPEED_FACTOR_MACHINE).filter(
        (item) => item.withoutFactor.runCount >= 10 && item.withFactor.runCount >= 10
      ),
    [records]
  );
  const speedFactorMachineColor = machineColorMap.get(SPEED_FACTOR_MACHINE);
  const itemsPerSheetSpeedData: readonly ItemsPerSheetSpeedItem[] = useMemo(
    () => computeItemsPerSheetSpeed(records, SPEED_FACTOR_MACHINE),
    [records]
  );
  const itemsPerSheetMachineColor = machineColorMap.get(SPEED_FACTOR_MACHINE);
  const dieComplexityStats: readonly DieComplexityStats[] = useMemo(
    () => computeDieComplexityStats(records, SPEED_FACTOR_MACHINE),
    [records]
  );
  const hasDieComplexityData = dieComplexityStats.some(
    ({ runCount }) => runCount >= MIN_DIE_COMPLEXITY_RUN_COUNT
  );

  const aggregatedMetrics = useMemo(
    () => calculateMetrics(records, locale, t.unspecifiedCategory),
    [locale, records, t.unspecifiedCategory]
  );
  const monthlyBuckets = useMemo(() => groupByMonth(records), [records]);
  const machineBuckets = useMemo(
    () => groupByCategory(records, (r) => r.machine, t.unspecifiedCategory),
    [records, t.unspecifiedCategory]
  );
  const materialBuckets = useMemo(
    () => groupByCategory(records, (r) => r.material, t.unspecifiedCategory),
    [records, t.unspecifiedCategory]
  );
  const activeMaterials = useMemo(
    () => sortMaterialBucketsForChart(materialBuckets),
    [materialBuckets]
  );
  const materialsBySheetCount = useMemo(
    () =>
      [...activeMaterials].sort(
        (a, b) => b.sheets - a.sheets || a.label.localeCompare(b.label, 'bg')
      ),
    [activeMaterials]
  );
  const setupMonthlyPoints: readonly MonthlySetupPoint[] =
    aggregatedMetrics.monthlySetupPoints;
  const setupMachinePoints: readonly MachineSetupPoint[] =
    aggregatedMetrics.machineSetupPoints;
  const setupMachinePointsSorted = useMemo(
    () =>
      setupMachinePoints
        .filter((point) => point.measuredSetupCount > 0 && point.averageSetupMinutes !== null)
        .sort(
          (left, right) =>
            (right.averageSetupMinutes ?? 0) - (left.averageSetupMinutes ?? 0)
        ),
    [setupMachinePoints]
  );

  const monthLabels = useMemo(
    () => monthlyBuckets.map((b) => formatMonthLabel(b.monthKey, locale)),
    [monthlyBuckets, locale]
  );

  const currentMonthKey = getCurrentMonthKey();
  const lastMonthIndex = monthlyBuckets.length - 1;
  const isLastMonthCurrent =
    lastMonthIndex >= 0 && monthlyBuckets[lastMonthIndex]?.monthKey === currentMonthKey;

  const monthlySheetsData: ChartData<'bar', number[], string> = useMemo(
    () => ({
      labels: monthLabels,
      datasets: [
        {
          label: t.axisSheets,
          data: monthlyBuckets.map((b) => b.sheets),
          backgroundColor: buildMonthlyBarColors(
            monthlyBuckets.length,
            'rgba(29, 78, 216, 0.85)',
            'rgba(29, 78, 216, 0.45)',
            isLastMonthCurrent
          ),
          borderColor: buildMonthlyBarColors(
            monthlyBuckets.length,
            '#1E40AF',
            'rgba(30, 64, 175, 0.65)',
            isLastMonthCurrent
          ),
          borderWidth: 1,
          borderRadius: 6,
          maxBarThickness: 56,
        },
      ],
    }),
    [isLastMonthCurrent, monthLabels, monthlyBuckets, t.axisSheets]
  );

  const monthlySheetsOptions: ChartOptions<'bar'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        barValueLabels: { locale },
        tooltip: {
          callbacks: {
            title: (items) =>
              buildMonthlyTooltipTitle(
                items,
                isLastMonthCurrent,
                lastMonthIndex,
                t.chartCurrentMonthNote
              ),
            label: (ctx: TooltipItem<'bar'>) =>
              `${t.axisSheets}: ${formatInteger(ctx.parsed.y, locale)} ${t.unitSheets}`,
          },
        },
      },
      scales: {
        x: {
          title: { display: false },
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          grace: '12%',
          title: { display: true, text: t.axisSheets },
          ticks: {
            callback: (value) => formatCompactAxisTick(value, locale),
          },
        },
      },
    }),
    [isLastMonthCurrent, lastMonthIndex, locale, t.axisSheets, t.chartCurrentMonthNote, t.unitSheets]
  );

  const monthlyItemsData: ChartData<'bar', number[], string> = useMemo(
    () => ({
      labels: monthLabels,
      datasets: [
        {
          label: t.axisItems,
          data: monthlyBuckets.map((b) => b.items),
          backgroundColor: buildMonthlyBarColors(
            monthlyBuckets.length,
            'rgba(13, 148, 136, 0.85)',
            'rgba(13, 148, 136, 0.45)',
            isLastMonthCurrent
          ),
          borderColor: buildMonthlyBarColors(
            monthlyBuckets.length,
            '#0F766E',
            'rgba(15, 118, 110, 0.65)',
            isLastMonthCurrent
          ),
          borderWidth: 1,
          borderRadius: 6,
          maxBarThickness: 56,
        },
      ],
    }),
    [isLastMonthCurrent, monthLabels, monthlyBuckets, t.axisItems]
  );

  const monthlyItemsOptions: ChartOptions<'bar'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        barValueLabels: { locale },
        tooltip: {
          callbacks: {
            title: (items) =>
              buildMonthlyTooltipTitle(
                items,
                isLastMonthCurrent,
                lastMonthIndex,
                t.chartCurrentMonthNote
              ),
            label: (ctx: TooltipItem<'bar'>) =>
              `${t.axisItems}: ${formatInteger(ctx.parsed.y, locale)} ${t.unitItems}`,
          },
        },
      },
      scales: {
        x: {
          title: { display: false },
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          grace: '12%',
          title: { display: true, text: t.axisItems },
          ticks: {
            callback: (value) => formatCompactAxisTick(value, locale),
          },
        },
      },
    }),
    [isLastMonthCurrent, lastMonthIndex, locale, t.axisItems, t.chartCurrentMonthNote, t.unitItems]
  );

  const monthlySpeedData: ChartData<'line', (number | null)[], string> = useMemo(
    () => ({
      labels: monthLabels,
      datasets: [
        {
          label: t.axisSpeed,
          data: monthlyBuckets.map((b) =>
            b.weightedSpeed !== null ? Math.round(b.weightedSpeed) : null
          ),
          borderColor: '#D97706',
          backgroundColor: 'rgba(217, 119, 6, 0.16)',
          pointBackgroundColor: '#B45309',
          pointRadius: 5,
          pointHoverRadius: 7,
          borderWidth: 2.5,
          tension: 0.15,
          fill: true,
          spanGaps: false,
        },
      ],
    }),
    [monthLabels, monthlyBuckets, t.axisSpeed]
  );

  const overallWeightedSpeed = aggregatedMetrics.weightedSpeedSheetsPerHour;

  const monthlySpeedOptions: ChartOptions<'line'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        speedLineAnnotations: {
          locale,
          averageSpeed: overallWeightedSpeed,
          averagePrefix: locale === 'bg' ? 'Средно' : 'Avg',
          unitLabel: t.unitSheetsPerHour,
        },
        tooltip: {
          callbacks: {
            label: (ctx: TooltipItem<'line'>) =>
              `${t.axisSpeed}: ${formatInteger(ctx.parsed.y, locale)} ${t.unitSheetsPerHour}`,
          },
        },
      },
      scales: {
        x: {
          offset: true,
          title: { display: false },
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          grace: '12%',
          title: { display: true, text: t.axisSpeed },
          ticks: {
            callback: (value) => formatInteger(Number(value), locale, ''),
          },
        },
      },
    }),
    [locale, overallWeightedSpeed, t.axisSpeed, t.unitSheetsPerHour]
  );

  const machineRunsSorted = useMemo(
    () =>
      machineBuckets
        .filter((m) => m.reportedRuns > 0)
        .sort((a, b) => b.reportedRuns - a.reportedRuns),
    [machineBuckets]
  );

  const runsByMachineData: ChartData<'doughnut', number[], string> = useMemo(
    () => ({
      labels: machineRunsSorted.map((m) => m.label),
      datasets: [
        {
          label: t.axisRuns,
          data: machineRunsSorted.map((m) => m.reportedRuns),
          backgroundColor: machineRunsSorted.map(
            (m) => machineColorMap.get(m.label)?.chartColor ?? '#1D4ED8'
          ),
          borderWidth: 2,
          borderColor: '#FFFFFF',
        },
      ],
    }),
    [machineColorMap, machineRunsSorted, t.axisRuns]
  );

  const runsByMachineOptions: ChartOptions<'doughnut'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        doughnutCenterTotal: {
          locale,
          unitLabel: t.unitRuns,
        },
        legend: {
          position: 'bottom',
          labels: {
            usePointStyle: true,
            padding: 16,
            generateLabels: (chart) => {
              const dataset = chart.data.datasets[0];
              const labels = chart.data.labels ?? [];
              const dataValues = (dataset?.data ?? []) as number[];
              const total = dataValues.reduce(
                (sum, val) => sum + (Number.isFinite(val) ? val : 0),
                0
              );
              const bgColors = Array.isArray(dataset?.backgroundColor)
                ? dataset.backgroundColor
                : [];

              return labels.map((label, idx) => {
                const value = dataValues[idx] ?? 0;
                const pct = total > 0 ? Math.round((value / total) * 100) : 0;
                const fillStyle =
                  typeof bgColors[idx] === 'string' ? bgColors[idx] : '#1D4ED8';

                return {
                  text: `${String(label)} — ${formatInteger(value, locale)} (${pct}%)`,
                  fillStyle,
                  strokeStyle: '#FFFFFF',
                  lineWidth: 2,
                  hidden: !chart.getDataVisibility(idx),
                  index: idx,
                  pointStyle: 'circle' as const,
                };
              });
            },
          },
        },
        tooltip: {
          callbacks: {
            label: (ctx: TooltipItem<'doughnut'>) =>
              `${ctx.label}: ${formatInteger(ctx.parsed, locale)} ${t.unitRuns}`,
          },
        },
      },
    }),
    [locale, t.unitRuns]
  );

  const sheetsByMaterialData: ChartData<'bar', number[], string> = useMemo(
    () => ({
      labels: materialsBySheetCount.map((m) => m.label),
      datasets: [
        {
          label: t.axisSheets,
          data: materialsBySheetCount.map((m) => m.sheets),
          backgroundColor: 'rgba(30, 58, 95, 0.88)',
          borderColor: '#1E3A5F',
          borderWidth: 1,
          borderRadius: 5,
        },
      ],
    }),
    [materialsBySheetCount, t.axisSheets]
  );

  const sheetsByMaterialOptions: ChartOptions<'bar'> = useMemo(
    () => ({
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: { right: 16 },
      },
      plugins: {
        legend: { display: false },
        barValueLabels: { locale },
        tooltip: {
          callbacks: {
            label: (ctx: TooltipItem<'bar'>) =>
              `${t.axisSheets}: ${formatInteger(ctx.parsed.x, locale)} ${t.unitSheets}`,
          },
        },
      },
      scales: {
        x: {
          beginAtZero: true,
          grace: '10%',
          title: { display: true, text: t.axisSheets },
          ticks: {
            callback: (value) => formatCompactAxisTick(value, locale),
          },
        },
        y: {
          title: { display: false },
          grid: { display: false },
        },
      },
    }),
    [locale, t.axisSheets, t.unitSheets]
  );

  const machineSetupsSorted = useMemo(
    () =>
      machineBuckets
        .filter((m) => m.mySetups > 0)
        .sort((a, b) => b.mySetups - a.mySetups),
    [machineBuckets]
  );

  const setupsData: ChartData<'bar', number[], string> = useMemo(() => {
    if (setupDimension === 'month') {
      return {
        labels: monthLabels,
        datasets: [
          {
            label: t.axisSetups,
            data: monthlyBuckets.map((b) => b.mySetups),
            backgroundColor: buildMonthlyBarColors(
              monthlyBuckets.length,
              'rgba(124, 58, 237, 0.85)',
              'rgba(124, 58, 237, 0.45)',
              isLastMonthCurrent
            ),
            borderColor: buildMonthlyBarColors(
              monthlyBuckets.length,
              '#6D28D9',
              'rgba(109, 40, 217, 0.65)',
              isLastMonthCurrent
            ),
            borderWidth: 1,
            borderRadius: 6,
            maxBarThickness: 56,
          },
        ],
      };
    }

    const machineBarColorEntries = machineSetupsSorted.map((machine, index) => {
      const paletteEntry = MACHINE_PALETTE[
        (machineColorMap.size + index) % MACHINE_PALETTE.length
      ];
      return machineColorMap.get(machine.label) ?? paletteEntry;
    });
    const machineBarColors = machineBarColorEntries.map(
      (entry) => entry?.chartColor ?? '#1D4ED8'
    );
    const machineBarBorderColors = machineBarColorEntries.map(
      (entry) => entry?.chartBorderColor ?? '#1E40AF'
    );

    return {
      labels: machineSetupsSorted.map((m) => m.label),
      datasets: [
        {
          label: t.axisSetups,
          data: machineSetupsSorted.map((m) => m.mySetups),
          backgroundColor: machineBarColors,
          borderColor: machineBarBorderColors,
          borderWidth: 1,
          borderRadius: 6,
          maxBarThickness: 56,
        },
      ],
    };
  }, [
    isLastMonthCurrent,
    machineColorMap,
    machineSetupsSorted,
    monthLabels,
    monthlyBuckets,
    setupDimension,
    t.axisSetups,
  ]);

  const setupsOptions: ChartOptions<'bar'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        barValueLabels: { locale },
        tooltip: {
          callbacks: {
            title: (items) =>
              buildMonthlyTooltipTitle(
                items,
                setupDimension === 'month' && isLastMonthCurrent,
                lastMonthIndex,
                t.chartCurrentMonthNote
              ),
            label: (ctx: TooltipItem<'bar'>) =>
              `${t.axisSetups}: ${formatInteger(ctx.parsed.y, locale)} ${t.unitCount}`,
          },
        },
      },
      scales: {
        x: {
          title: {
            display: setupDimension === 'machine',
            text: t.axisMachine,
          },
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          grace: '12%',
          title: { display: true, text: t.axisSetups },
          ticks: {
            precision: 0,
            callback: (value) => formatInteger(Number(value), locale, ''),
          },
        },
      },
    }),
    [
      isLastMonthCurrent,
      lastMonthIndex,
      locale,
      setupDimension,
      t.axisMachine,
      t.axisSetups,
      t.chartCurrentMonthNote,
      t.unitCount,
    ]
  );

  const setupAnalysisData: ChartData<'bar' | 'line', (number | null)[], string> = useMemo(() => {
    if (setupAnalysisDimension === 'month') {
      return {
        labels: setupMonthlyPoints.map((point) => point.label),
        datasets: [
          {
            type: 'bar',
            label: t.axisSetupToRunRatio,
            data: setupMonthlyPoints.map((point) => point.setupToRunRatioPercent),
            yAxisID: 'y',
            backgroundColor: buildMonthlyBarColors(
              setupMonthlyPoints.length,
              'rgba(124, 58, 237, 0.65)',
              'rgba(124, 58, 237, 0.35)',
              isLastMonthCurrent
            ),
            borderColor: buildMonthlyBarColors(
              setupMonthlyPoints.length,
              '#6D28D9',
              'rgba(109, 40, 217, 0.65)',
              isLastMonthCurrent
            ),
            borderWidth: 1,
            borderRadius: 6,
            maxBarThickness: 56,
          },
          {
            type: 'line',
            label: t.axisAverageSetupMinutes,
            data: setupMonthlyPoints.map((point) => point.averageSetupMinutes),
            yAxisID: 'y1',
            borderColor: '#D97706',
            backgroundColor: 'rgba(217, 119, 6, 0.14)',
            pointBackgroundColor: '#B45309',
            pointBorderColor: '#FFFFFF',
            pointBorderWidth: 1.5,
            pointRadius: 5,
            pointHoverRadius: 7,
            borderWidth: 2.5,
            tension: 0.15,
            fill: false,
            spanGaps: false,
          },
        ],
      };
    }

    const machineColorEntries = setupMachinePointsSorted.map((point, index) => {
      const paletteEntry = MACHINE_PALETTE[index % MACHINE_PALETTE.length];
      return machineColorMap.get(point.machine) ?? paletteEntry;
    });

    return {
      labels: setupMachinePointsSorted.map((point) => point.machine),
      datasets: [
        {
          type: 'bar',
          label: t.axisAverageSetupMinutes,
          data: setupMachinePointsSorted.map((point) => point.averageSetupMinutes),
          yAxisID: 'y',
          backgroundColor: machineColorEntries.map((entry) => entry?.chartColor ?? '#1D4ED8'),
          borderColor: machineColorEntries.map(
            (entry) => entry?.chartBorderColor ?? '#1E40AF'
          ),
          borderWidth: 1,
          borderRadius: 6,
          maxBarThickness: 56,
        },
      ],
    };
  }, [
    isLastMonthCurrent,
    machineColorMap,
    setupAnalysisDimension,
    setupMachinePointsSorted,
    setupMonthlyPoints,
    t.axisAverageSetupMinutes,
    t.axisSetupToRunRatio,
  ]);

  const setupAnalysisOptions: ChartOptions<'bar' | 'line'> = useMemo(() => {
    const isMonthly = setupAnalysisDimension === 'month';

    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: isMonthly,
          position: 'top',
          labels: { usePointStyle: true, padding: 14 },
        },
        tooltip: {
          callbacks: {
            title: (items) => {
              const item = items[0];
              if (!item) {
                return '';
              }
              if (
                isMonthly &&
                isLastMonthCurrent &&
                item.dataIndex === setupMonthlyPoints.length - 1
              ) {
                return `${item.label} ${t.chartCurrentMonthNote}`;
              }
              return item.label;
            },
            label: (context) => {
              if (isMonthly) {
                if (context.dataset.type === 'line') {
                  return `${t.tooltipAverageSetup}: ${formatHoursAsClock(
                    context.parsed.y === null ? null : context.parsed.y / 60
                  )}`;
                }
                return `${t.tooltipSetupToRunRatio}: ${formatDecimal(
                  context.parsed.y,
                  locale,
                  1
                )}%`;
              }

              const point = setupMachinePointsSorted[context.dataIndex];
              if (!point) {
                return '';
              }
              return [
                `${t.tooltipAverageSetup}: ${formatHoursAsClock(
                  (point.averageSetupMinutes ?? 0) / 60
                )}`,
                `${t.tooltipSetupToRunRatio}: ${formatDecimal(
                  point.setupToRunRatioPercent,
                  locale,
                  1,
                  t.unknownValue
                )}${point.setupToRunRatioPercent !== null ? '%' : ''}`,
                `${t.tooltipTotalSetupTime}: ${formatHoursAsClock(point.totalSetupHours)}`,
                `${t.tooltipMeasuredSetups}: ${formatInteger(
                  point.measuredSetupCount,
                  locale
                )}`,
              ];
            },
          },
        },
      },
      scales: {
        x: {
          title: {
            display: !isMonthly,
            text: t.axisMachine,
          },
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          grace: '16%',
          title: {
            display: true,
            text: isMonthly ? t.axisSetupToRunRatio : t.axisAverageSetupMinutes,
          },
          ticks: {
            callback: (value) =>
              isMonthly
                ? `${formatDecimal(Number(value), locale, 1, '')}%`
                : formatInteger(Number(value), locale, ''),
          },
        },
        y1: {
          display: isMonthly,
          position: 'right',
          beginAtZero: true,
          grace: '16%',
          title: { display: true, text: t.axisAverageSetupMinutes },
          grid: { drawOnChartArea: false },
          ticks: {
            callback: (value) => formatInteger(Number(value), locale, ''),
          },
        },
      },
    };
  }, [
    isLastMonthCurrent,
    locale,
    setupAnalysisDimension,
    setupMachinePointsSorted,
    setupMonthlyPoints.length,
    t.axisAverageSetupMinutes,
    t.axisMachine,
    t.axisSetupToRunRatio,
    t.chartCurrentMonthNote,
    t.tooltipAverageSetup,
    t.tooltipMeasuredSetups,
    t.tooltipSetupToRunRatio,
    t.tooltipTotalSetupTime,
    t.unknownValue,
  ]);

  const hasSetupAnalysisData =
    setupAnalysisDimension === 'month'
      ? setupMonthlyPoints.length > 0
      : setupMachinePointsSorted.length > 0;

  const factorImpactData: ChartData<'bar', (number | null)[], string> = useMemo(
    () => ({
      labels: speedFactorComparisons.map((comparison) =>
        getSpeedFactorLabel(comparison.factor, t)
      ),
      datasets: [
        {
          label: t.factorImpactWithoutFactor,
          data: speedFactorComparisons.map(
            (comparison) => comparison.withoutFactor.weightedSpeedSheetsPerHour
          ),
          backgroundColor: 'rgba(100, 116, 139, 0.78)',
          borderColor: '#64748b',
          borderWidth: 1,
          borderRadius: 6,
          maxBarThickness: 44,
        },
        {
          label: t.factorImpactWithFactor,
          data: speedFactorComparisons.map(
            (comparison) => comparison.withFactor.weightedSpeedSheetsPerHour
          ),
          backgroundColor: 'rgba(29, 78, 216, 0.88)',
          borderColor: '#1d4ed8',
          borderWidth: 1,
          borderRadius: 6,
          maxBarThickness: 44,
        },
      ],
    }),
    [
      speedFactorComparisons,
      t.factorImpactLaminate,
      t.factorImpactPalletLoading,
      t.factorImpactWaste,
      t.factorImpactWithFactor,
      t.factorImpactWithoutFactor,
    ]
  );

  const factorImpactOptions: ChartOptions<'bar'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'point', intersect: true },
      plugins: {
        barValueLabels: { locale },
        legend: {
          display: true,
          position: 'top',
          labels: { usePointStyle: true, padding: 14 },
        },
        tooltip: {
          callbacks: {
            title: (items) => {
              const item = items[0];
              const comparison = item
                ? speedFactorComparisons[item.dataIndex]
                : undefined;
              return item && comparison
                ? getSpeedFactorStateTitle(
                    comparison.factor,
                    item.datasetIndex === 1,
                    t
                  )
                : '';
            },
            label: (context: TooltipItem<'bar'>) => {
              const comparison = speedFactorComparisons[context.dataIndex];
              if (!comparison) {
                return '';
              }

              const sideStats =
                context.datasetIndex === 0
                  ? comparison.withoutFactor
                  : comparison.withFactor;
              if (
                sideStats.runCount === 0 ||
                sideStats.weightedSpeedSheetsPerHour === null
              ) {
                return t.noRecords;
              }

              const lines = [
                `${t.tooltipWeightedSpeed}: ${formatInteger(
                  Math.round(sideStats.weightedSpeedSheetsPerHour),
                  locale
                )} ${t.unitSheetsPerHourShort}`,
                `${t.tooltipProductionRuns}: ${formatInteger(sideStats.runCount, locale)}`,
                `${t.tooltipTotalSheets}: ${formatInteger(sideStats.totalSheets, locale)}`,
              ];
              if (context.datasetIndex === 1 && comparison.deltaPercent !== null) {
                lines.push(
                  `${t.tooltipSpeedChange}: ${formatSignedPercent(
                    comparison.deltaPercent,
                    locale
                  )}`
                );
              }
              return lines;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          grace: '16%',
          title: { display: true, text: t.axisSpeed },
          ticks: {
            callback: (value) => formatInteger(Number(value), locale, ''),
          },
        },
      },
    }),
    [locale, speedFactorComparisons, t]
  );
  const itemsPerSheetSpeedChartData: ChartData<'bar', (number | null)[], string> =
    useMemo(
      () => ({
        labels: itemsPerSheetSpeedData.map((item) =>
          getItemsPerSheetBucketLabel(item.bucket, t)
        ),
        datasets: [
          {
            label: t.axisSpeed,
            data: itemsPerSheetSpeedData.map(
              (item) => item.weightedSpeedSheetsPerHour ?? 0
            ),
            backgroundColor:
              itemsPerSheetMachineColor?.rowBackgroundColor ??
              'rgba(29, 78, 216, 0.35)',
            borderColor: itemsPerSheetMachineColor?.chartBorderColor ?? '#1E40AF',
            borderWidth: 1,
            borderRadius: 6,
            maxBarThickness: 56,
          },
        ],
      }),
      [
        itemsPerSheetMachineColor,
        itemsPerSheetSpeedData,
        t.axisSpeed,
        t.chartItemsPerSheetBucketNinePlus,
        t.chartItemsPerSheetBucketOneTwo,
        t.chartItemsPerSheetBucketThreeEight,
      ]
    );

  const dieComplexityChartData: ChartData<'bar', number[], string> = useMemo(
    () => ({
      labels: dieComplexityStats.map((item) => t.dieComplexityLabels[item.complexity]),
      datasets: [
        {
          label: t.tooltipWeightedSpeed,
          data: dieComplexityStats.map((item) => item.weightedSpeedSheetsPerHour ?? 0),
          yAxisID: 'ySpeed',
          backgroundColor: itemsPerSheetMachineColor?.rowBackgroundColor ?? 'rgba(29, 78, 216, 0.35)',
          borderColor: itemsPerSheetMachineColor?.chartBorderColor ?? '#1E40AF',
          borderWidth: 1,
          borderRadius: 6,
          maxBarThickness: 56,
        },
        {
          label: t.axisAverageSetupMinutes,
          data: dieComplexityStats.map((item) => item.averageSetupMinutes ?? 0),
          yAxisID: 'ySetup',
          backgroundColor: 'rgba(245, 158, 11, 0.35)',
          borderColor: '#B45309',
          borderWidth: 1,
          borderRadius: 6,
          maxBarThickness: 56,
        },
      ],
    }),
    [dieComplexityStats, itemsPerSheetMachineColor, t.axisAverageSetupMinutes, t.dieComplexityLabels, t.tooltipWeightedSpeed]
  );

  const dieComplexityChartOptions: ChartOptions<'bar'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: true, position: 'top' },
        barValueLabels: { locale },
        tooltip: {
          callbacks: {
            label: (context: TooltipItem<'bar'>) => {
              const item = dieComplexityStats[context.dataIndex];
              if (!item) return '';
              if (context.datasetIndex === 0) {
                if (item.weightedSpeedSheetsPerHour === null || item.runCount === 0) return t.noRecords;
                return [
                  `${t.tooltipWeightedSpeed}: ${formatInteger(Math.round(item.weightedSpeedSheetsPerHour), locale)} ${t.unitSheetsPerHourShort}`,
                  `${t.tooltipProductionRuns}: ${formatInteger(item.runCount, locale)}`,
                ];
              }
              if (item.averageSetupMinutes === null || item.setupCount === 0) return t.noRecords;
              return [
                `${t.axisAverageSetupMinutes}: ${formatDecimal(item.averageSetupMinutes, locale, 1)}`,
                `${t.tooltipMeasuredSetups}: ${formatInteger(item.setupCount, locale)}`,
              ];
            },
          },
        },
      },
      scales: {
        x: { grid: { display: false } },
        ySpeed: {
          type: 'linear',
          position: 'left',
          beginAtZero: true,
          title: { display: true, text: t.axisSpeed },
          ticks: { callback: (value) => formatInteger(Number(value), locale, '') },
        },
        ySetup: {
          type: 'linear',
          position: 'right',
          beginAtZero: true,
          title: { display: true, text: t.axisAverageSetupMinutes },
          grid: { drawOnChartArea: false },
          ticks: { callback: (value) => formatDecimal(Number(value), locale, 0) },
        },
      },
    }),
    [dieComplexityStats, locale, t.axisAverageSetupMinutes, t.axisSpeed, t.noRecords, t.tooltipMeasuredSetups, t.tooltipProductionRuns, t.tooltipWeightedSpeed, t.unitSheetsPerHourShort]
  );

  const itemsPerSheetSpeedOptions: ChartOptions<'bar'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        barValueLabels: { locale },
        tooltip: {
          callbacks: {
            label: (context: TooltipItem<'bar'>) => {
              const item = itemsPerSheetSpeedData[context.dataIndex];
              if (!item) {
                return '';
              }
              if (
                item.runCount === 0 ||
                item.weightedSpeedSheetsPerHour === null
              ) {
                return t.noRecords;
              }

              return [
                `${t.tooltipWeightedSpeed}: ${formatInteger(
                  Math.round(item.weightedSpeedSheetsPerHour),
                  locale
                )} ${t.unitSheetsPerHourShort}`,
                `${t.tooltipProductionRuns}: ${formatInteger(item.runCount, locale)}`,
                `${t.tooltipTotalSheets}: ${formatInteger(item.totalSheets, locale)} ${t.unitSheets}`,
              ];
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          grace: '16%',
          title: { display: true, text: t.axisSpeed },
          ticks: {
            callback: (value) => formatInteger(Number(value), locale, ''),
          },
        },
      },
    }),
    [
      itemsPerSheetSpeedData,
      locale,
      t.axisSpeed,
      t.noRecords,
      t.tooltipProductionRuns,
      t.tooltipTotalSheets,
      t.tooltipWeightedSpeed,
      t.unitSheets,
      t.unitSheetsPerHourShort,
    ]
  );

  const hasSpeedFactorData = speedFactorComparisons.length > 0;
  const hasItemsPerSheetSpeedData = itemsPerSheetSpeedData.some(
    (item) => item.runCount > 0
  );

  if (records.length === 0) {
    return null;
  }

  return (
    <section className="charts-section" aria-label={t.chartsSectionTitle}>
      <h2 className="section-title">{t.chartsSectionTitle}</h2>

      <div className="charts-grid">
        <article className="chart-card">
          <div className="chart-card-header">
            <h3 className="chart-title">{t.chartMonthlySheetsTitle}</h3>
            <p className="chart-subtitle">{t.chartMonthlySheetsSubtitle}</p>
          </div>
          <div className="chart-canvas-wrapper">
            {monthlyBuckets.length > 0 ? (
              <Bar
                data={monthlySheetsData}
                options={monthlySheetsOptions}
                plugins={[barValueLabelsPlugin]}
              />
            ) : (
              <p className="chart-empty">{t.noChartData}</p>
            )}
          </div>
        </article>

        <article className="chart-card">
          <div className="chart-card-header">
            <h3 className="chart-title">{t.chartMonthlyItemsTitle}</h3>
            <p className="chart-subtitle">{t.chartMonthlyItemsSubtitle}</p>
          </div>
          <div className="chart-canvas-wrapper">
            {monthlyBuckets.length > 0 ? (
              <Bar
                data={monthlyItemsData}
                options={monthlyItemsOptions}
                plugins={[barValueLabelsPlugin]}
              />
            ) : (
              <p className="chart-empty">{t.noChartData}</p>
            )}
          </div>
        </article>

        <article className="chart-card">
          <div className="chart-card-header">
            <h3 className="chart-title">{t.chartMonthlySpeedTitle}</h3>
          </div>
          <div className="chart-canvas-wrapper">
            {monthlyBuckets.length > 0 ? (
              <Line
                data={monthlySpeedData}
                options={monthlySpeedOptions}
                plugins={[speedLineAnnotationsPlugin]}
              />
            ) : (
              <p className="chart-empty">{t.noChartData}</p>
            )}
          </div>
        </article>

        <article className="chart-card">
          <div className="chart-card-header">
            <h3 className="chart-title">{t.chartRunsByMachineTitle}</h3>
          </div>
          <div className="chart-canvas-wrapper">
            {machineRunsSorted.length > 0 ? (
              <Doughnut
                data={runsByMachineData}
                options={runsByMachineOptions}
                plugins={[doughnutCenterTotalPlugin]}
              />
            ) : (
              <p className="chart-empty">{t.noChartData}</p>
            )}
          </div>
        </article>

        <article className="chart-card chart-card-wide">
          <div className="chart-card-header chart-card-header-split">
            <div>
              <h3 className="chart-title">{t.chartSetupsTitle}</h3>
            </div>
            <div className="segmented-control" role="group" aria-label={t.chartSetupsTitle}>
              <button
                type="button"
                className={`segmented-btn ${setupDimension === 'month' ? 'active' : ''}`}
                aria-pressed={setupDimension === 'month'}
                onClick={() => setSetupDimension('month')}
              >
                {t.chartSetupsByMonth}
              </button>
              <button
                type="button"
                className={`segmented-btn ${setupDimension === 'machine' ? 'active' : ''}`}
                aria-pressed={setupDimension === 'machine'}
                onClick={() => setSetupDimension('machine')}
              >
                {t.chartSetupsByMachine}
              </button>
            </div>
          </div>
          <div className="chart-canvas-wrapper">
            <Bar
              data={setupsData}
              options={setupsOptions}
              plugins={[barValueLabelsPlugin]}
            />
          </div>
        </article>

        <article className="chart-card chart-card-wide">
          <div className="chart-card-header chart-card-header-split">
            <div>
              <h3 className="chart-title">{t.chartSetupAnalysisTitle}</h3>
            </div>
            <div
              className="segmented-control"
              role="group"
              aria-label={t.chartSetupAnalysisTitle}
            >
              <button
                type="button"
                className={`segmented-btn ${setupAnalysisDimension === 'month' ? 'active' : ''}`}
                aria-pressed={setupAnalysisDimension === 'month'}
                onClick={() => setSetupAnalysisDimension('month')}
              >
                {t.chartSetupAnalysisByMonth}
              </button>
              <button
                type="button"
                className={`segmented-btn ${setupAnalysisDimension === 'machine' ? 'active' : ''}`}
                aria-pressed={setupAnalysisDimension === 'machine'}
                onClick={() => setSetupAnalysisDimension('machine')}
              >
                {t.chartSetupAnalysisByMachine}
              </button>
            </div>
          </div>
          <div className="chart-canvas-wrapper">
            {hasSetupAnalysisData ? (
              <Chart
                key={setupAnalysisDimension}
                type="bar"
                data={setupAnalysisData}
                options={setupAnalysisOptions}
                plugins={[setupClockLabelsPlugin]}
              />
            ) : (
              <p className="chart-empty">{t.noChartData}</p>
            )}
          </div>
        </article>

        {hasItemsPerSheetSpeedData && (
          <article className="chart-card chart-card-wide">
            <div className="chart-card-header chart-card-header-split">
              <h3 className="chart-title">{t.chartItemsPerSheetSpeedTitle}</h3>
              <span
                className="chart-machine-badge"
                style={{
                  backgroundColor:
                    itemsPerSheetMachineColor?.rowBackgroundColor ??
                    'rgba(29, 78, 216, 0.08)',
                  borderColor:
                    itemsPerSheetMachineColor?.chartBorderColor ?? '#1E40AF',
                  color: itemsPerSheetMachineColor?.chartBorderColor ?? '#1E40AF',
                }}
              >
                <span
                  className="chart-machine-badge-dot"
                  style={{
                    backgroundColor:
                      itemsPerSheetMachineColor?.chartColor ?? '#1D4ED8',
                  }}
                  aria-hidden="true"
                />
                {SPEED_FACTOR_MACHINE}
              </span>
            </div>
            <div className="chart-canvas-wrapper">
              <Bar
                data={itemsPerSheetSpeedChartData}
                options={itemsPerSheetSpeedOptions}
                plugins={[barValueLabelsPlugin]}
              />
            </div>
          </article>
        )}

        {hasDieComplexityData && (
          <article className="chart-card chart-card-wide">
            <div className="chart-card-header chart-card-header-split">
              <h3 className="chart-title">{t.chartDieComplexityImpactTitle}</h3>
              <span
                className="chart-machine-badge"
                style={{
                  backgroundColor: itemsPerSheetMachineColor?.rowBackgroundColor ?? 'rgba(29, 78, 216, 0.08)',
                  borderColor: itemsPerSheetMachineColor?.chartBorderColor ?? '#1E40AF',
                  color: itemsPerSheetMachineColor?.chartBorderColor ?? '#1E40AF',
                }}
              >
                <span
                  className="chart-machine-badge-dot"
                  style={{ backgroundColor: itemsPerSheetMachineColor?.chartColor ?? '#1D4ED8' }}
                  aria-hidden="true"
                />
                {SPEED_FACTOR_MACHINE}
              </span>
            </div>
            <div className="chart-canvas-wrapper">
              <Bar
                data={dieComplexityChartData}
                options={dieComplexityChartOptions}
                plugins={[barValueLabelsPlugin]}
              />
            </div>
          </article>
        )}

        {hasSpeedFactorData && (
          <article className="chart-card chart-card-wide">
            <div className="chart-card-header chart-card-header-split">
              <h3 className="chart-title">{t.chartFactorImpactTitle}</h3>
              <span
                className="chart-machine-badge"
                style={{
                  backgroundColor:
                    speedFactorMachineColor?.rowBackgroundColor ?? 'rgba(29, 78, 216, 0.08)',
                  borderColor: speedFactorMachineColor?.chartBorderColor ?? '#1E40AF',
                  color: speedFactorMachineColor?.chartBorderColor ?? '#1E40AF',
                }}
              >
                <span
                  className="chart-machine-badge-dot"
                  style={{ backgroundColor: speedFactorMachineColor?.chartColor ?? '#1D4ED8' }}
                  aria-hidden="true"
                />
                {SPEED_FACTOR_MACHINE}
              </span>
            </div>
            <div className="chart-canvas-wrapper">
              <Bar
                key={`factor-impact-${SPEED_FACTOR_MACHINE}`}
                data={factorImpactData}
                options={factorImpactOptions}
                plugins={[barValueLabelsPlugin]}
              />
            </div>
          </article>
        )}

        <article className="chart-card chart-card-full">
          <div className="chart-card-header">
            <h3 className="chart-title">{t.chartSheetsByMaterialTitle}</h3>
          </div>
          <div
            className="chart-canvas-wrapper"
            style={{ height: `${Math.max(290, activeMaterials.length * 34 + 60)}px` }}
          >
            {activeMaterials.length > 0 ? (
              <Bar
                data={sheetsByMaterialData}
                options={sheetsByMaterialOptions}
                plugins={[barValueLabelsPlugin]}
              />
            ) : (
              <p className="chart-empty">{t.noChartData}</p>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}
