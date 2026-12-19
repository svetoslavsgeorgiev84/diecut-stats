import type { Ref } from 'react';
import type { AppPage, Locale, UserRole } from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';

interface HeaderProps {
  readonly ref?: Ref<HTMLElement>;
  readonly locale: Locale;
  readonly activePage: AppPage;
  readonly onLocaleChange: (locale: Locale) => void;
  readonly t: TranslationDictionary;
  readonly role: UserRole | null;
  readonly onLogout: () => void;
}

export function Header({ ref, locale, activePage, onLocaleChange, t, role, onLogout }: HeaderProps) {
  return (
    <header ref={ref} className="app-header">
      <div className="app-header-inner">
        <div className="app-brand">
          <div className="app-logo" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 32 32" fill="none">
              <rect x="4" y="16" width="5" height="11" rx="1.5" fill="#60A5FA" />
              <rect x="13.5" y="10" width="5" height="17" rx="1.5" fill="#34D399" />
              <rect x="23" y="5" width="5" height="22" rx="1.5" fill="#FBBF24" />
            </svg>
          </div>
          <div>
            <div className="app-title-row">
              <h1 className="app-title">{t.appTitle}</h1>
            </div>
            <p className="app-subtitle">
              {activePage === 'planning'
                ? t.appSubtitlePlanning
                : activePage === 'data'
                  ? t.appSubtitleData
                  : activePage === 'entry'
                    ? t.appSubtitleEntry
                    : t.appSubtitle}
            </p>
          </div>
        </div>

        <nav className="app-nav" aria-label={t.mainNavigationLabel}>
          <a
            className={`app-nav-link ${activePage === 'analytics' ? 'active' : ''}`}
            href="#/analytics"
            aria-current={activePage === 'analytics' ? 'page' : undefined}
          >
            {t.analyticsTab}
          </a>
          <a
            className={`app-nav-link ${activePage === 'planning' ? 'active' : ''}`}
            href="#/planning"
            aria-current={activePage === 'planning' ? 'page' : undefined}
          >
            {t.planningTab}
          </a>
          {role !== null && (
            <a
              className={`app-nav-link ${activePage === 'data' ? 'active' : ''}`}
              href="#/data"
              aria-current={activePage === 'data' ? 'page' : undefined}
            >
              {t.navData}
            </a>
          )}
          {role === 'admin' && (
            <a
              className={`app-nav-link ${activePage === 'entry' ? 'active' : ''}`}
              href="#/entry"
              aria-current={activePage === 'entry' ? 'page' : undefined}
            >
              {t.navEntry}
            </a>
          )}
        </nav>

        <div className="header-actions">
          <div className="lang-switcher" role="group" aria-label="Language switcher">
            <button
              type="button"
              className={`lang-btn ${locale === 'bg' ? 'active' : ''}`}
              aria-label="Български"
              title="Български"
              aria-pressed={locale === 'bg'}
              onClick={() => onLocaleChange('bg')}
            >
              BG
            </button>
            <span className="lang-divider" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              className={`lang-btn ${locale === 'en' ? 'active' : ''}`}
              aria-label="English"
              title="English"
              aria-pressed={locale === 'en'}
              onClick={() => onLocaleChange('en')}
            >
              EN
            </button>
          </div>
          {role !== null && (
            <button type="button" className="secondary-btn app-logout" onClick={onLogout}>
              {t.logoutButton}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
