import type { AggregatedMetrics, Locale } from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';
import { formatDecimal, formatHoursAsClock, formatInteger } from '../i18n/formatters';

interface KpiGridProps {
  readonly metrics: AggregatedMetrics;
  readonly locale: Locale;
  readonly t: TranslationDictionary;
}

export function KpiGrid({ metrics, locale, t }: KpiGridProps) {
  return (
    <section className="kpi-grid" aria-label="KPI">
      <article className="kpi-card">
        <span className="kpi-title">{t.kpiRecordsTitle}</span>
        <div className="kpi-value">{formatInteger(metrics.totalRecords, locale)}</div>
        <span className="kpi-sub">
          {formatInteger(metrics.productionRecordsCount, locale)} /{' '}
          {formatInteger(metrics.setupOnlyRecordsCount, locale)} ({t.kpiRecordsSub})
        </span>
      </article>

      <article className="kpi-card">
        <span className="kpi-title">{t.kpiRunsTitle}</span>
        <div className="kpi-value">
          {formatInteger(metrics.reportedRunsCount, locale)}{' '}
          <span className="kpi-unit">{t.unitRuns}</span>
        </div>
      </article>

      <article className="kpi-card">
        <span className="kpi-title">{t.kpiSheetsTitle}</span>
        <div className="kpi-value">
          {formatInteger(metrics.totalSheets, locale)}{' '}
          <span className="kpi-unit">{t.unitSheets}</span>
        </div>
        <span className="kpi-sub">{t.kpiSheetsSub}</span>
      </article>

      <article className="kpi-card">
        <span className="kpi-title">{t.kpiItemsTitle}</span>
        <div className="kpi-value">
          {formatInteger(metrics.totalItems, locale)}{' '}
          <span className="kpi-unit">{t.unitItems}</span>
        </div>
        <span className="kpi-sub">{t.kpiItemsSub}</span>
      </article>

      <article className="kpi-card">
        <span className="kpi-title">{t.kpiRunTimeTitle}</span>
        <div className="kpi-value">
          {formatDecimal(metrics.totalProductionRunHours, locale, 2)}{' '}
          <span className="kpi-unit">{t.unitHours}</span>
        </div>
      </article>

      <article className="kpi-card kpi-card-highlight">
        <span className="kpi-title">{t.kpiSpeedTitle}</span>
        <div className="kpi-value">
          {formatInteger(metrics.weightedSpeedSheetsPerHour, locale)}{' '}
          {metrics.weightedSpeedSheetsPerHour !== null && (
            <span className="kpi-unit">{t.unitSheetsPerHour}</span>
          )}
        </div>
        <span className="kpi-sub">{t.kpiSpeedSub}</span>
      </article>

      <article className="kpi-card">
        <span className="kpi-title">{t.kpiNewDieTitle}</span>
        <div className="kpi-value">
          {formatInteger(metrics.newDieCount, locale)}{' '}
          <span className="kpi-unit">{t.unitRuns}</span>
        </div>
        <span className="kpi-sub">
          {t.kpiNewDieSub
            .replace('{true}', formatInteger(metrics.newDieCount, locale))
            .replace('{false}', formatInteger(metrics.notNewDieCount, locale))
            .replace('{unknown}', formatInteger(metrics.newDieUnknownCount, locale))}
        </span>
      </article>

      <article className="kpi-card">
        <span className="kpi-title">{t.kpiPertinaxTitle}</span>
        <div className="kpi-value">
          {formatInteger(metrics.pertinaxCount, locale)}{' '}
          <span className="kpi-unit">{t.unitRuns}</span>
        </div>
        <span className="kpi-sub">
          {t.kpiPertinaxSub
            .replace('{true}', formatInteger(metrics.pertinaxCount, locale))
            .replace('{false}', formatInteger(metrics.noPertinaxCount, locale))
            .replace('{unknown}', formatInteger(metrics.pertinaxUnknownCount, locale))}
        </span>
      </article>

      <article className="kpi-card">
        <span className="kpi-title">{t.kpiMachineProcessTitle}</span>
        <div className="kpi-value">
          {formatInteger(metrics.distinctMachineCount, locale)}{' '}
          <span className="kpi-unit">{t.filterMachine.toLocaleLowerCase(locale)}</span>
        </div>
        <span className="kpi-sub">
          {t.kpiMachineProcessSub
            .replace('{machines}', formatInteger(metrics.distinctMachineCount, locale))
            .replace('{processes}', formatInteger(metrics.distinctProcessCount, locale))}
        </span>
      </article>

      <article className="kpi-card">
        <span className="kpi-title">{t.kpiSetupsTitle}</span>
        <div className="kpi-value">
          {formatInteger(metrics.mySetupCount, locale)}{' '}
          <span className="kpi-unit">{t.unitCount}</span>
        </div>
      </article>

      <article className="kpi-card kpi-card-highlight kpi-card-setup-ratio">
        <span className="kpi-title">{t.kpiSetupRatioTitle}</span>
        <div className="kpi-value">
          {formatDecimal(
            metrics.setupAnalyticsSummary.setupToRunRatioPercent,
            locale,
            1,
            t.unknownValue
          )}
          {metrics.setupAnalyticsSummary.setupToRunRatioPercent !== null && (
            <span className="kpi-unit">%</span>
          )}
        </div>
        <span className="kpi-sub">
          {t.kpiSetupAverageLabel}:{' '}
          {formatHoursAsClock(metrics.setupAnalyticsSummary.averageSetupHours, t.unknownValue)}
          {metrics.setupAnalyticsSummary.averageSetupHours !== null && ` ${t.kpiHoursUnit}`}
          {' ('}{formatInteger(metrics.setupAnalyticsSummary.measuredSetupCount, locale)}
          {t.kpiSetupCountLabel}{')'}
        </span>
        <span className="kpi-sub">
          {t.kpiTotalSetupTimeLabel}:{' '}
          {formatHoursAsClock(metrics.setupAnalyticsSummary.totalMeasuredSetupHours)}
          {' '}{t.kpiHoursUnit}{' · '}{t.kpiTotalRunTimeLabel}:{' '}
          {formatHoursAsClock(metrics.totalProductionRunHours)}{' '}{t.kpiHoursUnit}
        </span>
      </article>
    </section>
  );
}
