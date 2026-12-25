import { TestBed } from '@angular/core/testing';
import { ApiClient, ApiError } from '../../core/api/api-client';
import { amigosFlavor, provideTestFlavor, setTestFlavor } from '../../core/flavor/testing';
import { I18n } from '../../core/i18n/i18n';
import { ResultsNotice } from './results-notice';

const CALENDAR = 'https://www.golfelfaro.es/de/maspalomas/turnierkalender';

describe('ResultsNotice', () => {
  let api: { get: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    api = { get: vi.fn().mockResolvedValue({ startlist: false, results: false }) };
    TestBed.configureTestingModule({ providers: [provideTestFlavor(), { provide: ApiClient, useValue: api }] });
    TestBed.inject(I18n).use('de', {
      events: {
        played: 'Das Turnier hat stattgefunden.', played_today: 'Das Turnier findet heute statt.',
        results_hint: 'Resultate im Turnierkalender.', startlist_hint: 'Die Startliste erscheint im Turnierkalender.',
        startlist_ready: 'Die Startliste ist veröffentlicht.', results_link: 'Zum Turnierkalender',
        club_startlist: 'Startliste', club_results: 'Resultate',
      },
    });
  });

  afterEach(() => {
    setTestFlavor(null);
    vi.unstubAllGlobals();
  });

  async function render(mode: 'played' | 'startlist' | 'open', files?: { startlist: boolean; results: boolean } | Error) {
    if (files instanceof Error) {
      api.get.mockRejectedValue(files);
    } else if (files) {
      api.get.mockResolvedValue(files);
    }
    const fixture = TestBed.createComponent(ResultsNotice);
    fixture.componentRef.setInput('eventId', 42);
    fixture.componentRef.setInput('mode', mode);
    await fixture.whenStable();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    return {
      el,
      buttons: () => [...el.querySelectorAll<HTMLAnchorElement>('[data-club-file]')],
      calendar: () => el.querySelector<HTMLAnchorElement>('[data-club-calendar]'),
    };
  }

  it('played, the club has both PDFs: "Startliste" and "Resultate" through our API (inline), no calendar link', async () => {
    const { el, buttons, calendar } = await render('played', { startlist: true, results: true });

    expect(api.get).toHaveBeenCalledWith('/events/42/club-files', expect.anything());
    expect(buttons().map((a) => [a.textContent?.trim(), a.getAttribute('href'), a.getAttribute('target')])).toEqual([
      ['Startliste', '/api/events/42/club-files/startlist', '_blank'],
      ['Resultate', '/api/events/42/club-files/results', '_blank'],
    ]);
    expect(calendar()).toBeNull();
    expect(el.textContent).toContain('hat stattgefunden');
    expect(el.textContent).not.toContain('im Turnierkalender');
  });

  it('still ahead: only the start list, even if results were there; "veröffentlicht"', async () => {
    const { el, buttons } = await render('startlist', { startlist: true, results: true });

    expect(buttons().map((a) => a.getAttribute('data-club-file'))).toEqual(['startlist']);
    expect(el.textContent).toContain('Die Startliste ist veröffentlicht.');
  });

  it('still open, the club already has the start list (usually days before): shown with its button', async () => {
    const { el, buttons, calendar } = await render('open', { startlist: true, results: false });

    expect(el.querySelector('[data-results]')?.getAttribute('data-mode')).toBe('open');
    expect(el.textContent).toContain('Die Startliste ist veröffentlicht.');
    expect(buttons().map((a) => a.getAttribute('data-club-file'))).toEqual(['startlist']);
    expect(calendar()).toBeNull();
  });

  it('still open and no start list yet: nothing at all (no hint, no calendar link)', async () => {
    const { el } = await render('open');

    expect(api.get).toHaveBeenCalledWith('/events/42/club-files', expect.anything());
    expect(el.querySelector('[data-results]')).toBeNull();
  });

  it('nothing published yet: the hint and the club calendar in a new tab (normal browser)', async () => {
    const { el, buttons, calendar } = await render('startlist');

    expect(buttons()).toEqual([]);
    expect(el.textContent).toContain('Die Startliste erscheint im Turnierkalender.');
    expect(calendar()!.getAttribute('href')).toBe(CALENDAR);
    expect(calendar()!.getAttribute('target')).toBe('_blank');
  });

  it('API failure counts as "nothing published": the calendar link, no error', async () => {
    const { el, calendar } = await render('played', new ApiError(500, 'errors.general'));

    expect(calendar()).not.toBeNull();
    expect(el.textContent).toContain('Resultate im Turnierkalender.');
  });

  it('installed app on Android: the calendar link goes to the real browser (intent link, no target)', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(display-mode: standalone)' }));
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Firefox/133.0', maxTouchPoints: 5 });
    const { calendar } = await render('played');

    expect(calendar()!.getAttribute('href')).toMatch(/^intent:\/\/www\.golfelfaro\.es\/de\/maspalomas\/turnierkalender#Intent;scheme=https;/);
    expect(calendar()!.hasAttribute('target')).toBe(false);
  });

  it('flavour without a club calendar (Amigos): nothing, and no request', async () => {
    setTestFlavor(amigosFlavor);
    const { el } = await render('played');

    expect(el.querySelector('[data-results]')).toBeNull();
    expect(api.get).not.toHaveBeenCalled();
  });
});
