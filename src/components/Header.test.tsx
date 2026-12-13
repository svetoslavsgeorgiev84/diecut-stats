import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import { Header } from './Header';

function renderHeader(role: 'guest' | 'admin', activePage: 'data' | 'entry' = 'data') {
  return renderToStaticMarkup(
    <Header
      locale="bg"
      activePage={activePage}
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

  it('shows entry only to admins', () => {
    const guestMarkup = renderHeader('guest', 'entry');
    const adminMarkup = renderHeader('admin', 'entry');

    expect(guestMarkup).not.toContain('href="#/entry"');
    expect(adminMarkup).toContain('href="#/entry"');
    expect(adminMarkup).toContain(TRANSLATIONS.bg.navEntry);
    expect(adminMarkup).toContain(TRANSLATIONS.bg.appSubtitleEntry);
  });
});
