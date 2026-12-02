import { TestBed } from '@angular/core/testing';
import de from '../../../i18n/de.json';
import { I18n } from '../../core/i18n/i18n';
import { RegistrationStatus } from './registration-status';

// Real German texts: a key reused for something else (e.g. a "Warteliste :count" chip) must not leak into the card.
describe('RegistrationStatus with the real texts', () => {
  async function render(state: 'registered' | 'waitlist') {
    TestBed.inject(I18n).use('de', de);
    const fixture = TestBed.createComponent(RegistrationStatus);
    fixture.componentRef.setInput('state', state);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('says "Du bist angemeldet" / "Du stehst auf der Warteliste" without placeholders', async () => {
    expect((await render('registered')).querySelector('h2')?.textContent?.trim()).toBe('Du bist angemeldet');
    expect((await render('waitlist')).querySelector('h2')?.textContent?.trim()).toBe('Du stehst auf der Warteliste');
  });
});
