import { template, type WorksheetImport } from '../../shared/worksheet';

export function sampleSheet(): WorksheetImport {
  return {
    code: template,
    sha256: 'ab'.repeat(32),
    date: '2026-12-16',
    operator: 'С.Г.',
    shift: '1',
    reviewed: true,
    acceptDuplicates: false,
    rows: [
      {
        line: 1,
        order: '007784',
        mount: '1',
        prefix: 'К',
        die: '02741',
        materialId: '59cb8fac-3062-405a-842b-16636fd2928c',
        sheets: '4000',
        items: '5',
        setupSheets: '150',
        setup: '00:30',
        run: '02:00',
        complexity: 'standard',
        newDie: true,
        pertinax: false,
        waste: false,
        laminate: true,
        pallet: false,
        setupOnly: false,
        mySetup: true,
        confidence: 0.968,
      },
    ],
  };
}
