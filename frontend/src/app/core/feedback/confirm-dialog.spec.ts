import { TestBed } from '@angular/core/testing';
import { I18n } from '../i18n/i18n';
import { ConfirmDialog } from './confirm-dialog';
import { ConfirmService } from './confirm.service';

describe('ConfirmDialog', () => {
  function button(text: string): HTMLButtonElement {
    return Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === text)!;
  }

  beforeEach(() => {
    TestBed.inject(I18n).use('de', {
      calendar: { confirmation: 'Bestätigung' },
      actions: { cancel: 'Abbrechen', confirm: 'Bestätigen' },
    });
  });

  it('shows the pending question and resolves true on confirm', async () => {
    const fixture = TestBed.createComponent(ConfirmDialog);
    const confirm = TestBed.inject(ConfirmService);
    await fixture.whenStable();

    const answer = confirm.ask('Möchtest du dich wirklich von diesem Turnier abmelden?');
    await fixture.whenStable();

    expect(document.body.textContent).toContain('Bestätigung');
    expect(document.body.textContent).toContain('Möchtest du dich wirklich von diesem Turnier abmelden?');
    button('Bestätigen').click();
    await expect(answer).resolves.toBe(true);
  });

  it('resolves false on cancel', async () => {
    const fixture = TestBed.createComponent(ConfirmDialog);
    const confirm = TestBed.inject(ConfirmService);
    await fixture.whenStable();

    const answer = confirm.ask('Sicher?');
    await fixture.whenStable();
    button('Abbrechen').click();

    await expect(answer).resolves.toBe(false);
  });

  it('renders custom title and all actions of choose()', async () => {
    const fixture = TestBed.createComponent(ConfirmDialog);
    const confirm = TestBed.inject(ConfirmService);
    await fixture.whenStable();

    const choice = confirm.choose({
      title: 'Abmeldung',
      message: 'Von welchem Anlass möchtest du dich abmelden?',
      actions: [
        { value: 'tournament', label: 'Nur Turnier' },
        { value: 'both', label: 'Turnier & Abendessen' },
      ],
    });
    await fixture.whenStable();

    expect(document.body.textContent).toContain('Abmeldung');
    button('Turnier & Abendessen').click();
    await expect(choice).resolves.toBe('both');
  });

  it('waitlist variant: hourglass above the title and an amber (not green) action button', async () => {
    const fixture = TestBed.createComponent(ConfirmDialog);
    const confirm = TestBed.inject(ConfirmService);
    await fixture.whenStable();

    const answer = confirm.choose({
      icon: 'waitlist',
      title: 'Turnier ist voll',
      message: 'Du kommst auf die Warteliste.',
      actions: [{ value: 'join', label: 'Auf die Warteliste', warning: true }],
    });
    await fixture.whenStable();

    expect(document.querySelector('[data-dialog-icon="waitlist"]')).not.toBeNull();
    expect(button('Auf die Warteliste').className).toContain('bg-amber-700');
    button('Auf die Warteliste').click();
    await expect(answer).resolves.toBe('join');
  });

  it('normal questions have no icon and the usual button', async () => {
    const fixture = TestBed.createComponent(ConfirmDialog);
    const confirm = TestBed.inject(ConfirmService);
    await fixture.whenStable();

    void confirm.ask('Sicher?');
    await fixture.whenStable();

    expect(document.querySelector('[data-dialog-icon]')).toBeNull();
    expect(button('Bestätigen').className).not.toContain('bg-amber-700');
    button('Abbrechen').click();
  });

  it('a document to read first: a link in a new tab, the dialog stays open', async () => {
    const fixture = TestBed.createComponent(ConfirmDialog);
    const confirm = TestBed.inject(ConfirmService);
    await fixture.whenStable();

    void confirm.ask('Anmelden?', { link: { href: '/api/events/3/rules', label: 'Spielregeln ansehen' } });
    await fixture.whenStable();

    const link = document.querySelector<HTMLAnchorElement>('[data-dialog-link]')!;
    expect(link.textContent?.trim()).toBe('Spielregeln ansehen');
    expect(link.getAttribute('href')).toBe('/api/events/3/rules');
    expect(link.getAttribute('target')).toBe('_blank');
    button('Abbrechen').click();
  });

  it('without a document no link', async () => {
    const fixture = TestBed.createComponent(ConfirmDialog);
    const confirm = TestBed.inject(ConfirmService);
    await fixture.whenStable();

    void confirm.ask('Sicher?');
    await fixture.whenStable();

    expect(document.querySelector('[data-dialog-link]')).toBeNull();
    button('Abbrechen').click();
  });

  it('blank lines in a message show as paragraphs', async () => {
    const fixture = TestBed.createComponent(ConfirmDialog);
    const confirm = TestBed.inject(ConfirmService);
    await fixture.whenStable();

    void confirm.inform('Abmelden nicht mehr möglich', 'Du bist weiterhin angemeldet.\n\nBitte anrufen.', 'Verstanden');
    await fixture.whenStable();

    const description = document.querySelector('[hlmAlertDialogDescription]')!;
    expect(description.className).toContain('whitespace-pre-line');
    expect(description.textContent).toContain('angemeldet.\n\nBitte');
    button('Verstanden').click();
  });

  it('uses a custom cancel label', async () => {
    const fixture = TestBed.createComponent(ConfirmDialog);
    const confirm = TestBed.inject(ConfirmService);
    await fixture.whenStable();

    const choice = confirm.choose({ message: 'Auch Abendessen?', actions: [{ value: 'yes', label: 'Ja' }], cancelLabel: 'Nein danke' });
    await fixture.whenStable();
    button('Nein danke').click();

    await expect(choice).resolves.toBeNull();
  });
});
