import type { Locale } from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';

interface HeaderProps {
  readonly locale: Locale;
  readonly onLocaleChange: (locale: Locale) => void;
  readonly t: TranslationDictionary;
}

export function Header({ locale, onLocaleChange, t }: HeaderProps) {
  return (
    <header className="app-header">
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
              <span className="local-badge">{t.localBadge}</span>
            </div>
            <p className="app-subtitle">{t.appSubtitle}</p>
          </div>
        </div>

        <div className="lang-switcher" role="group" aria-label="Language switcher">
          <button
            type="button"
            className={`lang-btn ${locale === 'bg' ? 'active' : ''}`}
            aria-pressed={locale === 'bg'}
            onClick={() => onLocaleChange('bg')}
          >
            Български
          </button>
          <span className="lang-divider" aria-hidden="true">
            |
          </span>
          <button
            type="button"
            className={`lang-btn ${locale === 'en' ? 'active' : ''}`}
            aria-pressed={locale === 'en'}
            onClick={() => onLocaleChange('en')}
          >
            English
          </button>
        </div>
      </div>
    </header>
  );
}
