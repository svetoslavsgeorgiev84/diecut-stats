import { useMemo, useState } from 'react';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import type { ChartData, ChartOptions, TooltipItem } from 'chart.js';
import type {
  Locale,
  NormalizedProductionRecord,
  SetupChartDimension,
} from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';
import { formatInteger, formatMonthLabel } from '../i18n/formatters';
import { groupByCategory, groupByMonth } from '../utils/metrics';

interface ChartsSectionProps {
  readonly records: readonly NormalizedProductionRecord[];
  readonly locale: Locale;
  readonly t: TranslationDictionary;
}

const MACHINE_PALETTE: readonly string[] = [
  '#1D4ED8',
  '#0D9488',
  '#D97706',
  '#7C3AED',
  '#DC2626',
  '#059669',
];

export function ChartsSection({ records, locale, t }: ChartsSectionProps) {
  const [setupDimension, setSetupDimension] = useState<SetupChartDimension>('month');

  const monthlyBuckets = useMemo(() => groupByMonth(records), [records]);
  const machineBuckets = useMemo(
    () => groupByCategory(records, (r) => r.machine, t.unspecifiedCategory),
    [records, t.unspecifiedCategory]
  );
  const materialBuckets = useMemo(
    () => groupByCategory(records, (r) => r.material, t.unspecifiedCategory),
    [records, t.unspecifiedCategory]
  );

  const monthLabels = useMemo(
    () => monthlyBuckets.map((b) => formatMonthLabel(b.monthKey, locale)),
    [monthlyBuckets, locale]
  );

  const monthlySheetsData: ChartData<'bar', number[], string> = useMemo(
    () => ({
      labels: monthLabels,
      datasets: [
        {
          label: t.axisSheets,
          data: monthlyBuckets.map((b) => b.sheets),
          backgroundColor: 'rgba(29, 78, 216, 0.85)',
          borderColor: '#1E40AF',
          borderWidth: 1,
          borderRadius: 6,
        },
      ],
    }),
    [monthLabels, monthlyBuckets, t.axisSheets]
  );

  const monthlySheetsOptions: ChartOptions<'bar'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx: TooltipItem<'bar'>) =>
              `${t.axisSheets}: ${formatInteger(ctx.parsed.y, locale)} ${t.unitSheets}`,
          },
        },
      },
      scales: {
        x: {
          title: { display: true, text: t.axisMonth },
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          title: { display: true, text: t.axisSheets },
          ticks: {
            callback: (value) => formatInteger(Number(value), locale, ''),
          },
        },
      },
    }),
    [locale, t.axisMonth, t.axisSheets, t.unitSheets]
  );

  const monthlyItemsData: ChartData<'bar', number[], string> = useMemo(
    () => ({
      labels: monthLabels,
      datasets: [
        {
          label: t.axisItems,
          data: monthlyBuckets.map((b) => b.items),
          backgroundColor: 'rgba(13, 148, 136, 0.85)',
          borderColor: '#0F766E',
          borderWidth: 1,
          borderRadius: 6,
        },
      ],
    }),
    [monthLabels, monthlyBuckets, t.axisItems]
  );

  const monthlyItemsOptions: ChartOptions<'bar'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx: TooltipItem<'bar'>) =>
              `${t.axisItems}: ${formatInteger(ctx.parsed.y, locale)} ${t.unitItems}`,
          },
        },
      },
      scales: {
        x: {
          title: { display: true, text: t.axisMonth },
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          title: { display: true, text: t.axisItems },
          ticks: {
            callback: (value) => formatInteger(Number(value), locale, ''),
          },
        },
      },
    }),
    [locale, t.axisItems, t.axisMonth, t.unitItems]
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
          tension: 0.25,
          fill: true,
          spanGaps: false,
        },
      ],
    }),
    [monthLabels, monthlyBuckets, t.axisSpeed]
  );

  const monthlySpeedOptions: ChartOptions<'line'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx: TooltipItem<'line'>) =>
              `${t.axisSpeed}: ${formatInteger(ctx.parsed.y, locale)} ${t.unitSheetsPerHour}`,
          },
        },
      },
      scales: {
        x: {
          title: { display: true, text: t.axisMonth },
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          title: { display: true, text: t.axisSpeed },
          ticks: {
            callback: (value) => formatInteger(Number(value), locale, ''),
          },
        },
      },
    }),
    [locale, t.axisMonth, t.axisSpeed, t.unitSheetsPerHour]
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
            (_, idx) => MACHINE_PALETTE[idx % MACHINE_PALETTE.length] ?? '#1D4ED8'
          ),
          borderWidth: 2,
          borderColor: '#FFFFFF',
        },
      ],
    }),
    [machineRunsSorted, t.axisRuns]
  );

  const runsByMachineOptions: ChartOptions<'doughnut'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { usePointStyle: true, padding: 16 },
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

  const sheetsByMaterialData: ChartData<'bar', number[], string> = useMemo(() => {
    const activeMaterials = materialBuckets.filter((m) => m.sheets > 0);
    return {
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
    };
  }, [materialBuckets, t.axisSheets]);

  const sheetsByMaterialOptions: ChartOptions<'bar'> = useMemo(
    () => ({
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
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
          title: { display: true, text: t.axisSheets },
          ticks: {
            callback: (value) => formatInteger(Number(value), locale, ''),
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
            backgroundColor: 'rgba(124, 58, 237, 0.85)',
            borderColor: '#6D28D9',
            borderWidth: 1,
            borderRadius: 6,
          },
        ],
      };
    }

    return {
      labels: machineSetupsSorted.map((m) => m.label),
      datasets: [
        {
          label: t.axisSetups,
          data: machineSetupsSorted.map((m) => m.mySetups),
          backgroundColor: 'rgba(124, 58, 237, 0.85)',
          borderColor: '#6D28D9',
          borderWidth: 1,
          borderRadius: 6,
        },
      ],
    };
  }, [setupDimension, monthLabels, monthlyBuckets, machineSetupsSorted, t.axisSetups]);

  const setupsOptions: ChartOptions<'bar'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx: TooltipItem<'bar'>) =>
              `${t.axisSetups}: ${formatInteger(ctx.parsed.y, locale)} ${t.unitCount}`,
          },
        },
      },
      scales: {
        x: {
          title: {
            display: true,
            text: setupDimension === 'month' ? t.axisMonth : t.axisMachine,
          },
          grid: { display: false },
        },
        y: {
          beginAtZero: true,
          title: { display: true, text: t.axisSetups },
          ticks: {
            precision: 0,
            callback: (value) => formatInteger(Number(value), locale, ''),
          },
        },
      },
    }),
    [locale, setupDimension, t.axisMachine, t.axisMonth, t.axisSetups, t.unitCount]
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
              <Bar data={monthlySheetsData} options={monthlySheetsOptions} />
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
              <Bar data={monthlyItemsData} options={monthlyItemsOptions} />
            ) : (
              <p className="chart-empty">{t.noChartData}</p>
            )}
          </div>
        </article>

        <article className="chart-card">
          <div className="chart-card-header">
            <h3 className="chart-title">{t.chartMonthlySpeedTitle}</h3>
            <p className="chart-subtitle">{t.chartMonthlySpeedSubtitle}</p>
          </div>
          <div className="chart-canvas-wrapper">
            {monthlyBuckets.length > 0 ? (
              <Line data={monthlySpeedData} options={monthlySpeedOptions} />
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
              <Doughnut data={runsByMachineData} options={runsByMachineOptions} />
            ) : (
              <p className="chart-empty">{t.noChartData}</p>
            )}
          </div>
        </article>

        <article className="chart-card chart-card-wide">
          <div className="chart-card-header">
            <h3 className="chart-title">{t.chartSheetsByMaterialTitle}</h3>
            <p className="chart-subtitle">{t.chartSheetsByMaterialSubtitle}</p>
          </div>
          <div
            className="chart-canvas-wrapper"
            style={{ height: `${Math.max(280, materialBuckets.filter((m) => m.sheets > 0).length * 36)}px` }}
          >
            {materialBuckets.length > 0 ? (
              <Bar data={sheetsByMaterialData} options={sheetsByMaterialOptions} />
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
            <Bar data={setupsData} options={setupsOptions} />
          </div>
        </article>
      </div>
    </section>
  );
}
