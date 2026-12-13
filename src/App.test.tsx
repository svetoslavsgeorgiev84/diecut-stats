import { describe, expect, it } from 'vitest';
import { resolvePageFromHash } from './App';

describe('page hash routing', () => {
  it('keeps a direct data hash on the data page', () => {
    expect(resolvePageFromHash('#/data')).toEqual({ page: 'data', needsRedirect: false });
  });

  it('allows admins into entry and redirects guests away from it', () => {
    expect(resolvePageFromHash('#/entry', 'admin')).toEqual({ page: 'entry', needsRedirect: false });
    expect(resolvePageFromHash('#/entry', 'guest')).toEqual({ page: 'analytics', needsRedirect: true });
  });

  it('redirects an unknown hash to analytics', () => {
    expect(resolvePageFromHash('#/missing')).toEqual({ page: 'analytics', needsRedirect: true });
  });
});
