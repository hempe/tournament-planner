import { TestBed } from '@angular/core/testing';
import { ApiClient } from '../../core/api/api-client';
import { amigosFlavor, provideTestFlavor, setTestFlavor } from '../../core/flavor/testing';
import { I18n } from '../../core/i18n/i18n';
import { ClubNewsBanner, NEWS_SEEN_KEY } from './club-news-banner';

const NEWS = { title: 'COPA 2026 / WEIHNACHTSFEIER', url: 'https://www.golfelfaro.es/de/maspalomas/copa-2026' };

describe('ClubNewsBanner', () => {
  let api: { get: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    localStorage.removeItem(NEWS_SEEN_KEY);
    api = { get: vi.fn().mockResolvedValue({ latest: NEWS }) };
    TestBed.configureTestingModule({ providers: [provideTestFlavor(), { provide: ApiClient, useValue: api }] });
    TestBed.inject(I18n).use('de', { calendar: { club_news: 'Neu beim Club', club_news_dismiss: 'Nicht mehr anzeigen' } });
  });

  afterEach(() => {
    setTestFlavor(null);
    localStorage.removeItem(NEWS_SEEN_KEY);
    vi.unstubAllGlobals();
  });

  async function render() {
    const fixture = TestBed.createComponent(ClubNewsBanner);
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows the newest post; a tap opens it in a new tab and hides it from then on', async () => {
    const { fixture, el } = await render();

    expect(api.get).toHaveBeenCalledWith('/club-news', expect.anything());
    expect(el.textContent).toContain('Neu beim Club');
    const link = el.querySelector<HTMLAnchorElement>('[data-club-news-link]')!;
    expect(link.getAttribute('href')).toBe(NEWS.url);
    expect(link.getAttribute('target')).toBe('_blank');
    link.addEventListener('click', (e) => e.preventDefault());
    link.click();
    fixture.detectChanges();

    expect(localStorage.getItem(NEWS_SEEN_KEY)).toBe(NEWS.url);
    expect(el.querySelector('[data-club-news]')).toBeNull();
  });

  it('a post already opened stays hidden; a newer one shows again', async () => {
    localStorage.setItem(NEWS_SEEN_KEY, NEWS.url);
    expect((await render()).el.querySelector('[data-club-news]')).toBeNull();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideTestFlavor(), { provide: ApiClient, useValue: api }] });
    api.get.mockResolvedValue({ latest: { title: 'NEU', url: 'https://www.golfelfaro.es/de/maspalomas/neu' } });
    expect((await render()).el.querySelector('[data-club-news-title]')?.textContent).toBe('NEU');
  });

  it('"×" hides it too', async () => {
    const { fixture, el } = await render();

    el.querySelector<HTMLButtonElement>('[data-club-news-dismiss]')!.click();
    fixture.detectChanges();

    expect(el.querySelector('[data-club-news]')).toBeNull();
    expect(localStorage.getItem(NEWS_SEEN_KEY)).toBe(NEWS.url);
  });

  it('installed app on Android: opens in the real browser', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(display-mode: standalone)' }));
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Android 14; Mobile) Firefox/133.0', maxTouchPoints: 5 });
    const { el } = await render();

    expect(el.querySelector('[data-club-news-link]')?.getAttribute('href')).toMatch(/^intent:\/\/www\.golfelfaro\.es\//);
  });

  it('nothing when the club site gave nothing, on errors, or without a news page (Amigos)', async () => {
    api.get.mockResolvedValue({ latest: null });
    expect((await render()).el.querySelector('[data-club-news]')).toBeNull();

    api.get.mockRejectedValue(new Error('offline'));
    expect((await render()).el.querySelector('[data-club-news]')).toBeNull();

    api.get.mockClear();
    setTestFlavor(amigosFlavor);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideTestFlavor(), { provide: ApiClient, useValue: api }] });
    expect((await render()).el.querySelector('[data-club-news]')).toBeNull();
    expect(api.get).not.toHaveBeenCalled();
  });
});
