import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ApiClient, ApiError } from '../../core/api/api-client';
import { SocialEventDetailDto } from '../../core/api/generated';
import { SessionStore } from '../../core/auth/session.store';
import { ConfirmService } from '../../core/feedback/confirm.service';
import { Notify } from '../../core/feedback/notify';
import { ACTIVE_FLAVOR } from '../../core/flavor/active-flavor';
import { provideTestFlavor, setTestFlavor } from '../../core/flavor/testing';
import { I18n } from '../../core/i18n/i18n';
import { SocialEventDetailPage } from './social-event-detail.page';

function detail(over: Partial<SocialEventDetailDto> = {}, eventOver: Partial<SocialEventDetailDto['event']> = {}): SocialEventDetailDto {
  return {
    event: {
      id: 9, tournamentId: 3, name: 'Dinner', date: '2099-06-01', isLocked: false,
      totalCapacity: 20, registered: 2, available: 18, userRegistered: false, ...eventOver,
    },
    description: 'Zeile 1\nZeile 2',
    registrationClose: '2099-05-30T12:00:00',
    menus: [{ id: 1, name: 'Fleisch' }, { id: 2, name: 'Fisch' }],
    tables: [
      { id: 11, number: 1, capacity: 4, available: 2 },
      { id: 12, number: 2, capacity: 4, available: 0 },
    ],
    myRegistration: null,
    participants: [{ name: 'Anna', tableNumber: 1 }, { name: 'Ben', tableNumber: null }],
    myGuests: [],
    starters: [],
    ...over,
  };
}

/** Own registration; ids follow the fixture (Fleisch = 1, Fisch = 2, table n = 10 + n). */
function mine(menuName: string | null, tableNumber: number | null): NonNullable<SocialEventDetailDto['myRegistration']> {
  const menuId = menuName === null ? null : menuName === 'Fleisch' ? 1 : 2;
  return { menuId, menuName, tableId: tableNumber === null ? null : 10 + tableNumber, tableNumber, starterId: null, starterName: null };
}

describe('SocialEventDetailPage', () => {
  const isAdmin = signal(false);
  let api: {
    get: ReturnType<typeof vi.fn>;
    post: ReturnType<typeof vi.fn>;
    patch: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
  let confirm: { ask: ReturnType<typeof vi.fn>; inform: ReturnType<typeof vi.fn> };
  let notify: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    isAdmin.set(false);
    api = { get: vi.fn().mockResolvedValue(detail()), post: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    confirm = { ask: vi.fn().mockResolvedValue(true), inform: vi.fn().mockResolvedValue(undefined) };
    notify = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTestFlavor(),
        { provide: ApiClient, useValue: api },
        { provide: ConfirmService, useValue: confirm },
        { provide: Notify, useValue: notify },
        {
          provide: SessionStore,
          useValue: { isAdmin: computed(() => isAdmin()), loggedIn: signal(true), user: signal({ displayName: 'Anna' }) },
        },
      ],
    });
    TestBed.inject(I18n).use('de', {
      nav: { back: 'Zurück' },
      navigation: { home: 'Startseite' },
      validation: { required: 'Das Feld :field ist erforderlich.' },
      social_events: {
        registered: 'Angemeldet', menu: 'Menü', table: 'Tisch', table_number: 'Tisch :number', libero: 'Kein Wunsch',
        unregister: 'Anlass abmelden', unregister_confirm: 'Wirklich abmelden?', register: 'Anmelden',
        register_confirm: 'Anmelden?', locked_message: 'Anmeldung geschlossen.', full: 'Ausgebucht',
        select_menu: 'Menü auswählen', starter: 'Vorspeise', select_starter: 'Vorspeise auswählen', participants: 'Teilnehmer', edit: 'Bearbeiten', description: 'Beschreibung',
        registration_close: 'Anmeldeschluss', not_found: 'Anlass nicht gefunden', invalid_menu: 'Ungültige Menüauswahl.',
        name: 'Name', change: 'Ändern', seats_taken: ':taken von :capacity Plätzen',
        table_option_free: 'Tisch :number – 1 Platz frei|Tisch :number – :count Plätze frei', table_option_full: 'Tisch :number – voll', table_option_own: 'Tisch :number – dein Platz', save: 'Speichern', invalid_table: 'Ungültige Tischauswahl.',
        add_guest: 'Gast hinzufügen', your_guests: 'Deine Gäste', remove_guest: 'Gast abmelden', remove_guest_confirm: ':name abmelden?',
        unregister_with_guests_confirm: 'Abmelden? Gäste (:names) auch.', change_guest: 'Gast ändern',
        unregister_not_possible: 'Abmelden nicht mehr möglich', still_registered: 'Die Anmeldung ist geschlossen. Du bist weiterhin angemeldet.',
        change_choice: 'Menü / Tisch ändern', change_menu: 'Menü ändern', change_table: 'Tisch ändern',
        no_guest_places: 'Keine Plätze mehr für Gäste.',
      },
      actions: { cancel: 'Abbrechen', understood: 'Verstanden' },
      guests: { first_name: 'Vorname', last_name: 'Nachname' },
      events: { you: 'Du', your_registration: 'Deine Anmeldung', no_participants: 'Noch keine Anmeldungen.', status_registered: 'Du bist angemeldet' },
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(SocialEventDetailPage);
    fixture.componentRef.setInput('id', '9');
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const button = (text: string) =>
      Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === text) as HTMLButtonElement | undefined;
    const select = (id: string) => el.querySelector<HTMLSelectElement>(`#${id}`)!;
    const choose = (id: string, value: string) => {
      const s = select(id);
      s.value = value;
      s.dispatchEvent(new Event('input'));
    };
    const submit = async () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await fixture.whenStable();
    };
    return { fixture, el, button, select, choose, submit };
  }

  it('renders name, description, participants and the back link', async () => {
    const { el } = await render();

    expect(api.get).toHaveBeenCalledWith('/social-events/9', expect.anything());
    expect(el.textContent).toContain('Dinner');
    expect(el.textContent).toContain('Zeile 1');
    expect(el.textContent).toContain('Anna');
    expect(el.textContent).toContain('Ben');
    expect(el.querySelector('a[href="/?month=2099-06"]')).not.toBeNull();
  });

  it('opened from its tournament (?from=event): "Zurück" leads back to the tournament, not the calendar', async () => {
    const fixture = TestBed.createComponent(SocialEventDetailPage);
    fixture.componentRef.setInput('id', '9');
    fixture.componentRef.setInput('from', 'event');
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('[data-back-link]')?.getAttribute('href')).toBe('/events/3');
  });

  it('registered: shows menu and table, unregister confirms and shows the returned detail', async () => {
    api.get.mockResolvedValue(
      detail({ myRegistration: mine('Fisch', 1) }, { userRegistered: true }),
    );
    const { fixture, el, button } = await render();

    expect(el.querySelector('[data-registration] [data-status]')?.textContent).toContain('Du bist angemeldet');
    expect(el.textContent).toContain('Fisch');
    expect(el.textContent).toContain('Tisch 1');
    expect(el.querySelector('form')).toBeNull();

    api.delete.mockResolvedValue(detail());
    button('Anlass abmelden')!.click();
    await fixture.whenStable();

    expect(confirm.ask).toHaveBeenCalledWith('Wirklich abmelden?', { danger: true });
    expect(api.delete).toHaveBeenCalledWith('/social-events/9/registrations/me', undefined);
    expect(notify.success).toHaveBeenCalledWith('social_events.unregister_success');
    expect(el.querySelector('form')).not.toBeNull();
  });

  it('participants: one section per table (title, seats taken), "Kein Wunsch" last, own name with a "Du" chip', async () => {
    const { el } = await render();
    const groups = Array.from(el.querySelectorAll('[data-participants] [data-table-group]')).map((g) => [
      g.querySelector('h3')?.textContent?.trim(),
      g.querySelector('[data-seats]')?.textContent?.trim() ?? null,
      Array.from(g.querySelectorAll('li')).map((li) => li.textContent?.replace(/\s+/g, ' ').trim()),
    ]);

    expect(el.querySelector('[data-participants] h2')?.textContent).toContain('Teilnehmer (2)');
    expect(groups).toEqual([
      ['Tisch 1', '2 von 4 Plätzen', ['AnnaDu']],
      ['Kein Wunsch', null, ['Ben']],
    ]);
    expect(el.querySelector('[data-participants] li[data-own] [data-you]')).not.toBeNull();
  });

  it('table options say how many seats are free, full ones say "voll", the own table "dein Platz"', async () => {
    api.get.mockResolvedValue(detail({ myRegistration: mine('Fisch', 2) }, { userRegistered: true }));
    const { fixture, button, select } = await render();
    const labels = () => Array.from(select('table').options).map((o) => o.textContent?.trim());

    button('Menü / Tisch ändern')!.click();
    await fixture.whenStable();
    expect(labels()).toEqual(['Kein Wunsch', 'Tisch 1 – 2 Plätze frei', 'Tisch 2 – dein Platz']);
  });

  it('registered: menu and table in one line under the status ("Fisch · Tisch 2"), no separate rows', async () => {
    api.get.mockResolvedValue(detail({ myRegistration: mine('Fisch', 2) }, { userRegistered: true }));
    const { el } = await render();

    const status = el.querySelector('[data-registration] app-registration-status')!;
    expect(status.querySelector('h2')?.textContent).toContain('Du bist angemeldet');
    expect(status.querySelector('[data-my-choice]')?.textContent?.trim()).toBe('Fisch · Tisch 2');
    expect(el.querySelector('[data-registration] dl')).toBeNull();
  });

  it('details: description without a label, the deadline as an icon row in the dinner blue', async () => {
    api.get.mockResolvedValue(detail());
    const { el } = await render();

    expect(el.querySelector('[data-description]')?.closest('dl')).toBeNull();
    const list = el.querySelector('dl[data-slot="info-list"]')!;
    expect(list.classList.contains('[&_dt>ng-icon]:text-[var(--social)]')).toBe(true);
    expect(list.querySelector('dt')?.textContent?.trim()).toBe('Anmeldeschluss');
  });

  it('register form: menu and table in the icon column layout of the details card (fork and knife, chair)', async () => {
    const { el } = await render();

    const icons = ['menu', 'table'].map((id) => el.querySelector(`#${id}`)?.closest('app-icon-field')?.getAttribute('icon'));
    expect(icons).toEqual(['phosphorForkKnifeFill', 'phosphorChairFill']);
  });

  it('registered without a table shows libero', async () => {
    api.get.mockResolvedValue(detail({ myRegistration: mine('Fisch', null) }, { userRegistered: true }));
    const { el } = await render();

    expect(el.querySelector('[data-my-choice]')?.textContent?.trim()).toBe('Fisch · Kein Wunsch');
  });

  it('requires a menu when menus exist: no API call and an error is shown', async () => {
    const { el, submit } = await render();

    await submit();

    expect(api.post).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Das Feld Menü ist erforderlich.');
  });

  it('submits menuId and tableId after confirmation', async () => {
    api.post.mockResolvedValue(detail({ myRegistration: mine('Fisch', 1) }, { userRegistered: true }));
    const { el, choose, submit } = await render();

    choose('menu', '2');
    choose('table', '11');
    await submit();

    expect(confirm.ask).toHaveBeenCalledWith('Anmelden?');
    expect(api.post).toHaveBeenCalledWith('/social-events/9/registrations', { starterId: null, menuId: 2, tableId: 11 }, undefined);
    expect(notify.success).toHaveBeenCalledWith('social_events.register_success');
    expect(el.textContent).toContain('Tisch 1');
  });

  it('dinner with starters: the starter is required, sent with the main course and shown in the own line', async () => {
    const starters = [{ id: 5, name: 'Suppe' }, { id: 6, name: 'Salat' }];
    api.get.mockResolvedValue(detail({ starters }));
    api.post.mockResolvedValue(
      detail({ starters, myRegistration: { ...mine('Fisch', 1), starterId: 5, starterName: 'Suppe' } }, { userRegistered: true }),
    );
    const { el, choose, submit } = await render();

    expect(el.querySelector('label[for="starter"]')?.textContent).toContain('Vorspeise *');
    choose('menu', '2');
    await submit();
    expect(api.post).not.toHaveBeenCalled();
    expect(el.querySelector('#starter-error')).not.toBeNull();

    choose('starter', '5');
    await submit();
    expect(api.post).toHaveBeenCalledWith('/social-events/9/registrations', { starterId: 5, menuId: 2, tableId: null }, undefined);
    expect(el.querySelector('[data-my-choice]')?.textContent?.trim()).toBe('Suppe · Fisch · Tisch 1');
  });

  it('dinner without starters: no starter select', async () => {
    const { el } = await render();

    expect(el.querySelector('#starter')).toBeNull();
  });

  it('sends tableId null for libero', async () => {
    api.post.mockResolvedValue(detail());
    const { choose, submit } = await render();

    choose('menu', '1');
    await submit();

    expect(api.post).toHaveBeenCalledWith('/social-events/9/registrations', { starterId: null, menuId: 1, tableId: null }, undefined);
  });

  it('does not register when the confirmation is declined', async () => {
    confirm.ask.mockResolvedValue(false);
    const { choose, submit } = await render();

    choose('menu', '1');
    await submit();

    expect(api.post).not.toHaveBeenCalled();
  });

  it('without menus no menu select is shown and the form submits', async () => {
    api.get.mockResolvedValue(detail({ menus: [] }));
    api.post.mockResolvedValue(detail());
    const { el, submit } = await render();

    expect(el.querySelector('#menu')).toBeNull();
    await submit();

    expect(api.post).toHaveBeenCalledWith('/social-events/9/registrations', { starterId: null, menuId: null, tableId: null }, undefined);
  });

  it('shows a 422 menu field error under the menu select', async () => {
    api.post.mockRejectedValue(new ApiError(422, 'validation.failed', { menuId: { key: 'social_events.invalid_menu' } }));
    const { el, choose, submit } = await render();

    choose('menu', '1');
    await submit();

    expect(el.querySelector('#menu-error')?.textContent).toContain('Ungültige Menüauswahl.');
  });

  it('disables full tables', async () => {
    const { select } = await render();

    const options = Array.from(select('table').options);
    expect(options.find((o) => o.value === '12')!.disabled).toBe(true);
    expect(options.find((o) => o.value === '11')!.disabled).toBe(false);
  });

  it('locked: shows the message and no form', async () => {
    api.get.mockResolvedValue(detail({}, { isLocked: true }));
    const { el } = await render();

    expect(el.textContent).toContain('Anmeldung geschlossen.');
    expect(el.querySelector('form')).toBeNull();
  });

  it('full: shows the full message and no form', async () => {
    api.get.mockResolvedValue(detail({}, { available: 0 }));
    const { el } = await render();

    expect(el.textContent).toContain('Ausgebucht');
    expect(el.querySelector('form')).toBeNull();
  });

  it('admins see the edit link, members do not', async () => {
    let { el } = await render();
    expect(el.querySelector('a[href="/social-events/9/admin"]')).toBeNull();

    isAdmin.set(true);
    ({ el } = await render());
    expect(el.querySelector('a[href="/social-events/9/admin"]')).not.toBeNull();
  });

  it('shows the not-found message on 404', async () => {
    api.get.mockRejectedValue(new ApiError(404, 'social_events.not_found'));
    const { el } = await render();

    expect(el.textContent).toContain('Anlass nicht gefunden');
  });
  describe('changing the own registration', () => {
    const registered = () => detail({ myRegistration: mine('Fisch', 2) }, { userRegistered: true });

    it('is offered while unlocked, not when locked', async () => {
      api.get.mockResolvedValue(registered());
      let { button } = await render();
      expect(button('Menü / Tisch ändern')).toBeDefined();

      api.get.mockResolvedValue(detail({ myRegistration: mine('Fisch', 2) }, { userRegistered: true, isLocked: true }));
      ({ button } = await render());
      expect(button('Menü / Tisch ändern')).toBeUndefined();
      // locked: greyed out, explains on tap (see the guests block)
      expect(button('Anlass abmelden')!.getAttribute('aria-disabled')).toBe('true');
    });

    it('the button names what can be changed; none without menus and tables', async () => {
      api.get.mockResolvedValue(detail({ myRegistration: mine(null, 2), menus: [] }, { userRegistered: true }));
      let { button } = await render();
      expect(button('Tisch ändern')).toBeDefined();

      api.get.mockResolvedValue(detail({ myRegistration: mine('Fisch', null), tables: [] }, { userRegistered: true }));
      ({ button } = await render());
      expect(button('Menü ändern')).toBeDefined();

      api.get.mockResolvedValue(detail({ myRegistration: mine(null, null), menus: [], tables: [] }, { userRegistered: true }));
      ({ button } = await render());
      expect(button('Menü ändern')).toBeUndefined();
      expect(button('Tisch ändern')).toBeUndefined();
      expect(button('Menü / Tisch ändern')).toBeUndefined();
      expect(button('Anlass abmelden')).toBeDefined();
    });

    it('opens the form prefilled; the own full table stays selectable', async () => {
      api.get.mockResolvedValue(registered());
      const { fixture, el, button, select } = await render();

      button('Menü / Tisch ändern')!.click();
      await fixture.whenStable();

      expect(el.querySelector('form')).not.toBeNull();
      expect(select('menu').value).toBe('2');
      expect(select('table').value).toBe('12');
      expect(Array.from(select('table').options).find((o) => o.value === '12')!.disabled).toBe(false);
      expect(button('Speichern')).toBeDefined();
      expect(button('Anmelden')).toBeUndefined();
    });

    it('opens the form even when the event is full', async () => {
      api.get.mockResolvedValue(detail({ myRegistration: mine('Fisch', 2) }, { userRegistered: true, available: 0 }));
      const { fixture, el, button } = await render();

      button('Menü / Tisch ändern')!.click();
      await fixture.whenStable();

      expect(el.querySelector('form')).not.toBeNull();
      expect(el.textContent).not.toContain('Ausgebucht');
    });

    it('saves with PATCH without a confirmation and shows the read-only view again', async () => {
      api.get.mockResolvedValue(registered());
      api.patch.mockResolvedValue(detail({ myRegistration: mine('Fleisch', 1) }, { userRegistered: true }));
      const { fixture, el, button, choose, submit } = await render();

      button('Menü / Tisch ändern')!.click();
      await fixture.whenStable();
      choose('menu', '1');
      choose('table', '11');
      await submit();

      expect(confirm.ask).not.toHaveBeenCalled();
      expect(api.patch).toHaveBeenCalledWith('/social-events/9/registrations/me', { starterId: null, menuId: 1, tableId: 11 }, undefined);
      expect(notify.success).toHaveBeenCalledWith('social_events.change_saved');
      expect(el.querySelector('form')).toBeNull();
      expect(el.textContent).toContain('Fleisch');
      expect(el.textContent).toContain('Tisch 1');
    });

    it('"Zurück" while editing closes the editor like "Abbrechen" and stays on the page', async () => {
      api.get.mockResolvedValue(registered());
      const { fixture, el, button } = await render();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');

      button('Menü / Tisch ändern')!.click();
      await fixture.whenStable();
      expect(el.querySelector('form')).not.toBeNull();
      // the cancel button is a visible (outline) button, not bare text
      expect(button('Abbrechen')!.getAttribute('data-variant') ?? button('Abbrechen')!.className).toContain('border-border');

      const back = el.querySelector<HTMLElement>('[data-back-link]')!;
      expect(back.tagName).toBe('BUTTON');
      back.click();
      await fixture.whenStable();

      expect(el.querySelector('form')).toBeNull();
      expect(navigate).not.toHaveBeenCalled();
      expect(el.querySelector('[data-back-link]')?.getAttribute('href')).toBe('/?month=2099-06');
    });

    it('cancel discards the changes', async () => {
      api.get.mockResolvedValue(registered());
      const { fixture, el, button, choose, select } = await render();

      button('Menü / Tisch ändern')!.click();
      await fixture.whenStable();
      choose('table', '11');
      button('Abbrechen')!.click();
      await fixture.whenStable();

      expect(el.querySelector('form')).toBeNull();
      expect(api.patch).not.toHaveBeenCalled();
      button('Menü / Tisch ändern')!.click();
      await fixture.whenStable();
      expect(select('table').value).toBe('12');
    });

    it('shows a 422 table error and stays in the form', async () => {
      api.get.mockResolvedValue(registered());
      api.patch.mockRejectedValue(new ApiError(422, 'validation.failed', { tableId: { key: 'social_events.invalid_table' } }));
      const { fixture, el, button, submit } = await render();

      button('Menü / Tisch ändern')!.click();
      await fixture.whenStable();
      await submit();

      expect(el.querySelector('#table-error')?.textContent).toContain('Ungültige Tischauswahl.');
      expect(el.querySelector('form')).not.toBeNull();
    });
  });
  describe('guests of the member', () => {
    const registered = (over: Partial<SocialEventDetailDto> = {}, eventOver: Partial<SocialEventDetailDto['event']> = {}) =>
      detail({ myRegistration: mine('Fisch', 1), ...over }, { userRegistered: true, ...eventOver });
    const maria = { id: 41, name: 'Maria Muster', menuId: 1, menuName: 'Fleisch', tableId: 12, tableNumber: 2, starterId: null, starterName: null };

    afterEach(() => setTestFlavor(null));

    it('a guest needs a starter too when the dinner offers starters', async () => {
      const starters = [{ id: 5, name: 'Suppe' }];
      api.get.mockResolvedValue(registered({ starters }));
      api.post.mockResolvedValue(registered({ starters, myGuests: [{ ...maria, starterId: 5, starterName: 'Suppe' }] }));
      const { fixture, el, button } = await render();
      const set = (id: string, value: string, event = 'input') => {
        const field = el.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)!;
        field.value = value;
        field.dispatchEvent(new Event(event));
      };

      button('Gast hinzufügen')!.click();
      await fixture.whenStable();
      set('guest-first-name', 'Maria');
      set('guest-last-name', 'Muster');
      set('guest-menu', '1', 'change');
      const save = () => el.querySelector<HTMLElement>('[data-guest-form]')!.querySelector<HTMLButtonElement>('button')!;
      save().click();
      await fixture.whenStable();
      expect(api.post).not.toHaveBeenCalled();
      expect(el.querySelector('#guest-starter-error')).not.toBeNull();

      set('guest-starter', '5', 'change');
      await fixture.whenStable();
      save().click();
      await fixture.whenStable();
      expect(api.post).toHaveBeenCalledWith(
        '/social-events/9/registrations/me/guests',
        { firstName: 'Maria', lastName: 'Muster', starterId: 5, menuId: 1, tableId: null },
        undefined,
      );
      expect(el.querySelector('[data-guest]')?.textContent).toContain('Suppe · Fleisch · Tisch 2');
    });

    it('adds a guest with name, menu and table and shows it under "Deine Gäste"', async () => {
      api.get.mockResolvedValue(registered());
      api.post.mockResolvedValue(registered({ myGuests: [maria] }));
      const { fixture, el, button } = await render();
      const type = (id: string, value: string) => {
        const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
      };

      button('Gast hinzufügen')!.click();
      await fixture.whenStable();
      const save = () => el.querySelector<HTMLElement>('[data-guest-form]')!.querySelector<HTMLButtonElement>('button')!;
      // visible labels, not placeholders only
      expect(el.querySelector('label[for="guest-first-name"]')?.textContent).toContain('Vorname');
      expect(el.querySelector('label[for="guest-last-name"]')?.textContent).toContain('Nachname');
      expect(el.querySelector('label[for="guest-menu"]')?.textContent).toContain('Menü');
      expect(el.querySelector('label[for="guest-table"]')?.textContent).toContain('Tisch');
      type('guest-first-name', ' Maria ');
      type('guest-last-name', 'Muster');
      const menu = el.querySelector<HTMLSelectElement>('#guest-menu')!;
      menu.value = '1';
      menu.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      expect(save().disabled).toBe(false);
      save().click();
      await fixture.whenStable();

      expect(api.post).toHaveBeenCalledWith(
        '/social-events/9/registrations/me/guests',
        { firstName: 'Maria', lastName: 'Muster', starterId: null, menuId: 1, tableId: null },
        undefined,
      );
      expect(el.querySelector('[data-guest-form]')).toBeNull();
      expect(notify.success).toHaveBeenCalledWith('social_events.guest_register_success');
      expect(el.querySelector('[data-my-guests]')?.textContent).toContain('Maria Muster');
      expect(el.querySelector('[data-my-guests]')?.textContent).toContain('Tisch 2');
    });

    it('the add button is never disabled: a click on an incomplete guest names the missing fields', async () => {
      api.get.mockResolvedValue(registered());
      const { fixture, el, button } = await render();

      button('Gast hinzufügen')!.click();
      await fixture.whenStable();
      expect(el.querySelector('#guest-first-name-error')).toBeNull();
      const save = el.querySelector<HTMLElement>('[data-guest-form]')!.querySelector<HTMLButtonElement>('button')!;
      expect(save.disabled).toBe(false);
      save.click();
      await fixture.whenStable();

      expect(api.post).not.toHaveBeenCalled();
      expect(el.querySelector('#guest-first-name-error')?.textContent).toContain('Das Feld Vorname ist erforderlich.');
      expect(el.querySelector('#guest-last-name-error')?.textContent).toContain('Das Feld Nachname ist erforderlich.');
      expect(el.querySelector('#guest-menu-error')?.textContent).toContain('Das Feld Menü ist erforderlich.');

      const first = el.querySelector<HTMLInputElement>('#guest-first-name')!;
      first.value = 'Maria';
      first.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      expect(el.querySelector('#guest-first-name-error')).toBeNull();
      expect(el.querySelector('#guest-last-name-error')).not.toBeNull();
    });

    it('guests read like the own line: menu first, then the table', async () => {
      api.get.mockResolvedValue(registered({ myGuests: [maria, { ...maria, id: 42, name: 'Kind Muster', menuName: null, tableId: null, tableNumber: null }] }));
      const { el } = await render();

      const lines = Array.from(el.querySelectorAll('[data-guest] .text-muted-foreground')).map((l) => l.textContent?.trim());
      expect(lines).toEqual(['Fleisch · Tisch 2', 'Kein Wunsch']);
    });

    it('changes menu and table of an own guest; the own full table stays selectable', async () => {
      api.get.mockResolvedValue(registered({ myGuests: [maria] }));
      api.patch.mockResolvedValue(registered({ myGuests: [{ ...maria, menuId: 2, menuName: 'Fisch', tableId: null, tableNumber: null }] }));
      const { fixture, el, button } = await render();
      const change = (id: string, value: string) => {
        const select = el.querySelector<HTMLSelectElement>(`#${id}`)!;
        select.value = value;
        select.dispatchEvent(new Event('change'));
      };

      button('Gast ändern')!.click();
      await fixture.whenStable();
      // while editing: visible labels, no remove button next to "Speichern", no other actions
      expect(el.querySelector('label[for="edit-guest-menu"]')).not.toBeNull();
      expect(button('Gast abmelden')).toBeUndefined();
      expect(button('Gast hinzufügen')).toBeUndefined();
      expect(el.querySelector<HTMLSelectElement>('#edit-guest-menu')!.value).toBe('1');
      expect(el.querySelector<HTMLSelectElement>('#edit-guest-table')!.value).toBe('12');
      expect(el.querySelector<HTMLOptionElement>('#edit-guest-table option[value="12"]')!.disabled).toBe(false);

      change('edit-guest-menu', '2');
      change('edit-guest-table', '');
      await fixture.whenStable();
      Array.from(el.querySelectorAll<HTMLButtonElement>('[data-edit-guest] button')).find((b) => b.textContent?.trim() === 'Speichern')!.click();
      await fixture.whenStable();

      expect(api.patch).toHaveBeenCalledWith('/social-events/9/registrations/me/guests/41', { starterId: null, menuId: 2, tableId: null }, undefined);
      expect(notify.success).toHaveBeenCalledWith('social_events.guest_change_saved', { name: 'Maria Muster' });
      expect(el.querySelector('[data-edit-guest]')).toBeNull();
      expect(el.querySelector('[data-my-guests]')?.textContent).toContain('Fisch');
      expect(el.querySelector('[data-my-guests]')?.textContent).toContain('Kein Wunsch');
    });

    it('cancel closes the guest editor without saving', async () => {
      api.get.mockResolvedValue(registered({ myGuests: [maria] }));
      const { fixture, el, button } = await render();

      button('Gast ändern')!.click();
      await fixture.whenStable();
      button('Abbrechen')!.click();
      await fixture.whenStable();

      expect(el.querySelector('[data-edit-guest]')).toBeNull();
      expect(api.patch).not.toHaveBeenCalled();
    });

    it('saving a guest without a menu names the missing menu instead of sending', async () => {
      api.get.mockResolvedValue(registered({ myGuests: [{ ...maria, menuId: null, menuName: null }] }));
      const { fixture, el, button } = await render();

      button('Gast ändern')!.click();
      await fixture.whenStable();
      expect(el.querySelector('#edit-guest-menu-error')).toBeNull();
      button('Speichern')!.click();
      await fixture.whenStable();

      expect(api.patch).not.toHaveBeenCalled();
      expect(el.querySelector('#edit-guest-menu-error')?.textContent).toContain('Das Feld Menü ist erforderlich.');
    });

    it('removes an own guest after confirming', async () => {
      api.get.mockResolvedValue(registered({ myGuests: [maria] }));
      api.delete.mockResolvedValue(registered());
      const { fixture, el, button } = await render();

      button('Gast abmelden')!.click();
      await fixture.whenStable();

      expect(confirm.ask).toHaveBeenCalledWith('Maria Muster abmelden?', { danger: true });
      expect(api.delete).toHaveBeenCalledWith('/social-events/9/registrations/me/guests/41', undefined);
      expect(notify.success).toHaveBeenCalledWith('social_events.guest_removed', { name: 'Maria Muster' });
      expect(el.querySelector('[data-my-guests]')).toBeNull();
    });

    it('unregistering names the guests that are removed too', async () => {
      api.get.mockResolvedValue(registered({ myGuests: [maria] }));
      api.delete.mockResolvedValue(detail());
      const { fixture, button } = await render();

      button('Anlass abmelden')!.click();
      await fixture.whenStable();

      expect(confirm.ask).toHaveBeenCalledWith('Abmelden? Gäste (Maria Muster) auch.', { danger: true });
    });

    it('locked and registered: notice; "Anlass abmelden" greyed out and explains on tap; no change button', async () => {
      api.get.mockResolvedValue(registered({}, { isLocked: true }));
      const inform = confirm.inform;
      const { fixture, el, button } = await render();

      expect(el.querySelector('[data-registration] [data-locked]')?.textContent).toContain('Anmeldung geschlossen.');
      expect(button('Menü / Tisch ändern')).toBeUndefined();
      const unregister = button('Anlass abmelden')!;
      expect(unregister.getAttribute('aria-disabled')).toBe('true');
      unregister.click();
      await fixture.whenStable();
      expect(inform).toHaveBeenCalledWith('Abmelden nicht mehr möglich', 'Die Anmeldung ist geschlossen. Du bist weiterhin angemeldet.', 'Verstanden');
      expect(api.delete).not.toHaveBeenCalled();
    });

    it('locked: guests are listed but cannot be added or removed', async () => {
      api.get.mockResolvedValue(registered({ myGuests: [maria] }, { isLocked: true }));
      const { el, button } = await render();

      expect(el.querySelector('[data-my-guests]')?.textContent).toContain('Maria Muster');
      expect(el.querySelector('[data-guest] button')).toBeNull();
      expect(button('Gast hinzufügen')).toBeUndefined();
    });

    it('no "Gast hinzufügen" when the event is full, but a note says why', async () => {
      api.get.mockResolvedValue(registered({}, { available: 0 }));
      const { el, button } = await render();

      expect(button('Gast hinzufügen')).toBeUndefined();
      expect(el.querySelector('[data-no-guest-places]')?.textContent).toContain('Keine Plätze mehr für Gäste.');
    });

    it('no "Gast hinzufügen" when the flavour has no guests', async () => {
      setTestFlavor({ ...ACTIVE_FLAVOR, features: { ...ACTIVE_FLAVOR.features, guests: false } });
      api.get.mockResolvedValue(registered());
      const { button } = await render();

      expect(button('Gast hinzufügen')).toBeUndefined();
      expect(button('Menü / Tisch ändern')).toBeDefined();
    });

    it('no "no places for guests" note when the flavour has no guests', async () => {
      setTestFlavor({ ...ACTIVE_FLAVOR, features: { ...ACTIVE_FLAVOR.features, guests: false } });
      api.get.mockResolvedValue(registered({}, { available: 0 }));
      const { el } = await render();

      expect(el.querySelector('[data-no-guest-places]')).toBeNull();
    });
  });
});
