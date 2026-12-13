import type { Pool } from 'pg';
import { getDatabasePool, withDatabaseRole } from '../db/withDatabaseRole.ts';
import type { CatalogsDto } from '../types/api.ts';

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
      materials: materials.rows,
      operators: operators.rows,
    };
  }, poolOverride ?? getDatabasePool());
}
