import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('migration CLI', () => {
  it('reaches the missing-DATABASE_URL validation without crashing in the TypeScript loader', () => {
    const env = { ...process.env };
    // An explicitly empty process value wins over .env.test and .env defaults.
    env.DATABASE_URL = '';

    const command = process.platform === 'win32' ? 'cmd.exe' : 'npm';
    const args = process.platform === 'win32'
      ? ['/d', '/s', '/c', 'npm run db:migrate']
      : ['run', 'db:migrate'];
    const result = spawnSync(command, args, {
      cwd: process.cwd(),
      env,
      encoding: 'utf8',
      timeout: 30000,
      windowsHide: true,
    });
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;

    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(output).toContain('DATABASE_URL is required.');
    expect(output).not.toContain('uv_os_get_passwd');
  });
});
