import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { ApiCatalogs, UpdateProductionRunInput } from '../api/client';
import { formatHoursAsClock, formatInteger } from '../i18n/formatters';
import { DIE_COMPLEXITY_OPTIONS } from '../types/production';
import type { DieComplexity, Locale, ManualProductionRunInput, NormalizedProductionRecord } from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';
import { findMatchingRunsByDateOrderOperator } from '../utils/duplicateRunCheck';
import { sortMaterialsByWeight } from '../utils/metrics';
import { ClockTimeInput, parseClockDuration } from './ClockTimeInput';
import { LocalizedDateInput } from './LocalizedDateInput';

interface ProductionRunFormBaseProps {
  readonly catalogs: ApiCatalogs;
  readonly locale: Locale;
  readonly t: TranslationDictionary;
  readonly isSaving: boolean;
  readonly error: string;
}

type ProductionRunFormProps = ProductionRunFormBaseProps & (
  | {
      readonly mode?: 'create';
      readonly records?: readonly NormalizedProductionRecord[];
      readonly message: string;
      readonly onSubmit: (input: ManualProductionRunInput) => Promise<void>;
    }
  | {
      readonly mode: 'edit';
      readonly record: NormalizedProductionRecord;
      readonly onCancel: () => void;
      readonly onSubmit: (input: UpdateProductionRunInput) => Promise<void>;
    }
);

interface PendingDuplicateConfirmation {
  readonly input: ManualProductionRunInput;
  readonly matches: readonly NormalizedProductionRecord[];
}

function localDateValue(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 10);
}

export function formatDurationForClockInput(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours) || hours < 0) return '';
  const totalMinutes = Math.round(hours * 60);
  const hourCount = Math.floor(totalMinutes / 60);
  const minuteCount = totalMinutes % 60;
  return `${String(hourCount).padStart(2, '0')}:${String(minuteCount).padStart(2, '0')}`;
}

export function resolveHistoricalIndicator(
  value: boolean,
  initialValue: boolean | null | undefined,
  wasChanged: boolean,
  isEditing: boolean
): boolean | null {
  return isEditing && initialValue === null && !wasChanged ? null : value;
}

export function toUpdateProductionRunPayload(
  input: ManualProductionRunInput
): UpdateProductionRunInput {
  return {
    machineId: input.machineId,
    materialId: input.materialId,
    dieNumber: input.dieNumber ?? null,
    dieComplexity: input.dieComplexity ?? null,
    operatorId: input.operatorId,
    productionDate: input.productionDate,
    orderNumber: input.orderNumber,
    sheets: input.sheets,
    runDurationHours: input.runDurationHours,
    reportedDurationHours: input.reportedDurationHours,
    itemsPerSheet: input.itemsPerSheet,
    isSetupOnly: input.isSetupOnly,
    isNewDie: input.isNewDie,
    hasPertinax: input.hasPertinax,
    isMySetup: input.isMySetup,
    isWaste: input.isWaste,
    isLaminate: input.isLaminate,
    isPalletLoading: input.isPalletLoading,
    shiftNumber: input.shiftNumber,
    notes: input.notes,
  };
}

export function normalizePositiveIntegerInput(value: string): string | null {
  return value === '' || /^\d+$/.test(value) ? value : null;
}

export function parsePositiveIntegerInput(value: string): number | null | undefined {
  if (value.trim() === '') return null;
  if (!/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : undefined;
}

export function isBlockedPositiveIntegerKey(key: string): boolean {
  return ['-', '+', '.', ',', 'e', 'E'].includes(key);
}

function defaultProcessId(catalogs: ApiCatalogs): string {
  const defaultMachine = catalogs.machines.find((machine) => machine.name === 'SH-1060SE');
  return defaultMachine?.processId ?? catalogs.processes[0]?.id ?? '';
}

function defaultMachineId(catalogs: ApiCatalogs): string {
  return catalogs.machines.find((machine) => machine.name === 'SH-1060SE')?.id ?? '';
}

function defaultOperatorId(catalogs: ApiCatalogs): string {
  return catalogs.operators.find((operator) =>
    operator.code === 'С.Г.' || operator.displayName === 'С.Г.'
  )?.id ?? '';
}

type CatalogOperator = ApiCatalogs['operators'][number];

function getOperatorOrder(operator: CatalogOperator): number {
  if (operator.code === 'С.Г.' || operator.displayName === 'С.Г.') return 0;
  if (operator.code === 'Г.И.' || operator.displayName === 'Г.И.') return 1;
  return 2;
}

function compareOperators(left: CatalogOperator, right: CatalogOperator): number {
  const priorityDifference = getOperatorOrder(left) - getOperatorOrder(right);
  return priorityDifference || left.displayName.localeCompare(right.displayName, 'bg');
}

function isDieComplexity(value: string): value is DieComplexity {
  return DIE_COMPLEXITY_OPTIONS.some((option) => option === value);
}

export function deriveReportedRunCount(sheets: number | null, isSetupOnly: boolean): 0 | 1 {
  return !isSetupOnly && sheets !== null && sheets > 0 ? 1 : 0;
}

function parsePreviewQuantity(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function calculateManualRunLivePreview(
  sheets: string,
  itemsPerSheet: string,
  runDuration: string
): { readonly totalItems: number | null; readonly sheetsPerHour: number | null } {
  const sheetCount = parsePreviewQuantity(sheets);
  const itemCount = parsePreviewQuantity(itemsPerSheet);
  const totalItems = sheetCount !== null && itemCount !== null ? sheetCount * itemCount : null;
  const parsedRunDuration = parseClockDuration(runDuration);
  const runMinutes =
    parsedRunDuration !== null && parsedRunDuration !== undefined
      ? parsedRunDuration * 60
      : null;
  const sheetsPerHour =
    sheetCount !== null && sheetCount > 0 && runMinutes !== null && runMinutes > 0
      ? Math.round(sheetCount / (runMinutes / 60))
      : null;

  return {
    totalItems: totalItems !== null && Number.isSafeInteger(totalItems) ? totalItems : null,
    sheetsPerHour:
      sheetsPerHour !== null && Number.isSafeInteger(sheetsPerHour) ? sheetsPerHour : null,
  };
}

export function ProductionRunForm(props: ProductionRunFormProps) {
  const { catalogs, locale, t, isSaving, error } = props;
  const isEditMode = props.mode === 'edit';
  const initialRecord = isEditMode ? props.record : null;
  const [productionDate, setProductionDate] = useState(() => initialRecord === null
    ? localDateValue()
    : initialRecord.dateIso ?? '');
  const [processId, setProcessId] = useState(() => initialRecord === null
    ? defaultProcessId(catalogs)
    : initialRecord.processId ?? catalogs.machines.find((machine) => machine.id === initialRecord.machineId)?.processId ?? '');
  const [machineId, setMachineId] = useState(() => initialRecord === null
    ? defaultMachineId(catalogs)
    : initialRecord.machineId ?? '');
  const [materialId, setMaterialId] = useState(() => initialRecord?.materialId ?? '');
  const [dieNumber, setDieNumber] = useState(() => initialRecord?.dieNumber ?? '');
  const [dieComplexity, setDieComplexity] = useState<DieComplexity | ''>(() => initialRecord === null
    ? 'standard'
    : initialRecord.dieComplexity ?? '');
  const [operatorId, setOperatorId] = useState(() => initialRecord === null
    ? defaultOperatorId(catalogs)
    : initialRecord.operatorId ?? '');
  const [shiftNumber, setShiftNumber] = useState<'' | '1' | '2'>(() => initialRecord === null || initialRecord.shiftNumber === null
    ? ''
    : String(initialRecord.shiftNumber) as '1' | '2');
  const [orderNumber, setOrderNumber] = useState(() => initialRecord?.orderNumber ?? '');
  const [sheets, setSheets] = useState(() => initialRecord === null || initialRecord.sheets === null ? '' : String(initialRecord.sheets));
  const [runDuration, setRunDuration] = useState(() => formatDurationForClockInput(initialRecord?.runDurationHours ?? null));
  const [reportedDuration, setReportedDuration] = useState(() => formatDurationForClockInput(initialRecord?.reportedDurationHours ?? null));
  const [itemsPerSheet, setItemsPerSheet] = useState(() => initialRecord === null || initialRecord.itemsPerSheet === null ? '' : String(initialRecord.itemsPerSheet));
  const [isSetupOnly, setIsSetupOnly] = useState(() => initialRecord?.isSetupOnly ?? false);
  const [isNewDie, setIsNewDie] = useState(() => initialRecord?.isNewDie === true);
  const [hasPertinax, setHasPertinax] = useState(() => initialRecord?.hasPertinax === true);
  const [isNewDieChanged, setIsNewDieChanged] = useState(false);
  const [hasPertinaxChanged, setHasPertinaxChanged] = useState(false);
  const [isMySetup, setIsMySetup] = useState(() => initialRecord?.isMySetup ?? false);
  const [isWaste, setIsWaste] = useState(() => initialRecord?.isWaste ?? false);
  const [isLaminate, setIsLaminate] = useState(() => initialRecord?.isLaminate ?? false);
  const [isPalletLoading, setIsPalletLoading] = useState(() => initialRecord?.isPalletLoading ?? false);
  const [notes, setNotes] = useState(() => initialRecord?.notes ?? '');
  const [formError, setFormError] = useState('');
  const [pendingDuplicate, setPendingDuplicate] = useState<PendingDuplicateConfirmation | null>(null);

  const availableMachines = useMemo(
    () => catalogs.machines.filter((machine) => machine.processId === processId),
    [catalogs.machines, processId]
  );
  const operators = useMemo(
    () => [...catalogs.operators].sort(compareOperators),
    [catalogs.operators]
  );
  const orderedMaterials = useMemo(
    () => sortMaterialsByWeight(catalogs.materials),
    [catalogs.materials]
  );

  const resetForm = useCallback(() => {
    setProductionDate(localDateValue());
    setProcessId(defaultProcessId(catalogs));
    setMachineId(defaultMachineId(catalogs));
    setMaterialId('');
    setDieNumber('');
    setDieComplexity('standard');
    setOperatorId(defaultOperatorId(catalogs));
    setShiftNumber('');
    setOrderNumber('');
    setSheets('');
    setRunDuration('');
    setReportedDuration('');
    setItemsPerSheet('');
    setIsSetupOnly(false);
    setIsNewDie(false);
    setHasPertinax(false);
    setIsNewDieChanged(false);
    setHasPertinaxChanged(false);
    setIsMySetup(false);
    setIsWaste(false);
    setIsLaminate(false);
    setIsPalletLoading(false);
    setNotes('');
    setFormError('');
    setPendingDuplicate(null);
  }, [catalogs]);

  const creationMessage = props.mode === 'edit' ? '' : props.message;
  useEffect(() => {
    if (creationMessage) resetForm();
  }, [creationMessage, resetForm]);

  useEffect(() => {
    if (pendingDuplicate === null) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSaving) {
        setPendingDuplicate(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isSaving, pendingDuplicate]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedSheets = parsePositiveIntegerInput(sheets);
    const parsedRunDuration = parseClockDuration(runDuration);
    const parsedReportedDuration = parseClockDuration(reportedDuration);
    const parsedItemsPerSheet = parsePositiveIntegerInput(itemsPerSheet);
    if ([parsedSheets, parsedRunDuration, parsedReportedDuration, parsedItemsPerSheet]
      .some((value) => value === undefined)) {
      setFormError(t.manualRunError);
      return;
    }
    if (!processId || !machineId || !materialId || !productionDate) {
      setFormError(t.manualRunError);
      return;
    }
    setFormError('');
    const input: ManualProductionRunInput = {
      processId,
      machineId,
      materialId,
      dieNumber: dieNumber.trim() || null,
      dieComplexity: dieComplexity || null,
      operatorId: operatorId || null,
      productionDate,
      orderNumber: orderNumber.trim() || null,
      sheets: isSetupOnly ? null : parsedSheets!,
      runDurationHours: parsedRunDuration!,
      reportedDurationHours: parsedReportedDuration!,
      itemsPerSheet: parsedItemsPerSheet!,
      reportedRunCount: deriveReportedRunCount(isSetupOnly ? null : parsedSheets!, isSetupOnly),
      isSetupOnly,
      isNewDie: resolveHistoricalIndicator(isNewDie, initialRecord?.isNewDie, isNewDieChanged, isEditMode),
      hasPertinax: resolveHistoricalIndicator(hasPertinax, initialRecord?.hasPertinax, hasPertinaxChanged, isEditMode),
      isMySetup,
      isWaste,
      isLaminate,
      isPalletLoading,
      shiftNumber: shiftNumber === '' ? null : Number(shiftNumber) as 1 | 2,
      notes: notes.trim() || null,
    };
    if (props.mode === 'edit') {
      void props.onSubmit(toUpdateProductionRunPayload(input));
      return;
    }

    const selectedOperator = operators.find((operator) => operator.id === operatorId);
    const matches = findMatchingRunsByDateOrderOperator(props.records ?? [], {
      runDate: productionDate,
      orderNumber,
      operatorId: operatorId || null,
      operatorCode: selectedOperator?.code ?? null,
      operatorName: selectedOperator?.displayName ?? null,
    });
    if (matches.length > 0) {
      setPendingDuplicate({ input, matches });
      return;
    }

    void props.onSubmit(input);
  };

  const handleConfirmDuplicate = () => {
    if (props.mode === 'edit' || pendingDuplicate === null) return;
    const { input } = pendingDuplicate;
    setPendingDuplicate(null);
    void props.onSubmit(input);
  };

  const livePreview = calculateManualRunLivePreview(
    isSetupOnly ? '' : sheets,
    itemsPerSheet,
    runDuration
  );

  return (
    <>
      <section className="filter-card manual-run-card" aria-label={isEditMode ? t.editRunHeading : t.manualRunTitle}>
      {!isEditMode && <div className="entry-card-header">
        <h2 className="section-title">{t.manualRunTitle}</h2>
        <p className="entry-live-preview" aria-live="polite">
          {t.entryPreviewTotal}: {formatInteger(livePreview.totalItems, locale)} {t.entryPreviewItemsUnit}
          {' · '}
          {formatInteger(livePreview.sheetsPerHour, locale)} {t.entryPreviewSpeedUnit}
        </p>
      </div>}
      <form
        className="manual-run-form"
        onSubmit={handleSubmit}
        onReset={(event) => {
          event.preventDefault();
          resetForm();
        }}
      >
        <section className="entry-section">
          <h3 className="entry-section-heading">{t.entrySectionBasic}</h3>
          <div className="entry-section-grid entry-grid-four">
            <div className="filter-field">
              <label className="filter-label" htmlFor="manual-run-date">{t.manualRunDate}</label>
              <LocalizedDateInput
                id="manual-run-date"
                value={productionDate}
                fallbackValue={productionDate}
                locale={locale}
                calendarButtonLabel={t.openCalendarButtonLabel}
                onChange={setProductionDate}
              />
            </div>

            <label className="filter-field">
              <span className="filter-label">{t.columns.orderNumber}</span>
              <input className="filter-input" value={orderNumber} onChange={(event) => setOrderNumber(event.target.value)} />
            </label>

            <label className="filter-field">
              <span className="filter-label">{t.manualRunOperator}</span>
              <select className="filter-input" value={operatorId} onChange={(event) => setOperatorId(event.target.value)}>
                <option value="">{t.manualRunNotSpecified}</option>
                {operators.map((operator) => <option key={operator.id} value={operator.id}>{operator.displayName}</option>)}
              </select>
            </label>

            <label className="filter-field">
              <span className="filter-label">{t.manualRunShift}</span>
              <select className="filter-input" value={shiftNumber} onChange={(event) => setShiftNumber(event.target.value as '' | '1' | '2')}>
                <option value="">{t.manualRunNotSpecified}</option>
                <option value="1">1</option>
                <option value="2">2</option>
              </select>
            </label>
          </div>

          <div className="entry-section-grid entry-grid-five">
            <label className="filter-field">
              <span className="filter-label">{t.planningMachine}</span>
              <select className="filter-input" required value={machineId} onChange={(event) => setMachineId(event.target.value)}>
                <option value="">{t.manualRunSelect}</option>
                {availableMachines.map((machine) => <option key={machine.id} value={machine.id}>{machine.name}</option>)}
              </select>
            </label>

            <label className="filter-field">
              <span className="filter-label">{t.filterProcess}</span>
              <select className="filter-input" required value={processId} onChange={(event) => {
                const nextProcessId = event.target.value;
                setProcessId(nextProcessId);
                setMachineId(catalogs.machines.find((machine) => machine.processId === nextProcessId)?.id ?? '');
              }}>
                <option value="">{t.manualRunSelect}</option>
                {catalogs.processes.map((process) => <option key={process.id} value={process.id}>{process.name}</option>)}
              </select>
            </label>

            <label className="filter-field">
              <span className="filter-label">{t.planningMaterial}</span>
              <select className="filter-input" required value={materialId} onChange={(event) => setMaterialId(event.target.value)}>
                <option value="">{t.manualRunSelect}</option>
                {orderedMaterials.map((material) => <option key={material.id} value={material.id}>{material.name}</option>)}
              </select>
            </label>

            <label className="filter-field">
              <span className="filter-label">{t.dieNumberLabel}</span>
              <input
                className="filter-input"
                type="text"
                placeholder={t.dieNumberPlaceholder}
                value={dieNumber}
                onChange={(event) => setDieNumber(event.target.value)}
              />
            </label>

            <label className="filter-field">
              <span className="filter-label">{t.dieComplexityLabel}</span>
              <select
                className="filter-input"
                value={dieComplexity}
                onChange={(event) => {
                  const nextComplexity = event.target.value;
                  if (isEditMode && nextComplexity === '') setDieComplexity('');
                  else if (isDieComplexity(nextComplexity)) setDieComplexity(nextComplexity);
                }}
              >
                {isEditMode && <option value="">{t.manualRunNotSpecified}</option>}
                {DIE_COMPLEXITY_OPTIONS.map((complexity) => (
                  <option key={complexity} value={complexity}>
                    {t.dieComplexityLabels[complexity]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section className="entry-section">
          <h3 className="entry-section-heading">{t.entrySectionQuantities}</h3>
          <div className="entry-section-grid entry-grid-four entry-quantities-grid">
            <label className="filter-field">
              <span className="filter-label">{t.columns.sheets}</span>
              <input
                className="filter-input"
                type="number"
                min={1}
                step={1}
                disabled={isSetupOnly}
                value={isSetupOnly ? '' : sheets}
                onKeyDown={(event) => {
                  if (isBlockedPositiveIntegerKey(event.key)) event.preventDefault();
                }}
                onChange={(event) => {
                  const nextValue = normalizePositiveIntegerInput(event.target.value);
                  if (nextValue !== null) setSheets(nextValue);
                }}
              />
            </label>

            <label className="filter-field">
              <span className="filter-label">{t.columns.itemsPerSheet}</span>
              <input
                className="filter-input"
                type="number"
                min={1}
                step={1}
                value={itemsPerSheet}
                onKeyDown={(event) => {
                  if (isBlockedPositiveIntegerKey(event.key)) event.preventDefault();
                }}
                onChange={(event) => {
                  const nextValue = normalizePositiveIntegerInput(event.target.value);
                  if (nextValue !== null) setItemsPerSheet(nextValue);
                }}
              />
            </label>

            <label className="filter-field">
              <span className="filter-label">{t.columns.runDuration}</span>
              <ClockTimeInput
                label={t.columns.runDuration}
                value={runDuration}
                hoursPlaceholder={t.clockHoursPlaceholder}
                minutesPlaceholder={t.clockMinutesPlaceholder}
                hoursLabel={t.clockHoursLabel}
                minutesLabel={t.clockMinutesLabel}
                onChange={setRunDuration}
              />
            </label>

            <label className="filter-field">
              <span className="filter-label">{t.columns.reportedDuration}</span>
              <ClockTimeInput
                label={t.columns.reportedDuration}
                value={reportedDuration}
                hoursPlaceholder={t.clockHoursPlaceholder}
                minutesPlaceholder={t.clockMinutesPlaceholder}
                hoursLabel={t.clockHoursLabel}
                minutesLabel={t.clockMinutesLabel}
                onChange={setReportedDuration}
              />
            </label>
          </div>
        </section>

        <section className="entry-section">
          <h3 className="entry-section-heading">{t.entrySectionTechnical}</h3>
          <div className="entry-chip-row">
            <label className="entry-chip">
              <input
                type="checkbox"
                checked={isNewDie}
                aria-label={t.filterNewDie}
                title={isEditMode && initialRecord?.isNewDie === null && !isNewDieChanged ? t.historicalIndicatorUnknown : undefined}
                onChange={(event) => {
                  setIsNewDie(event.target.checked);
                  setIsNewDieChanged(true);
                }}
              />
              <span>
                {t.filterNewDie}
                {isEditMode && initialRecord?.isNewDie === null && !isNewDieChanged && (
                  <small className="entry-chip-unknown">{t.historicalIndicatorUnknown}</small>
                )}
              </span>
            </label>
            <label className="entry-chip">
              <input
                type="checkbox"
                checked={hasPertinax}
                aria-label={t.filterPertinax}
                title={isEditMode && initialRecord?.hasPertinax === null && !hasPertinaxChanged ? t.historicalIndicatorUnknown : undefined}
                onChange={(event) => {
                  setHasPertinax(event.target.checked);
                  setHasPertinaxChanged(true);
                }}
              />
              <span>
                {t.filterPertinax}
                {isEditMode && initialRecord?.hasPertinax === null && !hasPertinaxChanged && (
                  <small className="entry-chip-unknown">{t.historicalIndicatorUnknown}</small>
                )}
              </span>
            </label>
            <label className="entry-chip">
              <input type="checkbox" checked={isLaminate} onChange={(event) => setIsLaminate(event.target.checked)} />
              <span>{t.columns.laminate}</span>
            </label>
            <label className="entry-chip">
              <input type="checkbox" checked={isWaste} onChange={(event) => setIsWaste(event.target.checked)} />
              <span>{t.columns.waste}</span>
            </label>
            <label className="entry-chip">
              <input type="checkbox" checked={isPalletLoading} onChange={(event) => setIsPalletLoading(event.target.checked)} />
              <span>{t.columns.palletLoading}</span>
            </label>
            <span className="entry-chip-divider" aria-hidden="true" />
            <label className="entry-chip">
              <input type="checkbox" checked={isMySetup} onChange={(event) => setIsMySetup(event.target.checked)} />
              <span>{t.columns.mySetup}</span>
            </label>
            <label className="entry-chip">
              <input type="checkbox" checked={isSetupOnly} onChange={(event) => setIsSetupOnly(event.target.checked)} />
              <span>{t.badgeSetupOnly}</span>
            </label>
          </div>
        </section>

        <label className="filter-field entry-notes">
          <span className="filter-label">{t.manualRunNotes}</span>
          <input className="filter-input" type="text" maxLength={2000} placeholder={t.manualRunNotesPlaceholder} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>

        {(formError || error) && <p className="pin-gate-error" role="alert">{formError || error}</p>}
        {props.mode !== 'edit' && props.message && <p className="manual-run-success" role="status">{props.message}</p>}
        <div className="entry-footer">
          {props.mode === 'edit'
            ? <button type="button" className="secondary-btn" disabled={isSaving} onClick={props.onCancel}>{t.cancel}</button>
            : <button type="reset" className="secondary-btn" disabled={isSaving}>{t.manualRunReset}</button>}
          <button type="submit" className="primary-btn" disabled={isSaving || availableMachines.length === 0 || catalogs.processes.length === 0 || catalogs.materials.length === 0}>
            {isSaving
              ? (props.mode === 'edit' ? t.savingChanges : t.manualRunSaving)
              : (props.mode === 'edit' ? t.saveChanges : t.manualRunSubmit)}
          </button>
        </div>
      </form>
    </section>
      {props.mode !== 'edit' && pendingDuplicate !== null && (
        <div
          className="record-dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isSaving) {
              setPendingDuplicate(null);
            }
          }}
        >
          <section
            className="record-dialog duplicate-run-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="duplicate-run-dialog-title"
          >
            <header className="record-dialog-header">
              <h2 id="duplicate-run-dialog-title">{t.duplicateRunDialogTitle}</h2>
              <button
                type="button"
                className="record-dialog-close"
                aria-label={t.closeDialog}
                title={t.closeDialog}
                disabled={isSaving}
                onClick={() => setPendingDuplicate(null)}
              >
                ×
              </button>
            </header>
            <div className="record-dialog-body">
              <p className="duplicate-run-warning" role="alert">{t.duplicateRunWarning}</p>
              <div className="duplicate-run-list">
                {pendingDuplicate.matches.map((match) => (
                  <div className="duplicate-run-item" key={match.id}>
                    <dl className="delete-record-summary">
                      <div>
                        <dt>{t.columns.runNumber}</dt>
                        <dd>{match.runNumberRaw ?? t.unknownValue}</dd>
                      </div>
                      <div>
                        <dt>{t.columns.machine}</dt>
                        <dd>{match.machine ?? t.unknownValue}</dd>
                      </div>
                      <div>
                        <dt>{t.columns.material}</dt>
                        <dd>{match.material ?? t.unknownValue}</dd>
                      </div>
                      <div>
                        <dt>{t.columns.sheets}</dt>
                        <dd>
                          {match.isSetupOnly
                            ? t.badgeSetupOnly
                            : formatInteger(match.sheets, locale, t.unknownValue)}
                        </dd>
                      </div>
                      <div>
                        <dt>{t.columns.runDuration}</dt>
                        <dd>{formatHoursAsClock(match.runDurationHours, t.unknownValue)}</dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </div>
              <div className="record-dialog-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={isSaving}
                  onClick={() => setPendingDuplicate(null)}
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  className="primary-btn"
                  disabled={isSaving}
                  onClick={handleConfirmDuplicate}
                >
                  {isSaving ? t.manualRunSaving : t.duplicateRunConfirm}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
