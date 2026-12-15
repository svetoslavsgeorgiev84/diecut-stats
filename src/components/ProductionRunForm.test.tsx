import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import type { ApiCatalogs } from '../api/client';
import type { ManualProductionRunInput, NormalizedProductionRecord } from '../types/production';
import {
  calculateManualRunLivePreview,
  deriveReportedRunCount,
  formatDurationForClockInput,
  isBlockedPositiveIntegerKey,
  normalizePositiveIntegerInput,
  parsePositiveIntegerInput,
  resolveHistoricalIndicator,
  toUpdateProductionRunPayload,
  ProductionRunForm,
} from './ProductionRunForm';

const catalogs: ApiCatalogs = {
  processes: [{ id: 'process-1', code: 'die_cutting', name: 'Щанцоване', measurementUnit: 'sheets' }],
  machines: [{ id: 'machine-1', processId: 'process-1', name: 'SH-1060SE', supportsPalletLoading: null, supportsWaste: null, sortOrder: 1 }],
  materials: [
    { id: 'material-heavy', name: 'Мукава каширана' },
    { id: 'material-cardboard', name: 'Картон' },
    { id: 'material-paper', name: 'Хартия' },
  ],
  operators: [
    { id: 'operator-old', code: 'OP-1', displayName: 'Стар оператор', defaultShift: null },
    { id: 'operator-gi', code: 'Г.И.', displayName: 'Г.И.', defaultShift: null },
    { id: 'operator-sg', code: 'С.Г.', displayName: 'С.Г.', defaultShift: null },
    { id: 'operator-ab', code: 'OP-2', displayName: 'А.Б.', defaultShift: null },
  ],
};

const editableRecord: NormalizedProductionRecord = {
  id: 'run-edit-1',
  rowNumber: 21,
  runNumberRaw: 'RUN-21',
  date: new Date('2027-01-03T00:00:00'),
  dateIso: '2027-01-03',
  monthKey: '2027-01',
  orderNumber: 'ORDER-21',
  sheets: 1200,
  runDurationHours: 1.5,
  reportedDurationHours: 0.75,
  itemsPerSheet: 4,
  computedItems: 4800,
  rowSpeedSheetsPerHour: 800,
  material: 'РљР°СЂС‚РѕРЅ',
  materialId: 'material-cardboard',
  machine: 'SH-1060SE',
  machineId: 'machine-1',
  dieNumber: 'DIE-21',
  dieComplexity: 'complex',
  processId: 'process-1',
  processCode: 'die_cutting',
  processName: 'Р©Р°РЅС†РѕРІР°РЅРµ',
  operatorId: 'operator-sg',
  operator: 'РЎ.РГ.',
  shiftNumber: 2,
  sourceType: 'manual',
  ocrConfidence: null,
  notes: 'Review notes',
  nRunValue: 1,
  isMySetup: true,
  isWaste: true,
  isLaminate: true,
  isPalletLoading: true,
  isSetupOnly: false,
  isNewDie: null,
  hasPertinax: true,
};

describe('admin manual production form', () => {
  it('converts stored durations to clock fields and preserves untouched unknown indicators', () => {
    expect(formatDurationForClockInput(1.5)).toBe('01:30');
    expect(formatDurationForClockInput(0.75)).toBe('00:45');
    expect(formatDurationForClockInput(null)).toBe('');
    expect(resolveHistoricalIndicator(false, null, false, true)).toBeNull();
    expect(resolveHistoricalIndicator(true, null, true, true)).toBe(true);
    expect(resolveHistoricalIndicator(false, null, true, true)).toBe(false);
    expect(resolveHistoricalIndicator(false, null, false, false)).toBe(false);
  });

  it('builds the PATCH payload without create-only fields and keeps unknown historical values null', () => {
    const createShape: ManualProductionRunInput = {
      processId: 'process-1',
      machineId: 'machine-1',
      materialId: 'material-cardboard',
      dieNumber: null,
      dieComplexity: null,
      operatorId: null,
      productionDate: '2027-01-03',
      orderNumber: null,
      sheets: 1200,
      runDurationHours: 1.5,
      reportedDurationHours: 0.75,
      itemsPerSheet: 4,
      reportedRunCount: 1,
      isSetupOnly: false,
      isNewDie: null,
      hasPertinax: true,
      isMySetup: true,
      isWaste: true,
      isLaminate: true,
      isPalletLoading: true,
      shiftNumber: 2,
      notes: null,
    };

    const payload = toUpdateProductionRunPayload(createShape);

    expect(payload).toMatchObject({
      machineId: 'machine-1',
      materialId: 'material-cardboard',
      isNewDie: null,
      hasPertinax: true,
    });
    expect(payload).not.toHaveProperty('processId');
    expect(payload).not.toHaveProperty('reportedRunCount');
  });

  it('prefills edit mode from the selected record, including clock values and all seven chips', () => {
    const markup = renderToStaticMarkup(
      <ProductionRunForm
        catalogs={catalogs}
        mode="edit"
        record={editableRecord}
        locale="bg"
        t={TRANSLATIONS.bg}
        isSaving={false}
        error=""
        onSubmit={async () => undefined}
        onCancel={() => undefined}
      />
    );

    expect(markup).toContain('class="date-display-text">03.01.2027</span>');
    expect(markup).toContain('value="ORDER-21"');
    expect(markup).toContain('value="machine-1" selected=""');
    expect(markup).toContain('value="material-cardboard" selected=""');
    expect(markup).toContain('value="operator-sg" selected=""');
    expect(markup).toContain('value="2" selected=""');
    expect(markup).toContain('value="DIE-21"');
    expect(markup).toContain('value="complex" selected=""');
    expect(markup).toContain('value="1200"');
    expect(markup).toContain('value="01"');
    expect(markup).toContain('value="30"');
    expect(markup).toContain('value="00"');
    expect(markup).toContain('value="45"');
    expect(markup).toContain('value="4"');
    expect(markup).toContain('value="Review notes"');
    expect(markup).toContain(TRANSLATIONS.bg.historicalIndicatorUnknown);
    expect(markup.match(/class="entry-chip"/g) ?? []).toHaveLength(7);
    expect(markup).not.toContain(TRANSLATIONS.bg.manualRunTitle);
    expect(markup).toContain(TRANSLATIONS.bg.cancel);
    expect(markup).toContain(TRANSLATIONS.bg.saveChanges);
  });
  it('derives the run indicator from sheet count and setup-only state', () => {
    expect(deriveReportedRunCount(1200, false)).toBe(1);
    expect(deriveReportedRunCount(0, false)).toBe(0);
    expect(deriveReportedRunCount(null, false)).toBe(0);
    expect(deriveReportedRunCount(1200, true)).toBe(0);
  });

  it('uses required selects, defaults, optional operator entries, clock inputs, and a compact notes field', () => {
    const markup = renderToStaticMarkup(
      <ProductionRunForm
        catalogs={catalogs}
        locale="bg"
        t={TRANSLATIONS.bg}
        isSaving={false}
        message=""
        error=""
        onSubmit={async () => undefined}
      />
    );

    expect(markup).toContain(TRANSLATIONS.bg.manualRunTitle);
    expect(markup.indexOf(TRANSLATIONS.bg.manualRunDate)).toBeLessThan(
      markup.indexOf(TRANSLATIONS.bg.columns.orderNumber)
    );
    expect(markup.indexOf(TRANSLATIONS.bg.columns.orderNumber)).toBeLessThan(
      markup.indexOf(TRANSLATIONS.bg.manualRunOperator)
    );
    expect(markup.indexOf(TRANSLATIONS.bg.manualRunOperator)).toBeLessThan(
      markup.indexOf(TRANSLATIONS.bg.manualRunShift)
    );
    expect(markup.indexOf(TRANSLATIONS.bg.manualRunShift)).toBeLessThan(
      markup.indexOf(TRANSLATIONS.bg.planningMachine)
    );
    expect(markup.indexOf(TRANSLATIONS.bg.planningMachine)).toBeLessThan(
      markup.indexOf(TRANSLATIONS.bg.filterProcess)
    );
    expect(markup).toContain('value="machine-1" selected=""');
    expect(markup).toContain('value="operator-sg" selected=""');
    expect(markup).toContain('С.Г.');
    expect(markup).toContain('Г.И.');
    expect(markup).toContain('А.Б.');
    expect(markup).toContain('Стар оператор');
    const operatorLabelPosition = markup.indexOf(
      `<span class="filter-label">${TRANSLATIONS.bg.manualRunOperator}</span>`
    );
    const operatorSelectEnd = markup.indexOf('</select>', operatorLabelPosition);
    const operatorSelectMarkup = markup.slice(operatorLabelPosition, operatorSelectEnd);
    const operatorOptions = (operatorSelectMarkup.match(/<option\b[^>]*>.*?<\/option>/g) ?? [])
      .map((optionMarkup) => optionMarkup.replace(/^<option\b[^>]*>/, '').replace(/<\/option>$/, ''));
    expect(operatorOptions).toEqual([
      TRANSLATIONS.bg.manualRunNotSpecified,
      'С.Г.',
      'Г.И.',
      'А.Б.',
      'Стар оператор',
    ]);
    expect(markup).toContain(TRANSLATIONS.bg.manualRunSelect);
    expect(markup.indexOf('>Хартия</option>')).toBeLessThan(
      markup.indexOf('>Картон</option>')
    );
    expect(markup.indexOf('>Картон</option>')).toBeLessThan(
      markup.indexOf('>Мукава каширана</option>')
    );
    expect(markup).toContain(TRANSLATIONS.bg.dieNumberLabel);
    expect(markup).toContain(`placeholder="${TRANSLATIONS.bg.dieNumberPlaceholder}"`);
    expect(markup).toContain(TRANSLATIONS.bg.dieComplexityLabel);
    expect(markup).toContain(`value="standard" selected=""`);
    expect(markup).toContain(TRANSLATIONS.bg.dieComplexityLabels.standard);
    expect(markup).toContain(TRANSLATIONS.bg.dieComplexityLabels.complex);
    expect(markup).toContain(TRANSLATIONS.bg.manualRunNotSpecified);
    expect(markup).toContain(`aria-label="${TRANSLATIONS.bg.filterNewDie}"`);
    expect(markup).toContain(`aria-label="${TRANSLATIONS.bg.filterPertinax}"`);
    expect(markup).not.toContain('Тираж № се задава автоматично при запис.');
    expect(markup.match(/min="1" step="1"/g) ?? []).toHaveLength(2);
    expect(markup).toContain('aria-label="Тиражно време, Часове"');
    expect(markup).toContain('aria-label="Отчетно време, Минути"');
    expect(markup).toContain(`placeholder="${TRANSLATIONS.bg.manualRunNotesPlaceholder}"`);
    expect(markup).toContain(TRANSLATIONS.bg.entrySectionBasic);
    expect(markup).toContain(TRANSLATIONS.bg.entrySectionQuantities);
    expect(markup).toContain(TRANSLATIONS.bg.entrySectionTechnical);
    expect(markup).toContain('id="manual-run-date"');
    expect(markup).toMatch(/class="date-display-text">\d{2}\.\d{2}\.\d{4}<\/span>/);
    expect(markup).not.toContain('type="date"');
    expect(markup).toContain('Общо: — изд.');
    expect(markup).toContain('— л/ч');
    expect(markup.match(/class="entry-chip"/g) ?? []).toHaveLength(7);
    expect(markup).toContain('class="entry-chip-divider" aria-hidden="true"');
    for (const chipLabel of [
      TRANSLATIONS.bg.filterNewDie,
      TRANSLATIONS.bg.filterPertinax,
      TRANSLATIONS.bg.columns.laminate,
      TRANSLATIONS.bg.columns.waste,
      TRANSLATIONS.bg.columns.palletLoading,
      TRANSLATIONS.bg.columns.mySetup,
      TRANSLATIONS.bg.badgeSetupOnly,
    ]) {
      expect(markup).toContain(chipLabel);
    }
    expect(markup.indexOf(TRANSLATIONS.bg.columns.palletLoading)).toBeLessThan(
      markup.indexOf('class="entry-chip-divider"')
    );
    expect(markup.indexOf('class="entry-chip-divider"')).toBeLessThan(
      markup.indexOf(TRANSLATIONS.bg.columns.mySetup)
    );
    expect(markup).not.toContain(TRANSLATIONS.bg.columns.nRunCount);
    expect(markup).not.toContain('value="runNumber"');
  });

  it('accepts only positive whole-number quantities and blocks numeric syntax characters', () => {
    expect(parsePositiveIntegerInput('1')).toBe(1);
    expect(parsePositiveIntegerInput('1200')).toBe(1200);
    expect(parsePositiveIntegerInput('')).toBeNull();
    expect(parsePositiveIntegerInput('0')).toBeUndefined();
    expect(parsePositiveIntegerInput('-1')).toBeUndefined();
    expect(parsePositiveIntegerInput('1.5')).toBeUndefined();
    expect(normalizePositiveIntegerInput('-1')).toBeNull();
    expect(normalizePositiveIntegerInput('3')).toBe('3');
    for (const key of ['-', '+', '.', ',', 'e', 'E']) {
      expect(isBlockedPositiveIntegerKey(key)).toBe(true);
    }
    expect(isBlockedPositiveIntegerKey('3')).toBe(false);
  });

  it('calculates the live total and sheets-per-hour preview from the current values', () => {
    expect(calculateManualRunLivePreview('1200', '4', '02:00')).toEqual({
      totalItems: 4800,
      sheetsPerHour: 600,
    });
    expect(calculateManualRunLivePreview('1200', '', '02:00')).toEqual({
      totalItems: null,
      sheetsPerHour: 600,
    });
    expect(calculateManualRunLivePreview('1200', '4', '')).toEqual({
      totalItems: 4800,
      sheetsPerHour: null,
    });
  });

  it('localizes the live preview and date field in English', () => {
    const markup = renderToStaticMarkup(
      <ProductionRunForm
        catalogs={catalogs}
        locale="en"
        t={TRANSLATIONS.en}
        isSaving={false}
        message=""
        error=""
        onSubmit={async () => undefined}
      />
    );

    expect(markup).toContain('Date');
    expect(markup).toContain('Total: — pcs');
    expect(markup).toContain('— sheets/h');
    expect(markup).toMatch(/class="date-display-text">\d{2}\/\d{2}\/\d{4}<\/span>/);
  });

  it('renders create mode with records prop and includes duplicate confirmation labels in both locales', () => {
    const markup = renderToStaticMarkup(
      <ProductionRunForm
        catalogs={catalogs}
        records={[editableRecord]}
        locale="bg"
        t={TRANSLATIONS.bg}
        isSaving={false}
        message=""
        error=""
        onSubmit={async () => undefined}
      />
    );

    expect(markup).toContain(TRANSLATIONS.bg.manualRunTitle);
    expect(markup).not.toContain(TRANSLATIONS.bg.duplicateRunDialogTitle);
    expect(TRANSLATIONS.bg.duplicateRunDialogTitle).toBeTruthy();
    expect(TRANSLATIONS.bg.duplicateRunWarning).toBeTruthy();
    expect(TRANSLATIONS.bg.duplicateRunConfirm).toBeTruthy();
    expect(TRANSLATIONS.en.duplicateRunDialogTitle).toBeTruthy();
    expect(TRANSLATIONS.en.duplicateRunWarning).toBeTruthy();
    expect(TRANSLATIONS.en.duplicateRunConfirm).toBeTruthy();
  });
});
