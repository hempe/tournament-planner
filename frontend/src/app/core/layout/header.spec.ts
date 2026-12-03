import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { UserDto } from '../api/generated';
import { SessionStore } from '../auth/session.store';
import { Notify } from '../feedback/notify';
import { I18n } from '../i18n/i18n';
import { BackTarget } from './back-target';
import { HeaderBand } from './header-band';
import { BAND_CREST, BAND_MIN_HEIGHT } from '../../shared/ui/band';
import { Header } from './header';

describe('Header', () => {
  const user = signal<UserDto | null>(null);
  const session = {
    user,
    loggedIn: computed(() => user() !== null),
    isAdmin: computed(() => user()?.isAdmin === true),
    logout: vi.fn().mockResolvedValue(undefined),
  };

  beforeEach(() => {
    user.set(null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        { provide: SessionStore, useValue: session },
        { provide: Notify, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    TestBed.inject(I18n).use('de', {
      app: { name: 'GOLF EL FARO', club_name_line1: 'CLUB DEPORTIVO DE GOLF', club_name_line2: 'EL FARO DE MASPALOMAS' },
      nav: { home: 'Startseite', events: 'Anlässe', users: 'Benutzer', logout: 'Logout', back: 'Zurück', greeting: 'Hallo :name' },
      auth: { login: 'Mitglieder Anmeldung', logout_success: 'Erfolgreich ausgeloggt' },
    });
  });

  it('shows the club logo (linking to the club website) and the two-line club name', async () => {
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    const logo = el.querySelector('img:not([aria-hidden])');
    expect(logo?.getAttribute('src')).toBe('/favicon.svg');
    expect(logo?.closest('a')?.getAttribute('href')).toBe('https://www.golfelfaro.es');
    // external: never navigates the app away (new tab, or the phone's browser layer in the installed app)
    expect(logo?.closest('a')?.getAttribute('target')).toBe('_blank');
    expect(logo?.closest('a')?.getAttribute('rel')).toBe('noopener');
    const name = el.querySelector('[data-testid="site-name"]');
    expect(name?.textContent).toContain('CLUB DEPORTIVO DE GOLF');
    expect(name?.textContent).toContain('EL FARO DE MASPALOMAS');
    expect(name?.querySelector('br')).not.toBeNull();
    expect(name?.getAttribute('href')).toBe('/');
  });

  it('shows only the login link when logged out', async () => {
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Mitglieder Anmeldung');
    expect(text).not.toContain('Logout');
    // Large, solid button for older members (not a small text link)
    const login = fixture.nativeElement.querySelector('a[data-login]') as HTMLAnchorElement;
    expect(login.getAttribute('href')).toBe('/login');
    expect(login.className).toContain('font-semibold');
    expect(login.className).toContain('bg-primary-foreground');
    expect(login.closest('div')?.className).toContain('text-lg');
    expect(text).not.toContain('Anlässe');
  });

  it('shows name and logout for members; events and users only for admins', async () => {
    user.set({ id: 1, username: 'jane', firstName: 'Jane', lastName: 'Doe', displayName: 'Jane Doe', isAdmin: false });
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Jane Doe');
    expect(text).toContain('Logout');
    expect(text).not.toContain('Startseite');
    expect(text).not.toContain('Anlässe');
    expect(text).not.toContain('Benutzer');

    user.set({ ...user()!, isAdmin: true });
    await fixture.whenStable();
    const tabs = Array.from(fixture.nativeElement.querySelectorAll('nav a:not([hidden])') as NodeListOf<HTMLAnchorElement>).map((a) => [
      a.textContent?.trim(),
      a.getAttribute('href'),
    ]);
    expect(tabs).toEqual([
      ['Startseite', '/'],
      ['Anlässe', '/events'],
      ['Benutzer', '/users'],
    ]);
  });

  it('logs out via the session store', async () => {
    user.set({ id: 1, username: 'jane', firstName: null, lastName: null, displayName: 'jane', isAdmin: false });
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();

    const logout = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((b) => b.textContent?.trim() === 'Logout')!;
    logout.click();
    await fixture.whenStable();

    expect(session.logout).toHaveBeenCalled();
  });

  it('top bar: "‹ Zurück" with the back target of the page; the name in the bar is desktop only, the start page says who is logged in', async () => {
    user.set({ id: 1, username: 'jane', firstName: 'Jane', lastName: 'Doe', displayName: 'Jane Doe', isAdmin: false });
    const back = TestBed.inject(BackTarget);
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    // start page: no back link; name in the bar on desktop only (long names didn't fit on phones), on phones
    // "Hallo <first name>" in the start band, in white on the green band
    expect(el.querySelector('[data-top-back]')).toBeNull();
    expect(el.querySelector('[data-user-name]')?.classList.contains('max-sm:hidden')).toBe(true);
    const signedIn = el.querySelector('[data-greeting]')!;
    expect(signedIn.textContent?.trim()).toBe('Hallo Jane');
    // a user icon in the place of the "‹", so greeting and "Zurück" start at the same x
    expect(signedIn.querySelector('ng-icon')?.getAttribute('name')).toBe('lucideCircleUserRound');
    // phones only, in the green bar in the place of "‹ Zurück"
    expect(signedIn.closest('[data-top-left]')?.classList.contains('sm:hidden')).toBe(true);
    expect(signedIn.closest('[data-top-bar]')).not.toBeNull();
    expect(signedIn.classList.contains('opacity-100')).toBe(true);

    const target = { link: '/', queryParams: { month: '2099-06' } };
    back.set(target);
    await fixture.whenStable();
    const link = el.querySelector<HTMLAnchorElement>('[data-top-back]')!;
    expect(link.textContent?.trim()).toBe('Zurück');
    expect(link.getAttribute('href')).toBe('/?month=2099-06');
    // phones only: desktop keeps the page's own back link next to the content
    expect(link.closest('[data-top-left]')?.classList.contains('sm:hidden')).toBe(true);
    expect(link.getAttribute('aria-hidden')).toBeNull();
    // the greeting fades out in the same spot (transparent, not hit by taps, hidden from screen readers)
    const greeting = el.querySelector('[data-greeting]')!;
    expect(greeting.classList.contains('opacity-0')).toBe(true);
    expect(greeting.getAttribute('aria-hidden')).toBe('true');
    expect(greeting.className).toContain('pointer-events-none');

    // back on the start page: "Zurück" stays in place (keeps its last target) but is transparent and inert
    back.clear(target);
    await fixture.whenStable();
    const hidden = el.querySelector('[data-top-back]')!;
    expect(hidden.classList.contains('opacity-0')).toBe(true);
    expect(hidden.classList.contains('pointer-events-none')).toBe(true);
    expect(hidden.hasAttribute('inert')).toBe(true);
    expect(hidden.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelector('[data-greeting]')!.classList.contains('opacity-100')).toBe(true);
  });

  it('top bar: "Zurück" also for visitors, next to the login', async () => {
    TestBed.inject(BackTarget).set({ link: ['/events', 3], queryParams: null });
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('[data-top-back]')?.getAttribute('href')).toBe('/events/3');
    expect(el.querySelector('[data-login]')).not.toBeNull();
  });

  it('branding row: on phones hidden on sub-pages (admins too – their menu is the tab bar), always shown from sm up', async () => {
    user.set({ id: 1, username: 'jane', firstName: 'Jane', lastName: 'Doe', displayName: 'Jane Doe', isAdmin: false });
    const back = TestBed.inject(BackTarget);
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const hiddenOnPhones = (selector: string) => el.querySelector(selector)!.classList.contains('max-sm:hidden');

    // start page
    expect(hiddenOnPhones('[data-branding-row]')).toBe(false);
    expect(hiddenOnPhones('[data-branding]')).toBe(false);

    back.set({ link: '/', queryParams: null });
    await fixture.whenStable();
    expect(hiddenOnPhones('[data-branding-row]')).toBe(true);
    expect(hiddenOnPhones('[data-branding]')).toBe(true);

    user.set({ ...user()!, isAdmin: true });
    await fixture.whenStable();
    expect(hiddenOnPhones('[data-branding-row]')).toBe(true);
    // the admin menu stays for desktop, hidden on phones
    expect(hiddenOnPhones('[data-admin-nav]')).toBe(true);
  });

  it('green bar: sticky on phones only, the header box dissolves there so the bar can stay pinned', async () => {
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const bar = el.querySelector('[data-top-bar]')!;

    expect(el.className).toContain('contents');
    expect(el.querySelector('header')?.classList.contains('max-sm:contents')).toBe(true);
    expect(bar.classList.contains('max-sm:sticky')).toBe(true);
    expect(bar.classList.contains('max-sm:top-0')).toBe(true);
    expect(bar.classList.contains('sticky')).toBe(false);
    // Own layer: Firefox on Android otherwise sometimes left the pinned bar white after a page change
    expect(bar.classList.contains('max-sm:transform-gpu')).toBe(true);
  });

  it('admins: "Hallo <first name>" in the bar too, and the same green start band (their menu is the tab bar on phones)', async () => {
    user.set({ id: 2, username: 'ada', firstName: 'Ada', lastName: 'Admin', displayName: 'Ada Admin', isAdmin: true });
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const signedIn = el.querySelector('[data-greeting]')!;
    expect(signedIn.textContent?.trim()).toBe('Hallo Ada');
    expect(signedIn.closest('[data-top-bar]')).not.toBeNull();
    expect(TestBed.inject(HeaderBand).available()).toBe(true);
    expect(el.querySelector('[data-branding-row]')?.className).toContain('max-sm:from-primary');
  });

  it('start page: the band is there; when a page puts a card over its edge (calendar), it leaves room at the bottom', async () => {
    user.set({ id: 1, username: 'jane', firstName: 'Jane', lastName: 'Doe', displayName: 'Jane Doe', isAdmin: false });
    const band = TestBed.inject(HeaderBand);
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const row = () => (fixture.nativeElement as HTMLElement).querySelector('[data-branding-row]')!;

    expect(band.available()).toBe(true);
    expect(row().classList.contains('max-sm:pb-16')).toBe(false);
    band.overlap.set(true);
    await fixture.whenStable();
    expect(row().classList.contains('max-sm:pb-16')).toBe(true);

    // a sub-page ("Zurück"): no band
    TestBed.inject(BackTarget).set({ link: '/', queryParams: null });
    await fixture.whenStable();
    expect(band.available()).toBe(false);
    band.overlap.set(false);
  });

  it('greets with the full name when the account has no first name', async () => {
    user.set({ id: 3, username: 'old', firstName: null, lastName: null, displayName: 'old', isAdmin: false } as never);
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-greeting]')?.textContent?.trim()).toBe('Hallo old');
  });

  it('"Zurück" and the greeting crossfade (opacity only, no motion for "reduce motion"); the bar blends its colour', async () => {
    user.set({ id: 1, username: 'jane', firstName: 'Jane', lastName: 'Doe', displayName: 'Jane Doe', isAdmin: false });
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('[data-top-bar]')!.classList.contains('transition-colors')).toBe(true);

    TestBed.inject(BackTarget).set({ link: '/', queryParams: null });
    await fixture.whenStable();
    const backLink = el.querySelector('[data-top-back]')!;
    // opacity only (a transform snapped the text by a pixel at the end), no slide
    expect(backLink.classList.contains('transition-opacity')).toBe(true);
    expect(backLink.classList.contains('motion-reduce:transition-none')).toBe(true);
    expect(backLink.className).not.toContain('slide-in');
    expect(backLink.className).not.toContain('animate-in');
    // crossfade: the incoming one fades in at once (ease-in 300 ms, a new one starts transparent) …
    expect(backLink.classList.contains('duration-[300ms]')).toBe(true);
    expect(backLink.classList.contains('ease-in')).toBe(true);
    expect(backLink.classList.contains('starting:opacity-0')).toBe(true);
    // … while the outgoing greeting holds 50 ms and fades linearly in 250 ms
    const greeting = el.querySelector('[data-greeting]')!;
    expect(greeting.classList.contains('delay-[50ms]')).toBe(true);
    expect(greeting.classList.contains('duration-[250ms]')).toBe(true);
    expect(greeting.classList.contains('ease-linear')).toBe(true);
  });

  it('phones: the band content is pinned to the top, so a shrinking bottom padding cannot move the logo', () => {
    const fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    const row: HTMLElement = fixture.nativeElement.querySelector('[data-branding-row]');
    expect(row.className).toContain('max-sm:content-start');
    expect(row.className).toContain('max-sm:items-start');
  });

  it('the bar hides its login button on the login page itself', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'login', children: [] }, { path: '**', children: [] }]),
        { provide: SessionStore, useValue: session },
        { provide: Notify, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(Header);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/events/3');
    await fixture.whenStable();
    const login = () => fixture.nativeElement.querySelector('a[data-login]') as HTMLAnchorElement;
    expect(login().classList.contains('hidden')).toBe(false);

    await router.navigateByUrl('/login?returnUrl=%2Fevents%2F3');
    await fixture.whenStable();
    expect(login().classList.contains('hidden')).toBe(true);
  });

  it('top bar "Zurück" closes an open editor instead of navigating while the page intercepts it', async () => {
    const back = TestBed.inject(BackTarget);
    back.set({ link: '/', queryParams: null });
    const close = vi.fn();
    back.intercept(close);
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const link = () => fixture.nativeElement.querySelector('[data-top-back]') as HTMLElement;

    expect(link().tagName).toBe('BUTTON');
    link().click();
    expect(close).toHaveBeenCalledTimes(1);

    back.release();
    await fixture.whenStable();
    expect(link().getAttribute('href')).toBe('/');
  });

  it('phones: the start page logo row looks like the tournament header band (members and admins), not on sub-pages', async () => {
    const back = TestBed.inject(BackTarget);
    user.set({ id: 1, username: 'jane', firstName: 'Jane', lastName: 'Doe', displayName: 'Jane Doe', isAdmin: false });
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const row = () => fixture.nativeElement.querySelector('[data-branding-row]') as HTMLElement;

    expect(row().className).toContain('max-sm:from-primary');
    expect(fixture.nativeElement.querySelector('[data-testid="site-name"]').className).toContain('max-sm:text-white');
    // same minimum height and crest as the tournament header band (no jump between the pages)
    expect(row().className).toContain(BAND_MIN_HEIGHT);
    for (const cls of BAND_CREST.split(' ')) {
      expect(row().querySelector('img[aria-hidden="true"]')!.classList.contains(cls)).toBe(true);
    }

    back.set({ link: '/', queryParams: null });
    await fixture.whenStable();
    expect(row().className).not.toContain('max-sm:from-primary');

    back.clear(back.current()!);
    user.set({ ...user()!, isAdmin: true });
    await fixture.whenStable();
    expect(row().className).toContain('max-sm:from-primary');
  });

  it('phones: the green bar takes the colour of a dinner band', async () => {
    const back = TestBed.inject(BackTarget);
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const bar = fixture.nativeElement.querySelector('[data-top-bar]') as HTMLElement;
    expect(bar.classList.contains('max-sm:bg-[var(--social)]')).toBe(false);

    back.barTone.set('social');
    await fixture.whenStable();
    expect(bar.classList.contains('max-sm:bg-[var(--social)]')).toBe(true);
  });
});
