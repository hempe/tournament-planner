import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ApiClient, ApiError } from '../../../core/api/api-client';
import { SocialEventAdminDto } from '../../../core/api/generated';
import { AppErrorHandler } from '../../../core/errors/app-error-handler';
import { ConfirmService } from '../../../core/feedback/confirm.service';
import { Notify } from '../../../core/feedback/notify';
import { I18n } from '../../../core/i18n/i18n';
import { SocialEventAdminPage } from './social-event-admin.page';

function dto(over: Partial<SocialEventAdminDto> = {}, eventOver: Partial<SocialEventAdminDto['event']> = {}): SocialEventAdminDto {
  return {
    event: { id: 4, tournamentId: 3, name: 'Dinner', date: '2099-06-01', isLocked: false, totalCapacity: 18, registered: 2, available: 16, userRegistered: false, ...eventOver },
    description: 'Beschreibung X',
    registrationClose: '2099-05-30T12:00:00',
    menus: 'Fleisch, Fisch',
    tables: '10, 8',
    menuOptions: [{ id: 1, name: 'Fleisch' }, { id: 2, name: 'Fisch' }],
    tableOptions: [
      { id: 1, number: 1, capacity: 10, available: 9 },
      { id: 2, number: 2, capacity: 8, available: 0 },
    ],
    registrations: [
      { id: 21, name: 'Anna Muster', email: null, isGuest: false, menuId: 1, menuName: 'Fleisch', tableId: 1, tableNumber: 1, guestOf: null, starterId: null, starterName: null },
      { id: 22, name: 'Gus Guest', email: 'gus@example.com', isGuest: true, menuId: null, menuName: null, tableId: null, tableNumber: null, guestOf: null, starterId: null, starterName: null },
    ],
    availableUsers: [{ id: 30, displayName: 'Egon Beispiel' }],
    starters: '',
    starterOptions: [],
    ...over,
  };
}

/** Row actions with a visible label (no icon-only buttons). */
const byText = (root: ParentNode, text: string): HTMLElement =>
  Array.from(root.querySelectorAll<HTMLElement>('button')).find((b) => b.textContent?.trim() === text)!;

describe('SocialEventAdminPage', () => {
  let api: Record<'get' | 'put' | 'post' | 'patch' | 'delete', ReturnType<typeof vi.fn>>;
  let confirm: { ask: ReturnType<typeof vi.fn> };
  let notify: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    api = { get: vi.fn().mockResolvedValue(dto()), put: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    confirm = { ask: vi.fn().mockResolvedValue(true) };
    notify = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ApiClient, useValue: api },
        { provide: ConfirmService, useValue: confirm },
        { provide: Notify, useValue: notify },
        { provide: ErrorHandler, useClass: AppErrorHandler },
      ],
    });
    TestBed.inject(I18n).use('de', {
      nav: { back: 'Zurück' },
      validation: { required: 'Das Feld :field ist erforderlich.' },
      guests: { guest: 'Gast' },
      auth: { register_user: ':username anmelden?' },
      actions: { cancel: 'Abbrechen' },
      events: { delete_success: 'Anlass gelöscht', lock_success: 'Gesperrt', unlock_success: 'Entsperrt', update_success: 'Aktualisiert', unregistration_success: 'Abgemeldet', unregister_user_confirm: ':name abmelden?', locked: 'Gesperrt', no_participants: 'Noch keine Anmeldungen.',
        registration_success: 'Angemeldet', add_member: 'Mitglied hinzufügen', search_member: 'Mitglied suchen',
        all_members_registered: 'Alle Mitglieder sind bereits angemeldet.', no_member_found: 'Kein Mitglied gefunden.' },
      social_events: {
        libero: 'Kein Wunsch',
        name: 'Name', date: 'Datum', description: 'Beschreibung', registration_close: 'Anmeldeschluss', menus: 'Menüoptionen', menus_hint: 'Menü-Hinweis',
        tables: 'Tische', tables_hint: 'Tisch-Hinweis', save: 'Speichern', lock: 'Sperren', unlock: 'Entsperren', lock_confirm: 'Anlass sperren?',
        unlock_confirm: 'Anlass entsperren?', delete: 'Löschen', delete_confirm: 'Anlass dauerhaft löschen?', participants: 'Teilnehmer',
        add_guest: 'Gast hinzufügen', unregister: 'Anlass abmelden', table_number: 'Tisch :number', not_found: 'Anlass nicht gefunden',
        change: 'Ändern', register: 'Anmelden', guest_of: 'Gast von :name', remove_with_guests_confirm: ':name abmelden? Gäste (:names) auch.', menu: 'Menü', table: 'Tisch', select_menu: 'Menü auswählen',
      },
      navigation: { home: 'Startseite' },
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  async function render() {
    const fixture = TestBed.createComponent(SocialEventAdminPage);
    fixture.componentRef.setInput('id', '4');
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const buttonIn = (root: ParentNode, text: string) =>
      Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === text) as HTMLButtonElement;
    const click = async (b: HTMLElement) => {
      b.click();
      await fixture.whenStable();
    };
    const type = (id: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const submit = async () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await fixture.whenStable();
    };
    const choose = (id: string, value: string) => {
      const select = el.querySelector<HTMLSelectElement>(`#${id}`)!;
      select.value = value;
      select.dispatchEvent(new Event('change'));
    };
    const addMember = () => el.querySelector<HTMLElement>('[data-add-member]')!;
    const pick = async (query: string) => {
      const search = addMember().querySelector<HTMLInputElement>('[data-member-search]')!;
      search.value = query;
      search.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      await click(addMember().querySelector<HTMLElement>('[data-match]')!);
    };
    return { fixture, el, buttonIn, click, type, submit, choose, addMember, pick };
  }

  it('renders the header, the form in edit mode and the participants', async () => {
    const { el } = await render();

    expect(api.get).toHaveBeenCalledWith('/social-events/4/admin', expect.anything());
    expect(el.querySelector('h1')?.textContent).toContain('Dinner');
    expect(el.querySelector<HTMLInputElement>('#name')!.value).toBe('Dinner');
    expect(el.querySelector<HTMLInputElement>('#date')!.value).toBe('2099-06-01');
    expect(el.querySelector<HTMLInputElement>('#menus')!.value).toBe('Fleisch, Fisch');
    expect(el.querySelector<HTMLInputElement>('#tables')!.value).toBe('10, 8');
    expect(el.querySelector<HTMLInputElement>('#registrationClose')!.value).toBe('2099-05-30T12:00');
    const rows = el.querySelectorAll('[data-participant]');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Anna Muster');
    expect(rows[0].textContent).toContain('Fleisch');
    expect(rows[0].textContent).toContain('Tisch 1');
    expect(rows[0].textContent).not.toContain('Gast');
    expect(rows[1].textContent).toContain('Gus Guest');
    expect(rows[1].textContent).toContain('Gast');
    expect(rows[1].textContent).toContain('Kein Wunsch');
    expect(el.querySelector('[data-participants] h2')?.textContent).toContain('(2)');
  });

  it('links back to the tournament administration when linked, else home; add guest link', async () => {
    const { el } = await render();
    const hrefs = Array.from(el.querySelectorAll('a')).map((a) => a.getAttribute('href'));

    expect(hrefs).toContain('/events/3/admin');
    expect(hrefs).toContain('/social-events/4/guests/new');
  });

  it('back goes home for a standalone social event', async () => {
    api.get.mockResolvedValue(dto({}, { tournamentId: null }));
    const { el } = await render();

    expect(Array.from(el.querySelectorAll('a')).map((a) => a.getAttribute('href'))).toContain('/');
  });

  it('saves the form body (tournamentId stays) and shows the returned DTO', async () => {
    api.put.mockResolvedValue(dto({ description: 'Neu' }));
    const { type, submit } = await render();
    type('name', 'Neues Dinner');
    await submit();

    expect(api.put).toHaveBeenCalledWith(
      '/social-events/4',
      { name: 'Neues Dinner', date: '2099-06-01', tournamentId: 3, description: 'Beschreibung X', registrationClose: '2099-05-30T12:00', menus: 'Fleisch, Fisch', tables: '10, 8', starters: '', },
      undefined,
    );
    expect(notify.success).toHaveBeenCalledWith('events.update_success');
  });

  it('a 409 with params (menu in use) reaches the toast through the global handler', async () => {
    const error = new ApiError(409, 'social_events.menu_in_use', {}, { menu: 'Fisch', count: 2 });
    api.put.mockRejectedValue(error);
    const { submit } = await render();

    await submit();
    await new Promise((resolve) => setTimeout(resolve));

    expect(notify.error).toHaveBeenCalledWith('social_events.menu_in_use', { menu: 'Fisch', count: 2 });
  });

  it('lock confirms and re-renders; unlock does the reverse', async () => {
    api.put.mockResolvedValue(dto({}, { isLocked: true }));
    api.delete.mockResolvedValue(dto());
    const { el, buttonIn, click } = await render();

    await click(buttonIn(el, 'Sperren'));
    expect(confirm.ask).toHaveBeenCalledWith('Anlass sperren?');
    expect(api.put).toHaveBeenCalledWith('/social-events/4/lock', undefined, undefined);
    expect(buttonIn(el, 'Sperren')).toBeUndefined();

    await click(buttonIn(el, 'Entsperren'));
    expect(confirm.ask).toHaveBeenLastCalledWith('Anlass entsperren?');
    expect(api.delete).toHaveBeenCalledWith('/social-events/4/lock', undefined);
    expect(buttonIn(el, 'Sperren')).toBeDefined();
  });

  it('keeps unsaved form edits when locking', async () => {
    api.put.mockResolvedValue(dto({ description: 'Anders' }, { isLocked: true }));
    const { el, buttonIn, click, type } = await render();

    type('name', 'Ungespeichert');
    await click(buttonIn(el, 'Sperren'));

    expect(buttonIn(el, 'Entsperren')).toBeDefined();
    expect(el.querySelector<HTMLInputElement>('#name')!.value).toBe('Ungespeichert');
  });

  it('deletes after a danger confirmation and goes back to the tournament', async () => {
    api.delete.mockResolvedValue(undefined);
    const { el, buttonIn, click } = await render();

    await click(buttonIn(el, 'Löschen'));

    expect(confirm.ask).toHaveBeenCalledWith('Anlass dauerhaft löschen?', { danger: true });
    expect(api.delete).toHaveBeenCalledWith('/social-events/4', undefined);
    expect(notify.success).toHaveBeenCalledWith('events.delete_success');
    expect(navigate).toHaveBeenCalledWith('/events/3/admin');
  });

  it('does not delete when the confirmation is cancelled', async () => {
    confirm.ask.mockResolvedValue(false);
    const { el, buttonIn, click } = await render();

    await click(buttonIn(el, 'Löschen'));

    expect(api.delete).not.toHaveBeenCalled();
  });

  it('removing a participant confirms with the name and re-renders from the returned DTO', async () => {
    api.delete.mockResolvedValue(dto({ registrations: [dto().registrations[1]] }));
    const { el, click } = await render();
    const row = el.querySelector<HTMLElement>('[data-participant]')!;

    await click(row.querySelector<HTMLElement>('button[aria-label="Anlass abmelden"]')!);

    expect(confirm.ask).toHaveBeenCalledWith('Anna Muster abmelden?', { danger: true });
    expect(api.delete).toHaveBeenCalledWith('/social-events/4/registrations/21', undefined);
    expect(el.querySelectorAll('[data-participant]')).toHaveLength(1);
    expect(el.textContent).not.toContain('Anna Muster');
  });

  it('shows the not-found message on 404', async () => {
    api.get.mockRejectedValue(new ApiError(404, 'social_events.not_found'));
    const { el } = await render();

    expect(el.textContent).toContain('Anlass nicht gefunden');
  });
  describe('add member', () => {
    it('picks a member, requires a menu, registers with menu and table after confirming', async () => {
      api.post.mockResolvedValue(dto({ availableUsers: [] }));
      const { fixture, el, buttonIn, click, choose, addMember, pick } = await render();

      await pick('egon');
      expect(addMember().querySelector('[data-selected]')?.textContent).toContain('Egon Beispiel');
      const register = buttonIn(addMember(), 'Anmelden');
      expect(register.disabled).toBe(true);
      expect(el.querySelector<HTMLSelectElement>('#add-table')!.querySelector<HTMLOptionElement>('option[value="2"]')!.disabled).toBe(true);

      choose('add-menu', '2');
      choose('add-table', '1');
      await fixture.whenStable();
      expect(register.disabled).toBe(false);
      await click(register);

      expect(confirm.ask).toHaveBeenCalledWith('Egon Beispiel anmelden?');
      expect(api.post).toHaveBeenCalledWith('/social-events/4/registrations/30', { starterId: null, menuId: 2, tableId: 1 }, undefined);
      expect(notify.success).toHaveBeenCalledWith('events.registration_success');
      expect(addMember().textContent).toContain('Alle Mitglieder sind bereits angemeldet.');
    });

    it('dinner with starters: "Anmelden" stays off until a starter is chosen too; the list shows the starter', async () => {
      const starterOptions = [{ id: 5, name: 'Suppe' }];
      api.get.mockResolvedValue(
        dto({ starters: 'Suppe', starterOptions, registrations: [{ ...dto().registrations[0], starterId: 5, starterName: 'Suppe' }] }),
      );
      api.post.mockResolvedValue(dto({ availableUsers: [] }));
      const { fixture, el, buttonIn, click, choose, addMember, pick } = await render();

      expect(el.textContent?.replace(/\s+/g, ' ')).toContain('Tisch 1 · Suppe · Fleisch');
      await pick('egon');
      const register = buttonIn(addMember(), 'Anmelden');
      choose('add-menu', '2');
      await fixture.whenStable();
      expect(register.disabled).toBe(true);

      choose('add-starter', '5');
      await fixture.whenStable();
      expect(register.disabled).toBe(false);
      await click(register);
      expect(api.post).toHaveBeenCalledWith('/social-events/4/registrations/30', { starterId: 5, menuId: 2, tableId: null }, undefined);
    });

    it('without menus the member can be registered right away; libero sends tableId null', async () => {
      api.get.mockResolvedValue(dto({ menuOptions: [] }));
      api.post.mockResolvedValue(dto());
      const { el, buttonIn, click, addMember, pick } = await render();

      await pick('egon');
      expect(el.querySelector('#add-menu')).toBeNull();
      await click(buttonIn(addMember(), 'Anmelden'));

      expect(api.post).toHaveBeenCalledWith('/social-events/4/registrations/30', { starterId: null, menuId: null, tableId: null }, undefined);
    });

    it('does not register when the confirmation is cancelled', async () => {
      confirm.ask.mockResolvedValue(false);
      const { fixture, buttonIn, click, choose, addMember, pick } = await render();

      await pick('egon');
      choose('add-menu', '1');
      await fixture.whenStable();
      await click(buttonIn(addMember(), 'Anmelden'));

      expect(api.post).not.toHaveBeenCalled();
      expect(addMember().querySelector('[data-selected]')).not.toBeNull();
    });
  });

  describe('change a registration', () => {
    it('opens prefilled selects; the own full table stays selectable', async () => {
      api.get.mockResolvedValue(
        dto({ registrations: [{ ...dto().registrations[0], tableId: 2, tableNumber: 2 }, dto().registrations[1]] }),
      );
      const { el, click } = await render();
      const row = el.querySelector<HTMLElement>('[data-participant]')!;

      await click(byText(row, 'Ändern'));

      expect(el.querySelector<HTMLSelectElement>('#edit-menu')!.value).toBe('1');
      expect(el.querySelector<HTMLSelectElement>('#edit-table')!.value).toBe('2');
      expect(el.querySelector<HTMLOptionElement>('#edit-table option[value="2"]')!.disabled).toBe(false);
    });

    it('saves a guest registration with PATCH and closes the editor', async () => {
      const changed = { ...dto().registrations[1], menuId: 2, menuName: 'Fisch', tableId: 1, tableNumber: 1 };
      api.patch.mockResolvedValue(dto({ registrations: [dto().registrations[0], changed] }));
      const { fixture, el, buttonIn, click, choose } = await render();
      const guestRow = () => el.querySelectorAll<HTMLElement>('[data-participant]')[1];

      await click(byText(guestRow(), 'Ändern'));
      expect(buttonIn(guestRow(), 'Speichern').disabled).toBe(true);
      choose('edit-menu', '2');
      choose('edit-table', '1');
      await fixture.whenStable();
      await click(buttonIn(guestRow(), 'Speichern'));

      expect(api.patch).toHaveBeenCalledWith('/social-events/4/registrations/22', { starterId: null, menuId: 2, tableId: 1 }, undefined);
      expect(notify.success).toHaveBeenCalledWith('events.update_success');
      expect(el.querySelector('[data-edit-choice]')).toBeNull();
      expect(guestRow().textContent).toContain('Fisch');
    });

    it('cancel closes the editor without saving', async () => {
      const { el, click } = await render();
      const row = el.querySelector<HTMLElement>('[data-participant]')!;

      await click(byText(row, 'Ändern'));
      // while editing no row has "Ändern" or the remove button (no mis-tap next to "Speichern")
      expect(el.querySelector('button[aria-label="Anlass abmelden"]')).toBeNull();
      expect(byText(el, 'Ändern')).toBeUndefined();
      await click(byText(row, 'Abbrechen'));

      expect(el.querySelector('[data-edit-choice]')).toBeNull();
      expect(api.patch).not.toHaveBeenCalled();
    });

    it('a 409 (table full) reaches the toast and keeps the editor open', async () => {
      api.patch.mockRejectedValue(new ApiError(409, 'social_events.table_full'));
      const { el, buttonIn, click } = await render();
      const row = el.querySelector<HTMLElement>('[data-participant]')!;

      await click(byText(row, 'Ändern'));
      await click(buttonIn(row, 'Speichern'));
      await new Promise((resolve) => setTimeout(resolve));

      expect(notify.error).toHaveBeenCalledWith('social_events.table_full', {});
      expect(el.querySelector('[data-edit-choice]')).not.toBeNull();
    });
  });
  it('a guest brought by a member shows who brought them; removing the member names their guests', async () => {
    const maria = { id: 23, name: 'Maria Muster', email: null, isGuest: true, menuId: 1, menuName: 'Fleisch', tableId: null, tableNumber: null, guestOf: 'Anna Muster', starterId: null, starterName: null };
    api.get.mockResolvedValue(dto({ registrations: [...dto().registrations, maria] }));
    api.delete.mockResolvedValue(dto({ registrations: [dto().registrations[1]] }));
    const { el, click } = await render();
    const rows = el.querySelectorAll<HTMLElement>('[data-participant]');

    expect(rows[2].querySelector('[data-guest-of]')?.textContent).toContain('Gast von Anna Muster');
    expect(rows[1].querySelector('[data-guest-of]')).toBeNull();

    await click(rows[0].querySelector<HTMLElement>('button[aria-label="Anlass abmelden"]')!);
    expect(confirm.ask).toHaveBeenCalledWith('Anna Muster abmelden? Gäste (Maria Muster) auch.', { danger: true });
  });
});
