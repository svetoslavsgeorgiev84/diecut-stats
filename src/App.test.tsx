import { describe, expect, it } from 'vitest';
import { resolvePageFromHash } from './App';

describe('page hash routing', () => {
  it('keeps a direct data hash on the data page', () => {
    expect(resolvePageFromHash('#/data')).toEqual({ page: 'data', needsRedirect: false });
  });

  it('redirects an unknown hash to analytics', () => {
    expect(resolvePageFromHash('#/missing')).toEqual({ page: 'analytics', needsRedirect: true });
  });
});
