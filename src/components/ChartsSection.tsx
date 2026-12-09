import { useMemo, useState } from 'react';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import type { ChartData, ChartOptions, ChartType, Plugin, TooltipItem } from 'chart.js';
import type {
  Locale,
  NormalizedProductionRecord,
  SetupChartDimension,
} from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';
import { formatInteger, formatMonthLabel } from '../i18n/formatters';
import { computeAggregatedMetrics, groupByCategory, groupByMonth } from '../utils/metrics';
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

export function ChartsSection({ records, machineColorMap, locale, t }: ChartsSectionProps) {
  const [setupDimension, setSetupDimension] = useState<SetupChartDimension>('month');

  const aggregatedMetrics = useMemo(() => computeAggregatedMetrics(records), [records]);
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
    () => materialBuckets.filter((m) => m.sheets > 0),
    [materialBuckets]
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
      labels: activeMaterials.map((m) => m.label),
      datasets: [
        {
          label: t.axisSheets,
          data: activeMaterials.map((m) => m.sheets),
          backgroundColor: 'rgba(30, 58, 95, 0.88)',
          borderColor: '#1E3A5F',
          borderWidth: 1,
          borderRadius: 5,
        },
      ],
    }),
    [activeMaterials, t.axisSheets]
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
          <div className="chart-card-header">
            <h3 className="chart-title">{t.chartSheetsByMaterialTitle}</h3>
          </div>
          <div
            className="chart-canvas-wrapper"
            style={{ height: `${Math.max(260, activeMaterials.length * 34 + 60)}px` }}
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
      </div>
    </section>
  );
}
