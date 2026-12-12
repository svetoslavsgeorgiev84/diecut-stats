import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import { FileUploadBar } from './FileUploadBar';

describe('admin CSV import feedback', () => {
  it('shows the import reconciliation and warning count in Bulgarian', () => {
    const markup = renderToStaticMarkup(
      <FileUploadBar
        locale="bg"
        t={TRANSLATIONS.bg}
        isUploading={false}
        error=""
        onFileSelected={() => undefined}
        summary={{
          fileName: 'production.csv',
          sourceSha256: 'a'.repeat(64),
          parsedRows: 4,
          insertedRows: 3,
          skippedRows: 1,
          warningCount: 2,
          minDateIso: '2027-01-03',
          maxDateIso: '2027-01-04',
          totalSheets: 1200,
          totalProductionHours: 1.5,
          weightedSpeed: 800,
          duplicate: false,
          dryRun: false,
          warnings: [],
        }}
      />
    );

    expect(markup).toContain(TRANSLATIONS.bg.importSummaryTitle);
    expect(markup).toContain(TRANSLATIONS.bg.importWarningCount);
    expect(markup).toContain('production.csv');
  });
});
