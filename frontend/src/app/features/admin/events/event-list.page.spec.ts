import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ApiClient } from '../../../core/api/api-client';
import { EventSummaryDto } from '../../../core/api/generated';
import { ConfirmService } from '../../../core/feedback/confirm.service';
import { Notify } from '../../../core/feedback/notify';
import { ACTIVE_FLAVOR } from '../../../core/flavor/active-flavor';
import { provideTestFlavor, setTestFlavor } from '../../../core/flavor/testing';
import { I18n } from '../../../core/i18n/i18n';
import { EventListPage } from './event-list.page';

function ev(id: number, name: string, over: Partial<EventSummaryDto> = {}): EventSummaryDto {
  return { id, name, date: '2099-06-05', capacity: 20, joined: 12, waitlist: 3, available: 8, isLocked: false, userState: 'none', manuallyLocked: false, carts: null, cartsAvailable: null, description: null, ...over };
}

describe('EventListPage', () => {
  let api: { get: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn>; put: ReturnType<typeof vi.fn> };
  let confirm: { ask: ReturnType<typeof vi.fn> };
  let notify: { success: ReturnType<typeof vi.fn> };
  const adminDto = (event: EventSummaryDto) => ({ event, mixed: true, description: null, priceMembers: null, priceGuests: null, registrationClose: null, registrations: [], guests: [], availableUsers: [], socialEvent: null });

  beforeEach(() => {
    api = { get: vi.fn().mockResolvedValue([ev(1, 'Frühlingscup'), ev(2, 'Herbstcup', { date: '2099-09-01', joined: 5, waitlist: 0 })]), delete: vi.fn().mockResolvedValue(undefined), put: vi.fn() };
    confirm = { ask: vi.fn().mockResolvedValue(true) };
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
      },
      actions: { cancel: 'Abbrechen' },
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(EventListPage);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('lists the events with capacity, registered and waitlist counts', async () => {
    const { el } = await render();

    expect(api.get).toHaveBeenCalledWith('/events', expect.anything());
    const rows = Array.from(el.querySelectorAll('[data-upcoming] tbody tr'));
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Frühlingscup');
    expect(rows[0].textContent).toContain('20');
    expect(rows[0].textContent).toContain('12');
    expect(rows[0].textContent).toContain('3');
    expect(rows[1].textContent).toContain('Herbstcup');
    expect(rows[0].querySelector('a')?.getAttribute('href')).toBe('/events/1/admin');
    for (const header of ['Datum', 'Name', 'Max. Teilnehmer', 'Angemeldet', 'Warteliste']) {
      expect(el.querySelector('thead')?.textContent).toContain(header);
    }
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

  it('delete confirms with the name, calls the API and reloads', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { fixture, el } = await render();

    const remove = el.querySelectorAll<HTMLButtonElement>('tbody button[aria-label="Löschen"]')[0];
    expect(remove.textContent?.trim()).toBe(''); // icon only
    remove.click();
    await fixture.whenStable();

    expect(confirm.ask).toHaveBeenCalledWith('Termin Frühlingscup definitiv löschen?', { danger: true });
    expect(api.delete).toHaveBeenCalledWith('/events/1', undefined);
    expect(notify.success).toHaveBeenCalledWith('events.delete_success');
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(navigate).not.toHaveBeenCalled(); // the click must not bubble to the row
  });

  it('does nothing when the confirmation is cancelled', async () => {
    confirm.ask.mockResolvedValue(false);
    const { fixture, el } = await render();

    el.querySelectorAll<HTMLButtonElement>('tbody button[aria-label="Löschen"]')[0].click();
    await fixture.whenStable();

    expect(api.delete).not.toHaveBeenCalled();
  });

  describe('quick lock / unlock', () => {
    const rowOf = (el: HTMLElement, name: string) =>
      Array.from(el.querySelectorAll<HTMLElement>('[data-event-row]')).find((r) => r.textContent?.includes(name))!;

    it('locks an open event without a confirmation and updates only that row', async () => {
      api.put.mockResolvedValue(adminDto(ev(1, 'Frühlingscup', { isLocked: true, manuallyLocked: true })));
      const fixture = TestBed.createComponent(EventListPage);
      await fixture.whenStable();
      const el: HTMLElement = fixture.nativeElement;
      const getCalls = api.get.mock.calls.length;

      rowOf(el, 'Frühlingscup').querySelector<HTMLButtonElement>('button[aria-label="Sperren"]')!.click();
      await fixture.whenStable();

      expect(confirm.ask).not.toHaveBeenCalled();
      expect(api.put).toHaveBeenCalledWith('/events/1/lock', undefined, undefined);
      expect(notify.success).toHaveBeenCalledWith('events.lock_success');
      expect(api.get.mock.calls.length).toBe(getCalls); // no reload, the row is replaced
      expect(rowOf(el, 'Frühlingscup').querySelector('button[aria-label="Entsperren"]')).not.toBeNull();
      expect(rowOf(el, 'Frühlingscup').querySelector('[data-locked]')).not.toBeNull();
    });

    it('unlocks a manually locked event', async () => {
      api.get.mockResolvedValue([ev(1, 'Frühlingscup', { isLocked: true, manuallyLocked: true })]);
      api.delete.mockResolvedValue(adminDto(ev(1, 'Frühlingscup')));
      const fixture = TestBed.createComponent(EventListPage);
      await fixture.whenStable();
      const el: HTMLElement = fixture.nativeElement;

      rowOf(el, 'Frühlingscup').querySelector<HTMLButtonElement>('button[aria-label="Entsperren"]')!.click();
      await fixture.whenStable();

      expect(api.delete).toHaveBeenCalledWith('/events/1/lock', undefined);
      expect(notify.success).toHaveBeenCalledWith('events.unlock_success');
      expect(rowOf(el, 'Frühlingscup').querySelector('button[aria-label="Sperren"]')).not.toBeNull();
      expect(rowOf(el, 'Frühlingscup').querySelector('[data-locked]')).toBeNull();
    });

    it('an event closed by its deadline shows the lock hint but can still be locked by hand', async () => {
      api.get.mockResolvedValue([ev(1, 'Frühlingscup', { isLocked: true, manuallyLocked: false })]);
      const fixture = TestBed.createComponent(EventListPage);
      await fixture.whenStable();
      const row = rowOf(fixture.nativeElement, 'Frühlingscup');

      expect(row.querySelector('[data-locked]')).not.toBeNull();
      expect(row.querySelector('button[aria-label="Sperren"]')).not.toBeNull();
    });

    it('the lock button does not open the event (row click)', async () => {
      api.put.mockResolvedValue(adminDto(ev(1, 'Frühlingscup', { isLocked: true, manuallyLocked: true })));
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const fixture = TestBed.createComponent(EventListPage);
      await fixture.whenStable();

      rowOf(fixture.nativeElement, 'Frühlingscup').querySelector<HTMLButtonElement>('button[aria-label="Sperren"]')!.click();
      await fixture.whenStable();

      expect(navigate).not.toHaveBeenCalled();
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
      button(el, 'Beschreibung ändern')!.click();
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
      button(el, 'Beschreibung ändern')!.click();
      await fixture.whenStable();
      const text = el.querySelector<HTMLTextAreaElement>('#bulk-description')!;
      text.value = '  Neu ';
      text.dispatchEvent(new Event('input'));
      button(el, 'Für 2 Turniere übernehmen')!.click();
      await fixture.whenStable();

      expect(confirm.ask).toHaveBeenCalledWith('2 ersetzen? Verloren bei: Wintercup.', { danger: true });
      expect(api.put).toHaveBeenCalledWith('/events/description', { eventIds: [1, 4], description: 'Neu' }, undefined);
      expect(notify.success).toHaveBeenCalledWith('events.bulk_description_success');
      expect(el.querySelector('[data-selection-bar]')).toBeNull();
    });

    it('same descriptions: no warning and a normal confirmation; cancelling sends nothing', async () => {
      api.get.mockResolvedValue(list());
      confirm.ask.mockResolvedValue(false);
      const { fixture, el } = await render();
      const boxes = Array.from(el.querySelectorAll<HTMLInputElement>('[data-select]'));

      await check(fixture, boxes[0]);
      await check(fixture, boxes[1]);
      button(el, 'Beschreibung ändern')!.click();
      await fixture.whenStable();
      expect(el.querySelector('[data-description-warning]')).toBeNull();
      button(el, 'Für 2 Turniere übernehmen')!.click();
      await fixture.whenStable();

      expect(confirm.ask).toHaveBeenCalledWith('2 ersetzen?', { danger: false });
      expect(api.put).not.toHaveBeenCalled();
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

    it('no checkboxes when the flavour has no descriptions', async () => {
      setTestFlavor({ ...ACTIVE_FLAVOR, features: { ...ACTIVE_FLAVOR.features, description: false } });
      const { el } = await render();

      expect(el.querySelector('[data-select]')).toBeNull();
      expect(el.querySelector('[data-select-all]')).toBeNull();
    });

    it('clicking a checkbox does not open the tournament', async () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
      const { el } = await render();

      el.querySelector<HTMLElement>('[data-select]')!.closest('td')!.click();

      expect(navigate).not.toHaveBeenCalled();
    });
  });
});
