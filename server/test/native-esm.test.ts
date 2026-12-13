import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const serverSourceRoot = resolve(projectRoot, 'server/src');
const frontendSourceRoot = resolve(projectRoot, 'src');

function getTypeScriptFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) return getTypeScriptFiles(path);
    return entry.isFile() && path.endsWith('.ts') ? [path] : [];
  });
}

describe('native Node ESM server loading', () => {
  it('keeps server source imports inside server/src', () => {
    const externalSourceImports = getTypeScriptFiles(serverSourceRoot).flatMap((filePath) => {
      const source = readFileSync(filePath, 'utf8');
      const imports = source.matchAll(/\b(?:from\s*|import\s*\()\s*(['"])([^'"]+)\1/g);
      return [...imports]
        .filter((match) => match[2]?.startsWith('.'))
        .filter((match) => {
          const targetPath = resolve(dirname(filePath), match[2]!);
          const targetFromFrontend = relative(frontendSourceRoot, targetPath);
          return targetFromFrontend === '' ||
            (!targetFromFrontend.startsWith(`..${sep}`) && targetFromFrontend !== '..');
        })
        .map((match) => `${relative(projectRoot, filePath)} -> ${match[2]}`);
    });

    expect(externalSourceImports).toEqual([]);
  });

  it('imports the server entry point under native Node ESM', () => {
    const result = spawnSync(
      process.execPath,
      ['--experimental-strip-types', '--input-type=module', '-e', "await import('./server/src/index.ts')"],
      { cwd: projectRoot, encoding: 'utf8', timeout: 10_000 }
    );

    expect(result.status, result.stderr || result.error?.message).toBe(0);
    expect(result.stderr).toBe('');
  });
});
