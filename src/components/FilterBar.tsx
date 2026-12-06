import type { FilterState, Locale } from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';
import { formatInteger } from '../i18n/formatters';

interface FilterBarProps {
  readonly filters: FilterState;
  readonly availableMachines: readonly string[];
  readonly availableMaterials: readonly string[];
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
  minDateIso,
  maxDateIso,
  totalRows,
  filteredRows,
  locale,
  t,
  onChange,
  onReset,
}: FilterBarProps) {
  const hasActiveFilters =
    filters.startDate !== '' ||
    filters.endDate !== '' ||
    filters.machine !== '' ||
    filters.material !== '' ||
    filters.searchQuery !== '';

  return (
    <section className="filter-card" aria-label={t.filtersTitle}>
      <div className="filter-card-header">
        <h2 className="section-title">{t.filtersTitle}</h2>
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
        <label className="filter-field">
          <span className="filter-label">{t.filterStartDate}</span>
          <input
            type="date"
            className="filter-input"
            value={filters.startDate}
            min={minDateIso ?? undefined}
            max={filters.endDate || maxDateIso || undefined}
            onChange={(e) => onChange({ ...filters, startDate: e.target.value })}
          />
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.filterEndDate}</span>
          <input
            type="date"
            className="filter-input"
            value={filters.endDate}
            min={filters.startDate || minDateIso || undefined}
            max={maxDateIso ?? undefined}
            onChange={(e) => onChange({ ...filters, endDate: e.target.value })}
          />
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.filterMachine}</span>
          <select
            className="filter-input"
            value={filters.machine}
            onChange={(e) => onChange({ ...filters, machine: e.target.value })}
          >
            <option value="">{t.allMachines}</option>
            {availableMachines.map((machine) => (
              <option key={machine} value={machine}>
                {machine}
              </option>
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
            {availableMaterials.map((material) => (
              <option key={material} value={material}>
                {material}
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  );
}
