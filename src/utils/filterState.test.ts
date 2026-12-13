import { describe, expect, it } from 'vitest';
import type { FilterState } from '../types/production';
import { filtersAfterApiLoad } from './filterState';

const selectedFilters: FilterState = {
  startDate: '2027-01-03',
  endDate: '2027-01-31',
  machine: 'SH-1060SE',
  material: 'Board',
  processId: 'process-1',
  newDieOnly: true,
  pertinaxOnly: true,
  searchQuery: 'RUN-42',
};

describe('filters after API dataset loading', () => {
  it('preserves selected filters when the same session reloads records', () => {
    expect(filtersAfterApiLoad(selectedFilters, false, '2027-01-01', '2027-02-01')).toBe(selectedFilters);
  });

  it('initializes date bounds and clears prior selections for a new session', () => {
    expect(filtersAfterApiLoad(selectedFilters, true, '2027-02-01', '2027-02-28')).toEqual({
      startDate: '2027-02-01',
      endDate: '2027-02-28',
      machine: '',
      material: '',
      processId: '',
      newDieOnly: false,
      pertinaxOnly: false,
      searchQuery: '',
    });
  });
});
