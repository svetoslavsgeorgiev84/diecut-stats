import type { FilterState } from '../types/production';

export interface DateBounds {
  readonly minDate: string;
  readonly maxDate: string;
}

export function toDateBounds(
  minDateIso: string | null,
  maxDateIso: string | null
): DateBounds | null {
  if (!minDateIso || !maxDateIso) return null;
  return { minDate: minDateIso, maxDate: maxDateIso };
}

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

export function syncFilterDateBounds(
  currentFilters: FilterState,
  previousBounds: DateBounds | null,
  nextBounds: DateBounds | null
): FilterState {
  if (nextBounds === null) {
    if (currentFilters.startDate === '' && currentFilters.endDate === '') {
      return currentFilters;
    }
    return {
      ...currentFilters,
      startDate: '',
      endDate: '',
    };
  }

  let nextStartDate = currentFilters.startDate;
  let nextEndDate = currentFilters.endDate;

  if (previousBounds === null) {
    if (nextStartDate === '') {
      nextStartDate = nextBounds.minDate;
    }
    if (nextEndDate === '') {
      nextEndDate = nextBounds.maxDate;
    }
  } else {
    if (
      nextBounds.maxDate > previousBounds.maxDate &&
      (nextEndDate === '' || nextEndDate === previousBounds.maxDate)
    ) {
      nextEndDate = nextBounds.maxDate;
    }

    if (
      nextBounds.minDate < previousBounds.minDate &&
      (nextStartDate === '' || nextStartDate === previousBounds.minDate)
    ) {
      nextStartDate = nextBounds.minDate;
    }
  }

  if (nextEndDate !== '' && nextEndDate > nextBounds.maxDate) {
    nextEndDate = nextBounds.maxDate;
  }

  if (nextStartDate !== '' && nextStartDate > nextBounds.maxDate) {
    nextStartDate = nextBounds.maxDate;
  }

  if (nextStartDate !== '' && nextStartDate < nextBounds.minDate) {
    nextStartDate = nextBounds.minDate;
  }

  if (nextEndDate !== '' && nextEndDate < nextBounds.minDate) {
    nextEndDate = nextBounds.minDate;
  }

  if (nextStartDate === currentFilters.startDate && nextEndDate === currentFilters.endDate) {
    return currentFilters;
  }

  return {
    ...currentFilters,
    startDate: nextStartDate,
    endDate: nextEndDate,
  };
}

export function filtersAfterApiLoad(
  currentFilters: FilterState,
  isFirstLoadForSession: boolean,
  minDateIso: string | null,
  maxDateIso: string | null,
  previousBounds: DateBounds | null = null
): FilterState {
  if (isFirstLoadForSession) {
    return createDefaultFilters(minDateIso, maxDateIso);
  }
  return syncFilterDateBounds(
    currentFilters,
    previousBounds,
    toDateBounds(minDateIso, maxDateIso)
  );
}
