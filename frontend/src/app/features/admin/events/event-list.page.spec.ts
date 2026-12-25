import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ApiClient } from '../../../core/api/api-client';
import { EventSummaryDto } from '../../../core/api/generated';
import { ConfirmService } from '../../../core/feedback/confirm.service';
import { Notify } from '../../../core/feedback/notify';
import { ACTIVE_FLAVOR } from '../../../core/flavor/active-flavor';
import { amigosFlavor, provideTestFlavor, setTestFlavor } from '../../../core/flavor/testing';
import { I18n } from '../../../core/i18n/i18n';
import { EventListPage } from './event-list.page';

function ev(id: number, name: string, over: Partial<EventSummaryDto> = {}): EventSummaryDto {
  return { id, name, date: '2099-06-05', capacity: 20, joined: 12, waitlist: 3, available: 8, isLocked: false, userState: 'none', manuallyLocked: false, carts: null, cartsAvailable: null, description: null, socialEventId: null, startTime: null, location: null, handicapRelevant: true, birdiePar: null, hasRules: false, photosUrl: null, ...over };
}

describe('EventListPage', () => {
  let api: { get: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn>; put: ReturnType<typeof vi.fn> };
  let confirm: { ask: ReturnType<typeof vi.fn> };
  let notify: { success: ReturnType<typeof vi.fn>; successCount: ReturnType<typeof vi.fn> };
  const adminDto = (event: EventSummaryDto) => ({ event, mixed: true, description: null, priceMembers: null, priceGuests: null, registrationClose: null, startTime: null, location: null, handicapRelevant: true, registrations: [], guests: [], availableUsers: [], socialEvent: null });

  beforeEach(() => {
    api = { get: vi.fn().mockResolvedValue([ev(1, 'Frühlingscup'), ev(2, 'Herbstcup', { date: '2099-09-01', joined: 5, waitlist: 0 })]), delete: vi.fn().mockResolvedValue(undefined), put: vi.fn() };
    confirm = { ask: vi.fn().mockResolvedValue(true) };
    notify = { success: vi.fn(), successCount: vi.fn() };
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
      events: {
        title: 'Anlässe', date: 'Datum', name: 'Name', max_participants: 'Max. Teilnehmer', registered: 'Angemeldet',
        waitlist: 'Warteliste', add: 'Anlass hinzufügen', bulk_create: 'Mehrfache Termine erstellen', delete: 'Löschen', lock: 'Sperren', unlock: 'Entsperren', locked: 'Gesperrt', lock_success: 'Gesperrt.', unlock_success: 'Entsperrt.',
        delete_confirm: 'Termin :name definitiv löschen?', delete_success: 'Anlass gelöscht',
        upcoming_events: 'Kommende Anlässe', past_events: 'Vergangene Anlässe', no_events: 'Keine Anlässe vorhanden.',
        select_all: 'Alle auswählen', selected_count: '1 Turnier ausgewählt|:count Turniere ausgewählt', clear_selection: 'Auswahl aufheben',
        bulk_description: 'Beschreibung ändern', bulk_description_title: 'Beschreibung für :count Turniere',
        bulk_description_differs: 'Text von :name. Andere Beschreibung bei:', bulk_description_apply: 'Für :count Turniere übernehmen',
        bulk_description_confirm: '1 ersetzen?|:count ersetzen?', bulk_description_confirm_differs: 'Verloren bei: :names.',
        bulk_description_success: 'Beschreibungen aktualisiert', description: 'Beschreibung',
        bulk_edit: 'Ändern', bulk_edit_title: ':count Turniere ändern', bulk_edit_what: 'Was ändern?',
        bulk_edit_differs: 'Text von :name. Anderer Wert bei:', bulk_edit_confirm: ':field: 1 ersetzen?|:field: :count ersetzen?',
        bulk_edit_confirm_differs: 'Verloren bei: :names.', bulk_edit_success: 'Turniere aktualisiert', bulk_edit_empty_hint: 'leer = entfernen',
        start_time: 'Start', location: 'Ort', handicap_relevant: 'Vorgabewirksam', handicap_not_relevant: 'Spassturnier',
        start_time_hint: 'z. B. 9:32', location_hint: 'z. B. Meloneras',
        occupancy: 'Belegung', status: 'Status', status_open: 'Offen', status_almost_full: 'Fast voll · 1 frei|Fast voll · :count frei',
        status_full: 'Voll', status_chip_waitlist: 'Warteliste :count', filter_all: 'Alle', filter_almost_full: 'Fast voll', filter_full: 'Voll',
        filter_waitlist: 'Mit Warteliste', filter_locked: 'Gesperrt', filter_all_days: 'Alle Tage', unselect: ':name aus der Auswahl entfernen', dinner: 'Gesellschaftlicher Anlass', no_filter_match: 'Keine Turniere für diesen Filter.',
        bulk_lock: 'Sperren', bulk_unlock: 'Entsperren', bulk_delete: 'Löschen',
        bulk_delete_confirm: '1 Turnier löschen: :names?|:count Turniere löschen: :names?',
      },
      actions: { cancel: 'Abbrechen' },
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(EventListPage);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('lists the events with places taken and a status chip – no lock or delete icons in the rows', async () => {
    const { el } = await render();

    expect(api.get).toHaveBeenCalledWith('/events', expect.anything());
    const rows = Array.from(el.querySelectorAll('[data-upcoming] tbody tr'));
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Frühlingscup');
    expect(rows[0].querySelector('[data-occupancy]')?.textContent?.trim()).toBe('12 / 20');
    expect(rows[0].querySelector('[data-status-chip]')?.textContent?.trim()).toBe('Offen');
    expect(rows[0].querySelector('a')?.getAttribute('href')).toBe('/events/1/admin');
    expect(rows[0].querySelector('button')).toBeNull();
    for (const header of ['Datum', 'Name', 'Belegung', 'Status']) {
      expect(el.querySelector('thead')?.textContent).toContain(header);
    }
  });

  it('status chip: open, almost full (≤ 10 %, at least 2 free), full with waiting list, locked', async () => {
    api.get.mockResolvedValue([
      ev(1, 'Offen', { capacity: 80, joined: 51, available: 29, waitlist: 0 }),
      ev(2, 'Fast', { capacity: 32, joined: 30, available: 2, waitlist: 0 }),
      ev(3, 'Voll', { capacity: 32, joined: 32, available: 0, waitlist: 8 }),
      ev(4, 'Zu', { isLocked: true, manuallyLocked: true }),
    ]);
    const { el } = await render();
    const chip = (name: string) =>
      Array.from(el.querySelectorAll<HTMLElement>('[data-event-row]')).find((r) => r.textContent?.includes(name))!.querySelector('[data-status-chip]')!;

    expect(chip('Offen').textContent?.trim()).toBe('Offen');
    expect(chip('Fast').textContent?.trim()).toBe('Fast voll · 2 frei');
    expect(chip('Voll').textContent?.trim()).toBe('Voll · Warteliste 8');
    expect(chip('Zu').textContent?.trim()).toBe('Gesperrt');
    expect(chip('Zu').getAttribute('data-status')).toBe('locked');
  });

  it('a tournament with a dinner links to the dinner administration (C7)', async () => {
    api.get.mockResolvedValue([ev(1, 'Cup', { socialEventId: 9 }), ev(2, 'Ohne')]);
    const { el } = await render();
    const links = Array.from(el.querySelectorAll<HTMLAnchorElement>('[data-dinner-link]'));

    expect(links.map((a) => [a.textContent?.trim(), a.getAttribute('href')])).toEqual([['Gesellschaftlicher Anlass', '/social-events/9/admin']]);
  });

  it('weekday filter: e.g. only the Thursday tournaments, and "select all" then selects exactly those', async () => {
    api.get.mockResolvedValue([
      ev(1, 'Do 1', { date: '2099-06-04' }), // Thursday
      ev(2, 'Sa 1', { date: '2099-06-06' }), // Saturday
      ev(3, 'Do 2', { date: '2099-06-11' }),
    ]);
    const { fixture, el } = await render();
    const chips = () => Array.from(el.querySelectorAll<HTMLButtonElement>('[data-weekday]')).map((b) => b.textContent?.replace(/\s+/g, ' ').trim());

    expect(chips()).toEqual(['Alle Tage', 'Donnerstag 2', 'Samstag 1']);
    el.querySelector<HTMLButtonElement>('[data-weekday="4"]')!.click();
    await fixture.whenStable();
    const names = Array.from(el.querySelectorAll('[data-upcoming] [data-event-row] a')).map((a) => a.textContent?.trim());
    expect(names).toEqual(['Do 1', 'Do 2']);

    const all = el.querySelector<HTMLInputElement>('[data-upcoming] [data-select-all]')!;
    all.checked = true;
    all.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(el.querySelector('[data-selection-bar]')?.textContent).toContain('2 Turniere ausgewählt');
  });

  it('filter chips with counts; a filter without matches is not offered, an empty result says so', async () => {
    api.get.mockResolvedValue([
      ev(1, 'Offen', { capacity: 80, joined: 51, available: 29, waitlist: 0 }),
      ev(2, 'Voll', { capacity: 32, joined: 32, available: 0, waitlist: 8 }),
    ]);
    const { fixture, el } = await render();
    const filters = () => Array.from(el.querySelectorAll<HTMLButtonElement>('[data-filter]')).map((b) => b.textContent?.replace(/\s+/g, ' ').trim());

    expect(filters()).toEqual(['Alle 2', 'Voll 1', 'Mit Warteliste 1']);
    el.querySelector<HTMLButtonElement>('[data-filter="full"]')!.click();
    await fixture.whenStable();
    expect(Array.from(el.querySelectorAll('[data-upcoming] [data-event-row]')).map((r) => r.textContent?.includes('Voll'))).toEqual([true]);
    expect(el.querySelector<HTMLButtonElement>('[data-filter="full"]')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('sorts upcoming events by date and puts past events newest first into a collapsed section', async () => {
    api.get.mockResolvedValue([
      ev(1, 'Spät', { date: '2099-09-01' }),
      ev(2, 'Alt', { date: '2001-01-01' }),
      ev(3, 'Früh', { date: '2099-06-01' }),
      ev(4, 'Älter', { date: '2000-01-01' }),
    ]);
    const { el } = await render();
    const names = (selector: string) => Array.from(el.querySelectorAll(`${selector} tbody tr a`)).map((a) => a.textContent?.trim());

    expect(names('[data-upcoming]')).toEqual(['Früh', 'Spät']);
    expect(names('[data-past]')).toEqual(['Alt', 'Älter']);
    const past = el.querySelector<HTMLDetailsElement>('details[data-past]')!;
    expect(past.open).toBe(false);
    expect(past.querySelector('summary')?.textContent).toContain('Vergangene Anlässe (2)');
  });

  it('shows an empty state without upcoming events', async () => {
    api.get.mockResolvedValue([]);
    const { el } = await render();

    expect(el.textContent).toContain('Keine Anlässe vorhanden.');
    expect(el.querySelector('details')).toBeNull();
  });

  it('links to create and bulk create', async () => {
    const { el } = await render();

    expect(el.querySelector('a[href="/events/new"]')?.textContent).toContain('Anlass hinzufügen');
    expect(el.querySelector('a[href="/events/bulk/new"]')?.textContent).toContain('Mehrfache Termine erstellen');
  });

  it('a row click opens the event administration', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { el } = await render();

    (el.querySelectorAll('tbody tr')[1] as HTMLElement).click();

    expect(navigate).toHaveBeenCalledWith(['/events', 2, 'admin']);
  });

  describe('bulk lock / delete via the selection bar', () => {
    const select = async (fixture: { whenStable: () => Promise<unknown> }, el: HTMLElement, index: number) => {
      const box = el.querySelectorAll<HTMLInputElement>('[data-upcoming] [data-select]')[index];
      box.checked = true;
      box.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };

    it('locks the selected tournaments one by one and replaces their rows', async () => {
      api.put.mockImplementation((url: string) =>
        Promise.resolve(adminDto(ev(Number(url.split('/')[2]), url.includes('/1/') ? 'Frühlingscup' : 'Herbstcup', { isLocked: true, manuallyLocked: true }))),
      );
      const { fixture, el } = await render();
      await select(fixture, el, 0);
      await select(fixture, el, 1);

      el.querySelector<HTMLButtonElement>('[data-bulk-lock]')!.click();
      await fixture.whenStable();

      expect(api.put).toHaveBeenCalledWith('/events/1/lock', undefined, undefined);
      expect(api.put).toHaveBeenCalledWith('/events/2/lock', undefined, undefined);
      expect(notify.successCount).toHaveBeenCalledWith('events.bulk_lock_success', 2);
      expect(el.querySelectorAll('[data-status="locked"]')).toHaveLength(2);
      // all selected are now locked by hand: the same button unlocks
      expect(el.querySelector('[data-bulk-lock]')?.textContent?.trim()).toBe('Entsperren');
    });

    it('unlocks when every selected tournament is locked by hand', async () => {
      api.get.mockResolvedValue([ev(1, 'Frühlingscup', { isLocked: true, manuallyLocked: true })]);
      api.delete.mockResolvedValue(adminDto(ev(1, 'Frühlingscup')));
      const { fixture, el } = await render();
      await select(fixture, el, 0);

      el.querySelector<HTMLButtonElement>('[data-bulk-lock]')!.click();
      await fixture.whenStable();

      expect(api.delete).toHaveBeenCalledWith('/events/1/lock', undefined);
      expect(notify.successCount).toHaveBeenCalledWith('events.bulk_unlock_success', 1);
    });

    it('deletes the selected tournaments after a danger confirmation naming them, then reloads', async () => {
      const { fixture, el } = await render();
      await select(fixture, el, 0);
      await select(fixture, el, 1);

      el.querySelector<HTMLButtonElement>('[data-bulk-delete]')!.click();
      await fixture.whenStable();

      expect(confirm.ask).toHaveBeenCalledWith(expect.stringMatching(/^2 Turniere löschen: .*Frühlingscup.*Herbstcup\?$/), { danger: true });
      expect(api.delete).toHaveBeenCalledWith('/events/1', undefined);
      expect(api.delete).toHaveBeenCalledWith('/events/2', undefined);
      expect(notify.successCount).toHaveBeenCalledWith('events.bulk_delete_success', 2);
      expect(el.querySelector('[data-selection-bar]')).toBeNull();
    });

    it('cancelling the delete confirmation deletes nothing', async () => {
      confirm.ask.mockResolvedValue(false);
      const { fixture, el } = await render();
      await select(fixture, el, 0);

      el.querySelector<HTMLButtonElement>('[data-bulk-delete]')!.click();
      await fixture.whenStable();

      expect(api.delete).not.toHaveBeenCalled();
    });
  });

  describe('bulk description', () => {
    afterEach(() => setTestFlavor(null));

    const list = () => [
      ev(1, 'Frühlingscup', { date: '2099-06-05', description: 'Start 9 Uhr' }),
      ev(2, 'Sommercup', { date: '2099-07-05', description: 'Start 9 Uhr' }),
      ev(3, 'Herbstcup', { date: '2099-09-01', description: 'Shotgun' }),
      ev(4, 'Wintercup', { date: '2099-12-01', description: null }),
    ];
    const check = async (fixture: { whenStable: () => Promise<unknown> }, box: HTMLInputElement) => {
      box.checked = !box.checked;
      box.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    const button = (el: HTMLElement, text: string) =>
      Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === text) as HTMLButtonElement | undefined;

    it('starts with the first selected tournament\'s text and warns about tournaments with a different one', async () => {
      api.get.mockResolvedValue(list());
      const { fixture, el } = await render();
      const boxes = Array.from(el.querySelectorAll<HTMLInputElement>('[data-select]'));

      // selected out of order: the first in the list (by date) is the source
      await check(fixture, boxes[2]);
      await check(fixture, boxes[0]);
      await check(fixture, boxes[1]);
      expect(el.querySelector('[data-selection-bar]')?.textContent).toContain('3 Turniere ausgewählt');
      button(el, 'Ändern')!.click();
      await fixture.whenStable();

      expect(el.querySelector<HTMLTextAreaElement>('#bulk-description')!.value).toBe('Start 9 Uhr');
      const warning = el.querySelector('[data-description-warning]')!;
      expect(warning.textContent).toContain('Text von Frühlingscup');
      expect(warning.textContent).toContain('Herbstcup');
      expect(warning.textContent).not.toContain('Sommercup');
    });

    it('applies the edited text to all selected after a confirmation naming the overwritten ones', async () => {
      api.get.mockResolvedValue(list());
      const updated = list().map((e) => (e.id === 1 || e.id === 4 ? { ...e, description: 'Neu' } : e));
      api.put.mockResolvedValue(updated);
      const { fixture, el } = await render();
      const boxes = Array.from(el.querySelectorAll<HTMLInputElement>('[data-select]'));

      await check(fixture, boxes[0]);
      await check(fixture, boxes[3]);
      button(el, 'Ändern')!.click();
      await fixture.whenStable();
      const text = el.querySelector<HTMLTextAreaElement>('#bulk-description')!;
      text.value = '  Neu ';
      text.dispatchEvent(new Event('input'));
      button(el, 'Für 2 Turniere übernehmen')!.click();
      await fixture.whenStable();

      expect(confirm.ask).toHaveBeenCalledWith('Beschreibung: 2 ersetzen? Verloren bei: Wintercup.', { danger: true });
      expect(api.put).toHaveBeenCalledWith('/events/details', { eventIds: [1, 4], field: 'description', value: 'Neu', flag: null }, undefined);
      expect(notify.success).toHaveBeenCalledWith('events.bulk_edit_success');
      expect(el.querySelector('[data-selection-bar]')).toBeNull();
    });

    it('same descriptions: no warning and a normal confirmation; cancelling sends nothing', async () => {
      api.get.mockResolvedValue(list());
      confirm.ask.mockResolvedValue(false);
      const { fixture, el } = await render();
      const boxes = Array.from(el.querySelectorAll<HTMLInputElement>('[data-select]'));

      await check(fixture, boxes[0]);
      await check(fixture, boxes[1]);
      button(el, 'Ändern')!.click();
      await fixture.whenStable();
      expect(el.querySelector('[data-description-warning]')).toBeNull();
      button(el, 'Für 2 Turniere übernehmen')!.click();
      await fixture.whenStable();

      expect(confirm.ask).toHaveBeenCalledWith('Beschreibung: 2 ersetzen?', { danger: false });
      expect(api.put).not.toHaveBeenCalled();
    });

    it('Start: prefilled with the common value, sent as field "startTime"; an empty field removes it', async () => {
      api.get.mockResolvedValue([
        ev(1, 'Gemischt A', { startTime: '9:16 / 11:32' }),
        ev(2, 'Gemischt B', { date: '2099-06-12', startTime: '9:16 / 11:32' }),
      ]);
      api.put.mockResolvedValue([]);
      const { fixture, el } = await render();
      const boxes = Array.from(el.querySelectorAll<HTMLInputElement>('[data-select]'));
      await check(fixture, boxes[0]);
      await check(fixture, boxes[1]);
      button(el, 'Ändern')!.click();
      await fixture.whenStable();

      const radio = (label: string) =>
        Array.from(el.querySelectorAll<HTMLInputElement>('[data-bulk-fields] input')).find((r) => r.closest('label')?.textContent?.trim() === label)!;
      radio('Start').click();
      radio('Start').dispatchEvent(new Event('change'));
      await fixture.whenStable();
      const value = el.querySelector<HTMLInputElement>('#bulk-value')!;
      expect(value.value).toBe('9:16 / 11:32');
      expect(el.querySelector('[data-description-warning]')).toBeNull();
      value.value = '';
      value.dispatchEvent(new Event('input'));
      button(el, 'Für 2 Turniere übernehmen')!.click();
      await fixture.whenStable();

      expect(confirm.ask).toHaveBeenCalledWith('Start: 2 ersetzen?', { danger: false });
      expect(api.put).toHaveBeenCalledWith('/events/details', { eventIds: [1, 2], field: 'startTime', value: null, flag: null }, undefined);
    });

    it('Vorgabewirksam: a yes/no choice, sent as flag', async () => {
      api.get.mockResolvedValue([ev(1, 'Scramble', { handicapRelevant: true })]);
      api.put.mockResolvedValue([]);
      const { fixture, el } = await render();
      await check(fixture, el.querySelector<HTMLInputElement>('[data-select]')!);
      button(el, 'Ändern')!.click();
      await fixture.whenStable();
      const fieldRadio = Array.from(el.querySelectorAll<HTMLInputElement>('[data-bulk-fields] input')).find((r) => r.value === 'handicapRelevant')!;
      fieldRadio.click();
      fieldRadio.dispatchEvent(new Event('change'));
      await fixture.whenStable();

      const [yes, no] = Array.from(el.querySelectorAll<HTMLInputElement>('[data-bulk-flag] input'));
      expect(yes.checked).toBe(true);
      no.click();
      no.dispatchEvent(new Event('change'));
      button(el, 'Für 1 Turniere übernehmen')!.click();
      await fixture.whenStable();

      expect(api.put).toHaveBeenCalledWith('/events/details', { eventIds: [1], field: 'handicapRelevant', value: null, flag: false }, undefined);
    });

    it('Amigos (no start/course/handicap): no field choice, the description as before', async () => {
      setTestFlavor({ ...amigosFlavor, features: { ...amigosFlavor.features, description: true } });
      api.get.mockResolvedValue(list());
      const { fixture, el } = await render();
      await check(fixture, el.querySelector<HTMLInputElement>('[data-select]')!);
      button(el, 'Ändern')!.click();
      await fixture.whenStable();

      expect(el.querySelector('[data-bulk-fields]')).toBeNull();
      expect(el.querySelector('#bulk-description')).not.toBeNull();
    });

    it('the panel lists the selection as chips; ✕ takes one tournament out of the selection', async () => {
      api.get.mockResolvedValue(list());
      const { fixture, el } = await render();
      const boxes = Array.from(el.querySelectorAll<HTMLInputElement>('[data-upcoming] [data-select]'));
      await check(fixture, boxes[0]);
      await check(fixture, boxes[2]);
      button(el, 'Ändern')!.click();
      await fixture.whenStable();

      const chips = () => Array.from(el.querySelectorAll('[data-selected-chips] li')).map((li) => li.textContent?.trim());
      expect(chips()).toHaveLength(2);
      el.querySelector<HTMLButtonElement>('[data-unselect][aria-label="Herbstcup aus der Auswahl entfernen"]')!.click();
      await fixture.whenStable();
      expect(chips()).toHaveLength(1);
      expect(chips()[0]).toContain('Frühlingscup');
      expect(boxes[2].checked).toBe(false);
    });

    it('"select all" selects the rows of that list; clearing hides the bar', async () => {
      api.get.mockResolvedValue(list());
      const { fixture, el } = await render();

      await check(fixture, el.querySelector<HTMLInputElement>('[data-upcoming] [data-select-all]')!);
      expect(el.querySelector('[data-selection-bar]')?.textContent).toContain('4 Turniere ausgewählt');
      button(el, 'Auswahl aufheben')!.click();
      await fixture.whenStable();

      expect(el.querySelector('[data-selection-bar]')).toBeNull();
      expect(Array.from(el.querySelectorAll<HTMLInputElement>('[data-select]')).some((b) => b.checked)).toBe(false);
    });

    it('without the description feature the rows are still selectable (lock/delete), but no "Beschreibung ändern"', async () => {
      setTestFlavor({ ...ACTIVE_FLAVOR, features: { ...ACTIVE_FLAVOR.features, description: false } });
      const { fixture, el } = await render();

      const box = el.querySelector<HTMLInputElement>('[data-select]')!;
      box.checked = true;
      box.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      expect(el.querySelector('[data-bulk-lock]')).not.toBeNull();
      expect(button(el, 'Beschreibung ändern')).toBeUndefined();
    });

    it('clicking a checkbox does not open the tournament', async () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
      const { el } = await render();

      el.querySelector<HTMLElement>('[data-select]')!.closest('td')!.click();

      expect(navigate).not.toHaveBeenCalled();
    });
  });
});
