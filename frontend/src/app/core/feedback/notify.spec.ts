import { TestBed } from '@angular/core/testing';
import { I18n } from '../i18n/i18n';
import { ConfirmService } from './confirm.service';
import { Notify, TOASTER } from './notify';

describe('Notify', () => {
  it('success is a toast; errors are a dialog that has to be acknowledged ("Das hat nicht geklappt")', () => {
    const toaster = { success: vi.fn(), info: vi.fn() };
    const confirm = { inform: vi.fn().mockResolvedValue(undefined) };
    TestBed.configureTestingModule({ providers: [{ provide: TOASTER, useValue: toaster }, { provide: ConfirmService, useValue: confirm }] });
    TestBed.inject(I18n).use('de', {
      auth: { logout_success: 'Erfolgreich abgemeldet' },
      events: { unregister_user_confirm: ':name abmelden?' },
      feedback: { error_title: 'Das hat nicht geklappt', warning_title: 'Bitte beachten' },
      actions: { understood: 'Verstanden' },
    });
    const notify = TestBed.inject(Notify);

    notify.success('auth.logout_success');
    notify.error('events.unregister_user_confirm', { name: 'Jane' });

    expect(toaster.success).toHaveBeenCalledWith('Erfolgreich abgemeldet');
    expect(confirm.inform).toHaveBeenCalledWith('Das hat nicht geklappt', 'Jane abmelden?', 'Verstanden');
  });

  it('shows a persistent translated toast with an action', () => {
    const toaster = { success: vi.fn(), info: vi.fn(), persistent: vi.fn() };
    TestBed.configureTestingModule({ providers: [{ provide: TOASTER, useValue: toaster }] });
    TestBed.inject(I18n).use('de', { update: { available: 'Neue Version', reload: 'Neu laden' } });
    const onAction = vi.fn();

    TestBed.inject(Notify).persistent('update.available', 'update.reload', onAction);

    expect(toaster.persistent).toHaveBeenCalledWith('Neue Version', { label: 'Neu laden', onClick: onAction });
  });

  it('warning() is a dialog too ("Bitte beachten"), never a toast', () => {
    const toaster = { success: vi.fn(), info: vi.fn(), persistent: vi.fn() };
    const confirm = { inform: vi.fn().mockResolvedValue(undefined) };
    TestBed.configureTestingModule({ providers: [{ provide: TOASTER, useValue: toaster }, { provide: ConfirmService, useValue: confirm }] });
    TestBed.inject(I18n).use('de', { events: { registered_without_cart: 'Kein Cart mehr frei.' }, feedback: { warning_title: 'Bitte beachten' }, actions: { understood: 'Verstanden' } });

    TestBed.inject(Notify).warning('events.registered_without_cart');

    expect(confirm.inform).toHaveBeenCalledWith('Bitte beachten', 'Kein Cart mehr frei.', 'Verstanden');
    expect(toaster.success).not.toHaveBeenCalled();
    expect(toaster.info).not.toHaveBeenCalled();
  });

  it('successCount() picks the plural form', () => {
    const toaster = { success: vi.fn(), info: vi.fn(), persistent: vi.fn() };
    TestBed.configureTestingModule({ providers: [{ provide: TOASTER, useValue: toaster }] });
    TestBed.inject(I18n).use('de', { events: { done: '1 Turnier gesperrt|:count Turniere gesperrt' } });
    const notify = TestBed.inject(Notify);

    notify.successCount('events.done', 1);
    notify.successCount('events.done', 3);

    expect(toaster.success).toHaveBeenNthCalledWith(1, '1 Turnier gesperrt');
    expect(toaster.success).toHaveBeenNthCalledWith(2, '3 Turniere gesperrt');
  });
});
