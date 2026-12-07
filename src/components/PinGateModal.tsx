import { useState } from 'react';
import type { FormEvent } from 'react';
import type { AuthSession, Locale } from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';
import { verifyPin } from '../utils/cryptoArchive';

interface PinGateModalProps {
  readonly locale: Locale;
  readonly onLocaleChange: (locale: Locale) => void;
  readonly t: TranslationDictionary;
  readonly onUnlocked: (session: AuthSession) => void;
}

export function PinGateModal({
  locale,
  onLocaleChange,
  t,
  onUnlocked,
}: PinGateModalProps) {
  const [pinValue, setPinValue] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isChecking, setIsChecking] = useState<boolean>(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isChecking) {
      return;
    }

    setIsChecking(true);
    setErrorMessage('');

    try {
      const session = await verifyPin(pinValue);
      if (!session) {
        setErrorMessage(t.pinErrorInvalid);
        setIsChecking(false);
        return;
      }
      onUnlocked(session);
    } catch {
      setErrorMessage(t.pinErrorInvalid);
      setIsChecking(false);
    }
  };

  return (
    <div
      className="pin-gate-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-gate-title"
    >
      <div className="pin-gate-dialog">
        <div className="pin-gate-top">
          <div className="pin-gate-icon" aria-hidden="true">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>

          <div className="pin-gate-lang" role="group" aria-label="Language switcher">
            <button
              type="button"
              className={`pin-lang-btn ${locale === 'bg' ? 'active' : ''}`}
              onClick={() => onLocaleChange('bg')}
            >
              BG
            </button>
            <button
              type="button"
              className={`pin-lang-btn ${locale === 'en' ? 'active' : ''}`}
              onClick={() => onLocaleChange('en')}
            >
              EN
            </button>
          </div>
        </div>

        <h2 id="pin-gate-title" className="pin-gate-title">
          {t.pinDialogTitle}
        </h2>
        <p className="pin-gate-subtitle">{t.pinDialogSubtitle}</p>

        <form className="pin-gate-form" onSubmit={handleSubmit}>
          <label className="pin-gate-label">
            <span>{t.pinInputLabel}</span>
            <input
              type="password"
              className="filter-input pin-gate-input"
              placeholder={t.pinInputPlaceholder}
              value={pinValue}
              onChange={(e) => {
                setPinValue(e.target.value);
                if (errorMessage) {
                  setErrorMessage('');
                }
              }}
              autoFocus
              autoComplete="current-password"
              disabled={isChecking}
            />
          </label>

          {errorMessage && (
            <p className="pin-gate-error" role="alert">
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            className="primary-btn pin-gate-submit"
            disabled={isChecking || pinValue.trim().length === 0}
          >
            {isChecking ? t.pinCheckingButton : t.pinSubmitButton}
          </button>
        </form>
      </div>
    </div>
  );
}