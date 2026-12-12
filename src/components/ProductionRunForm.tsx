import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { ApiCatalogs } from '../api/client';
import type { ManualProductionRunInput } from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';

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

export function ProductionRunForm({ catalogs, t, isSaving, message, error, onSubmit }: ProductionRunFormProps) {
  const [productionDate, setProductionDate] = useState(localDateValue);
  const [processId, setProcessId] = useState(catalogs.processes[0]?.id ?? '');
  const [machineId, setMachineId] = useState(() =>
    catalogs.machines.find((machine) => machine.processId === catalogs.processes[0]?.id)?.id ?? ''
  );
  const [materialId, setMaterialId] = useState('');
  const [operatorId, setOperatorId] = useState('');
  const [shiftNumber, setShiftNumber] = useState<'' | '1' | '2'>('');
  const [runNumber, setRunNumber] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [sheets, setSheets] = useState('');
  const [runDurationHours, setRunDurationHours] = useState('');
  const [reportedDurationHours, setReportedDurationHours] = useState('');
  const [itemsPerSheet, setItemsPerSheet] = useState('');
  const [reportedRunCount, setReportedRunCount] = useState('');
  const [isSetupOnly, setIsSetupOnly] = useState(false);
  const [isNewDie, setIsNewDie] = useState<'' | 'true' | 'false'>('');
  const [hasPertinax, setHasPertinax] = useState<'' | 'true' | 'false'>('');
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

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const numbers = [sheets, runDurationHours, reportedDurationHours, itemsPerSheet, reportedRunCount]
      .map(nullableNumber);
    if (numbers.some((value) => value === undefined)) {
      setFormError(t.manualRunError);
      return;
    }
    if (!processId || !machineId || !productionDate) {
      setFormError(t.manualRunError);
      return;
    }
    setFormError('');
    void onSubmit({
      processId,
      machineId,
      materialId: materialId || null,
      operatorId: operatorId || null,
      productionDate,
      runNumber: runNumber.trim() || null,
      orderNumber: orderNumber.trim() || null,
      sheets: isSetupOnly ? null : numbers[0]!,
      runDurationHours: numbers[1]!,
      reportedDurationHours: numbers[2]!,
      itemsPerSheet: numbers[3]!,
      reportedRunCount: numbers[4]!,
      isSetupOnly,
      isNewDie: isNewDie === '' ? null : isNewDie === 'true',
      hasPertinax: hasPertinax === '' ? null : hasPertinax === 'true',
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
      <form className="manual-run-form" onSubmit={handleSubmit}>
        <label className="filter-field">
          <span className="filter-label">{t.filterStartDate}</span>
          <input className="filter-input" type="date" required value={productionDate} onChange={(event) => setProductionDate(event.target.value)} />
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.filterProcess}</span>
          <select className="filter-input" required value={processId} onChange={(event) => {
            const nextProcessId = event.target.value;
            setProcessId(nextProcessId);
            setMachineId(catalogs.machines.find((machine) => machine.processId === nextProcessId)?.id ?? '');
          }}>
            <option value="">{t.manualRunUnknown}</option>
            {catalogs.processes.map((process) => <option key={process.id} value={process.id}>{process.name}</option>)}
          </select>
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.planningMachine}</span>
          <select className="filter-input" required value={machineId} onChange={(event) => setMachineId(event.target.value)}>
            <option value="">{t.manualRunUnknown}</option>
            {availableMachines.map((machine) => <option key={machine.id} value={machine.id}>{machine.name}</option>)}
          </select>
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.planningMaterial}</span>
          <select className="filter-input" value={materialId} onChange={(event) => setMaterialId(event.target.value)}>
            <option value="">{t.manualRunUnknown}</option>
            {catalogs.materials.map((material) => <option key={material.id} value={material.id}>{material.name}</option>)}
          </select>
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.manualRunOperator}</span>
          <select className="filter-input" value={operatorId} onChange={(event) => setOperatorId(event.target.value)}>
            <option value="">{t.manualRunUnknown}</option>
            {catalogs.operators.map((operator) => <option key={operator.id} value={operator.id}>{operator.displayName}</option>)}
          </select>
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.manualRunShift}</span>
          <select className="filter-input" value={shiftNumber} onChange={(event) => setShiftNumber(event.target.value as '' | '1' | '2')}>
            <option value="">{t.manualRunUnknown}</option>
            <option value="1">1</option>
            <option value="2">2</option>
          </select>
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.columns.runNumber}</span>
          <input className="filter-input" value={runNumber} onChange={(event) => setRunNumber(event.target.value)} />
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.columns.orderNumber}</span>
          <input className="filter-input" value={orderNumber} onChange={(event) => setOrderNumber(event.target.value)} />
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.columns.sheets}</span>
          <input className="filter-input" type="number" min="0" step="any" disabled={isSetupOnly} value={isSetupOnly ? '' : sheets} onChange={(event) => setSheets(event.target.value)} />
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.columns.runDuration}</span>
          <input className="filter-input" type="number" min="0" step="any" value={runDurationHours} onChange={(event) => setRunDurationHours(event.target.value)} />
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.columns.reportedDuration}</span>
          <input className="filter-input" type="number" min="0" step="any" value={reportedDurationHours} onChange={(event) => setReportedDurationHours(event.target.value)} />
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.columns.itemsPerSheet}</span>
          <input className="filter-input" type="number" min="0" step="any" value={itemsPerSheet} onChange={(event) => setItemsPerSheet(event.target.value)} />
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.columns.nRunCount}</span>
          <input className="filter-input" type="number" min="0" step="any" value={reportedRunCount} onChange={(event) => setReportedRunCount(event.target.value)} />
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.filterNewDie}</span>
          <select className="filter-input" value={isNewDie} onChange={(event) => setIsNewDie(event.target.value as '' | 'true' | 'false')}>
            <option value="">{t.manualRunUnknown}</option>
            <option value="true">{t.indicatorTrue}</option>
            <option value="false">{t.indicatorFalse}</option>
          </select>
        </label>

        <label className="filter-field">
          <span className="filter-label">{t.filterPertinax}</span>
          <select className="filter-input" value={hasPertinax} onChange={(event) => setHasPertinax(event.target.value as '' | 'true' | 'false')}>
            <option value="">{t.manualRunUnknown}</option>
            <option value="true">{t.indicatorTrue}</option>
            <option value="false">{t.indicatorFalse}</option>
          </select>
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
          <textarea className="filter-input" rows={2} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>

        {(formError || error) && <p className="pin-gate-error" role="alert">{formError || error}</p>}
        {message && <p className="manual-run-success" role="status">{message}</p>}
        <button type="submit" className="primary-btn" disabled={isSaving || availableMachines.length === 0 || catalogs.processes.length === 0}>
          {isSaving ? t.manualRunSaving : t.manualRunSubmit}
        </button>
      </form>
    </section>
  );
}
