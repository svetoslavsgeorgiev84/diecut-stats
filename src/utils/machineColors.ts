import type { NormalizedProductionRecord } from '../types/production';

export interface MachineColorEntry {
  readonly chartColor: string;
  readonly chartBorderColor: string;
  readonly rowBackgroundColor: string;
  readonly rowHoverBackgroundColor: string;
}

export const MACHINE_PALETTE: readonly MachineColorEntry[] = [
  {
    chartColor: '#1D4ED8',
    chartBorderColor: '#1E40AF',
    rowBackgroundColor: 'rgba(29, 78, 216, 0.08)',
    rowHoverBackgroundColor: 'rgba(29, 78, 216, 0.15)',
  },
  {
    chartColor: '#0D9488',
    chartBorderColor: '#0F766E',
    rowBackgroundColor: 'rgba(13, 148, 136, 0.08)',
    rowHoverBackgroundColor: 'rgba(13, 148, 136, 0.15)',
  },
  {
    chartColor: '#D97706',
    chartBorderColor: '#B45309',
    rowBackgroundColor: 'rgba(217, 119, 6, 0.08)',
    rowHoverBackgroundColor: 'rgba(217, 119, 6, 0.15)',
  },
  {
    chartColor: '#7C3AED',
    chartBorderColor: '#6D28D9',
    rowBackgroundColor: 'rgba(124, 58, 237, 0.08)',
    rowHoverBackgroundColor: 'rgba(124, 58, 237, 0.15)',
  },
  {
    chartColor: '#DC2626',
    chartBorderColor: '#B91C1C',
    rowBackgroundColor: 'rgba(220, 38, 38, 0.08)',
    rowHoverBackgroundColor: 'rgba(220, 38, 38, 0.15)',
  },
  {
    chartColor: '#059669',
    chartBorderColor: '#047857',
    rowBackgroundColor: 'rgba(5, 150, 105, 0.08)',
    rowHoverBackgroundColor: 'rgba(5, 150, 105, 0.15)',
  },
];

interface MachineTotals {
  reportedRuns: number;
  sheets: number;
  firstRecordIndex: number;
}

export function buildMachineColorMap(
  records: readonly NormalizedProductionRecord[]
): Map<string, MachineColorEntry> {
  const totalsByMachine = new Map<string, MachineTotals>();

  records.forEach((record, index) => {
    const machine = record.machine?.trim();
    if (!machine) {
      return;
    }

    let totals = totalsByMachine.get(machine);
    if (!totals) {
      totals = { reportedRuns: 0, sheets: 0, firstRecordIndex: index };
      totalsByMachine.set(machine, totals);
    }

    if (record.nRunValue !== null) {
      totals.reportedRuns += record.nRunValue;
    }
    if (!record.isSetupOnly && record.sheets !== null) {
      totals.sheets += record.sheets;
    }
  });

  const sortedMachines = Array.from(totalsByMachine.entries()).sort(
    ([, a], [, b]) =>
      b.reportedRuns - a.reportedRuns ||
      b.sheets - a.sheets ||
      a.firstRecordIndex - b.firstRecordIndex
  );

  const colorMap = new Map<string, MachineColorEntry>();
  sortedMachines.forEach(([machine], index) => {
    const color = MACHINE_PALETTE[index % MACHINE_PALETTE.length];
    if (color) {
      colorMap.set(machine, color);
    }
  });

  return colorMap;
}
