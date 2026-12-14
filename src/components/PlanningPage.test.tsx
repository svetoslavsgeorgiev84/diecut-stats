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
      'Велпапе 2х каширано',
      'Микровелпапе 2х каширано',
      'Картон крафт',
      'Друг материал',
      'Велпапе',
      'Мукава',
      'Микровелпапе каширано',
      'Картон с тиксо',
      'Хартия',
      'Картон',
      'Велпапе каширано',
      'Микровелпапе',
    ]);

    const optionPosition = (material: string) => {
      const position = markup.indexOf(`>${material}</option>`);
      expect(position).toBeGreaterThanOrEqual(0);
      return position;
    };

    expect(optionPosition('Хартия')).toBeLessThan(optionPosition('Картон'));
    expect(optionPosition('Картон')).toBeLessThan(optionPosition('Картон крафт'));
    expect(optionPosition('Картон крафт')).toBeLessThan(optionPosition('Картон с тиксо'));
    expect(optionPosition('Картон с тиксо')).toBeLessThan(optionPosition('Микровелпапе'));
    expect(optionPosition('Микровелпапе')).toBeLessThan(
      optionPosition('Микровелпапе каширано')
    );
    expect(optionPosition('Микровелпапе каширано')).toBeLessThan(
      optionPosition('Микровелпапе 2х каширано')
    );
    expect(optionPosition('Микровелпапе 2х каширано')).toBeLessThan(
      optionPosition('Велпапе')
    );
    expect(optionPosition('Велпапе')).toBeLessThan(optionPosition('Велпапе каширано'));
    expect(optionPosition('Велпапе каширано')).toBeLessThan(
      optionPosition('Велпапе 2х каширано')
    );
    expect(optionPosition('Велпапе 2х каширано')).toBeLessThan(optionPosition('Мукава'));
    expect(optionPosition('Мукава')).toBeLessThan(optionPosition('Мукава каширана'));
    expect(optionPosition('Мукава каширана')).toBeLessThan(optionPosition('Друг материал'));
  });
});
