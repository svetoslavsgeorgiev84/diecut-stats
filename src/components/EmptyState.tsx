import type { TranslationDictionary } from '../i18n/translations';

interface EmptyStateProps {
  readonly t: TranslationDictionary;
}

export function EmptyState({ t }: EmptyStateProps) {
  return (
    <section className="empty-state-card">
      <div className="empty-state-icon" aria-hidden="true">
        <svg
          width="48"
          height="48"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="16" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
      </div>
      <h2 className="empty-state-title">{t.emptyStateTitle}</h2>
      <p className="empty-state-desc">{t.emptyStateDescription}</p>
      <ol className="empty-state-steps">
        <li>{t.emptyStateStep1}</li>
        <li>{t.emptyStateStep2}</li>
        <li>{t.emptyStateStep3}</li>
      </ol>
      <p className="empty-state-privacy">{t.emptyStatePrivacy}</p>
    </section>
  );
}
