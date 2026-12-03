import { TestBed } from '@angular/core/testing';
import { I18n, LANGUAGE_STORAGE_KEY, interpolate, loadLocale, lookup, negotiateLocale, resolveLocale, withoutLangParam } from './i18n';

describe('negotiateLocale', () => {
  it('picks the first supported primary language', () => {
    expect(negotiateLocale(['fr-FR', 'es-ES', 'de'])).toBe('es');
    expect(negotiateLocale(['de-CH'])).toBe('de');
    expect(negotiateLocale(['EN-us'])).toBe('en');
  });

  it('falls back to de', () => {
    expect(negotiateLocale(['fr', 'it'])).toBe('de');
    expect(negotiateLocale([])).toBe('de');
  });
});

describe('resolveLocale (?lang= override for testing)', () => {
  function memory(initial: Record<string, string> = {}) {
    const data = { ...initial };
    return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
  }

  it('?lang= wins over the browser and is remembered on the device', () => {
    const storage = memory();
    expect(resolveLocale('?lang=de', storage, ['en-US'])).toBe('de');
    expect(storage.data[LANGUAGE_STORAGE_KEY]).toBe('de');
    // next visit without the parameter: still German
    expect(resolveLocale('', storage, ['en-US'])).toBe('de');
    // switch back
    expect(resolveLocale('?month=2099-06&lang=en', storage, ['de'])).toBe('en');
    expect(resolveLocale('', storage, ['de'])).toBe('en');
  });

  it('ignores invalid values (parameter and stored) and falls back to the browser languages', () => {
    const storage = memory({ [LANGUAGE_STORAGE_KEY]: 'fr' });
    expect(resolveLocale('?lang=fr', storage, ['es'])).toBe('es');
    expect(storage.data[LANGUAGE_STORAGE_KEY]).toBe('fr');
    expect(resolveLocale('', memory(), ['en'])).toBe('en');
  });

  it('works without storage (private mode)', () => {
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(resolveLocale('?lang=es', broken, ['de'])).toBe('es');
    expect(resolveLocale('', broken, ['en'])).toBe('en');
    expect(resolveLocale('', null, ['en'])).toBe('en');
  });

  it('withoutLangParam removes only lang, keeps path, other params and hash', () => {
    expect(withoutLangParam('https://x.ch/events/3?lang=de&from=event#top')).toBe('/events/3?from=event#top');
    expect(withoutLangParam('https://x.ch/?lang=de')).toBe('/');
    expect(withoutLangParam('https://x.ch/?month=2099-06')).toBeNull();
  });
});

describe('lookup / interpolate', () => {
  const table = { events: { unregister: 'Turnier abmelden', nested: { deep: 'x' } } };

  it('resolves dotted keys to strings only', () => {
    expect(lookup(table, 'events.unregister')).toBe('Turnier abmelden');
    expect(lookup(table, 'events.nested')).toBeUndefined();
    expect(lookup(table, 'events.missing')).toBeUndefined();
  });

  it('replaces :name placeholders and keeps unknown ones', () => {
    expect(interpolate(':name abmelden? (:other)', { name: 'Jane' })).toBe('Jane abmelden? (:other)');
    expect(interpolate('min :min', { min: 3 })).toBe('min 3');
  });
});

describe('I18n', () => {
  let i18n: I18n;

  beforeEach(() => {
    i18n = TestBed.inject(I18n);
    i18n.use('de', {
      events: { unregister_user_confirm: ':name abmelden?' },
      count: { players: 'Ein Spieler|:count Spieler', three: 'keine|einer|viele' },
    });
  });

  it('translates with params and returns the key when missing', () => {
    expect(i18n.t('events.unregister_user_confirm', { name: 'Jane' })).toBe('Jane abmelden?');
    expect(i18n.t('does.not.exist')).toBe('does.not.exist');
    expect(i18n.locale()).toBe('de');
  });

  it('chooses plural forms', () => {
    expect(i18n.choice('count.players', 1)).toBe('Ein Spieler');
    expect(i18n.choice('count.players', 4)).toBe('4 Spieler');
    expect(i18n.choice('count.three', 0)).toBe('keine');
    expect(i18n.choice('count.three', 1)).toBe('einer');
    expect(i18n.choice('count.three', 7)).toBe('viele');
  });

  it('loads a locale through the loader', async () => {
    await i18n.load('en', async () => ({ nav: { logout: 'Logout' } }));

    expect(i18n.locale()).toBe('en');
    expect(i18n.t('nav.logout')).toBe('Logout');
  });
});

describe('loadLocale', () => {
  it('loads the real German file', async () => {
    const table = await loadLocale('de');

    expect(lookup(table, 'events.unregister')).toBe('Turnier abmelden');
    expect(lookup(table, 'nav.logout')).toBe('Logout');
  });
});
