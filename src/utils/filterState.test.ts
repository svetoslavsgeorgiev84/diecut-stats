import { describe, expect, it } from 'vitest';
import type { FilterState } from '../types/production';
import {
  createDefaultFilters,
  filtersAfterApiLoad,
  syncFilterDateBounds,
  toDateBounds,
} from './filterState';

const selectedFilters: FilterState = {
  startDate: '2027-01-03',
  endDate: '2027-01-31',
  machine: 'SH-1060SE',
  material: 'Board',
  processId: 'process-1',
  operator: 'С.Г.',
  shift: '2',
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
      operator: '',
      shift: '',
      newDieOnly: false,
      pertinaxOnly: false,
      searchQuery: '',
    });
  });

  it('resets the operator and shift filters to all values by default', () => {
    expect(createDefaultFilters(null, null)).toMatchObject({ operator: '', shift: '' });
  });

  it('expands endDate automatically when a newer record is added and endDate tracked the previous maxDate', () => {
    const current: FilterState = {
      ...selectedFilters,
      startDate: '2026-10-01',
      endDate: '2026-12-10',
    };

    const result = syncFilterDateBounds(
      current,
      toDateBounds('2026-10-01', '2026-12-10'),
      toDateBounds('2026-10-01', '2026-12-11')
    );

    expect(result.startDate).toBe('2026-10-01');
    expect(result.endDate).toBe('2026-12-11');
  });

  it('expands startDate automatically when an older record is added and startDate tracked the previous minDate', () => {
    const current: FilterState = {
      ...selectedFilters,
      startDate: '2026-10-02',
      endDate: '2026-12-10',
    };

    const result = syncFilterDateBounds(
      current,
      toDateBounds('2026-10-02', '2026-12-10'),
      toDateBounds('2026-10-01', '2026-12-10')
    );

    expect(result.startDate).toBe('2026-10-01');
    expect(result.endDate).toBe('2026-12-10');
  });

  it('preserves a manual past date range when a newer record is added', () => {
    const current: FilterState = {
      ...selectedFilters,
      startDate: '2026-10-01',
      endDate: '2026-10-31',
    };

    const result = syncFilterDateBounds(
      current,
      toDateBounds('2026-10-01', '2026-12-10'),
      toDateBounds('2026-10-01', '2026-12-11')
    );

    expect(result).toBe(current);
  });

  it('shrinks endDate to the new maxDate when the only record on the last date is deleted', () => {
    const current: FilterState = {
      ...selectedFilters,
      startDate: '2026-12-01',
      endDate: '2026-12-11',
    };

    const result = syncFilterDateBounds(
      current,
      toDateBounds('2026-10-01', '2026-12-11'),
      toDateBounds('2026-10-01', '2026-12-10')
    );

    expect(result.startDate).toBe('2026-12-01');
    expect(result.endDate).toBe('2026-12-10');
  });

  it('shifts both startDate and endDate to the previous available day when only the deleted last day was filtered', () => {
    const current: FilterState = {
      ...selectedFilters,
      startDate: '2026-12-11',
      endDate: '2026-12-11',
    };

    const result = syncFilterDateBounds(
      current,
      toDateBounds('2026-10-01', '2026-12-11'),
      toDateBounds('2026-10-01', '2026-12-10')
    );

    expect(result.startDate).toBe('2026-12-10');
    expect(result.endDate).toBe('2026-12-10');
  });

  it('shifts startDate (and endDate if filtering only the deleted first day) when the only record on the earliest date is deleted', () => {
    const rangeFilters: FilterState = {
      ...selectedFilters,
      startDate: '2026-10-01',
      endDate: '2026-10-15',
    };

    const rangeResult = syncFilterDateBounds(
      rangeFilters,
      toDateBounds('2026-10-01', '2026-12-10'),
      toDateBounds('2026-10-02', '2026-12-10')
    );

    expect(rangeResult.startDate).toBe('2026-10-02');
    expect(rangeResult.endDate).toBe('2026-10-15');

    const singleDayFilters: FilterState = {
      ...selectedFilters,
      startDate: '2026-10-01',
      endDate: '2026-10-01',
    };

    const singleDayResult = syncFilterDateBounds(
      singleDayFilters,
      toDateBounds('2026-10-01', '2026-12-10'),
      toDateBounds('2026-10-02', '2026-12-10')
    );

    expect(singleDayResult.startDate).toBe('2026-10-02');
    expect(singleDayResult.endDate).toBe('2026-10-02');
  });

  it('keeps startDate and endDate unchanged when boundary dates do not change', () => {
    const current: FilterState = {
      ...selectedFilters,
      startDate: '2026-12-11',
      endDate: '2026-12-11',
    };

    const result = syncFilterDateBounds(
      current,
      toDateBounds('2026-10-01', '2026-12-11'),
      toDateBounds('2026-10-01', '2026-12-11')
    );

    expect(result).toBe(current);
  });

  it('clears both startDate and endDate when the last remaining record in the database is deleted', () => {
    const current: FilterState = {
      ...selectedFilters,
      startDate: '2026-12-11',
      endDate: '2026-12-11',
    };

    const result = syncFilterDateBounds(
      current,
      toDateBounds('2026-12-11', '2026-12-11'),
      null
    );

    expect(result.startDate).toBe('');
    expect(result.endDate).toBe('');
  });
});
