import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RunSaveFeedback, RunSaveToast } from './RunSaveToast';

const headerRef = { current: null };
const onClose = () => undefined;

describe('production run save toast', () => {
  it('starts with an empty live region and no notification to close', () => {
    const markup = renderToStaticMarkup(
      <RunSaveFeedback locale="bg" headerRef={headerRef}>{() => null}</RunSaveFeedback>
    );

    expect(markup).toContain('role="status"></div>');
    expect(markup).not.toContain('run-save-toast');
  });

  it.each([
    ['bg', 1, 'Тиражът е записан успешно.', 'Затвори известието'],
    ['bg', 2, 'Успешно записани 2 тиража.', 'Затвори известието'],
    ['en', 1, 'Production run saved successfully.', 'Close notification'],
    ['en', 3, '3 production runs saved successfully.', 'Close notification'],
  ] as const)('renders the localized message and close button for %s / %i', (locale, count, text, closeLabel) => {
    const markup = renderToStaticMarkup(
      <RunSaveToast locale={locale} headerRef={headerRef} notice={{ id: 1, count, closing: false }} onClose={onClose} />
    );

    expect(markup).toContain(`role="status"><span>${text}</span></div>`);
    expect(markup).toContain(`aria-label="${closeLabel}">×</button>`);
    expect(markup).not.toContain('autofocus');
  });

  it('clears the announcement and disables the close button during the exit animation', () => {
    const markup = renderToStaticMarkup(
      <RunSaveToast locale="en" headerRef={headerRef} notice={{ id: 1, count: 1, closing: true }} onClose={onClose} />
    );

    expect(markup).toContain('role="status"></div>');
    expect(markup).toContain('data-closing="true" aria-hidden="true"');
    expect(markup).toContain('disabled="">×</button>');
  });
});
