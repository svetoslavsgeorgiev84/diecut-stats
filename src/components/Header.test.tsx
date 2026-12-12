import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import { Header } from './Header';

function renderHeader(role: 'guest' | 'admin') {
  return renderToStaticMarkup(
    <Header
      locale="bg"
      activePage="data"
      onLocaleChange={() => undefined}
      t={TRANSLATIONS.bg}
      role={role}
      onLogout={() => undefined}
    />
  );
}

describe('navigation access', () => {
  it('shows the data tab to guests', () => {
    const markup = renderHeader('guest');

    expect(markup).toContain('href="#/data"');
    expect(markup).toContain(TRANSLATIONS.bg.navData);
    expect(markup).toContain('aria-current="page"');
  });

  it('shows the data tab to admins', () => {
    expect(renderHeader('admin')).toContain('href="#/data"');
  });
});
