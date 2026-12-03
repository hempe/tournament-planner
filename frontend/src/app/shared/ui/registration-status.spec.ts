import { TestBed } from '@angular/core/testing';
import de from '../../../i18n/de.json';
import { I18n } from '../../core/i18n/i18n';
import { RegistrationStatus } from './registration-status';

// Real German texts: a key reused for something else (e.g. a "Warteliste :count" chip) must not leak into the card.
describe('RegistrationStatus with the real texts', () => {
  async function render(state: 'registered' | 'waitlist', tone: 'primary' | 'social' = 'primary') {
    TestBed.inject(I18n).use('de', de);
    const fixture = TestBed.createComponent(RegistrationStatus);
    fixture.componentRef.setInput('state', state);
    fixture.componentRef.setInput('tone', tone);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('says "Du bist angemeldet" / "Du stehst auf der Warteliste" without placeholders', async () => {
    expect((await render('registered')).querySelector('h2')?.textContent?.trim()).toBe('Du bist angemeldet');
    expect((await render('waitlist')).querySelector('h2')?.textContent?.trim()).toBe('Du stehst auf der Warteliste');
  });

  it('registered: solid circle in the club colour (dinner: blue); waitlist: solid amber (never taken for registered)', async () => {
    const circle = async (state: 'registered' | 'waitlist', tone: 'primary' | 'social' = 'primary') =>
      (await render(state, tone)).querySelector('[data-status] > span')!;

    const green = await circle('registered');
    expect(green.className).toContain('bg-primary');
    expect(green.className).toContain('text-primary-foreground');
    expect((await circle('registered', 'social')).className).toContain('bg-[var(--social)]');
    expect((await circle('waitlist')).className).toContain('bg-amber-700');
  });
});
