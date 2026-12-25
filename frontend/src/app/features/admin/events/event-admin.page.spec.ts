import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ApiClient, ApiError } from '../../../core/api/api-client';
import { AdminGuestDto, AdminRegistrationDto, EventAdminDto } from '../../../core/api/generated';
import { ConfirmService } from '../../../core/feedback/confirm.service';
import { Notify } from '../../../core/feedback/notify';
import { formatDateTime } from '../../../core/format/dates';
import { I18n } from '../../../core/i18n/i18n';
import { EventAdminPage } from './event-admin.page';
import { amigosFlavor, provideTestFlavor, setTestFlavor } from '../../../core/flavor/testing';

function reg(userId: number, name: string, male: boolean, state: 'registered' | 'waitlist', comment = ''): AdminRegistrationDto {
  return { userId, name, male, state, comment, registeredAt: '2099-05-01T10:30:00', rfeg: null, memberNumber: null, cart: false, birdiePool: false };
}

function guest(id: number, firstName: string, male: boolean): AdminGuestDto {
  return { id, firstName, lastName: 'Guest', male, email: `${firstName.toLowerCase()}@example.com`, handicap: 12.4, comment: 'Gast-Notiz', registeredAt: '2099-05-02T08:00:00', birdiePool: false };
}

function dto(over: Partial<EventAdminDto> = {}, eventOver: Partial<EventAdminDto['event']> = {}): EventAdminDto {
  return {
    event: { id: 3, name: 'Frühlingscup', date: '2099-06-01', capacity: 10, joined: 2, waitlist: 2, available: 8, isLocked: false, manuallyLocked: false, userState: 'none', carts: null, cartsAvailable: null, description: null, socialEventId: null, startTime: null, location: null, handicapRelevant: true, birdiePar: null, hasRules: false, photosUrl: null, ...eventOver },
    mixed: false,
    description: 'Beschreibung X',
    priceMembers: 'CHF 50',
    priceGuests: null,
    registrationClose: '2099-05-30T12:00:00',
    startTime: null, location: null, handicapRelevant: true,
    registrations: [
      reg(11, 'Anna', true, 'registered', 'c1'),
      reg(12, 'Berta', false, 'registered'),
      reg(13, 'Carl', true, 'waitlist'),
      reg(14, 'Dora', false, 'waitlist'),
    ],
    guests: [guest(5, 'Gus', true), guest(6, 'Gina', false)],
    availableUsers: [{ id: 20, displayName: 'Egon' }],
    socialEvent: null,
    ...over,
  };
}

describe('EventAdminPage', () => {
  let api: Record<'get' | 'put' | 'post' | 'patch' | 'delete', ReturnType<typeof vi.fn>>;
  let confirm: { ask: ReturnType<typeof vi.fn>; inform: ReturnType<typeof vi.fn> };
  let notify: { success: ReturnType<typeof vi.fn> };
  let navigate: ReturnType<typeof vi.spyOn>;

  afterEach(() => setTestFlavor(null));

  beforeEach(() => {
    api = { get: vi.fn().mockResolvedValue(dto()), put: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    confirm = { ask: vi.fn().mockResolvedValue(true), inform: vi.fn().mockResolvedValue(undefined) };
    notify = { success: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTestFlavor(),
        { provide: ApiClient, useValue: api },
        { provide: ConfirmService, useValue: confirm },
        { provide: Notify, useValue: notify },
      ],
    });
    TestBed.inject(I18n).use('de', {
      nav: { back: 'Zurück' },
      validation: { required: 'Das Feld :field ist erforderlich.' },
      events: {
        cart: 'Cart', carts: 'Carts', carts_available: ':available von :total frei', take_cart: 'Cart reservieren', return_cart: 'Cart zurückgeben', no_dinner: 'Kein gesellschaftlicher Anlass zu diesem Turnier.', change: 'Ändern', remove_registration: 'Aus dem Turnier entfernen',
        name: 'Name', date: 'Datum', max_participants: 'Max. Teilnehmer', play_together: 'Gemischt', description: 'Beschreibung',
        price_members: 'Preis für Mitglieder', price_guests: 'Preis für Gäste', registration_close: 'Anmeldeschluss', save: 'Speichern',
        lock: 'Sperren', unlock: 'Entsperren', lock_confirm: 'Termin sperren?', unlock_confirm: 'Termin entsperren?',
        delete: 'Löschen', delete_confirm_short: 'Termin definitiv löschen?', export: 'Exportieren', participants: 'Teilnehmer',
        waitlist: 'Warteliste', male: 'Herren', female: 'Damen', comment: 'Kommentar', unregister: 'Abmelden',
        unregister_user_confirm: ':name abmelden?', register: 'Anmelden', comment_update_success: 'Kommentar aktualisiert',
        update_success: 'Anlass aktualisiert', delete_success: 'Anlass gelöscht', registration_success: 'Angemeldet',
        unregistration_success: 'Abgemeldet', lock_success: 'Gesperrt', unlock_success: 'Entsperrt', not_found: 'Anlass nicht gefunden',
        registrations: 'Anmeldungen', no_participants: 'Noch keine Anmeldungen.', edit_comment: 'Kommentar bearbeiten',
        add_member: 'Mitglied hinzufügen', search_member: 'Mitglied suchen', no_member_found: 'Kein Mitglied gefunden.',
        more_matches: ':count weitere Treffer', all_members_registered: 'Alle Mitglieder sind bereits angemeldet.', locked: 'Gesperrt',
      },
      actions: { cancel: 'Abbrechen' },
      auth: { not_registered: 'Nicht angemeldet', register_user: ':username anmelden?', register_user_waitlist: ':username auf die Warteliste setzen?' },
      guests: { title: 'Gäste', handicap: 'Handicap', add: 'Gast hinzufügen', edit: 'Gast bearbeiten', delete_confirm: 'Gast definitiv löschen?', delete_success: 'Gast gelöscht' },
      social_events: { edit: 'Gesellschaftlichen Anlass bearbeiten', new: 'Neuer gesellschaftlicher Anlass' },
      navigation: { home: 'Startseite' },
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  async function render() {
    const fixture = TestBed.createComponent(EventAdminPage);
    fixture.componentRef.setInput('id', '3');
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    // Headings end with the count, e.g. "Herren (1)"; `title` is compared without it.
    const group = (title: string) =>
      Array.from(el.querySelectorAll<HTMLElement>('[data-group]')).find(
        (g) => g.querySelector('h3')?.textContent?.replace(/\s*\(\d+\)\s*$/, '').trim() === title,
      );
    const row = (name: string) =>
      Array.from(el.querySelectorAll<HTMLElement>('[data-row]')).find((r) => r.textContent?.includes(name))!;
    const buttonIn = (root: ParentNode, text: string) =>
      Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === text) as HTMLButtonElement;
    const iconIn = (root: ParentNode, label: string) => root.querySelector<HTMLElement>(`[aria-label="${label}"]`)!;
    const addMember = () => el.querySelector<HTMLElement>('[data-add-member]')!;
    const click = async (button: HTMLElement) => {
      button.click();
      await fixture.whenStable();
    };
    const type = (input: HTMLInputElement, value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const pick = async (query: string) => {
      type(el.querySelector<HTMLInputElement>('[data-member-search]')!, query);
      await fixture.whenStable();
      await click(el.querySelector<HTMLElement>('[data-add-member] [data-match]')!);
    };
    return { fixture, el, group, row, buttonIn, iconIn, addMember, click, type, pick };
  }

  it('without a dinner a clear box offers to create one for this tournament', async () => {
    const { el } = await render();

    expect(el.querySelector('[data-no-dinner]')?.textContent).toContain('Kein gesellschaftlicher Anlass');
    expect(el.querySelector('[data-no-dinner] a')?.getAttribute('href')).toBe('/social-events/new?tournamentId=3');
  });

  it('layout: adding a member before the registrations, the form collapsed, deleting only in its own section at the end', async () => {
    const { el } = await render();
    const order = Array.from(el.querySelectorAll('[data-add-member], [data-registrations], [data-edit-event], [data-danger-zone]')).map(
      (n) => ['data-add-member', 'data-registrations', 'data-edit-event', 'data-danger-zone'].find((a) => n.hasAttribute(a)),
    );

    expect(order).toEqual(['data-add-member', 'data-registrations', 'data-edit-event', 'data-danger-zone']);
    expect((el.querySelector('[data-edit-event]') as HTMLDetailsElement).open).toBe(false);
    expect(el.querySelector('app-page-header')?.textContent).not.toContain('Löschen');
    expect(el.querySelector('[data-danger-zone] button')?.textContent?.trim()).toBe('Löschen');
  });

  it('separate genders: four groups with the right members, registered-at and the event data', async () => {
    const { el, group, row } = await render();

    expect(api.get).toHaveBeenCalledWith('/events/3/admin', expect.anything());
    expect(el.querySelector('h1')?.textContent).toContain('Frühlingscup');
    const names = (title: string) => Array.from(group(title)!.querySelectorAll('[data-row]')).map((r) => r.querySelector('[data-name]')?.textContent?.trim());
    expect(names('Herren')).toEqual(['Anna']);
    expect(names('Damen')).toEqual(['Berta']);
    expect(names('Herren – Warteliste')).toEqual(['Carl']);
    expect(names('Damen – Warteliste')).toEqual(['Dora']);
    expect(group('Teilnehmer')).toBeUndefined();
    // short time on the right, the full date in the tooltip
    expect(row('Anna').querySelector('[data-registered-at]')?.textContent?.trim()).toMatch(/^01\.05\.\s+10:30$/);
    expect(row('Anna').querySelector('[data-registered-at]')?.getAttribute('title')).toBe(formatDateTime('2099-05-01T10:30:00', 'de'));
    expect(row('Anna').querySelectorAll('button')).toHaveLength(1);
    expect(group('Herren')!.querySelector('h3')?.textContent).toContain('(1)');
    expect(row('Anna').querySelector('[data-comment]')?.textContent).toContain('c1');
    expect(row('Anna').querySelector('input')).toBeNull();
    expect(el.querySelector<HTMLInputElement>('#name')!.value).toBe('Frühlingscup');
  });

  it('mixed: two groups, participants and waitlist', async () => {
    api.get.mockResolvedValue(dto({ mixed: true }));
    const { el, group } = await render();

    expect(group('Teilnehmer')!.querySelectorAll('[data-row]')).toHaveLength(2);
    expect(group('Warteliste')!.querySelectorAll('[data-row]')).toHaveLength(2);
    expect(group('Herren')).toBeUndefined();
    expect(el.querySelectorAll('[data-guest-group]')).toHaveLength(1);
  });

  it('registers a member found via the search with a comment after confirming, and shows the returned DTO', async () => {
    api.post.mockResolvedValue(dto({ availableUsers: [], registrations: [reg(20, 'Egon', true, 'registered', 'hi')] }));
    const { el, addMember, buttonIn, click, type, pick } = await render();

    await pick('eg');
    expect(addMember().querySelector('[data-selected]')?.textContent).toContain('Egon');
    type(addMember().querySelector<HTMLInputElement>('input[aria-label="Kommentar"]')!, 'hi');
    await click(buttonIn(addMember(), 'Anmelden'));

    expect(confirm.ask).toHaveBeenCalledWith('Egon anmelden?');
    expect(api.post).toHaveBeenCalledWith('/events/3/registrations/20', { comment: 'hi', cart: false, birdiePool: false }, undefined);
    expect(notify.success).toHaveBeenCalledWith('events.registration_success');
    expect(addMember().textContent).toContain('Alle Mitglieder sind bereits angemeldet.');
    expect(el.querySelector('[data-row]')?.textContent).toContain('Egon');
  });

  it('member search: no list before typing, at most 8 matches plus a "more" hint, and a no-match message', async () => {
    const many = Array.from({ length: 11 }, (_, i) => ({ id: 100 + i, displayName: `Muster ${i}` }));
    api.get.mockResolvedValue(dto({ availableUsers: [...many, { id: 20, displayName: 'Egon' }] }));
    const { fixture, addMember, type } = await render();
    const search = addMember().querySelector<HTMLInputElement>('[data-member-search]')!;

    expect(addMember().querySelectorAll('[data-match]')).toHaveLength(0);
    type(search, 'must');
    await fixture.whenStable();
    expect(addMember().querySelectorAll('[data-match]')).toHaveLength(8);
    expect(addMember().textContent).toContain('3 weitere Treffer');

    type(search, 'zzz');
    await fixture.whenStable();
    expect(addMember().querySelectorAll('[data-match]')).toHaveLength(0);
    expect(addMember().textContent).toContain('Kein Mitglied gefunden.');
  });

  it('member search: Enter picks the first match; cancelling the selection returns to the search', async () => {
    const { fixture, addMember, iconIn, click, type } = await render();
    const search = addMember().querySelector<HTMLInputElement>('[data-member-search]')!;

    type(search, 'egon');
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await fixture.whenStable();
    expect(addMember().querySelector('[data-selected]')?.textContent).toContain('Egon');

    await click(iconIn(addMember(), 'Abbrechen'));
    expect(addMember().querySelector('[data-selected]')).toBeNull();
    expect(addMember().querySelector('[data-member-search]')).not.toBeNull();
  });

  it('asks about the waitlist when no spot is free', async () => {
    api.get.mockResolvedValue(dto({}, { available: 0 }));
    api.post.mockResolvedValue(dto());
    const { addMember, buttonIn, click, pick } = await render();

    await pick('egon');
    await click(buttonIn(addMember(), 'Warteliste'));

    expect(confirm.ask).toHaveBeenCalledWith('Egon auf die Warteliste setzen?');
  });

  it('does not register when the confirmation is cancelled', async () => {
    confirm.ask.mockResolvedValue(false);
    const { addMember, buttonIn, click, pick } = await render();

    await pick('egon');
    await click(buttonIn(addMember(), 'Anmelden'));

    expect(api.post).not.toHaveBeenCalled();
    expect(addMember().querySelector('[data-selected]')?.textContent).toContain('Egon');
  });

  describe('carts', () => {
    const withCarts = (available: number, regs = dto().registrations) => dto({ registrations: regs }, { carts: 2, cartsAvailable: available });

    it('no cart controls when the tournament offers none', async () => {
      const { el } = await render();

      expect(el.querySelector('[data-cart-toggle]')).toBeNull();
      expect(el.querySelector('[data-carts]')).toBeNull();
    });

    it('shows free carts, the cart badge, and toggles a cart per registration', async () => {
      const anna = { ...reg(11, 'Anna', true, 'registered', 'c1'), cart: true };
      api.get.mockResolvedValue(withCarts(1, [anna, reg(12, 'Berta', false, 'registered')]));
      api.put.mockResolvedValue(withCarts(0, [anna, { ...reg(12, 'Berta', false, 'registered'), cart: true }]));
      const { el, row, buttonIn, click } = await render();

      expect(el.querySelector('[data-carts]')?.textContent).toContain('1 von 2 frei');
      expect(row('Anna').querySelector('[data-cart-badge]')).not.toBeNull();
      await click(buttonIn(row('Berta'), 'Ändern'));
      await click(buttonIn(row('Berta'), 'Cart reservieren'));

      expect(api.put).toHaveBeenCalledWith('/events/3/registrations/12/cart', { cart: true }, undefined);
      expect(row('Berta').querySelector('[data-cart-badge]')).not.toBeNull();
    });

    it('taking a cart is disabled when none are left, giving one back is not', async () => {
      const anna = { ...reg(11, 'Anna', true, 'registered', 'c1'), cart: true };
      api.get.mockResolvedValue(withCarts(0, [anna, reg(12, 'Berta', false, 'registered')]));
      const { row, buttonIn, click } = await render();

      await click(buttonIn(row('Berta'), 'Ändern'));
      expect(buttonIn(row('Berta'), 'Cart reservieren').disabled).toBe(true);
      await click(buttonIn(row('Anna'), 'Ändern'));
      expect(buttonIn(row('Anna'), 'Cart zurückgeben').disabled).toBe(false);
    });

    it('adds a member with a cart', async () => {
      api.get.mockResolvedValue(withCarts(2));
      api.post.mockResolvedValue(withCarts(1));
      const { fixture, addMember, buttonIn, click, pick } = await render();

      await pick('egon');
      const box = addMember().querySelector<HTMLInputElement>('[data-add-cart]')!;
      box.checked = true;
      box.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      await click(buttonIn(addMember(), 'Anmelden'));

      expect(api.post).toHaveBeenCalledWith('/events/3/registrations/20', { comment: '', cart: true, birdiePool: false }, undefined);
    });
  });

  describe('birdie pool', () => {
    const withPool = (regs = dto().registrations, guests = dto().guests) => dto({ registrations: regs, guests }, { birdiePar: 3 });

    it('no pool: no badge, count, toggle or checkbox', async () => {
      const { el, addMember, pick } = await render();
      await pick('egon');

      expect(el.querySelector('[data-birdie-count]')).toBeNull();
      expect(addMember().querySelector('[data-add-birdie]')).toBeNull();
      expect(el.querySelector('[data-guest-birdie]')).toBeNull();
    });

    it('counts members and guests in the pool, shows the badge and toggles a member', async () => {
      const anna = { ...reg(11, 'Anna', true, 'registered', 'c1'), birdiePool: true };
      const berta = reg(12, 'Berta', false, 'registered');
      api.get.mockResolvedValue(withPool([anna, berta]));
      api.put.mockResolvedValue(withPool([anna, { ...berta, birdiePool: true }]));
      const { el, row, buttonIn, click } = await render();

      expect(el.querySelector('[data-birdie-count]')?.textContent).toContain('events.birdie_count');
      expect(row('Anna').querySelector('[data-birdie-badge]')).not.toBeNull();
      expect(row('Berta').querySelector('[data-birdie-badge]')).toBeNull();
      await click(buttonIn(row('Berta'), 'Ändern'));
      await click(row('Berta').querySelector<HTMLButtonElement>('[data-birdie-toggle]')!);

      expect(api.put).toHaveBeenCalledWith('/events/3/registrations/12/birdie-pool', { birdiePool: true }, undefined);
      expect(row('Berta').querySelector('[data-birdie-badge]')).not.toBeNull();
    });

    it('adds a member with the pool and ticks a guest in', async () => {
      api.get.mockResolvedValue(withPool());
      api.post.mockResolvedValue(withPool());
      api.put.mockResolvedValue(withPool());
      const { fixture, el, addMember, buttonIn, click, pick } = await render();

      await pick('egon');
      const box = addMember().querySelector<HTMLInputElement>('[data-add-birdie]')!;
      box.checked = true;
      box.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      await click(buttonIn(addMember(), 'Anmelden'));
      expect(api.post).toHaveBeenCalledWith('/events/3/registrations/20', { comment: '', cart: false, birdiePool: true }, undefined);

      const guestBox = el.querySelector<HTMLInputElement>('[data-guest-birdie]')!;
      guestBox.checked = true;
      guestBox.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      expect(api.put).toHaveBeenCalledWith(`/events/3/guests/${dto().guests[0].id}/birdie-pool`, { birdiePool: true }, undefined);
    });
  });

  describe('rules PDF', () => {
    const pick = async (fixture: { whenStable: () => Promise<unknown> }, el: HTMLElement, file: File) => {
      const input = el.querySelector<HTMLInputElement>('[data-rules-file]')!;
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };

    it('uploads the picked PDF as form data at once; then shows it with "entfernen"', async () => {
      api.post.mockResolvedValue(dto({}, { hasRules: true }));
      const { fixture, el } = await render();
      expect(el.querySelector('[data-rules-open]')).toBeNull();

      await pick(fixture, el, new File(['%PDF-1'], 'regeln.pdf', { type: 'application/pdf' }));

      const [path, body] = api.post.mock.calls.at(-1)!;
      expect(path).toBe('/events/3/rules');
      expect((body as FormData).get('file')).toBeInstanceOf(File);
      expect(notify.success).toHaveBeenCalledWith('events.rules_uploaded');
      expect(el.querySelector('[data-rules-open]')?.getAttribute('href')).toBe('/api/events/3/rules');
      expect(el.querySelector('[data-rules-remove]')).not.toBeNull();
    });

    it('a refused file (no PDF, too large) is explained in a dialog, not a toast', async () => {
      api.post.mockRejectedValue(new ApiError(422, 'validation.failed', { file: { key: 'events.rules_not_pdf', params: { max: 10 } } }));
      const { fixture, el } = await render();

      await pick(fixture, el, new File(['PK'], 'regeln.docx'));

      expect(confirm.inform).toHaveBeenCalledWith('events.rules', 'events.rules_not_pdf', expect.anything());
      expect(notify.success).not.toHaveBeenCalled();
    });

    it('removes after confirming', async () => {
      api.get.mockResolvedValue(dto({}, { hasRules: true }));
      api.delete.mockResolvedValue(dto({}, { hasRules: false }));
      const { el, click } = await render();

      await click(el.querySelector<HTMLButtonElement>('[data-rules-remove]')!);

      expect(confirm.ask).toHaveBeenCalledWith('events.rules_remove_confirm', { danger: true });
      expect(api.delete).toHaveBeenCalledWith('/events/3/rules', undefined);
      expect(el.querySelector('[data-rules-open]')).toBeNull();
    });
  });

  it('unregisters after confirming with the name', async () => {
    api.delete.mockResolvedValue(dto({ registrations: [] }));
    const { el, row, buttonIn, click } = await render();

    // removing sits in the row's edit area, not as a red icon next to every name
    expect(buttonIn(row('Anna'), 'Aus dem Turnier entfernen')).toBeUndefined();
    await click(buttonIn(row('Anna'), 'Ändern'));
    await click(buttonIn(row('Anna'), 'Aus dem Turnier entfernen'));

    expect(confirm.ask).toHaveBeenCalledWith('Anna abmelden?', { danger: true });
    expect(api.delete).toHaveBeenCalledWith('/events/3/registrations/11', undefined);
    expect(el.querySelectorAll('[data-row]')).toHaveLength(0);
  });

  it('saves a registration comment without confirming', async () => {
    api.patch.mockResolvedValue(dto());
    const { row, buttonIn, click, type } = await render();

    await click(buttonIn(row('Anna'), 'Ändern'));
    const input = row('Anna').querySelector('input')!;
    expect(input.value).toBe('c1');
    type(input, 'neu');
    await click(buttonIn(row('Anna'), 'Speichern'));

    expect(confirm.ask).not.toHaveBeenCalled();
    expect(api.patch).toHaveBeenCalledWith('/events/3/registrations/11', { comment: 'neu' }, undefined);
    expect(notify.success).toHaveBeenCalledWith('events.comment_update_success');
    expect(row('Anna').querySelector('input')).toBeNull();
  });

  it('cancelling a comment edit discards the draft', async () => {
    const { row, buttonIn, click, type } = await render();

    await click(buttonIn(row('Anna'), 'Ändern'));
    type(row('Anna').querySelector('input')!, 'verworfen');
    await click(buttonIn(row('Anna'), 'Abbrechen'));

    expect(row('Anna').querySelector('input')).toBeNull();
    expect(row('Anna').textContent).toContain('c1');
    await click(buttonIn(row('Anna'), 'Ändern'));
    expect(row('Anna').querySelector('input')!.value).toBe('c1');
    expect(api.patch).not.toHaveBeenCalled();
  });

  it('lock confirms, calls the API and re-renders from the returned DTO; unlock does the reverse', async () => {
    api.put.mockResolvedValue(dto({}, { isLocked: true }));
    api.delete.mockResolvedValue(dto());
    const { el, buttonIn, click } = await render();

    await click(buttonIn(el, 'Sperren'));
    expect(confirm.ask).toHaveBeenCalledWith('Termin sperren?');
    expect(api.put).toHaveBeenCalledWith('/events/3/lock', undefined, undefined);
    expect(buttonIn(el, 'Sperren')).toBeUndefined();

    await click(buttonIn(el, 'Entsperren'));
    expect(confirm.ask).toHaveBeenLastCalledWith('Termin entsperren?');
    expect(api.delete).toHaveBeenCalledWith('/events/3/lock', undefined);
    expect(buttonIn(el, 'Sperren')).toBeDefined();
  });

  it('deletes the event after a danger confirmation and goes home', async () => {
    api.delete.mockResolvedValue(undefined);
    const { el, buttonIn, click } = await render();

    await click(buttonIn(el, 'Löschen'));

    expect(confirm.ask).toHaveBeenCalledWith('Termin definitiv löschen?', { danger: true });
    expect(api.delete).toHaveBeenCalledWith('/events/3', undefined);
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('export is a plain download link', async () => {
    const { el } = await render();

    const link = el.querySelector<HTMLAnchorElement>('a[download]')!;
    expect(link.getAttribute('href')).toBe('/api/events/3/export');
    expect(link.textContent).toContain('Exportieren');
    expect(api.get).toHaveBeenCalledTimes(1);
  });

  it('keeps unsaved event form edits when another action refreshes the DTO', async () => {
    // The returned DTO also carries a changed form value (e.g. edited elsewhere in the meantime).
    api.put.mockResolvedValue(dto({ priceMembers: 'CHF 60' }, { isLocked: true }));
    const { el, buttonIn, click, type } = await render();

    type(el.querySelector<HTMLInputElement>('#name')!, 'Ungespeichert');
    await click(buttonIn(el, 'Sperren'));

    expect(api.put).toHaveBeenCalledWith('/events/3/lock', undefined, undefined);
    expect(buttonIn(el, 'Entsperren')).toBeDefined();
    expect(el.querySelector<HTMLInputElement>('#name')!.value).toBe('Ungespeichert');
    expect(el.querySelector<HTMLInputElement>('#priceMembers')!.value).toBe('CHF 50');
  });

  it('saves the event form with the update body', async () => {
    api.put.mockResolvedValue(dto());
    const { fixture, el, type } = await render();

    type(el.querySelector<HTMLInputElement>('#name')!, 'Neuer Name');
    el.querySelector('app-event-form form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();

    expect(api.put).toHaveBeenCalledWith(
      '/events/3',
      { name: 'Neuer Name', capacity: 10, mixed: false, description: 'Beschreibung X', priceMembers: 'CHF 50', priceGuests: null, registrationClose: '2099-05-30T12:00', carts: null, startTime: null, location: null, handicapRelevant: true, birdiePar: null, photosUrl: null },
      undefined,
    );
    expect(notify.success).toHaveBeenCalledWith('events.update_success');
  });

  it('shows 422 errors of the event form', async () => {
    api.put.mockRejectedValue(new ApiError(422, 'validation.failed', { name: { key: 'validation.required' } }));
    const { fixture, el } = await render();

    el.querySelector('app-event-form form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();

    expect(el.querySelector('#name-error')?.textContent).toContain('Das Feld Name ist erforderlich.');
  });

  it('lists guests split by gender with edit link, add link and delete', async () => {
    api.delete.mockResolvedValue(undefined);
    const { fixture, el, iconIn, click } = await render();

    const gus = Array.from(el.querySelectorAll<HTMLElement>('[data-guest]')).find((g) => g.textContent?.includes('Gus'))!;
    expect(gus.textContent).toContain('gus@example.com');
    expect(gus.textContent).toContain('Handicap: 12.4');
    expect(gus.textContent).toContain('Gast-Notiz');
    expect(gus.querySelector('a')?.getAttribute('href')).toBe('/events/3/guests/5/edit');
    expect(el.querySelector('a[href="/events/3/guests/new"]')?.textContent).toContain('Gast hinzufügen');
    expect(el.querySelectorAll('[data-guest-group]')).toHaveLength(2);

    await click(iconIn(gus, 'Löschen'));
    await fixture.whenStable();

    expect(confirm.ask).toHaveBeenCalledWith('Gast definitiv löschen?', { danger: true });
    expect(api.delete).toHaveBeenCalledWith('/events/3/guests/5', undefined);
    expect(notify.success).toHaveBeenCalledWith('guests.delete_success');
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('links to the social event or offers to create one', async () => {
    const { el } = await render();
    expect(el.querySelector('a[href="/social-events/new?tournamentId=3"]')?.textContent).toContain('Neuer gesellschaftlicher Anlass');

  });

  it('links to the linked social event administration', async () => {
    api.get.mockResolvedValue(dto({
      socialEvent: { id: 9, tournamentId: 3, name: 'Abendessen', date: '2099-06-01', isLocked: false, totalCapacity: 20, registered: 5, available: 15, userRegistered: false },
    }));
    const { el } = await render();

    const link = el.querySelector('a[href="/social-events/9/admin"]');
    expect(link?.textContent).toContain('Abendessen');
    expect(link?.textContent).toContain('Gesellschaftlichen Anlass bearbeiten');
    expect(el.querySelector('a[href^="/social-events/new"]')).toBeNull();
  });

  it('shows the not-found message on 404', async () => {
    api.get.mockRejectedValue(new ApiError(404, 'events.not_found'));
    const { el } = await render();

    expect(el.textContent).toContain('Anlass nicht gefunden');
  });

  it('Amigos: no guest section and no social-event link', async () => {
    setTestFlavor(amigosFlavor);
    const fixture = TestBed.createComponent(EventAdminPage);
    fixture.componentRef.setInput('id', '3');
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('[data-guests]')).toBeNull();
    expect(el.querySelector('a[href^="/social-events"]')).toBeNull();
    expect(el.querySelector('#capacity')).not.toBeNull();
  });
});
