import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { ApiCatalogs } from '../api/client';
import { DIE_COMPLEXITY_OPTIONS } from '../types/production';
import type { DieComplexity, ManualProductionRunInput } from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';
import { sortMaterialsByWeight } from '../utils/metrics';
import { ClockTimeInput, parseClockDuration } from './ClockTimeInput';

interface ProductionRunFormProps {
  readonly catalogs: ApiCatalogs;
  readonly t: TranslationDictionary;
  readonly isSaving: boolean;
  readonly message: string;
  readonly error: string;
  readonly onSubmit: (input: ManualProductionRunInput) => Promise<void>;
}

function localDateValue(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 10);
}

function nullableNumber(value: string): number | null | undefined {
  if (value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

export function normalizeItemsPerSheetInput(value: string): string | null {
  return value === '' || /^\d+$/.test(value) ? value : null;
}

export function parseItemsPerSheet(value: string): number | null | undefined {
  if (value.trim() === '') return null;
  if (!/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : undefined;
}

export function isBlockedItemsPerSheetKey(key: string): boolean {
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

function isDieComplexity(value: string): value is DieComplexity {
  return DIE_COMPLEXITY_OPTIONS.some((option) => option === value);
}

export function deriveReportedRunCount(sheets: number | null, isSetupOnly: boolean): 0 | 1 {
  return !isSetupOnly && sheets !== null && sheets > 0 ? 1 : 0;
}

export function ProductionRunForm({ catalogs, t, isSaving, message, error, onSubmit }: ProductionRunFormProps) {
  const [productionDate, setProductionDate] = useState(localDateValue);
  const [processId, setProcessId] = useState(() => defaultProcessId(catalogs));
  const [machineId, setMachineId] = useState(() => defaultMachineId(catalogs));
  const [materialId, setMaterialId] = useState('');
  const [dieNumber, setDieNumber] = useState('');
  const [dieComplexity, setDieComplexity] = useState<DieComplexity>('standard');
  const [operatorId, setOperatorId] = useState(() => defaultOperatorId(catalogs));
  const [shiftNumber, setShiftNumber] = useState<'' | '1' | '2'>('');
  const [orderNumber, setOrderNumber] = useState('');
  const [sheets, setSheets] = useState('');
  const [runDuration, setRunDuration] = useState('');
  const [reportedDuration, setReportedDuration] = useState('');
  const [itemsPerSheet, setItemsPerSheet] = useState('');
  const [isSetupOnly, setIsSetupOnly] = useState(false);
  const [isNewDie, setIsNewDie] = useState(false);
  const [hasPertinax, setHasPertinax] = useState(false);
  const [isMySetup, setIsMySetup] = useState(false);
  const [isWaste, setIsWaste] = useState(false);
  const [isLaminate, setIsLaminate] = useState(false);
  const [isPalletLoading, setIsPalletLoading] = useState(false);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const availableMachines = useMemo(
    () => catalogs.machines.filter((machine) => machine.processId === processId),
    [catalogs.machines, processId]
  );
  const operators = useMemo(
    () => catalogs.operators.filter((operator) => ['С.Г.', 'Г.И.'].includes(operator.displayName)),
    [catalogs.operators]
  );
  const orderedMaterials = useMemo(
    () => sortMaterialsByWeight(catalogs.materials),
    [catalogs.materials]
  );

  useEffect(() => {
    if (!message) return;
    setDieNumber('');
    setDieComplexity('standard');
  }, [message]);

  const resetForm = () => {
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
    setIsMySetup(false);
    setIsWaste(false);
    setIsLaminate(false);
    setIsPalletLoading(false);
    setNotes('');
    setFormError('');
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedSheets = nullableNumber(sheets);
    const parsedRunDuration = parseClockDuration(runDuration);
    const parsedReportedDuration = parseClockDuration(reportedDuration);
    const parsedItemsPerSheet = parseItemsPerSheet(itemsPerSheet);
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
    void onSubmit({
      processId,
      machineId,
      materialId,
      dieNumber: dieNumber.trim() || null,
      dieComplexity,
      operatorId: operatorId || null,
      productionDate,
      orderNumber: orderNumber.trim() || null,
      sheets: isSetupOnly ? null : parsedSheets!,
      runDurationHours: parsedRunDuration!,
      reportedDurationHours: parsedReportedDuration!,
      itemsPerSheet: parsedItemsPerSheet!,
      reportedRunCount: deriveReportedRunCount(isSetupOnly ? null : parsedSheets!, isSetupOnly),
      isSetupOnly,
      isNewDie,
      hasPertinax,
      isMySetup,
      isWaste,
      isLaminate,
      isPalletLoading,
      shiftNumber: shiftNumber === '' ? null : Number(shiftNumber) as 1 | 2,
      notes: notes.trim() || null,
    });
  };

  return (
    <section className="filter-card manual-run-card" aria-label={t.manualRunTitle}>
      <h2 className="section-title">{t.manualRunTitle}</h2>
      <form className="manual-run-form" onSubmit={handleSubmit} onReset={(event) => {
        event.preventDefault();
        resetForm();
      }}>
        <label className="filter-field">
          <span className="filter-label">{t.filterStartDate}</span>
          <input className="filter-input" type="date" required value={productionDate} onChange={(event) => setProductionDate(event.target.value)} />
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.columns.orderNumber}</span>
          <input className="filter-input" value={orderNumber} onChange={(event) => setOrderNumber(event.target.value)} />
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
          <span className="filter-label">{t.planningMachine}</span>
          <select className="filter-input" required value={machineId} onChange={(event) => setMachineId(event.target.value)}>
            <option value="">{t.manualRunSelect}</option>
            {availableMachines.map((machine) => <option key={machine.id} value={machine.id}>{machine.name}</option>)}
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
              if (isDieComplexity(nextComplexity)) setDieComplexity(nextComplexity);
            }}
          >
            {DIE_COMPLEXITY_OPTIONS.map((complexity) => (
              <option key={complexity} value={complexity}>
                {t.dieComplexityLabels[complexity]}
              </option>
            ))}
          </select>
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

        <label className="filter-field">
          <span className="filter-label">{t.columns.sheets}</span>
          <input className="filter-input" type="number" min="0" step="any" disabled={isSetupOnly} value={isSetupOnly ? '' : sheets} onChange={(event) => setSheets(event.target.value)} />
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

        <label className="filter-field">
          <span className="filter-label">{t.columns.itemsPerSheet}</span>
          <input
            className="filter-input"
            type="number"
            min={1}
            step={1}
            value={itemsPerSheet}
            onKeyDown={(event) => {
              if (isBlockedItemsPerSheetKey(event.key)) event.preventDefault();
            }}
            onChange={(event) => {
              const nextValue = normalizeItemsPerSheetInput(event.target.value);
              if (nextValue !== null) setItemsPerSheet(nextValue);
            }}
          />
        </label>

        <label className="manual-run-check">
          <input
            type="checkbox"
            checked={isNewDie}
            aria-label={t.filterNewDie}
            onChange={(event) => setIsNewDie(event.target.checked)}
          />
          <span>{t.filterNewDie}</span>
        </label>

        <label className="manual-run-check">
          <input
            type="checkbox"
            checked={hasPertinax}
            aria-label={t.filterPertinax}
            onChange={(event) => setHasPertinax(event.target.checked)}
          />
          <span>{t.filterPertinax}</span>
        </label>

        <label className="manual-run-check">
          <input type="checkbox" checked={isSetupOnly} onChange={(event) => setIsSetupOnly(event.target.checked)} />
          <span>{t.badgeSetupOnly}</span>
        </label>
        <label className="manual-run-check">
          <input type="checkbox" checked={isMySetup} onChange={(event) => setIsMySetup(event.target.checked)} />
          <span>{t.columns.mySetup}</span>
        </label>
        <label className="manual-run-check">
          <input type="checkbox" checked={isWaste} onChange={(event) => setIsWaste(event.target.checked)} />
          <span>{t.columns.waste}</span>
        </label>
        <label className="manual-run-check">
          <input type="checkbox" checked={isLaminate} onChange={(event) => setIsLaminate(event.target.checked)} />
          <span>{t.columns.laminate}</span>
        </label>
        <label className="manual-run-check">
          <input type="checkbox" checked={isPalletLoading} onChange={(event) => setIsPalletLoading(event.target.checked)} />
          <span>{t.columns.palletLoading}</span>
        </label>

        <label className="filter-field manual-run-notes">
          <span className="filter-label">{t.manualRunNotes}</span>
          <input className="filter-input" type="text" maxLength={2000} placeholder={t.manualRunNotesPlaceholder} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>

        {(formError || error) && <p className="pin-gate-error" role="alert">{formError || error}</p>}
        {message && <p className="manual-run-success" role="status">{message}</p>}
        <div className="manual-run-actions">
          <button type="reset" className="secondary-btn" disabled={isSaving}>{t.manualRunReset}</button>
          <button type="submit" className="primary-btn" disabled={isSaving || availableMachines.length === 0 || catalogs.processes.length === 0 || catalogs.materials.length === 0}>
            {isSaving ? t.manualRunSaving : t.manualRunSubmit}
          </button>
        </div>
      </form>
    </section>
  );
}
