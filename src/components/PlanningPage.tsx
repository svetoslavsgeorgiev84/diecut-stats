import { useEffect, useMemo, useState } from 'react';
import type {
  DieComplexity,
  DieToolType,
  ItemsPerSheetBucketKey,
  MatchConfidenceLevel,
  Locale,
  NormalizedProductionRecord,
  PlannedQueueItem,
  PlanningEstimate,
  PlanningInput,
  UserRole,
} from '../types/production';
import { DIE_COMPLEXITY_OPTIONS } from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';
import { formatDate, formatDecimal, formatHoursAsClock, formatInteger } from '../i18n/formatters';
import { sortMaterialsByWeight } from '../utils/metrics';
import { compareMachinesForJob, estimateProductionJob } from '../utils/planningEngine';

const PLANNING_QUEUE_STORAGE_KEY = 'diecut-stats.planningQueue';
const DEFAULT_MACHINE = 'SH-1060SE';
const DEFAULT_MATERIAL = 'Картон';

interface PlanningPageProps {
  readonly records: readonly NormalizedProductionRecord[];
  readonly availableMachines: readonly string[];
  readonly availableMaterials: readonly string[];
  readonly role: UserRole | null;
  readonly locale: Locale;
  readonly t: TranslationDictionary;
}

type SerializedProductionRecord = Omit<NormalizedProductionRecord, 'date' | 'dieNumber' | 'dieComplexity'> & {
  readonly date: string | null;
  readonly dieNumber?: string | null;
  readonly dieComplexity?: DieComplexity | null;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isNullableFiniteNumber(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value));
}

function isTriStateBoolean(value: unknown): value is boolean | null {
  return value === null || typeof value === 'boolean';
}

function isDieComplexity(value: unknown): value is DieComplexity {
  return DIE_COMPLEXITY_OPTIONS.some((option) => option === value);
}

function isSerializedProductionRecord(value: unknown): value is SerializedProductionRecord {
  if (!isObject(value)) {
    return false;
  }

  const dateIsValid =
    value.date === null ||
    (typeof value.date === 'string' && !Number.isNaN(Date.parse(value.date)));

  return (
    typeof value.id === 'string' &&
    (value.rowNumber === null || (typeof value.rowNumber === 'number' && Number.isFinite(value.rowNumber))) &&
    isNullableString(value.runNumberRaw) &&
    dateIsValid &&
    isNullableString(value.dateIso) &&
    isNullableString(value.monthKey) &&
    (value.orderNumber === undefined || isNullableString(value.orderNumber)) &&
    isNullableFiniteNumber(value.sheets) &&
    isNullableFiniteNumber(value.runDurationHours) &&
    isNullableFiniteNumber(value.reportedDurationHours) &&
    isNullableFiniteNumber(value.itemsPerSheet) &&
    isNullableFiniteNumber(value.computedItems) &&
    isNullableFiniteNumber(value.rowSpeedSheetsPerHour) &&
    isNullableString(value.material) &&
    isNullableString(value.machine) &&
    (value.dieNumber === undefined || isNullableString(value.dieNumber)) &&
    (value.dieComplexity === undefined || value.dieComplexity === null || isDieComplexity(value.dieComplexity)) &&
    (value.materialId === undefined || isNullableString(value.materialId)) &&
    (value.machineId === undefined || isNullableString(value.machineId)) &&
    (value.processId === undefined || isNullableString(value.processId)) &&
    (value.processCode === undefined || isNullableString(value.processCode)) &&
    (value.processName === undefined || isNullableString(value.processName)) &&
    (value.operatorId === undefined || isNullableString(value.operatorId)) &&
    (value.operator === undefined || isNullableString(value.operator)) &&
    (value.shiftNumber === undefined || value.shiftNumber === null || value.shiftNumber === 1 || value.shiftNumber === 2) &&
    (value.sourceType === undefined || value.sourceType === 'csv_import' || value.sourceType === 'manual' || value.sourceType === 'ocr') &&
    (value.ocrConfidence === undefined || isNullableFiniteNumber(value.ocrConfidence)) &&
    (value.notes === undefined || isNullableString(value.notes)) &&
    (value.isNewDie === undefined || isTriStateBoolean(value.isNewDie)) &&
    (value.hasPertinax === undefined || isTriStateBoolean(value.hasPertinax)) &&
    isNullableFiniteNumber(value.nRunValue) &&
    typeof value.isMySetup === 'boolean' &&
    typeof value.isWaste === 'boolean' &&
    typeof value.isLaminate === 'boolean' &&
    typeof value.isPalletLoading === 'boolean' &&
    typeof value.isSetupOnly === 'boolean'
  );
}

function hydrateProductionRecord(value: unknown): NormalizedProductionRecord | null {
  if (!isSerializedProductionRecord(value)) {
    return null;
  }

  const { date, ...record } = value;
  const parsedDate = date === null ? null : new Date(date);
  if (parsedDate !== null && Number.isNaN(parsedDate.getTime())) {
    return null;
  }

  return {
    ...record,
    date: parsedDate,
    orderNumber: record.orderNumber ?? null,
    rowNumber: record.rowNumber ?? null,
    materialId: record.materialId ?? null,
    machineId: record.machineId ?? null,
    dieNumber: record.dieNumber ?? null,
    dieComplexity: record.dieComplexity ?? null,
    processId: record.processId ?? null,
    processCode: record.processCode ?? null,
    processName: record.processName ?? null,
    operatorId: record.operatorId ?? null,
    operator: record.operator ?? null,
    shiftNumber: record.shiftNumber ?? null,
    sourceType: record.sourceType ?? 'csv_import',
    ocrConfidence: record.ocrConfidence ?? null,
    notes: record.notes ?? null,
    isNewDie: record.isNewDie ?? null,
    hasPertinax: record.hasPertinax ?? null,
  };
}

function isToolType(value: unknown): value is DieToolType {
  return value === 'new' || value === 'existing';
}

function isConfidenceLevel(value: unknown): value is MatchConfidenceLevel {
  return (
    value === 'exact' ||
    value === 'core' ||
    value === 'material' ||
    value === 'machine' ||
    value === 'none'
  );
}

function isItemsPerSheetBucketKey(value: unknown): value is ItemsPerSheetBucketKey {
  return value === '1-2' || value === '3-8' || value === '9+';
}

function isOptionalItemsPerSheetBucketKey(
  value: unknown
): value is ItemsPerSheetBucketKey | null | undefined {
  return value === undefined || value === null || isItemsPerSheetBucketKey(value);
}

function getItemsPerSheetBucketLabel(
  bucket: ItemsPerSheetBucketKey,
  t: TranslationDictionary
): string {
  switch (bucket) {
    case '1-2':
      return t.chartItemsPerSheetBucketOneTwo;
    case '3-8':
      return t.chartItemsPerSheetBucketThreeEight;
    case '9+':
      return t.chartItemsPerSheetBucketNinePlus;
  }
}

function isPlanningInput(value: unknown): value is PlanningInput {
  return (
    isObject(value) &&
    typeof value.jobName === 'string' &&
    typeof value.machine === 'string' &&
    typeof value.material === 'string' &&
    isDieComplexity(value.dieComplexity) &&
    typeof value.sheets === 'number' &&
    Number.isFinite(value.sheets) &&
    value.sheets >= 0 &&
    isNullableFiniteNumber(value.itemsPerSheet) &&
    (value.itemsPerSheet === null || value.itemsPerSheet >= 0) &&
    isToolType(value.toolType) &&
    typeof value.hasPertinax === 'boolean' &&
    typeof value.isLaminate === 'boolean' &&
    typeof value.isPalletLoading === 'boolean' &&
    typeof value.isWaste === 'boolean'
  );
}

function normalizeSerializedPlanningInput(value: unknown): PlanningInput | null {
  if (!isObject(value)) return null;
  const normalized = {
    ...value,
    dieComplexity: value.dieComplexity === undefined ? 'standard' : value.dieComplexity,
    hasPertinax: value.hasPertinax === undefined ? false : value.hasPertinax,
  };
  return isPlanningInput(normalized) ? normalized : null;
}

function isNonNegativeFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function hydrateQueueItem(value: unknown): PlannedQueueItem | null {
  if (!isObject(value) || typeof value.id !== 'string' || !isObject(value.estimate)) {
    return null;
  }

  const estimate = value.estimate;
  const setupBucketUsed = estimate.setupBucketUsed;
  const planningInput = normalizeSerializedPlanningInput(estimate.input);
  if (
    planningInput === null ||
    !isOptionalItemsPerSheetBucketKey(setupBucketUsed) ||
    !isConfidenceLevel(estimate.confidence) ||
    typeof estimate.matchedRunCount !== 'number' ||
    !Number.isInteger(estimate.matchedRunCount) ||
    estimate.matchedRunCount < 0 ||
    typeof estimate.matchedSetupCount !== 'number' ||
    !Number.isInteger(estimate.matchedSetupCount) ||
    estimate.matchedSetupCount < 0 ||
    !isNonNegativeFiniteNumber(estimate.weightedSpeed) ||
    !isNonNegativeFiniteNumber(estimate.optimisticSpeed) ||
    !isNonNegativeFiniteNumber(estimate.conservativeSpeed) ||
    !isNonNegativeFiniteNumber(estimate.estimatedSetupHours) ||
    !isNonNegativeFiniteNumber(estimate.estimatedRunHours) ||
    !isNonNegativeFiniteNumber(estimate.optimisticTotalHours) ||
    !isNonNegativeFiniteNumber(estimate.expectedTotalHours) ||
    !isNonNegativeFiniteNumber(estimate.conservativeTotalHours) ||
    !(estimate.totalPieces === null || isNonNegativeFiniteNumber(estimate.totalPieces)) ||
    !Array.isArray(estimate.referenceRecords)
  ) {
    return null;
  }

  const referenceRecords: NormalizedProductionRecord[] = [];
  for (const reference of estimate.referenceRecords) {
    const hydrated = hydrateProductionRecord(reference);
    if (hydrated === null) {
      return null;
    }
    referenceRecords.push(hydrated);
  }

  const restoredEstimate: PlanningEstimate = {
    input: planningInput,
    setupBucketUsed,
    confidence: estimate.confidence,
    matchedRunCount: estimate.matchedRunCount,
    matchedSetupCount: estimate.matchedSetupCount,
    weightedSpeed: estimate.weightedSpeed,
    optimisticSpeed: estimate.optimisticSpeed,
    conservativeSpeed: estimate.conservativeSpeed,
    estimatedSetupHours: estimate.estimatedSetupHours,
    estimatedRunHours: estimate.estimatedRunHours,
    optimisticTotalHours: estimate.optimisticTotalHours,
    expectedTotalHours: estimate.expectedTotalHours,
    conservativeTotalHours: estimate.conservativeTotalHours,
    totalPieces: estimate.totalPieces,
    referenceRecords,
  };

  return { id: value.id, estimate: restoredEstimate };
}

function loadQueueFromStorage(): readonly PlannedQueueItem[] {
  try {
    const stored = window.localStorage.getItem(PLANNING_QUEUE_STORAGE_KEY);
    if (stored === null) {
      return [];
    }

    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) {
      return [];
    }

    const queue: PlannedQueueItem[] = [];
    for (const candidate of parsed) {
      const item = hydrateQueueItem(candidate);
      if (item !== null) {
        queue.push(item);
      }
    }
    return queue;
  } catch {
    return [];
  }
}

function getDefaultMachine(availableMachines: readonly string[]): string {
  if (availableMachines.includes(DEFAULT_MACHINE)) {
    return DEFAULT_MACHINE;
  }
  return availableMachines[0] ?? DEFAULT_MACHINE;
}

function getOrderedMachines(availableMachines: readonly string[]): readonly string[] {
  if (!availableMachines.includes(DEFAULT_MACHINE)) {
    return availableMachines;
  }
  return [
    DEFAULT_MACHINE,
    ...availableMachines.filter((machine) => machine !== DEFAULT_MACHINE),
  ];
}

function getDefaultMaterial(availableMaterials: readonly string[]): string {
  const orderedMaterials = sortMaterialsByWeight(availableMaterials);
  const carton = orderedMaterials.find(
    (material) =>
      material.toLocaleLowerCase('bg-BG') === DEFAULT_MATERIAL.toLocaleLowerCase('bg-BG')
  );
  return carton ?? orderedMaterials[0] ?? '';
}

function isMachineWithoutPalletFlags(machine: string): boolean {
  const normalizedMachine = machine.trim().toUpperCase();
  return normalizedMachine === 'ГТ' || normalizedMachine === 'МТ';
}

function createQueueId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `plan-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function parseShiftDurationToHours(raw: string): number | null {
  const value = raw.trim();
  if (value === '') {
    return null;
  }

  const clockMatch = /^(\d+):(\d{1,2})$/.exec(value);
  if (clockMatch !== null) {
    const hours = Number(clockMatch[1]);
    const minutes = Number(clockMatch[2]);
    if (!Number.isSafeInteger(hours) || minutes < 0 || minutes > 59) {
      return null;
    }

    const totalHours = hours + minutes / 60;
    return Number.isFinite(totalHours) && totalHours > 0 ? totalHours : null;
  }

  if (!/^\d+(?:[.,]\d+)?$/.test(value)) {
    return null;
  }

  const hours = Number(value.replace(',', '.'));
  return Number.isFinite(hours) && hours > 0 ? hours : null;
}

function formatFlag(value: boolean): string {
  return value ? '✓' : '—';
}

function formatNullableFlag(value: boolean | null, t: TranslationDictionary): string {
  return value === null ? t.unknownValue : value ? t.indicatorTrue : t.indicatorFalse;
}

export function PlanningPage({
  records,
  availableMachines,
  availableMaterials,
  role,
  locale,
  t,
}: PlanningPageProps) {
  const [input, setInput] = useState<PlanningInput>(() => ({
    jobName: '',
    machine: getDefaultMachine(availableMachines),
    material: getDefaultMaterial(availableMaterials),
    dieComplexity: 'standard',
    sheets: 3000,
    itemsPerSheet: 4,
    toolType: 'existing',
    hasPertinax: false,
    isLaminate: false,
    isPalletLoading: false,
    isWaste: false,
  }));
  const [queue, setQueue] = useState<readonly PlannedQueueItem[]>(loadQueueFromStorage);
  const [isMachineComparisonOpen, setIsMachineComparisonOpen] = useState<boolean>(false);
  const [shiftDurationInput, setShiftDurationInput] = useState<string>('07:30');
  const shiftDurationHours = parseShiftDurationToHours(shiftDurationInput);
  const [showExactTooltip, setShowExactTooltip] = useState<boolean>(false);

  useEffect(() => {
    setInput((current) => {
      const machine = availableMachines.includes(current.machine)
        ? current.machine
        : getDefaultMachine(availableMachines);
      const material = availableMaterials.includes(current.material)
        ? current.material
        : getDefaultMaterial(availableMaterials);

      return {
        ...current,
        machine,
        material,
        ...(isMachineWithoutPalletFlags(machine)
          ? { isPalletLoading: false, isWaste: false }
          : {}),
      };
    });
  }, [availableMachines, availableMaterials]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PLANNING_QUEUE_STORAGE_KEY, JSON.stringify(queue));
    } catch {
      // Ignore unavailable storage or quota errors; the in-memory queue still works.
    }
  }, [queue]);

  const isRestrictedMachine = isMachineWithoutPalletFlags(input.machine);
  const planningInput = useMemo<PlanningInput>(
    () => ({
      ...input,
      isPalletLoading: isRestrictedMachine ? false : input.isPalletLoading,
      isWaste: isRestrictedMachine ? false : input.isWaste,
    }),
    [input, isRestrictedMachine]
  );
  const estimate = useMemo(
    () => estimateProductionJob(records, planningInput),
    [records, planningInput]
  );
  const orderedMachines = useMemo(
    () => getOrderedMachines(availableMachines),
    [availableMachines]
  );
  const orderedMaterials = useMemo(
    () => sortMaterialsByWeight(availableMaterials),
    [availableMaterials]
  );
  const machineComparison = useMemo(
    () => compareMachinesForJob(records, planningInput),
    [records, planningInput]
  );

  const confidenceLabels: Readonly<Record<MatchConfidenceLevel, string>> = {
    exact: t.planningConfidenceExact,
    core: t.planningConfidenceCore,
    material: t.planningConfidenceMaterial,
    machine: t.planningConfidenceMachine,
    none: t.planningConfidenceNone,
  };

  const fastestMachine = machineComparison[0]?.machine ?? null;

  const queueTotals = useMemo(
    () =>
      queue.reduce(
        (totals, item) => ({
          sheets: totals.sheets + item.estimate.input.sheets,
          setupHours: totals.setupHours + item.estimate.estimatedSetupHours,
          runHours: totals.runHours + item.estimate.estimatedRunHours,
          totalHours: totals.totalHours + item.estimate.expectedTotalHours,
        }),
        { sheets: 0, setupHours: 0, runHours: 0, totalHours: 0 }
      ),
    [queue]
  );

  const totalPiecesEntered = input.itemsPerSheet !== null && input.itemsPerSheet > 0;
  const canAddToPlan = Number.isFinite(input.sheets) && input.sheets > 0 && input.machine !== '';

  const updateInput = (changes: Partial<PlanningInput>) => {
    setInput((current) => ({ ...current, ...changes }));
  };

  const handleAddToPlan = () => {
    if (!canAddToPlan) {
      return;
    }
    setQueue((current) => [...current, { id: createQueueId(), estimate }]);
  };

  const handleRemoveFromPlan = (id: string) => {
    setQueue((current) => current.filter((item) => item.id !== id));
  };

  const handleMoveInPlan = (index: number, direction: -1 | 1) => {
    setQueue((current) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= current.length) {
        return current;
      }

      const reordered = [...current];
      const [moved] = reordered.splice(index, 1);
      if (moved === undefined) {
        return current;
      }
      reordered.splice(targetIndex, 0, moved);
      return reordered;
    });
  };

  return (
    <div className="planning-page">
      <div className="planning-layout">
        <section className="planning-card planning-form-card">
          <div className="planning-section-heading">
            <div>
              <h2 className="section-title">{t.planningTab}</h2>
            </div>
          </div>

          <div className="planning-form-grid">
            <label className="planning-field planning-field-wide">
              <span className="filter-label">{t.planningJobName}</span>
              <input
                className="filter-input"
                type="text"
                value={input.jobName}
                onChange={(event) => updateInput({ jobName: event.target.value })}
                placeholder={t.planningJobName}
              />
            </label>

            <label className="planning-field">
              <span className="filter-label">{t.planningMachine}</span>
              <select
                className="filter-input"
                value={input.machine}
                onChange={(event) => {
                  const machine = event.target.value;
                  updateInput({
                    machine,
                    ...(isMachineWithoutPalletFlags(machine)
                      ? { isPalletLoading: false, isWaste: false }
                      : {}),
                  });
                }}
              >
                {orderedMachines.length === 0 && <option value={input.machine}>{input.machine}</option>}
                {orderedMachines.map((machine) => (
                  <option key={machine} value={machine}>
                    {machine}
                  </option>
                ))}
              </select>
            </label>

            <label className="planning-field">
              <span className="filter-label">{t.planningMaterial}</span>
              <select
                className="filter-input"
                value={input.material}
                onChange={(event) => updateInput({ material: event.target.value })}
              >
                {orderedMaterials.length === 0 && <option value="">{t.unknownValue}</option>}
                {orderedMaterials.map((material) => (
                  <option key={material} value={material}>
                    {material}
                  </option>
                ))}
              </select>
            </label>

            <label className="planning-field">
              <span className="filter-label">{t.dieComplexityLabel}</span>
              <select
                className="filter-input"
                value={input.dieComplexity}
                onChange={(event) => {
                  const complexity = event.target.value;
                  if (isDieComplexity(complexity)) updateInput({ dieComplexity: complexity });
                }}
              >
                {DIE_COMPLEXITY_OPTIONS.map((complexity) => (
                  <option key={complexity} value={complexity}>
                    {t.dieComplexityLabels[complexity]}
                  </option>
                ))}
              </select>
            </label>

            <label className="planning-field">
              <span className="filter-label">{t.planningSheets}</span>
              <input
                className="filter-input"
                type="number"
                min="1"
                step="1"
                required
                value={input.sheets === 0 ? '' : input.sheets}
                onChange={(event) =>
                  updateInput({ sheets: event.target.value === '' ? 0 : Number(event.target.value) })
                }
              />
            </label>

            <label className="planning-field">
              <span className="filter-label">{t.planningItemsPerSheet}</span>
              <input
                className="filter-input"
                type="number"
                min="1"
                step="1"
                value={input.itemsPerSheet ?? ''}
                onChange={(event) =>
                  updateInput({
                    itemsPerSheet: event.target.value === '' ? null : Number(event.target.value),
                  })
                }
              />
              {totalPiecesEntered && estimate.totalPieces !== null && (
                <span className="planning-input-hint">
                  {t.planningTotalPieces}: {formatInteger(estimate.totalPieces, locale)}
                </span>
              )}
            </label>

            <fieldset className="planning-field planning-field-wide planning-flags-fieldset">
              <legend className="filter-label">{t.planningFlagsLabel}</legend>
              <div className="planning-checkbox-row">
                <label className="planning-checkbox">
                  <input
                    type="checkbox"
                    checked={input.toolType === 'new'}
                    onChange={(event) =>
                      updateInput({ toolType: event.target.checked ? 'new' : 'existing' })
                    }
                  />
                  <span>{t.planningNewDie}</span>
                </label>
                <label className="planning-checkbox">
                  <input
                    type="checkbox"
                    checked={input.hasPertinax}
                    onChange={(event) => updateInput({ hasPertinax: event.target.checked })}
                  />
                  <span>{t.planningPertinax}</span>
                </label>
                <label className="planning-checkbox">
                  <input
                    type="checkbox"
                    checked={input.isLaminate}
                    onChange={(event) => updateInput({ isLaminate: event.target.checked })}
                  />
                  <span>{t.planningLaminate}</span>
                </label>
                {!isRestrictedMachine && (
                  <>
                    <label className="planning-checkbox">
                      <input
                        type="checkbox"
                        checked={input.isPalletLoading}
                        onChange={(event) => updateInput({ isPalletLoading: event.target.checked })}
                      />
                      <span>{t.planningPalletLoading}</span>
                    </label>
                    <label className="planning-checkbox">
                      <input
                        type="checkbox"
                        checked={input.isWaste}
                        onChange={(event) => updateInput({ isWaste: event.target.checked })}
                      />
                      <span>{t.planningWaste}</span>
                    </label>
                  </>
                )}
              </div>
              <p className="planning-input-hint">{t.planningNewDieHelp}</p>
            </fieldset>
          </div>

          <button
            type="button"
            className="primary-btn planning-add-button"
            onClick={handleAddToPlan}
            disabled={!canAddToPlan}
          >
            <span aria-hidden="true">＋</span>
            {t.planningAddToShiftPlan}
          </button>
        </section>

        <section className="planning-card planning-estimate-card">
          <div className="planning-section-heading planning-result-heading">
            <div>
              <h2 className="section-title">{t.planningEstimateTitle}</h2>
              <p className="planning-result-caption">{t.planningExpectedTotalTime}</p>
              <strong className="planning-total-time">
                {formatHoursAsClock(estimate.expectedTotalHours)}
              </strong>
            </div>
            <span className={`confidence-badge confidence-${estimate.confidence}`}>
              {confidenceLabels[estimate.confidence]}
              {estimate.confidence === 'exact' && (
                <span className="confidence-info-wrap">
                  <button
                    type="button"
                    className="confidence-info-button"
                    aria-label={t.planningExactMatchInfo}
                    tabIndex={0}
                    aria-describedby="planning-exact-match-tooltip"
                    aria-expanded={showExactTooltip}
                    onBlur={() => setShowExactTooltip(false)}
                    onClick={() => setShowExactTooltip(true)}
                  >
                    i
                  </button>
                  <span
                    id="planning-exact-match-tooltip"
                    className={`confidence-tooltip ${showExactTooltip ? 'open' : ''}`}
                    role="tooltip"
                  >
                    {t.planningExactMatchInfo}
                  </span>
                </span>
              )}
            </span>
          </div>

          <div className="planning-time-breakdown">
            <div>
              <span className="planning-setup-label">
                {t.planningSetupTime}
                <span className="confidence-info-wrap">
                  <button
                    type="button"
                    className="confidence-info-button"
                    aria-label={t.planningSetupBucketInfo}
                    tabIndex={0}
                    aria-describedby="planning-setup-bucket-tooltip"
                  >
                    i
                  </button>
                  <span
                    id="planning-setup-bucket-tooltip"
                    className="confidence-tooltip planning-setup-tooltip"
                    role="tooltip"
                  >
                    {t.planningSetupBucketInfo}
                  </span>
                </span>
              </span>
              <strong>{formatHoursAsClock(estimate.estimatedSetupHours)}</strong>
            </div>
            <span className="planning-breakdown-plus" aria-hidden="true">+</span>
            <div>
              <span>{t.planningRunTime}</span>
              <strong>{formatHoursAsClock(estimate.estimatedRunHours)}</strong>
            </div>
          </div>

          <div className="planning-range" aria-label={t.planningExpectedTotalTime}>
            <div>
              <span>{t.planningOptimisticTime}</span>
              <strong className="estimate-time-optimistic">
                {formatHoursAsClock(estimate.optimisticTotalHours)}
              </strong>
            </div>
            <div className="planning-range-center">
              <span>{t.planningExpectedTotalTime}</span>
              <strong>{formatHoursAsClock(estimate.expectedTotalHours)}</strong>
            </div>
            <div>
              <span>{t.planningConservativeTime}</span>
              <strong className="estimate-time-conservative">
                {formatHoursAsClock(estimate.conservativeTotalHours)}
              </strong>
            </div>
          </div>

          <div className="planning-result-metrics">
            <div className="planning-metric-box">
              <span>{t.planningForecastSpeed}</span>
              <strong>
                {formatDecimal(estimate.weightedSpeed, locale, 2)} {t.unitSheetsPerHour}
              </strong>
            </div>
            {totalPiecesEntered && estimate.totalPieces !== null && (
              <div className="planning-metric-box">
                <span>{t.planningTotalPieces}</span>
                <strong>{formatInteger(estimate.totalPieces, locale)}</strong>
              </div>
            )}
          </div>

          <div className="planning-evidence-counts">
            <span>
              {t.planningMatchedRunCount}: <strong>{formatInteger(estimate.matchedRunCount, locale)}</strong>
            </span>
            <span>
              {t.planningMatchedSetupCount}: <strong>{formatInteger(estimate.matchedSetupCount, locale)}</strong>
            </span>
            {estimate.setupBucketUsed !== null && estimate.setupBucketUsed !== undefined && (
              <span>
                {t.planningSetupBucketUsed}:{' '}
                <strong>{getItemsPerSheetBucketLabel(estimate.setupBucketUsed, t)}</strong>
              </span>
            )}
          </div>
        </section>

        <section className="planning-card planning-comparison-card planning-full-width">
          <h2 className="planning-comparison-heading">
            <button
              type="button"
              className="planning-comparison-toggle"
              aria-expanded={isMachineComparisonOpen}
              onClick={() => setIsMachineComparisonOpen((prev) => !prev)}
            >
              <span className="section-title">{t.planningMachineComparison}</span>
              <svg
                className="planning-comparison-chevron"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="m5 7.5 5 5 5-5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </h2>
          {isMachineComparisonOpen && (
            machineComparison.length === 0 ? (
              <p className="planning-empty-message">{t.planningEmptyComparison}</p>
            ) : (
              <div className="table-scroll planning-table-scroll">
                <table className="planning-table">
                  <thead>
                    <tr>
                      <th>{t.columns.machine}</th>
                      <th className="num-col">{t.kpiSpeedTitle}</th>
                      <th className="num-col">{t.planningSetupTime}</th>
                      <th className="num-col">{t.planningRunTime}</th>
                      <th className="num-col">{t.planningExpectedTotalTime}</th>
                      <th className="num-col">{t.planningMatchedRunCount}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {machineComparison.map((item) => {
                      const isSelected = item.machine === input.machine;
                      const isFastest = item.machine === fastestMachine;
                      const isFastestAlternative = isFastest && !isSelected;
                      return (
                        <tr
                          key={item.machine}
                          className={`${isSelected ? 'machine-row-selected ' : ''}${isFastestAlternative ? 'machine-row-fastest comparison-row-fastest' : ''}`}
                        >
                          <td>
                            <span className="planning-machine-name">{item.machine}</span>
                            <span className="planning-machine-badges">
                              {isSelected && <span className="planning-marker selected">{t.planningCurrentMachine}</span>}
                              {isFastest && <span className="planning-marker fastest">{t.planningFastestMachine}</span>}
                            </span>
                          </td>
                          <td className="num-col">{formatDecimal(item.weightedSpeed, locale, 2)} {t.unitSheetsPerHourShort}</td>
                          <td className="num-col nowrap">{formatHoursAsClock(item.estimatedSetupHours)}</td>
                          <td className="num-col nowrap">{formatHoursAsClock(item.estimatedRunHours)}</td>
                          <td className="num-col nowrap">{formatHoursAsClock(item.expectedTotalHours)}</td>
                          <td className="num-col">{formatInteger(item.matchedRunCount, locale)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          )}
        </section>

        {role === 'admin' && (
          <details className="planning-card planning-references-card planning-full-width">
            <summary>
              <span>{t.planningReferenceRuns}</span>
              <span className="planning-reference-count">{formatInteger(estimate.referenceRecords.length, locale)}</span>
            </summary>
            {estimate.referenceRecords.length === 0 ? (
              <p className="planning-empty-message">{t.planningNoReferenceRuns}</p>
            ) : (
              <div className="table-scroll planning-table-scroll">
                <table className="planning-table planning-reference-table">
                  <thead>
                    <tr>
                      <th>{t.columns.date}</th>
                      <th>{t.columns.orderNumber}</th>
                      <th>{t.columns.process}</th>
                      <th>{t.columns.material}</th>
                      <th className="num-col">{t.columns.sheets}</th>
                      <th className="num-col">{t.columns.runDuration}</th>
                      <th className="num-col">{t.columns.speedFormula}</th>
                      <th className="center-col">{t.columns.isNewDie}</th>
                      <th className="center-col">{t.columns.hasPertinax}</th>
                      <th className="center-col">{t.columns.laminate}</th>
                      <th className="center-col">{t.columns.palletLoading}</th>
                      <th className="center-col">{t.columns.waste}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {estimate.referenceRecords.map((record) => {
                      const speed =
                        record.rowSpeedSheetsPerHour ??
                        (record.sheets !== null && record.runDurationHours !== null
                          ? record.sheets / record.runDurationHours
                          : null);
                      return (
                        <tr key={record.id}>
                          <td className="nowrap">{formatDate(record.date, locale, t.unknownValue)}</td>
                          <td>{record.orderNumber ?? t.unknownValue}</td>
                          <td>{record.processName ?? t.unknownValue}</td>
                          <td>{record.material ?? t.unknownValue}</td>
                          <td className="num-col">{formatInteger(record.sheets, locale, t.unknownValue)}</td>
                          <td className="num-col nowrap">{formatHoursAsClock(record.runDurationHours, t.unknownValue)}</td>
                          <td className="num-col">{formatDecimal(speed, locale, 2, t.unknownValue)}</td>
                          <td className="center-col">{formatNullableFlag(record.isNewDie, t)}</td>
                          <td className="center-col">{formatNullableFlag(record.hasPertinax, t)}</td>
                          <td className="center-col">{formatFlag(record.isLaminate)}</td>
                          <td className="center-col">{formatFlag(record.isPalletLoading)}</td>
                          <td className="center-col">{formatFlag(record.isWaste)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </details>
        )}
      </div>

      <section className="planning-card planning-queue-card">
        <div className="planning-section-heading planning-queue-heading">
          <div>
            <span className="planning-eyebrow">{t.planningShiftPlanTitle}</span>
            <h2 className="section-title">{t.planningQueueTitle}</h2>
          </div>
          <div className="planning-shift-control">
            <label htmlFor="planning-shift-length">{t.planningShiftLengthHours}</label>
            <input
              id="planning-shift-length"
              className="filter-input"
              type="text"
              value={shiftDurationInput}
              onChange={(event) => setShiftDurationInput(event.target.value)}
            />
          </div>
        </div>

        {queue.length === 0 ? (
          <p className="planning-empty-message">{t.planningEmptyQueue}</p>
        ) : (
          <ol className="planning-queue-list">
            {queue.map((item, index) => (
              <li className="planning-queue-item" key={item.id}>
                <div className="planning-queue-order">{formatInteger(index + 1, locale)}</div>
                <div className="planning-queue-main">
                  <strong>{item.estimate.input.jobName.trim() || item.estimate.input.material || t.planningJobName}</strong>
                  <span>
                    {item.estimate.input.machine} · {formatInteger(item.estimate.input.sheets, locale)} {t.unitSheets}
                  </span>
                </div>
                <div className="planning-queue-time">
                  <strong>{formatHoursAsClock(item.estimate.expectedTotalHours)}</strong>
                  <span>
                    {t.planningSetupTime}: {formatHoursAsClock(item.estimate.estimatedSetupHours)}
                    {' · '}
                    {t.planningRunTime}: {formatHoursAsClock(item.estimate.estimatedRunHours)}
                  </span>
                </div>
                <div className="planning-queue-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={t.planningMoveUp}
                    title={t.planningMoveUp}
                    disabled={index === 0}
                    onClick={() => handleMoveInPlan(index, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={t.planningMoveDown}
                    title={t.planningMoveDown}
                    disabled={index === queue.length - 1}
                    onClick={() => handleMoveInPlan(index, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    aria-label={t.planningRemoveItem}
                    title={t.planningRemoveItem}
                    onClick={() => handleRemoveFromPlan(item.id)}
                  >
                    ×
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}

        <div className="planning-summary-grid">
          <div>
            <span>{t.planningTotalSheets}</span>
            <strong>{formatInteger(queueTotals.sheets, locale)} {t.unitSheets}</strong>
          </div>
          <div>
            <span>{t.planningTotalSetupHours}</span>
            <strong>{formatHoursAsClock(queueTotals.setupHours)}</strong>
          </div>
          <div>
            <span>{t.planningTotalRunHours}</span>
            <strong>{formatHoursAsClock(queueTotals.runHours)}</strong>
          </div>
          <div className="planning-summary-total">
            <span>{t.planningPlannedTotalHours}</span>
            <strong>{formatHoursAsClock(queueTotals.totalHours)}</strong>
          </div>
          <div>
            <span>{t.planningShiftsNeeded}</span>
            <strong>
              {shiftDurationHours !== null
                ? formatDecimal(queueTotals.totalHours / shiftDurationHours, locale, 2)
                : t.unknownValue}
            </strong>
          </div>
        </div>

        <div className="planning-queue-footer">
          <button
            type="button"
            className="secondary-btn danger-btn"
            onClick={() => setQueue([])}
            disabled={queue.length === 0}
          >
            {t.planningClearPlan}
          </button>
        </div>
      </section>
    </div>
  );
}
