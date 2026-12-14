import type { FilterState } from '../types/production';

export function createDefaultFilters(minDateIso: string | null, maxDateIso: string | null): FilterState {
  return {
    startDate: minDateIso ?? '',
    endDate: maxDateIso ?? '',
    machine: '',
    material: '',
    processId: '',
    operator: '',
    shift: '',
    newDieOnly: false,
    pertinaxOnly: false,
    searchQuery: '',
  };
}

export function filtersAfterApiLoad(
  currentFilters: FilterState,
  isFirstLoadForSession: boolean,
  minDateIso: string | null,
  maxDateIso: string | null
): FilterState {
  return isFirstLoadForSession
    ? createDefaultFilters(minDateIso, maxDateIso)
    : currentFilters;
}
