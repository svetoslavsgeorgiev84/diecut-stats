import type { Pool } from 'pg';
import { getDatabasePool, withDatabaseRole } from '../db/withDatabaseRole.ts';
import type { CatalogsDto } from '../types/api.ts';

const MATERIAL_WEIGHT_ORDER = [
  'Хартия',
  'Картон',
  'Картон крафт',
  'Картон с тиксо',
  'Микровелпапе',
  'Микровелпапе каширано',
  'Микровелпапе 2х каширано',
  'Велпапе',
  'Велпапе каширано',
  'Велпапе 2х каширано',
  'Мукава',
  'Мукава каширана',
] as const;

function getMaterialRank(name: string): number {
  const normalizedName = name.toLocaleLowerCase('bg-BG');
  return MATERIAL_WEIGHT_ORDER.findIndex(
    (material) => material.toLocaleLowerCase('bg-BG') === normalizedName
  );
}

function sortCatalogMaterials<T extends { readonly name: string }>(materials: readonly T[]): T[] {
  return [...materials].sort((left, right) => {
    const leftRank = getMaterialRank(left.name);
    const rightRank = getMaterialRank(right.name);
    const leftIsKnown = leftRank >= 0;
    const rightIsKnown = rightRank >= 0;

    if (leftIsKnown && rightIsKnown) return leftRank - rightRank;
    if (leftIsKnown) return -1;
    if (rightIsKnown) return 1;
    return left.name.localeCompare(right.name, 'bg');
  });
}

type CatalogOperator = CatalogsDto['operators'][number];

function getOperatorOrder(operator: CatalogOperator): number {
  if (operator.code === 'С.Г.' || operator.displayName === 'С.Г.') return 0;
  if (operator.code === 'Г.И.' || operator.displayName === 'Г.И.') return 1;
  return 2;
}

function sortCatalogOperators<T extends CatalogOperator>(operators: readonly T[]): T[] {
  return [...operators].sort((left, right) => {
    const priorityDifference = getOperatorOrder(left) - getOperatorOrder(right);
    return priorityDifference || left.displayName.localeCompare(right.displayName, 'bg');
  });
}

export async function listCatalogs(role: 'guest' | 'admin', poolOverride?: Pool): Promise<CatalogsDto> {
  return withDatabaseRole(role, async (client) => {
    const processes = await client.query<CatalogsDto['processes'][number]>(
      'SELECT id::text, code, name, measurement_unit AS "measurementUnit" FROM public.processes ORDER BY name, id'
    );
    const machines = await client.query<CatalogsDto['machines'][number]>(
      `SELECT id::text, process_id::text AS "processId", name,
              supports_pallet_loading AS "supportsPalletLoading",
              supports_waste AS "supportsWaste", sort_order AS "sortOrder"
       FROM public.machines ORDER BY sort_order, name, id`
    );
    const materials = await client.query<CatalogsDto['materials'][number]>(
      'SELECT id::text, name FROM public.materials ORDER BY name, id'
    );
    const operators = await client.query<CatalogsDto['operators'][number]>(
      `SELECT id::text, code, display_name AS "displayName", default_shift AS "defaultShift"
       FROM public.operators WHERE is_active ORDER BY code, id`
    );
    return {
      processes: processes.rows,
      machines: machines.rows,
      materials: sortCatalogMaterials(materials.rows),
      operators: sortCatalogOperators(operators.rows),
    };
  }, poolOverride ?? getDatabasePool());
}
