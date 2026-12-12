import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import type { ApiCatalogs } from '../api/client';
import { ProductionRunForm } from './ProductionRunForm';

const catalogs: ApiCatalogs = {
  processes: [{ id: 'process-1', code: 'die_cutting', name: 'Щанцоване', measurementUnit: 'sheets' }],
  machines: [{ id: 'machine-1', processId: 'process-1', name: 'SH-1060SE', supportsPalletLoading: null, supportsWaste: null, sortOrder: 1 }],
  materials: [{ id: 'material-1', name: 'Картон' }],
  operators: [{ id: 'operator-1', code: 'OP-1', displayName: 'Оператор 1', defaultShift: null }],
};

describe('admin manual production form', () => {
  it('uses catalog selectors and offers unknown states for optional inputs', () => {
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
    expect(markup).toContain('SH-1060SE');
    expect(markup).toContain('Оператор 1');
    expect(markup).toContain(TRANSLATIONS.bg.manualRunUnknown);
    expect(markup).toContain(TRANSLATIONS.bg.manualRunNewDie);
    expect(markup).toContain(TRANSLATIONS.bg.manualRunPertinax);
  });
});
