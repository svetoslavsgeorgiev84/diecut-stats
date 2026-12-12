import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../');

/** Load local defaults without replacing values supplied by the process environment. */
export function loadProjectEnvFiles(): void {
  if (typeof process.loadEnvFile !== 'function') {
    return;
  }

  for (const name of ['.env.test', '.env']) {
    const path = resolve(projectRoot, name);
    if (existsSync(path)) {
      process.loadEnvFile(path);
    }
  }
}
