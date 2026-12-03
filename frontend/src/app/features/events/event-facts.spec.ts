import { TestBed } from '@angular/core/testing';
import { amigosFlavor, provideTestFlavor, setTestFlavor } from '../../core/flavor/testing';
import { I18n } from '../../core/i18n/i18n';
import { EventFacts, EventFactsValue, hasEventFacts } from './event-facts';
import { Features } from '../../core/flavor/flavor';

const copa: EventFactsValue = {
  description: 'Bitte frühmorgens angeben.',
  priceMembers: 'Greenfee + 35 €',
  priceGuests: 'Greenfee + 70 €',
  registrationClose: null,
  startTime: '9:32',
  location: 'Golfplatz Meloneras',
  handicapRelevant: true,
};

describe('EventFacts', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTestFlavor()] });
    TestBed.inject(I18n).use('de', {
      events: {
        start_time: 'Start', location: 'Ort', handicap: 'Handicap', handicap_relevant: 'Vorgabewirksam',
        handicap_not_relevant: 'Nicht vorgabewirksam (Spassturnier)', price_members: 'Preis für Mitglieder', price_guests: 'Preis für Gäste',
        guest_priority: 'Mitglieder haben Vorrang vor Gästen.', registration_close: 'Anmeldeschluss', carts: 'Carts', carts_available: ':available von :total frei',
      },
    });
  });

  afterEach(() => setTestFlavor(null));

  async function render(facts: EventFactsValue) {
    const fixture = TestBed.createComponent(EventFacts);
    fixture.componentRef.setInput('facts', facts);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const rows = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('dl > div')).map((d) => [d.querySelector('dt')?.textContent?.trim(), d.querySelector('dd')?.textContent?.trim()]);

  it('El Faro: in the order of the questions – start and course, deadline, prices, "Vorgabewirksam", carts', async () => {
    const el = await render({ ...copa, registrationClose: '2099-12-05T18:00:00', carts: { available: 9, total: 10 } });

    expect(rows(el).map(([label]) => label)).toEqual([
      'Start',
      'Ort',
      'Anmeldeschluss',
      'Preis für Mitglieder',
      'Preis für Gäste',
      'Handicap',
      'Carts',
    ]);
  });

  it('El Faro: start and course side by side, the club rule, the description last', async () => {
    const el = await render(copa);

    expect(el.querySelector('[data-start-time]')?.hasAttribute('data-half')).toBe(true);
    expect(el.querySelector('[data-location]')?.hasAttribute('data-half')).toBe(true);
    expect(el.querySelector('[data-handicap]')?.hasAttribute('data-half')).toBe(false);
    expect(el.querySelector('[data-guest-priority]')?.textContent?.trim()).toBe('Mitglieder haben Vorrang vor Gästen.');
    expect(el.querySelector('[data-description]')?.textContent).toContain('frühmorgens');
  });

  it('a fun tournament says so; empty start and course are left out', async () => {
    const el = await render({ ...copa, handicapRelevant: false, startTime: null, location: null, description: null });

    expect(el.querySelector('[data-handicap] dd')?.textContent?.trim()).toBe('Nicht vorgabewirksam (Spassturnier)');
    expect(el.querySelector('[data-start-time]')).toBeNull();
    expect(el.querySelector('[data-location]')).toBeNull();
    expect(el.querySelector('[data-description]')).toBeNull();
  });

  it('side by side only when it fits: start alone or long prices take the full width', async () => {
    const short = await render({ ...copa, location: null });
    expect(short.querySelector('[data-start-time]')?.hasAttribute('data-half')).toBe(false);
    expect(short.querySelector('[data-price-members]')?.hasAttribute('data-half')).toBe(true);

    const long = await render({ ...copa, priceMembers: '35 € + Greenfee (inkl. 3-Gänge-Menü und Getränke)' });
    expect(long.querySelector('[data-price-members]')?.hasAttribute('data-half')).toBe(false);
    expect(long.querySelector('[data-price-guests]')?.hasAttribute('data-half')).toBe(false);
  });

  it('the club rule ("innerhalb der Anmeldefrist") sits under the deadline; carts come after it', async () => {
    const el = await render({ ...copa, registrationClose: '2099-12-05T18:00:00', carts: { available: 9, total: 10 } });

    const rules = el.querySelectorAll('[data-guest-priority]');
    expect(rules.length).toBe(1);
    const deadline = el.querySelector('[data-registration-close]')!;
    expect(deadline.compareDocumentPosition(rules[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(rules[0].compareDocumentPosition(el.querySelector('[data-carts]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('without a deadline the club rule falls back to under the prices (still before the carts)', async () => {
    const el = await render({ ...copa, registrationClose: null, carts: { available: 9, total: 10 } });

    const rule = el.querySelector('[data-guest-priority]')!;
    expect(el.querySelector('[data-price-guests]')!.compareDocumentPosition(rule) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(rule.compareDocumentPosition(el.querySelector('[data-carts]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Amigos without prices: no empty list before the deadline', async () => {
    setTestFlavor(amigosFlavor);
    const el = await render({ ...copa, priceMembers: null, priceGuests: null, registrationClose: '2099-12-05T18:00:00' });

    const lists = Array.from(el.querySelectorAll('dl'));
    expect(lists.length).toBe(1);
    expect(lists[0].children.length).toBe(1);
  });

  it('no guest price: no club rule line', async () => {
    const el = await render({ ...copa, priceGuests: null });

    expect(el.querySelector('[data-guest-priority]')).toBeNull();
  });

  it('carts (member page) as a row', async () => {
    const el = await render({ ...copa, carts: { available: 3, total: 10 } });

    expect(el.querySelector('[data-carts] dd')?.textContent?.trim()).toBe('3 von 10 frei');
  });

  it('Amigos: no start, course or handicap rows (always the same there), no guest rule', async () => {
    setTestFlavor(amigosFlavor);
    const el = await render({ ...copa, priceMembers: null, priceGuests: null });

    expect(el.querySelector('[data-start-time]')).toBeNull();
    expect(el.querySelector('[data-location]')).toBeNull();
    expect(el.querySelector('[data-handicap]')).toBeNull();
    expect(el.querySelector('[data-guest-priority]')).toBeNull();
  });

  it('hasEventFacts: always with eventFacts (the handicap row), else only with content', () => {
    const empty: EventFactsValue = { ...copa, description: null, priceMembers: null, priceGuests: null, startTime: null, location: null };
    expect(hasEventFacts(empty, TestBed.inject(Features))).toBe(true);

    setTestFlavor(amigosFlavor);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideTestFlavor()] });
    expect(hasEventFacts(empty, TestBed.inject(Features))).toBe(false);
    expect(hasEventFacts({ ...empty, description: 'x' }, TestBed.inject(Features))).toBe(true);
  });
});
