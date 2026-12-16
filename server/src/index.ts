import { importWorksheet } from './repositories/worksheet.ts';
import { Pool } from 'pg';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { loadProjectEnvFiles } from './config/loadEnv.ts';
import { listCatalogs } from './repositories/catalogs.ts';
import { createManualProductionRun, deleteProductionRun, listProductionRuns, updateProductionRun } from './repositories/productionRuns.ts';
import { createPostgresSessionRevocationStore } from './repositories/sessionRevocations.ts';
import { closeDatabasePool } from './db/withDatabaseRole.ts';
import { importProductionCsvText } from '../../scripts/import-production.ts';

loadProjectEnvFiles();

export async function startServer(): Promise<void> {
  const config = loadConfig();
  const pool = new Pool({ connectionString: config.databaseUrl });
  try {
    const versionResult = await pool.query<{ server_version: string }>('SHOW server_version');
    const version = versionResult.rows[0]?.server_version;
    if (!version || Number.parseInt(version.split('.')[0] ?? '', 10) !== 17) {
      throw new Error(`PostgreSQL 17 is required; connected server reports ${version ?? 'unknown'}.`);
    }

    await pool.end();
    const app = await buildApp({
      config,
      dependencies: {
        sessionRevocations: createPostgresSessionRevocationStore(),
        listProductionRuns,
        listCatalogs,
        importWorksheet,
        createProductionRun: createManualProductionRun,
        updateProductionRun,
        deleteProductionRun,
        importCsv: (fileName, csvText) => importProductionCsvText(fileName, csvText, { dryRun: false }),
      },
    });
    app.addHook('onClose', closeDatabasePool);
    await app.listen({ host: process.env.HOST ?? '0.0.0.0', port: Number(process.env.PORT ?? 3000) });
  } catch (error) {
    await pool.end().catch(() => undefined);
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'API startup failed.');
    process.exitCode = 1;
  });
}
