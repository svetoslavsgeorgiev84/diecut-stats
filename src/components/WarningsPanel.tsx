import { useState } from 'react';
import type { Locale, ValidationWarning } from '../types/production';
import type { TranslationDictionary } from '../i18n/translations';
import { formatInteger } from '../i18n/formatters';

interface WarningsPanelProps {
  readonly warnings: readonly ValidationWarning[];
  readonly locale: Locale;
  readonly t: TranslationDictionary;
}

export function WarningsPanel({ warnings, locale, t }: WarningsPanelProps) {
  const [expanded, setExpanded] = useState<boolean>(true);

  if (warnings.length === 0) {
    return null;
  }

  return (
    <section className="warnings-card" role="region" aria-label={t.warningsTitle}>
      <div className="warnings-header">
        <div>
          <h2 className="warnings-title">
            {t.warningsTitle} ({formatInteger(warnings.length, locale)})
          </h2>
          <p className="warnings-subtitle">{t.warningsSubtitle}</p>
        </div>
        <button
          type="button"
          className="secondary-btn"
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? t.warningsToggleHide : t.warningsToggleShow}
        </button>
      </div>

      {expanded && (
        <ul className="warnings-list">
          {warnings.map((warning) => (
            <li key={warning.id} className="warning-item">
              <span className="warning-row-badge">
                {t.rowLabel} #{formatInteger(warning.rowNumber, locale)}
              </span>
              <span className="warning-col-name">{t.columns[warning.columnKey]}:</span>
              <span className="warning-reason">{t.warningReasons[warning.reasonCode]}</span>
              {warning.rawValue && (
                <code className="warning-raw-value">«{warning.rawValue}»</code>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
