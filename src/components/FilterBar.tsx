import type { FilterState, Locale, NormalizedProductionRecord } from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';
import { formatDate, formatInteger } from '../i18n/formatters';
import { sortMaterialsByWeight } from '../utils/metrics';
import { LocalizedDateInput } from './LocalizedDateInput';

function clampDateToRange(
  value: string,
  minDateIso: string | null,
  maxDateIso: string | null
): string {
  if (minDateIso !== null && value < minDateIso) {
    return minDateIso;
  }
  if (maxDateIso !== null && value > maxDateIso) {
    return maxDateIso;
  }
  return value;
}

interface FilterBarProps {
  readonly filters: FilterState;
  readonly availableMachines: readonly string[];
  readonly availableMaterials: readonly string[];
  readonly availableProcesses: readonly { readonly id: string; readonly name: string }[];
  readonly records: readonly NormalizedProductionRecord[];
  readonly minDateIso: string | null;
  readonly maxDateIso: string | null;
  readonly totalRows: number;
  readonly filteredRows: number;
  readonly locale: Locale;
  readonly t: TranslationDictionary;
  readonly onChange: (next: FilterState) => void;
  readonly onReset: () => void;
}

export function FilterBar({
  filters,
  availableMachines,
  availableMaterials,
  availableProcesses,
  records,
  minDateIso,
  maxDateIso,
  totalRows,
  filteredRows,
  locale,
  t,
  onChange,
  onReset,
}: FilterBarProps) {
  const isStartDateFiltered =
    minDateIso !== null
      ? filters.startDate !== '' && filters.startDate !== minDateIso
      : filters.startDate !== '';
  const isEndDateFiltered =
    maxDateIso !== null
      ? filters.endDate !== '' && filters.endDate !== maxDateIso
      : filters.endDate !== '';
  const hasActiveFilters =
    isStartDateFiltered ||
    isEndDateFiltered ||
    filters.machine !== '' ||
    filters.material !== '' ||
    filters.processId !== '' ||
    filters.operator !== '' ||
    filters.shift !== '' ||
    filters.newDieOnly ||
    filters.pertinaxOnly ||
    filters.searchQuery !== '';
  const orderedMachines = availableMachines.includes('SH-1060SE')
    ? ['SH-1060SE', ...availableMachines.filter((machine) => machine !== 'SH-1060SE')]
    : availableMachines;
  const orderedMaterials = sortMaterialsByWeight(availableMaterials);
  const operatorPriority = (operator: string): number => {
    if (operator === 'С.Г.') return 0;
    if (operator === 'Г.И.') return 1;
    return 2;
  };
  const availableOperators = [...new Set(
    records
      .map((record) => record.operator)
      .filter((operator): operator is string => operator !== null && operator.trim() !== '')
  )].sort((left, right) =>
    operatorPriority(left) - operatorPriority(right) || left.localeCompare(right, 'bg')
  );
  const formattedDateRange =
    minDateIso !== null && maxDateIso !== null
      ? `${formatDate(new Date(`${minDateIso}T00:00:00`), locale)} – ${formatDate(
          new Date(`${maxDateIso}T00:00:00`),
          locale
        )}`
      : null;

  return (
    <section className="filter-card" aria-label={t.filtersTitle}>
      <div className="filter-card-header">
        <div className="filter-title-group">
          <h2 className="section-title">{t.filtersTitle}</h2>
          {formattedDateRange !== null && (
            <span className="confidence-info-wrap">
              <button
                type="button"
                className="confidence-info-button"
                aria-label={t.filterDateRangeTooltip}
                tabIndex={0}
                aria-describedby="filter-date-range-tooltip"
              >
                i
              </button>
              <span
                id="filter-date-range-tooltip"
                className="confidence-tooltip filter-date-tooltip"
                role="tooltip"
              >
                {t.filterDateRangeTooltip}
                <br />({formattedDateRange})
              </span>
            </span>
          )}
        </div>
        <div className="filter-header-actions">
          <span className="filter-counter">
            {t.filteredRowsIndicator}:{' '}
            <strong>
              {formatInteger(filteredRows, locale)} / {formatInteger(totalRows, locale)}
            </strong>
          </span>
          <button
            type="button"
            className="secondary-btn"
            onClick={onReset}
            disabled={!hasActiveFilters}
          >
            {t.resetFilters}
          </button>
        </div>
      </div>

      <div className="filter-grid">
        <div className="filter-field">
          <label className="filter-label" htmlFor="filter-start-date">
            {t.filterStartDate}
          </label>
          <LocalizedDateInput
            id="filter-start-date"
            value={filters.startDate}
            min={minDateIso ?? undefined}
            max={filters.endDate || maxDateIso || undefined}
            fallbackValue={minDateIso ?? ''}
            locale={locale}
            calendarButtonLabel={t.openCalendarButtonLabel}
            onChange={(value) =>
              onChange({
                ...filters,
                startDate:
                  value === ''
                    ? minDateIso ?? ''
                    : clampDateToRange(value, minDateIso, filters.endDate || maxDateIso),
              })
            }
          />
        </div>

        <div className="filter-field">
          <label className="filter-label" htmlFor="filter-end-date">
            {t.filterEndDate}
          </label>
          <LocalizedDateInput
            id="filter-end-date"
            value={filters.endDate}
            min={filters.startDate || minDateIso || undefined}
            max={maxDateIso ?? undefined}
            fallbackValue={maxDateIso ?? ''}
            locale={locale}
            calendarButtonLabel={t.openCalendarButtonLabel}
            onChange={(value) =>
              onChange({
                ...filters,
                endDate:
                  value === ''
                    ? maxDateIso ?? ''
                    : clampDateToRange(value, filters.startDate || minDateIso, maxDateIso),
              })
            }
          />
        </div>

        <label className="filter-field">
          <span className="filter-label">{t.filterMachine}</span>
          <select
            className="filter-input"
            value={filters.machine}
            onChange={(e) => onChange({ ...filters, machine: e.target.value })}
          >
            <option value="">{t.allMachines}</option>
            {orderedMachines.map((machine) => (
              <option key={machine} value={machine}>
                {machine}
              </option>
            ))}
          </select>
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.filterProcess}</span>
          <select
            className="filter-input"
            value={filters.processId}
            onChange={(e) => onChange({ ...filters, processId: e.target.value })}
          >
            <option value="">{t.allProcesses}</option>
            {availableProcesses.map((process) => (
              <option key={process.id} value={process.id}>{process.name}</option>
            ))}
          </select>
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.filterMaterial}</span>
          <select
            className="filter-input"
            value={filters.material}
            onChange={(e) => onChange({ ...filters, material: e.target.value })}
          >
            <option value="">{t.allMaterials}</option>
            {orderedMaterials.map((material) => (
              <option key={material} value={material}>
                {material}
              </option>
            ))}
          </select>
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.filterOperator}</span>
          <select
            className="filter-input"
            value={filters.operator}
            onChange={(event) => onChange({ ...filters, operator: event.target.value })}
          >
            <option value="">{t.allOperators}</option>
            {availableOperators.map((operator) => (
              <option key={operator} value={operator}>
                {operator}
              </option>
            ))}
          </select>
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.filterShift}</span>
          <select
            className="filter-input"
            value={filters.shift}
            onChange={(event) => onChange({ ...filters, shift: event.target.value as FilterState['shift'] })}
          >
            <option value="">{t.allShifts}</option>
            <option value="1">{t.shift1}</option>
            <option value="2">{t.shift2}</option>
          </select>
        </label>

        <label className="filter-checkbox-field">
          <input
            className="filter-checkbox"
            type="checkbox"
            checked={filters.newDieOnly}
            aria-label={t.filterNewDie}
            onChange={(event) =>
              onChange({ ...filters, newDieOnly: event.target.checked })
            }
          />
          <span>{t.filterNewDie}</span>
        </label>

        <label className="filter-checkbox-field">
          <input
            className="filter-checkbox"
            type="checkbox"
            checked={filters.pertinaxOnly}
            aria-label={t.filterPertinax}
            onChange={(event) =>
              onChange({ ...filters, pertinaxOnly: event.target.checked })
            }
          />
          <span>{t.filterPertinax}</span>
        </label>
      </div>
    </section>
  );
}
