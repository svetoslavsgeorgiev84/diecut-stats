import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import type { ApiCatalogs } from '../api/client';
import { deriveReportedRunCount, ProductionRunForm } from './ProductionRunForm';

const catalogs: ApiCatalogs = {
  processes: [{ id: 'process-1', code: 'die_cutting', name: 'Щанцоване', measurementUnit: 'sheets' }],
  machines: [{ id: 'machine-1', processId: 'process-1', name: 'SH-1060SE', supportsPalletLoading: null, supportsWaste: null, sortOrder: 1 }],
  materials: [{ id: 'material-1', name: 'Картон' }],
  operators: [
    { id: 'operator-sg', code: 'С.Г.', displayName: 'С.Г.', defaultShift: null },
    { id: 'operator-gi', code: 'Г.И.', displayName: 'Г.И.', defaultShift: null },
    { id: 'operator-old', code: 'OP-1', displayName: 'Стар оператор', defaultShift: null },
  ],
};

describe('admin manual production form', () => {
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
        t={TRANSLATIONS.bg}
        isSaving={false}
        message=""
        error=""
        onSubmit={async () => undefined}
      />
    );

    expect(markup).toContain(TRANSLATIONS.bg.manualRunTitle);
    expect(markup).toContain('value="machine-1" selected=""');
    expect(markup).toContain('value="operator-sg" selected=""');
    expect(markup).toContain('С.Г.');
    expect(markup).toContain('Г.И.');
    expect(markup).not.toContain('Стар оператор');
    expect(markup).toContain(TRANSLATIONS.bg.manualRunSelect);
    expect(markup).toContain(TRANSLATIONS.bg.dieNumberLabel);
    expect(markup).toContain(`placeholder="${TRANSLATIONS.bg.dieNumberPlaceholder}"`);
    expect(markup).toContain(TRANSLATIONS.bg.dieComplexityLabel);
    expect(markup).toContain(`value="standard" selected=""`);
    expect(markup).toContain(TRANSLATIONS.bg.dieComplexityLabels.standard);
    expect(markup).toContain(TRANSLATIONS.bg.dieComplexityLabels.complex);
    expect(markup).toContain(TRANSLATIONS.bg.manualRunNotSpecified);
    expect(markup).toContain(TRANSLATIONS.bg.manualRunRunNumberAutomatic);
    expect(markup).toContain('aria-label="Тиражно време, Часове"');
    expect(markup).toContain('aria-label="Отчетно време, Минути"');
    expect(markup).toContain(`placeholder="${TRANSLATIONS.bg.manualRunNotesPlaceholder}"`);
    expect(markup).not.toContain(TRANSLATIONS.bg.columns.nRunCount);
    expect(markup).not.toContain('value="runNumber"');
  });
});
