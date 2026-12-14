import { describe, expect, it } from 'vitest';
import type { CategoryBucket } from '../types/production';
import { sortMaterialBucketsForChart, sortMaterialsByWeight } from './metrics';

function category(label: string): CategoryBucket {
  return {
    label,
    reportedRuns: 1,
    sheets: 100,
    items: 100,
    mySetups: 0,
    weightedSpeed: 100,
  };
}

describe('material weight order', () => {
  it('sorts known materials by weight and preserves unknowns at the end in Bulgarian order', () => {
    const categories = [
      category('Целофан'),
      category('Мукава каширана'),
      category('Велпапе 2х каширано'),
      category('Картон крафт'),
      category('Велпапе каширано'),
      category('Картон с тиксо'),
      category('Микровелпапе 2х каширано'),
      category('Картон'),
      category('Микровелпапе каширано'),
      category('Хартия'),
      category('Микровелпапе'),
      category('Велпапе'),
      category('Мукава'),
    ];

    expect(sortMaterialsByWeight(categories).map((item) => item.label)).toEqual([
      'Хартия',
      'Картон',
      'Картон крафт',
      'Картон с тиксо',
      'Микровелпапе',
      'Микровелпапе каширано',
      'Микровелпапе 2х каширано',
      'Велпапе',
      'Велпапе каширано',
      'Велпапе 2х каширано',
      'Мукава',
      'Мукава каширана',
      'Целофан',
    ]);
  });

  it('matches known materials without regard to capitalization', () => {
    expect(sortMaterialsByWeight(['Мукава', 'КАРТОН КРАФТ', 'Хартия'])).toEqual([
      'Хартия',
      'КАРТОН КРАФТ',
      'Мукава',
    ]);
  });

  it('orders only active material rows for the chart from light to heavy', () => {
    const categories = [
      category('Мукава'),
      { ...category('Хартия'), sheets: 20 },
      { ...category('Картон'), sheets: 0 },
      category('Картон крафт'),
    ];

    expect(sortMaterialBucketsForChart(categories).map((item) => item.label)).toEqual([
      'Хартия',
      'Картон крафт',
      'Мукава',
    ]);
  });
});
import { calculateMetrics, computeSpeedFactorComparisons } from './metrics';
import { parseProductionCsv } from './csvParser';
import { readFileSync } from 'node:fs';

const fixture = readFileSync(new URL('../test/fixtures/production-v1.csv', import.meta.url), 'utf8');

function parsedRecords() {
  const outcome = parseProductionCsv(fixture, 'production-v1.csv');
  if (!outcome.ok) {
    throw new Error(`Fixture failed to parse: ${JSON.stringify(outcome.error)}`);
  }
  return outcome.dataset.records;
}

describe('v1.6 metric characterization', () => {
  it('counts production and setup-only rows and sums the reported run count', () => {
    const metrics = calculateMetrics(parsedRecords());

    expect(metrics).toMatchObject({
      totalRecords: 3,
      productionRecordsCount: 2,
      setupOnlyRecordsCount: 1,
      reportedRunsCount: 6,
    });
  });

  it('uses total sheets divided by positive production run hours for weighted speed', () => {
    const metrics = calculateMetrics(parsedRecords());

    expect(metrics.totalSheets).toBe(2469);
    expect(metrics.totalProductionRunHours).toBe(2);
    expect(metrics.weightedSpeedSheetsPerHour).toBe(1234.5);
  });

  it('derives setup metrics from reported minus run time and setup-only reported time', () => {
    const metrics = calculateMetrics(parsedRecords());

    expect(metrics.setupAnalyticsSummary).toMatchObject({
      measuredSetupCount: 2,
      totalMeasuredSetupHours: 1.5,
      averageSetupHours: 0.75,
    });
  });

  it('compares valid production rows by their v1.6 factor flags', () => {
    const waste = computeSpeedFactorComparisons(parsedRecords(), 'SH-1060SE').find(
      (item) => item.factor === 'waste'
    );

    expect(waste?.withFactor).toMatchObject({ runCount: 1, totalSheets: 1234.5, totalRunDurationHours: 1.5 });
    expect(waste?.withoutFactor).toMatchObject({ runCount: 1, totalSheets: 1234.5, totalRunDurationHours: 0.5 });
    expect(waste?.deltaPercent).toBeCloseTo(-66.6666667);
  });
});
