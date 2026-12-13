import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TRANSLATIONS } from '../i18n/translations';
import { PlanningPage } from './PlanningPage';

function renderPlanning(role: 'guest' | 'admin', materials: readonly string[] = ['Картон']) {
  vi.stubGlobal('window', { localStorage: { getItem: () => null } });
  return renderToStaticMarkup(
    <PlanningPage
      records={[]}
      availableMachines={['SH-1060SE']}
      availableMaterials={materials}
      role={role}
      locale="bg"
      t={TRANSLATIONS.bg}
    />
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('v1.6 planning UI access and labels', () => {
  it('keeps reference production runs admin-only', () => {
    const referenceHeading = TRANSLATIONS.bg.planningReferenceRuns;

    expect(renderPlanning('guest')).not.toContain(referenceHeading);
    expect(renderPlanning('admin')).toContain(referenceHeading);
  });

  it('explains why a cylinder-only die counts as new on SH-1060SE', () => {
    const note = 'Щанца, карана досега само на цилиндър-щанца, но не и на плоска щанца (SH-1060SE), се въвежда като „Нова щанца“.'.trimEnd();
    expect(renderPlanning('guest')).toContain(note);
  });

  it('uses the pertinax input and keeps indicator references inside the admin table', () => {
    const guestMarkup = renderPlanning('guest');
    const adminMarkup = renderPlanning('admin');

    expect(guestMarkup).toContain(TRANSLATIONS.bg.planningPertinax);
    expect(guestMarkup).not.toContain('planning-references-card');
    expect(adminMarkup).toContain('planning-references-card');
    expect(adminMarkup).toContain(TRANSLATIONS.bg.columns.isNewDie);
    expect(adminMarkup).toContain(TRANSLATIONS.bg.columns.hasPertinax);
  });

  it('orders material options from light to heavy and puts additional materials last', () => {
    const markup = renderPlanning('guest', [
      'Мукава каширана',
      'Велпапе',
      'Картон крафт',
      'Хартия',
      'Картон',
    ]);

    expect(markup.indexOf('>Хартия</option>')).toBeLessThan(markup.indexOf('>Картон</option>'));
    expect(markup.indexOf('>Картон</option>')).toBeLessThan(
      markup.indexOf('>Картон крафт</option>')
    );
    expect(markup.indexOf('>Картон крафт</option>')).toBeLessThan(
      markup.indexOf('>Мукава каширана</option>')
    );
    expect(markup.indexOf('>Мукава каширана</option>')).toBeLessThan(
      markup.indexOf('>Велпапе</option>')
    );
  });
});
