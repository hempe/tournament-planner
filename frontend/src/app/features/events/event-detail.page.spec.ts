import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { amigosFlavor, provideTestFlavor, setTestFlavor } from '../../core/flavor/testing';
import { BackTarget } from '../../core/layout/back-target';
import { provideRouter } from '@angular/router';
import { ApiClient, ApiError } from '../../core/api/api-client';
import { EventDetailDto } from '../../core/api/generated';
import { SessionStore } from '../../core/auth/session.store';
import { Notify } from '../../core/feedback/notify';
import { ConfirmService } from '../../core/feedback/confirm.service';
import { I18n } from '../../core/i18n/i18n';
import { EventDetailPage } from './event-detail.page';
import { RegistrationFlow } from './registration-flow';

function detail(over: Partial<EventDetailDto> = {}, eventOver: Partial<EventDetailDto['event']> = {}): EventDetailDto {
  return {
    event: {
      id: 3, name: 'Frühlingscup', date: '2099-06-01', capacity: 10, joined: 2, waitlist: 1,
      available: 8, isLocked: false, manuallyLocked: false, userState: 'none', carts: null, cartsAvailable: null, description: null, socialEventId: null, startTime: null, location: null, handicapRelevant: true, birdiePar: null, hasRules: false, photosUrl: null, ...eventOver,
    },
    description: 'Zeile 1\nZeile 2',
    priceMembers: 'CHF 50',
    priceGuests: 'CHF 80',
    registrationClose: '2099-05-30T12:00:00',
    startTime: null, location: null, handicapRelevant: true,
    myRegistration: null,
    participants: [
      { name: 'Anna', state: 'registered', handicap: null, comment: null },
      { name: 'Ben', state: 'waitlist', handicap: null, comment: null },
    ],
    guests: [{ firstName: 'Gus', lastName: 'Guest', comment: null }],
    socialEvent: null,
    ...over,
  };
}

describe('EventDetailPage', () => {
  const isAdmin = signal(false);
  let api: { get: ReturnType<typeof vi.fn>; put: ReturnType<typeof vi.fn> };
  let notify: { success: ReturnType<typeof vi.fn> };
  let flow: { register: ReturnType<typeof vi.fn>; unregister: ReturnType<typeof vi.fn>; updateComment: ReturnType<typeof vi.fn> };

  afterEach(() => setTestFlavor(null));

  beforeEach(() => {
    isAdmin.set(false);
    api = { get: vi.fn().mockResolvedValue(detail()), put: vi.fn() };
    notify = { success: vi.fn() };
    flow = { register: vi.fn().mockResolvedValue(null), unregister: vi.fn().mockResolvedValue(null), updateComment: vi.fn().mockResolvedValue(null) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTestFlavor(),
        { provide: ApiClient, useValue: api },
        { provide: RegistrationFlow, useValue: flow },
        { provide: Notify, useValue: notify },
        {
          provide: SessionStore,
          useValue: { isAdmin: computed(() => isAdmin()), loggedIn: signal(true), user: signal({ displayName: 'Ben' }) },
        },
      ],
    });
    TestBed.inject(I18n).use('de', {
      actions: { understood: 'Verstanden', cancel: 'Abbrechen' },
      nav: { back: 'Zurück' },
      events: {
        waitlist_position: 'Platz :position · rückt nach',
        waitlist_place: 'Platz :position',
        played: 'Das Turnier hat stattgefunden.', played_today: 'Das Turnier findet heute statt.', results_hint: 'Resultate im Turnierkalender.',
        startlist_hint: 'Die Startliste erscheint im Turnierkalender.', results_link: 'Zum Turnierkalender',
        handicap_short: 'HCP',
        registered: 'Angemeldet', on_waitlist: 'Auf Warteliste', waitlist: 'Warteliste', register: 'Anmelden',
        unregister: 'Turnier abmelden', save: 'Speichern', save_comment: 'Kommentar speichern', edit_comment: 'Kommentar ändern', add_comment: 'Kommentar hinzufügen', edit: 'Bearbeiten', comment: 'Kommentar',
        description: 'Beschreibung', price_members: 'Preis für Mitglieder', price_guests: 'Preis für Gäste',
        registration_close: 'Anmeldeschluss', locked_message: 'Anmeldung geschlossen', not_found: 'Anlass nicht gefunden',
        participants: 'Teilnehmer', you: 'Du', capacity_taken: ':joined von :capacity Plätzen belegt', waitlist_count: '1 auf der Warteliste|:count auf der Warteliste', your_registration: 'Deine Anmeldung', your_comment: 'Dein Kommentar', no_participants: 'Noch keine Anmeldungen.',
        status_registered: 'Du bist angemeldet', status_waitlist: 'Du stehst auf der Warteliste',
        carts: 'Carts', carts_available: ':available von :total frei', need_cart: 'Ich brauche ein Cart', no_cart_left: 'Keine Carts mehr', no_cart_title: 'Kein Cart mehr frei',
        unregister_locked_explain: 'Du bist weiterhin angemeldet.\n\nFür kurzfristige Änderungen bitte anrufen.', unregister_not_possible: 'Abmelden nicht mehr möglich',
        take_cart: 'Cart reservieren', return_cart: 'Cart zurückgeben', has_cart: 'Du hast ein Cart reserviert.', no_cart_reserved: 'Du hast kein Cart reserviert.',
      },
      navigation: { home: 'Startseite' },
      guests: { title: 'Gäste' },
      social_events: { registered: 'Angemeldet', full: 'Ausgebucht', available: '1 Platz verfügbar|:count Plätze verfügbar' },
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(EventDetailPage);
    fixture.componentRef.setInput('id', '3');
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const button = (text: string) =>
      Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === text) as HTMLButtonElement | undefined;
    return { fixture, el, button };
  }

  it('renders name, prices as label/value pairs and the back link to the month', async () => {
    const { el } = await render();

    expect(api.get).toHaveBeenCalledWith('/events/3', expect.anything());
    expect(el.querySelector('h1')?.textContent).toContain('Frühlingscup');
    const pairs = Array.from(el.querySelectorAll('dl > div')).map((d) => [d.querySelector('dt')?.textContent?.trim(), d.querySelector('dd')?.textContent?.trim()]);
    expect(pairs).toContainEqual(['Preis für Mitglieder', 'CHF 50']);
    expect(pairs).toContainEqual(['Preis für Gäste', 'CHF 80']);
    expect(el.querySelector('[data-back-link]')?.getAttribute('href')).toBe('/?month=2099-06');
  });

  it('lists registered, waitlist and guests as sub-sections with counts and highlights the own entry', async () => {
    const { el } = await render();
    const groups = Array.from(el.querySelectorAll<HTMLElement>('[data-participant-group]'));

    expect(groups.map((g) => g.querySelector('h3')?.textContent?.trim())).toEqual(['Angemeldet (1)', 'Warteliste (1)', 'Gäste (1)']);
    expect(groups[0].querySelector('ul')?.textContent).toContain('Anna');
    expect(groups[1].querySelector('ul')?.textContent).toContain('Ben');
    expect(groups[2].querySelector('ul')?.textContent).toContain('Gus Guest');
    // own row: stronger highlight plus a "Du" chip
    expect(Array.from(el.querySelectorAll('[data-own] [data-name]')).map((n) => n.textContent?.trim())).toEqual(['Ben']);
    expect(el.querySelector('[data-own] [data-you]')?.textContent?.trim()).toBe('Du');
    expect(el.querySelectorAll('[data-you]')).toHaveLength(1);
  });

  it('shows comments under the names when the API sends them (admins and the "Kommentare lesen" role)', async () => {
    api.get.mockResolvedValue(
      detail({
        participants: [
          { name: 'Anna', state: 'registered', handicap: null, comment: 'Bringe Schläger mit' },
          { name: 'Ben', state: 'waitlist', handicap: null, comment: null },
        ],
        guests: [{ firstName: 'Gus', lastName: 'Guest', comment: 'Vegetarier' }],
      }),
    );
    const { el } = await render();
    const groups = Array.from(el.querySelectorAll<HTMLElement>('[data-participant-group]'));

    expect(groups[0].querySelector('[data-comment]')?.textContent).toBe('Bringe Schläger mit');
    expect(groups[1].querySelector('[data-comment]')).toBeNull();
    expect(groups[2].querySelector('[data-comment]')?.textContent).toBe('Vegetarier');
    expect(el.querySelector('[data-own] [data-name]')?.textContent?.trim()).toBe('Ben');
  });

  it('without comments from the API no comment lines are shown', async () => {
    const { el } = await render();

    expect(el.querySelectorAll('[data-participants] [data-comment]')).toHaveLength(0);
  });

  it('rules PDF: a button in the details card when the admin uploaded one', async () => {
    api.get.mockResolvedValue(detail({}, { hasRules: true }));
    const { el } = await render();

    const link = el.querySelector('[data-rules]')!;
    expect(link.getAttribute('href')).toBe('/api/events/3/rules');
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('rules PDF: registering asks to read it first (the flow gets the link)', async () => {
    api.get.mockResolvedValue(detail({}, { hasRules: true }));
    const { fixture, button } = await render();

    button('Anmelden')!.click();
    await fixture.whenStable();

    expect(flow.register).toHaveBeenCalledWith(3, '', expect.objectContaining({ rulesUrl: '/api/events/3/rules' }), false, false);
  });

  it('photos: a button to the club gallery (opened in the browser) when the admin linked one', async () => {
    api.get.mockResolvedValue(detail({}, { photosUrl: 'https://www.golfelfaro.es/de/galleries' }));
    const { el } = await render();

    const link = el.querySelector('[data-photos]')!;
    expect(link.getAttribute('href')).toBe('https://www.golfelfaro.es/de/galleries');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener');
  });

  it('no rules PDF: no button', async () => {
    const { el } = await render();

    expect(el.querySelector('[data-rules]')).toBeNull();
  });

  describe('birdie pool', () => {
    const registeredIn = (birdiePool: boolean) =>
      detail({ myRegistration: { state: 'registered', comment: '', cart: false, waitlistPosition: null, birdiePool } }, { userState: 'registered', birdiePar: 4 });

    it('no pool: no row, no checkbox, no button', async () => {
      const { el } = await render();

      expect(el.querySelector('[data-birdie]')).toBeNull();
      expect(el.querySelector('#birdie')).toBeNull();
    });

    it('shows which holes count and registers with the pool when ticked', async () => {
      api.get.mockResolvedValue(detail({}, { birdiePar: 4 }));
      const { fixture, el, button } = await render();

      expect(el.querySelector('[data-birdie] dd')?.textContent?.trim()).toBe('events.birdie_holes');
      const box = el.querySelector<HTMLInputElement>('#birdie')!;
      box.checked = true;
      box.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      button('Anmelden')!.click();
      await fixture.whenStable();

      expect(flow.register).toHaveBeenCalledWith(3, '', { available: 8, isLocked: false, capacity: 10, rulesUrl: null }, false, true);
    });

    it('registered: the own state as a line, joining and leaving until the lock', async () => {
      api.get.mockResolvedValue(registeredIn(false));
      api.put.mockResolvedValue(registeredIn(true));
      const { fixture, el } = await render();

      expect(el.querySelector('[data-my-birdie]')?.textContent?.trim()).toBe('events.birdie_not_joined');
      el.querySelector<HTMLButtonElement>('[data-birdie-toggle]')!.click();
      await fixture.whenStable();

      expect(api.put).toHaveBeenCalledWith('/events/3/registrations/me/birdie-pool', { birdiePool: true }, undefined);
      expect(el.querySelector('[data-my-birdie]')?.textContent?.trim()).toBe('events.birdie_joined');
      expect(el.querySelector('[data-birdie-toggle]')?.textContent?.trim()).toBe('events.birdie_leave');
    });

    it('locked: no toggle any more', async () => {
      api.get.mockResolvedValue(
        detail({ myRegistration: { state: 'registered', comment: '', cart: false, waitlistPosition: null, birdiePool: true } }, { userState: 'registered', birdiePar: 4, isLocked: true }),
      );
      const { el } = await render();

      expect(el.querySelector('[data-my-birdie]')).not.toBeNull();
      expect(el.querySelector('[data-birdie-toggle]')).toBeNull();
    });
  });

  describe('carts', () => {
    it('no cart info or checkbox when the tournament offers none', async () => {
      const { el } = await render();

      expect(el.querySelector('[data-carts]')).toBeNull();
      expect(el.querySelector('#cart')).toBeNull();
    });

    it('shows free carts and registers with a cart when ticked', async () => {
      api.get.mockResolvedValue(detail({}, { carts: 10, cartsAvailable: 3 }));
      const { fixture, el, button } = await render();

      expect(el.querySelector('[data-carts]')?.textContent).toContain('3 von 10 frei');
      const box = el.querySelector<HTMLInputElement>('#cart')!;
      box.checked = true;
      box.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      button('Anmelden')!.click();
      await fixture.whenStable();

      expect(flow.register).toHaveBeenCalledWith(3, '', { available: 8, isLocked: false, capacity: 10, rulesUrl: null }, true, false);
    });

    it('shows the free carts also when the tournament has no description, prices or deadline', async () => {
      api.get.mockResolvedValue(
        detail({ description: null, priceMembers: null, priceGuests: null, registrationClose: null }, { carts: 4, cartsAvailable: 4 }),
      );
      const { el } = await render();

      expect(el.querySelector('[data-carts]')?.textContent).toContain('4 von 4 frei');
    });

    it('no cart left: the checkbox looks unavailable, and a tap explains it instead of doing nothing', async () => {
      api.get.mockResolvedValue(detail({}, { carts: 10, cartsAvailable: 0 }));
      const inform = vi.spyOn(TestBed.inject(ConfirmService), 'inform').mockResolvedValue();
      const { fixture, el } = await render();
      const box = el.querySelector<HTMLInputElement>('#cart')!;

      expect(box.getAttribute('aria-disabled')).toBe('true');
      expect(el.textContent).toContain('Keine Carts mehr');
      box.click();
      await fixture.whenStable();
      expect(box.checked).toBe(false);
      expect(inform).toHaveBeenCalledWith('Kein Cart mehr frei', 'Keine Carts mehr', 'Verstanden');
    });

    it('registered: takes and gives back a cart while open', async () => {
      api.get.mockResolvedValue(
        detail({ myRegistration: { state: 'registered', comment: '', cart: false, waitlistPosition: null, birdiePool: false } }, { userState: 'registered', carts: 2, cartsAvailable: 1 }),
      );
      api.put.mockResolvedValue(
        detail({ myRegistration: { state: 'registered', comment: '', cart: true, waitlistPosition: null, birdiePool: false } }, { userState: 'registered', carts: 2, cartsAvailable: 0 }),
      );
      const { fixture, el, button } = await render();

      expect(el.querySelector('[data-my-cart]')?.textContent).toContain('Du hast kein Cart reserviert.');
      // a line under the status, not a framed box inside the card (no nested borders)
      expect(el.querySelector('[data-my-cart]')?.closest('app-registration-status')).not.toBeNull();
      expect(el.querySelector('[data-cart-toggle]')?.parentElement?.className).not.toContain('border');
      button('Cart reservieren')!.click();
      await fixture.whenStable();

      expect(api.put).toHaveBeenCalledWith('/events/3/registrations/me/cart', { cart: true }, undefined);
      expect(notify.success).toHaveBeenCalledWith('events.cart_taken');
      expect(el.querySelector('[data-my-cart]')?.textContent).toContain('Du hast ein Cart reserviert.');
      expect(button('Cart zurückgeben')!.disabled).toBe(false);

      api.put.mockResolvedValue(
        detail({ myRegistration: { state: 'registered', comment: '', cart: false, waitlistPosition: null, birdiePool: false } }, { userState: 'registered', carts: 2, cartsAvailable: 1 }),
      );
      button('Cart zurückgeben')!.click();
      await fixture.whenStable();

      expect(api.put).toHaveBeenLastCalledWith('/events/3/registrations/me/cart', { cart: false }, undefined);
      expect(notify.success).toHaveBeenLastCalledWith('events.cart_returned');
      expect(el.querySelector('[data-my-cart]')?.textContent).toContain('Du hast kein Cart reserviert.');
    });

    it('the cart checkbox sits in a label, so the whole row toggles it', async () => {
      api.get.mockResolvedValue(detail({}, { carts: 10, cartsAvailable: 3 }));
      const { fixture, el } = await render();
      const box = el.querySelector<HTMLInputElement>('#cart')!;

      expect(box.closest('label')?.textContent).toContain('Ich brauche ein Cart');
      box.closest('label')!.click();
      await fixture.whenStable();
      expect(box.checked).toBe(true);
    });

    it('registered without a cart: none left → greyed out, a tap explains; nothing when locked', async () => {
      const mine = { myRegistration: { state: 'registered' as const, comment: '', cart: false, waitlistPosition: null, birdiePool: false } };
      api.get.mockResolvedValue(detail(mine, { userState: 'registered', carts: 2, cartsAvailable: 0 }));
      const inform = vi.spyOn(TestBed.inject(ConfirmService), 'inform').mockResolvedValue();
      const first = await render();
      let { button } = first;
      expect(button('Cart reservieren')!.getAttribute('aria-disabled')).toBe('true');
      button('Cart reservieren')!.click();
      await first.fixture.whenStable();
      expect(inform).toHaveBeenCalledWith('Kein Cart mehr frei', 'Keine Carts mehr', 'Verstanden');
      expect(api.put).not.toHaveBeenCalled();

      api.get.mockResolvedValue(detail(mine, { userState: 'registered', carts: 2, cartsAvailable: 1, isLocked: true }));
      ({ button } = await render());
      expect(button('Cart reservieren')).toBeUndefined();
    });
  });

  it('the description starts a new paragraph after each sentence (display only)', async () => {
    api.get.mockResolvedValue(detail({ description: 'Vorgabewirksam. Mitglieder haben Vorrang, z. B. vor Gästen.' }));
    const { el } = await render();

    expect(Array.from(el.querySelectorAll('[data-description] p')).map((p) => p.textContent)).toEqual([
      'Vorgabewirksam.',
      'Mitglieder haben Vorrang, z. B. vor Gästen.',
    ]);
  });

  it('details card: the facts as icon rows first, the description (info icon, no label) last', async () => {
    api.get.mockResolvedValue(detail({ description: 'Bitte frühmorgens angeben.' }));
    const { el } = await render();

    const description = el.querySelector('[data-description]')!;
    expect(description.closest('dl')).toBeNull();
    // same left edge as the rows: an info icon instead of a label, a line above it
    expect(description.parentElement?.querySelector('ng-icon')?.getAttribute('name')).toBe('phosphorInfoFill');
    expect(description.parentElement?.classList.contains('border-t')).toBe(true);
    const lists = Array.from(el.querySelectorAll('dl[data-slot="info-list"]'));
    expect(lists.at(-1)!.compareDocumentPosition(description) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const rows = lists.flatMap((l) => Array.from(l.querySelectorAll(':scope > div')));
    expect(rows.map((r) => r.querySelector('dt ng-icon')?.getAttribute('aria-hidden'))).toEqual(rows.map(() => 'true'));
    // the two prices share a line (InfoList data-half)
    expect(rows.filter((r) => r.hasAttribute('data-half')).map((r) => r.querySelector('dt')?.textContent?.trim())).toEqual([
      'Preis für Mitglieder',
      'Preis für Gäste',
    ]);
  });

  it('shows an empty state without participants', async () => {
    api.get.mockResolvedValue(detail({ participants: [], guests: [] }));
    const { el } = await render();

    expect(el.querySelectorAll('[data-participant-group]').length).toBe(0);
    expect(el.textContent).toContain('Noch keine Anmeldungen.');
  });

  it('not registered: register button passes the typed comment', async () => {
    const { fixture, el, button } = await render();
    const input = el.querySelector<HTMLInputElement>('input')!;
    input.value = 'Bin dabei';
    input.dispatchEvent(new Event('input'));

    button('Anmelden')!.click();
    await fixture.whenStable();

    expect(flow.register).toHaveBeenCalledWith(3, 'Bin dabei', { available: 8, isLocked: false, capacity: 10, rulesUrl: null }, false, false);
    expect(button('Turnier abmelden')).toBeUndefined();
    expect(el.querySelector('[data-registration] h2')).toBeNull();
  });

  it('shows the social event status with the plural form of the free spots', async () => {
    const social = { id: 9, tournamentId: 3, name: 'Dinner', date: '2099-06-01', isLocked: false, totalCapacity: 10, registered: 9, available: 1, userRegistered: false };
    api.get.mockResolvedValue(detail({ socialEvent: social }));
    const { el } = await render();

    expect(el.querySelector('[data-social-row] [data-status]')?.textContent?.trim()).toBe('1 Platz verfügbar');
  });

  it('shows the waitlist button when the event is full', async () => {
    api.get.mockResolvedValue(detail({}, { available: 0 }));
    const { button } = await render();

    expect(button('Warteliste')).toBeDefined();
    expect(button('Anmelden')).toBeUndefined();
  });

  it('registered: save and unregister; unregister passes the social event; the page shows the returned detail', async () => {
    const social = { id: 9, tournamentId: 3, name: 'Dinner', date: '2099-06-01', isLocked: false, totalCapacity: null, registered: 0, available: null, userRegistered: true };
    api.get.mockResolvedValue(
      detail({ myRegistration: { state: 'registered', comment: 'alt', cart: false, waitlistPosition: null, birdiePool: false }, socialEvent: social }, { userState: 'registered' }),
    );
    const { fixture, el, button } = await render();

    // the comment as text with "Kommentar ändern" – no field, no save button yet
    expect(el.querySelector('[data-my-comment]')?.textContent).toContain('alt');
    expect(el.querySelector('input')).toBeNull();
    expect(button('Kommentar ändern')).toBeDefined();
    expect(button('Kommentar speichern')).toBeUndefined();
    // "Kommentar ändern" and "Turnier abmelden" side by side in their natural proportions, wrapping when they don't fit
    const row = button('Kommentar ändern')!.parentElement!;
    expect(row.className).toContain('flex-row');
    expect(row.className).toContain('flex-wrap');
    expect(button('Kommentar ändern')!.className).toContain('grow');
    expect(button('Turnier abmelden')!.className).toContain('grow');
    // the own state heads the card (no pill under the title); the details card moves after it
    expect(el.querySelector('[data-registration] h2')?.textContent).toContain('Du bist angemeldet');
    expect(el.querySelector('[data-registration] [data-status]')?.getAttribute('data-state')).toBe('registered');
    // ?from=event: "Zurück" on the dinner page leads back to this tournament
    const socialRow = el.querySelector('a[href="/social-events/9?from=event"]');
    expect(socialRow?.textContent).toContain('Dinner');
    expect(socialRow?.querySelector('[data-status]')?.textContent?.trim()).toBe('Angemeldet');

    flow.unregister.mockResolvedValue(detail({ participants: [] }, { name: 'Neu' }));
    button('Turnier abmelden')!.click();
    await fixture.whenStable();

    expect(flow.unregister).toHaveBeenCalledWith(3, social);
    expect(el.textContent).toContain('Neu');
    expect(button('Anmelden')).toBeDefined();
  });

  it('registered: "Kommentar ändern" opens the field with save and cancel; saving closes it again', async () => {
    api.get.mockResolvedValue(detail({ myRegistration: { state: 'registered', comment: 'alt', cart: false, waitlistPosition: null, birdiePool: false } }, { userState: 'registered' }));
    const { fixture, el, button } = await render();

    button('Kommentar ändern')!.click();
    await fixture.whenStable();
    // both buttons are there from the start (nothing pops in while typing)
    expect(button('Kommentar speichern')).toBeDefined();
    expect(button('Abbrechen')).toBeDefined();
    const input = el.querySelector<HTMLInputElement>('#my-comment')!;
    expect(input.value).toBe('alt');
    input.value = 'neu';
    input.dispatchEvent(new Event('input'));

    flow.updateComment.mockResolvedValue(
      detail({ myRegistration: { state: 'registered', comment: 'neu', cart: false, waitlistPosition: null, birdiePool: false } }, { userState: 'registered' }),
    );
    button('Kommentar speichern')!.click();
    await fixture.whenStable();

    expect(flow.updateComment).toHaveBeenCalledWith(3, 'neu');
    expect(el.querySelector('[data-comment-editor]')).toBeNull();
    expect(el.querySelector('[data-my-comment]')?.textContent).toContain('neu');
  });

  it('registered: "Abbrechen" (or "Zurück") throws the change away; without a comment the button says "hinzufügen"', async () => {
    api.get.mockResolvedValue(detail({ myRegistration: { state: 'registered', comment: '', cart: false, waitlistPosition: null, birdiePool: false } }, { userState: 'registered' }));
    const { fixture, el, button } = await render();

    expect(el.querySelector('[data-my-comment]')).toBeNull();
    button('Kommentar hinzufügen')!.click();
    await fixture.whenStable();
    const input = el.querySelector<HTMLInputElement>('#my-comment')!;
    input.value = 'doch nicht';
    input.dispatchEvent(new Event('input'));
    // the top bar's "Zurück" closes the editor like "Abbrechen"
    TestBed.inject(BackTarget).handleBack();
    await fixture.whenStable();

    expect(el.querySelector('[data-comment-editor]')).toBeNull();
    expect(flow.updateComment).not.toHaveBeenCalled();
    button('Kommentar hinzufügen')!.click();
    await fixture.whenStable();
    expect(el.querySelector<HTMLInputElement>('#my-comment')!.value).toBe('');
  });

  it('locked: shows the message and no register button', async () => {
    api.get.mockResolvedValue(detail({}, { isLocked: true }));
    const { el, button } = await render();

    expect(el.textContent).toContain('Anmeldung geschlossen');
    expect(button('Anmelden')).toBeUndefined();
  });

  it('still open: the club\'s start list as soon as it is published; nothing before that', async () => {
    api.get.mockImplementation((path: string) => Promise.resolve(path.endsWith('/club-files') ? { startlist: true, results: false } : detail()));
    const { el } = await render();

    expect(el.querySelector('[data-results]')?.getAttribute('data-mode')).toBe('open');
    expect(el.querySelector('[data-club-file="startlist"]')).not.toBeNull();
    expect(el.querySelector('[data-locked]')).toBeNull();
  });

  it('locked but still ahead: the locked notice plus where the start list will appear', async () => {
    api.get.mockResolvedValue(detail({}, { isLocked: true }));
    const { el } = await render();

    expect(el.querySelector('[data-locked]')).not.toBeNull();
    const results = el.querySelector('[data-results]')!;
    expect(results.getAttribute('data-mode')).toBe('startlist');
    const link = results.querySelector('a')!;
    expect(link.getAttribute('href')).toBe('https://www.golfelfaro.es/de/maspalomas/turnierkalender');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener');
  });

  it('played (in the past): the results link instead of "Anmeldung geschlossen", no greyed unregister', async () => {
    api.get.mockResolvedValue(
      detail({ myRegistration: { state: 'registered', comment: '', cart: false, waitlistPosition: null, birdiePool: false } }, { date: '2020-05-01', isLocked: true, userState: 'registered' }),
    );
    const { el } = await render();

    expect(el.querySelector('[data-locked]')).toBeNull();
    expect(el.querySelector('[data-results]')?.getAttribute('data-mode')).toBe('played');
    expect(el.querySelector('[data-results]')?.textContent).toContain('hat stattgefunden');
    expect(el.querySelector('[data-unregister-locked]')).toBeNull();
    // results first: the details card moves after the registration card
    expect(el.querySelector('section[hlmCard]:not([data-registration])')?.className).toContain('order-1');
  });

  it('played and still registered / on the waitlist: the status stays (to look for oneself in the start list)', async () => {
    api.get.mockResolvedValue(
      detail({ myRegistration: { state: 'waitlist', comment: '', cart: false, waitlistPosition: 7, birdiePool: false } }, { date: '2020-05-01', isLocked: true, userState: 'waitlist' }),
    );
    const { el } = await render();

    expect(el.querySelector('[data-registration] h2')?.textContent).toContain('Du stehst auf der Warteliste');
    // no "rückt nach" promise once it is played
    expect(el.querySelector('[data-waitlist-position]')?.textContent?.trim()).toBe('Platz 7');
    expect(el.querySelector('[data-results]')).not.toBeNull();
  });

  it('played today: "findet heute statt"', async () => {
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    api.get.mockResolvedValue(detail({}, { date: today, isLocked: true }));
    const { el } = await render();

    expect(el.querySelector('[data-results]')?.textContent).toContain('findet heute statt');
  });

  it('flavour without a results page (Amigos): a played tournament falls back to the locked notice', async () => {
    setTestFlavor(amigosFlavor);
    api.get.mockResolvedValue(detail({}, { date: '2020-05-01', isLocked: true }));
    const { el } = await render();

    expect(el.querySelector('[data-locked]')).not.toBeNull();
    expect(el.querySelector('[data-results]')).toBeNull();
  });

  it('locked and registered: a clear notice, the comment as text – no comment field', async () => {
    api.get.mockResolvedValue(detail({ myRegistration: { state: 'registered', comment: 'x', cart: false, waitlistPosition: null, birdiePool: false } }, { isLocked: true, manuallyLocked: false, userState: 'registered' }));
    const { el, button } = await render();

    expect(el.querySelector('[data-locked]')?.textContent).toContain('Anmeldung geschlossen');
    expect(el.querySelector('[data-locked] ng-icon')?.getAttribute('name')).toBe('phosphorLockFill');
    expect(el.querySelector('[data-registration] input')).toBeNull();
    expect(button('Kommentar speichern')).toBeUndefined();
    expect(el.querySelector('[data-my-comment]')?.textContent).toContain('x');
    expect(el.querySelector('[data-status]')).not.toBeNull();
  });

  it('locked and registered: "Turnier abmelden" is greyed out, and a tap says you are still registered', async () => {
    api.get.mockResolvedValue(detail({ myRegistration: { state: 'registered', comment: '', cart: false, waitlistPosition: null, birdiePool: false } }, { isLocked: true, manuallyLocked: false, userState: 'registered' }));
    const inform = vi.spyOn(TestBed.inject(ConfirmService), 'inform').mockResolvedValue();
    const { fixture, button } = await render();

    const unregister = button('Turnier abmelden')!;
    expect(unregister.getAttribute('aria-disabled')).toBe('true');
    unregister.click();
    await fixture.whenStable();
    expect(inform).toHaveBeenCalledWith(
      'Abmelden nicht mehr möglich',
      // one text in two paragraphs – the title already says it is no longer possible, no "geschlossen" twice
      'Du bist weiterhin angemeldet.\n\nFür kurzfristige Änderungen bitte anrufen.',
      'Verstanden',
    );
    expect(flow.unregister).not.toHaveBeenCalled();
  });

  it('admins see the edit link, members do not', async () => {
    let { el } = await render();
    expect(el.querySelector('a[href="/events/3/admin"]')).toBeNull();

    isAdmin.set(true);
    ({ el } = await render());
    expect(el.querySelector('a[href="/events/3/admin"]')).not.toBeNull();
  });

  it('shows the not-found message with a link home on 404', async () => {
    api.get.mockRejectedValue(new ApiError(404, 'events.not_found'));
    const { el } = await render();

    expect(el.textContent).toContain('Anlass nicht gefunden');
    expect(el.querySelector('a[href="/"]')).not.toBeNull();
  });

  it('shows the handicap next to the name when the API sends one, and still highlights the own entry', async () => {
    api.get.mockResolvedValue(
      detail({ participants: [{ name: 'Anna', state: 'registered', handicap: 12.4, comment: null }, { name: 'Ben', state: 'waitlist', handicap: null, comment: null }] }),
    );
    const { el } = await render();

    const names = Array.from(el.querySelectorAll('[data-participant-group] li [data-name]')).map((n) => n.textContent?.trim());
    expect(names).toContain('Anna · HCP 12.4');
    expect(names).toContain('Ben');
    // initials avatar in front of every name (decorative, hidden from screen readers)
    expect(el.querySelector('[data-participant-group] li app-avatar')?.textContent?.trim()).toBe('A');
    expect(el.querySelector('app-avatar')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('waitlist: the card says so; registered members see their card before the details', async () => {
    api.get.mockResolvedValue(detail({ myRegistration: { state: 'waitlist', comment: '', cart: false, waitlistPosition: 3, birdiePool: false } }, { userState: 'waitlist' }));
    let { el } = await render();
    expect(el.querySelector('[data-registration] h2')?.textContent).toContain('Du stehst auf der Warteliste');
    expect(el.querySelector('[data-registration] [data-status]')?.getAttribute('data-state')).toBe('waitlist');
    // the own place and that moving up happens by itself
    expect(el.querySelector('[data-waitlist-position]')?.textContent?.trim()).toBe('Platz 3 · rückt nach');
    expect(el.querySelector('section[hlmCard]:not([data-registration])')?.className).toContain('order-1');

    api.get.mockResolvedValue(detail());
    ({ el } = await render());
    expect(el.querySelector('[data-status]')).toBeNull();
    expect(el.querySelector('section[hlmCard]:not([data-registration])')?.className).not.toContain('order-1');
  });

  it('members see how full it is: "x von y Plätzen belegt", plus the waitlist when there is one', async () => {
    api.get.mockResolvedValue(detail({}, { capacity: 80, joined: 51, waitlist: 0 }));
    let { el } = await render();
    expect(el.querySelector('[data-capacity]')?.textContent?.trim()).toBe('51 von 80 Plätzen belegt');

    api.get.mockResolvedValue(detail({}, { capacity: 32, joined: 32, waitlist: 8 }));
    ({ el } = await render());
    expect(el.querySelector('[data-capacity]')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('32 von 32 Plätzen belegt · 8 auf der Warteliste');
  });
});
