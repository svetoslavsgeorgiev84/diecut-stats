import type { NormalizedProductionRecord } from '../types/production';

export interface DuplicateRunCandidate {
  readonly runDate: string | null | undefined;
  readonly orderNumber: string | null | undefined;
  readonly operatorId: string | null | undefined;
  readonly operatorCode?: string | null | undefined;
  readonly operatorName?: string | null | undefined;
}

function normalizeText(value: string | null | undefined): string {
  return value ? value.trim().toLowerCase() : '';
}

function hasSameOperator(
  record: NormalizedProductionRecord,
  candidate: DuplicateRunCandidate
): boolean {
  const candidateOperatorId = candidate.operatorId?.trim() ?? '';
  const recordOperatorId = record.operatorId?.trim() ?? '';

  if (candidateOperatorId !== '' && recordOperatorId !== '') {
    return candidateOperatorId === recordOperatorId;
  }

  const recordOperator = normalizeText(record.operator);
  if (recordOperator === '') return false;

  const candidateIdentifiers = [
    normalizeText(candidate.operatorCode),
    normalizeText(candidate.operatorName),
  ].filter((identifier) => identifier !== '');

  return candidateIdentifiers.includes(recordOperator);
}

function compareByRunNumber(
  left: NormalizedProductionRecord,
  right: NormalizedProductionRecord
): number {
  const leftRun = left.runNumberRaw?.trim() ?? '';
  const rightRun = right.runNumberRaw?.trim() ?? '';
  const runDiff = leftRun.localeCompare(rightRun, 'bg', { numeric: true, sensitivity: 'base' });
  if (runDiff !== 0) return runDiff;
  const rowDiff = (left.rowNumber ?? 0) - (right.rowNumber ?? 0);
  if (rowDiff !== 0) return rowDiff;
  return left.id.localeCompare(right.id, 'en');
}

export function findMatchingRunsByDateOrderOperator(
  records: readonly NormalizedProductionRecord[],
  candidate: DuplicateRunCandidate
): NormalizedProductionRecord[] {
  const candidateDate = candidate.runDate?.trim() ?? '';
  const candidateOrder = normalizeText(candidate.orderNumber);

  if (candidateDate === '' || candidateOrder === '') {
    return [];
  }

  return records
    .filter((record) => {
      if (record.dateIso !== candidateDate) return false;
      const recordOrder = normalizeText(record.orderNumber);
      if (recordOrder === '' || recordOrder !== candidateOrder) return false;
      return hasSameOperator(record, candidate);
    })
    .sort(compareByRunNumber);
}
