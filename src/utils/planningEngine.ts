import type {
  MachineComparisonItem,
  ItemsPerSheetBucketKey,
  MatchConfidenceLevel,
  NormalizedProductionRecord,
  PlanningEstimate,
  PlanningInput,
} from '../types/production';
import {
  extractSetupDurationHours,
  getItemsPerSheetBucket,
} from './metrics';

const MIN_SAMPLE_SIZE = 3;

interface SetupObservation {
  readonly record: NormalizedProductionRecord;
  readonly hours: number;
}

interface SpeedObservation {
  readonly record: NormalizedProductionRecord;
  readonly speed: number;
}

interface SpeedMatch {
  readonly confidence: MatchConfidenceLevel;
  readonly observations: readonly SpeedObservation[];
}

interface SetupMatch {
  readonly observations: readonly SetupObservation[];
  readonly setupBucketUsed: ItemsPerSheetBucketKey | null;
}

function isPositiveFinite(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value > 0;
}

function getSetupObservations(
  records: readonly NormalizedProductionRecord[],
  input: PlanningInput,
  targetBucket: ItemsPerSheetBucketKey | null
): SetupMatch {
  const machineSetups: SetupObservation[] = [];

  for (const record of records) {
    if (record.machine !== input.machine) {
      continue;
    }

    const hours = extractSetupDurationHours(record);
    if (hours !== null) {
      machineSetups.push({ record, hours });
    }
  }

  const selectSetupLevel = (setups: readonly SetupObservation[]): SetupMatch => {
    const matchingMaterialSetups = setups.filter(
      ({ record }) => record.material === input.material
    );

    if (targetBucket !== null) {
      const materialAndBucketSetups = matchingMaterialSetups.filter(
        ({ record }) =>
          isPositiveFinite(record.itemsPerSheet) &&
          getItemsPerSheetBucket(record.itemsPerSheet) === targetBucket
      );
      if (materialAndBucketSetups.length >= MIN_SAMPLE_SIZE) {
        return { observations: materialAndBucketSetups, setupBucketUsed: targetBucket };
      }

      const machineAndBucketSetups = setups.filter(
        ({ record }) =>
          isPositiveFinite(record.itemsPerSheet) &&
          getItemsPerSheetBucket(record.itemsPerSheet) === targetBucket
      );
      if (machineAndBucketSetups.length >= MIN_SAMPLE_SIZE) {
        return { observations: machineAndBucketSetups, setupBucketUsed: targetBucket };
      }
    }

    return {
      observations: matchingMaterialSetups.length >= MIN_SAMPLE_SIZE ? matchingMaterialSetups : setups,
      setupBucketUsed: null,
    };
  };

  const requestedDieValue = input.toolType === 'new';
  const matchingComplexitySetups = machineSetups.filter(
    ({ record }) => record.dieComplexity === input.dieComplexity
  );
  const complexityScopedSetups = matchingComplexitySetups.length >= MIN_SAMPLE_SIZE
    ? matchingComplexitySetups
    : machineSetups;
  const matchingDieSetups = complexityScopedSetups.filter(
    ({ record }) => record.isNewDie === requestedDieValue
  );
  if (matchingDieSetups.length >= MIN_SAMPLE_SIZE) {
    return selectSetupLevel(matchingDieSetups);
  }

  // Legacy runs have a null die flag. Keep the existing matching hierarchy when
  // the known matching-die sample is too small.
  return selectSetupLevel(complexityScopedSetups);
}

function isValidProductionRecord(record: NormalizedProductionRecord): boolean {
  return (
    !record.isSetupOnly &&
    isPositiveFinite(record.sheets) &&
    isPositiveFinite(record.runDurationHours)
  );
}

function getSpeedObservations(
  records: readonly NormalizedProductionRecord[]
): readonly SpeedObservation[] {
  const observations: SpeedObservation[] = [];

  for (const record of records) {
    if (!isValidProductionRecord(record) || record.sheets === null || record.runDurationHours === null) {
      continue;
    }

    const speed = record.sheets / record.runDurationHours;
    if (Number.isFinite(speed) && speed > 0) {
      observations.push({ record, speed });
    }
  }

  return observations;
}

function selectSpeedMatches(
  observations: readonly SpeedObservation[],
  input: PlanningInput,
  targetBucket: ItemsPerSheetBucketKey | null
): SpeedMatch {
  const machineObservations = observations.filter(({ record }) => record.machine === input.machine);
  const matchingComplexityObservations = machineObservations.filter(
    ({ record }) => record.dieComplexity === input.dieComplexity
  );
  const forMachine = matchingComplexityObservations.length >= MIN_SAMPLE_SIZE
    ? matchingComplexityObservations
    : machineObservations;
  const forMaterial = forMachine.filter(({ record }) => record.material === input.material);
  const exact = forMaterial.filter(
    ({ record }) =>
      record.isLaminate === input.isLaminate &&
      record.isPalletLoading === input.isPalletLoading &&
      record.isWaste === input.isWaste &&
      record.hasPertinax !== null &&
      record.hasPertinax === input.hasPertinax
  );

  const core = forMaterial.filter(({ record }) => record.isLaminate === input.isLaminate);
  const selectAtLevel = (
    levelObservations: readonly SpeedObservation[],
    confidence: MatchConfidenceLevel,
    minimumSampleSize: number
  ): SpeedMatch | null => {
    if (targetBucket !== null) {
      const bucketObservations = levelObservations.filter(
        ({ record }) =>
          isPositiveFinite(record.itemsPerSheet) &&
          getItemsPerSheetBucket(record.itemsPerSheet) === targetBucket
      );
      if (bucketObservations.length >= MIN_SAMPLE_SIZE) {
        return { confidence, observations: bucketObservations };
      }
    }

    return levelObservations.length >= minimumSampleSize
      ? { confidence, observations: levelObservations }
      : null;
  };

  const exactMatch = selectAtLevel(exact, 'exact', MIN_SAMPLE_SIZE);
  if (exactMatch !== null) {
    return exactMatch;
  }

  const coreMatch = selectAtLevel(core, 'core', MIN_SAMPLE_SIZE);
  if (coreMatch !== null) {
    return coreMatch;
  }

  const materialMatch = selectAtLevel(forMaterial, 'material', 2);
  if (materialMatch !== null) {
    return materialMatch;
  }

  const machineMatch = selectAtLevel(forMachine, 'machine', 1);
  if (machineMatch !== null) {
    return machineMatch;
  }

  return { confidence: 'none', observations: [] };
}

function percentile(values: readonly number[], proportion: number): number {
  if (values.length === 0) {
    return 0;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * proportion;
  const lowerIndex = Math.floor(position);
  const upperIndex = Math.ceil(position);
  const lower = sorted[lowerIndex];
  const upper = sorted[upperIndex];

  if (lower === undefined || upper === undefined) {
    return 0;
  }

  return lower + (upper - lower) * (position - lowerIndex);
}

function estimateSetupHours(
  observations: readonly SetupObservation[],
  input: PlanningInput
): number {
  const hours = observations.map(({ hours: setupHours }) => setupHours);

  if (hours.length === 0) {
    return 0;
  }

  if (hours.length >= 3) {
    return percentile(hours, input.toolType === 'existing' ? 0.3 : 0.75);
  }

  const median = percentile(hours, 0.5);
  return median * (input.toolType === 'existing' ? 0.8 : 1.25);
}

function weightedSpeed(observations: readonly SpeedObservation[]): number {
  let totalSheets = 0;
  let totalRunHours = 0;

  for (const { record } of observations) {
    if (record.sheets !== null && record.runDurationHours !== null) {
      totalSheets += record.sheets;
      totalRunHours += record.runDurationHours;
    }
  }

  if (!Number.isFinite(totalSheets) || !Number.isFinite(totalRunHours) || totalRunHours <= 0) {
    return 0;
  }

  const result = totalSheets / totalRunHours;
  return Number.isFinite(result) && result > 0 ? result : 0;
}

function getRecentReferences(
  observations: readonly SpeedObservation[]
): readonly NormalizedProductionRecord[] {
  return observations
    .map(({ record }) => record)
    .sort((left, right) => {
      if (left.dateIso !== right.dateIso) {
        if (left.dateIso === null) {
          return 1;
        }
        if (right.dateIso === null) {
          return -1;
        }
        return right.dateIso.localeCompare(left.dateIso);
      }

      const leftTime = left.date?.getTime() ?? Number.NEGATIVE_INFINITY;
      const rightTime = right.date?.getTime() ?? Number.NEGATIVE_INFINITY;
      if (leftTime !== rightTime) {
        return rightTime - leftTime;
      }

      return (right.rowNumber ?? -1) - (left.rowNumber ?? -1);
    })
    .slice(0, 10);
}

function getTotalPieces(input: PlanningInput): number | null {
  if (
    input.itemsPerSheet === null ||
    !Number.isFinite(input.itemsPerSheet) ||
    input.itemsPerSheet < 0 ||
    !Number.isFinite(input.sheets) ||
    input.sheets < 0
  ) {
    return null;
  }

  const totalPieces = input.sheets * input.itemsPerSheet;
  return Number.isFinite(totalPieces) ? totalPieces : null;
}

function runHoursForSpeed(sheets: number, speed: number): number {
  if (!Number.isFinite(sheets) || sheets <= 0 || !Number.isFinite(speed) || speed <= 0) {
    return 0;
  }

  const hours = sheets / speed;
  return Number.isFinite(hours) ? hours : 0;
}

export function roundHoursUpTo5Minutes(hours: number): number {
  if (!Number.isFinite(hours) || hours <= 0) {
    return 0;
  }

  const roundedMinutes = Math.ceil((hours * 60 - 1e-9) / 5) * 5;
  return roundedMinutes / 60;
}

export function estimateProductionJob(
  records: readonly NormalizedProductionRecord[],
  input: PlanningInput
): PlanningEstimate {
  const targetBucket =
    input.itemsPerSheet !== null && input.itemsPerSheet > 0
      ? getItemsPerSheetBucket(input.itemsPerSheet)
      : null;
  const setupMatch = getSetupObservations(records, input, targetBucket);
  const speedMatches = selectSpeedMatches(
    getSpeedObservations(records),
    input,
    targetBucket
  );
  const matchedSpeeds = speedMatches.observations.map(({ speed }) => speed);
  const validSheets = Number.isFinite(input.sheets) && input.sheets > 0 ? input.sheets : 0;
  const rawSetupHours = estimateSetupHours(setupMatch.observations, input);
  const estimatedSetupHours = roundHoursUpTo5Minutes(rawSetupHours);
  const currentWeightedSpeed = weightedSpeed(speedMatches.observations);
  const optimisticSpeed = percentile(matchedSpeeds, 0.75);
  const conservativeSpeed = percentile(matchedSpeeds, 0.25);
  const rawRunHours = runHoursForSpeed(validSheets, currentWeightedSpeed);
  const rawOptimisticRunHours = runHoursForSpeed(validSheets, optimisticSpeed);
  const rawConservativeRunHours = runHoursForSpeed(validSheets, conservativeSpeed);
  const estimatedRunHours = roundHoursUpTo5Minutes(rawRunHours);
  const expectedTotalHours = estimatedSetupHours + estimatedRunHours;

  return {
    input,
    setupBucketUsed: setupMatch.setupBucketUsed,
    confidence: speedMatches.confidence,
    matchedRunCount: speedMatches.observations.length,
    matchedSetupCount: setupMatch.observations.length,
    weightedSpeed: currentWeightedSpeed,
    optimisticSpeed,
    conservativeSpeed,
    estimatedSetupHours,
    estimatedRunHours,
    optimisticTotalHours:
      estimatedSetupHours + roundHoursUpTo5Minutes(rawOptimisticRunHours),
    expectedTotalHours,
    conservativeTotalHours:
      estimatedSetupHours + roundHoursUpTo5Minutes(rawConservativeRunHours),
    totalPieces: getTotalPieces(input),
    referenceRecords: getRecentReferences(speedMatches.observations),
  };
}

export function compareMachinesForJob(
  records: readonly NormalizedProductionRecord[],
  input: PlanningInput
): readonly MachineComparisonItem[] {
  const machines = new Set(
    getSpeedObservations(records)
      .map(({ record }) => record.machine)
      .filter((machine): machine is string => machine !== null)
  );

  return Array.from(machines)
    .map((machine): MachineComparisonItem => {
      const estimate = estimateProductionJob(records, { ...input, machine });
      return {
        machine,
        weightedSpeed: estimate.weightedSpeed,
        estimatedSetupHours: estimate.estimatedSetupHours,
        estimatedRunHours: estimate.estimatedRunHours,
        expectedTotalHours: estimate.expectedTotalHours,
        matchedRunCount: estimate.matchedRunCount,
        confidence: estimate.confidence,
      };
    })
    .sort((left, right) => {
      if (left.expectedTotalHours !== right.expectedTotalHours) {
        return left.expectedTotalHours - right.expectedTotalHours;
      }
      if (left.weightedSpeed !== right.weightedSpeed) {
        return right.weightedSpeed - left.weightedSpeed;
      }
      return left.machine.localeCompare(right.machine, 'bg');
    });
}
