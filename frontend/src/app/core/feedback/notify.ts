import { Injectable, InjectionToken, inject } from '@angular/core';
import { toast } from '@spartan-ng/brain/sonner';
import { I18n, Params } from '../i18n/i18n';
import { ConfirmService } from './confirm.service';

export interface Toaster {
  success(message: string): unknown;
  info(message: string): unknown;
  /** Stays until dismissed; the action button runs `action.onClick`. */
  persistent(message: string, action: ToastAction): unknown;
}

export interface ToastAction {
  label: string;
  onClick: () => unknown;
}

export const TOASTER = new InjectionToken<Toaster>('TOASTER', {
  factory: () => ({
    success: (message) => toast.success(message),
    info: (message) => toast.info(message),
    persistent: (message, action) =>
      toast(message, { duration: Infinity, action: { label: action.label, onClick: () => void action.onClick() } }),
  }),
});

/**
 * Feedback for the member. Success ("done, all good") is a toast that fades away; errors and warnings are dialogs that
 * have to be acknowledged with "Verstanden" – a message that something did not work (or not as expected) must not
 * disappear before it was read (most members are 60+).
 */
@Injectable({ providedIn: 'root' })
export class Notify {
  private readonly i18n = inject(I18n);
  private readonly toaster = inject(TOASTER);
  private readonly confirm = inject(ConfirmService);

  success(key: string, params?: Params): void {
    this.toaster.success(this.i18n.t(key, params));
  }

  /** Plural texts ("1 Turnier gesperrt|:count Turniere gesperrt"). */
  successCount(key: string, count: number): void {
    this.toaster.success(this.i18n.choice(key, count));
  }

  /** Something did not work: a dialog "Das hat nicht geklappt". */
  error(key: string, params?: Params): void {
    void this.confirm.inform(this.i18n.t('feedback.error_title'), this.i18n.t(key, params), this.i18n.t('actions.understood'));
  }

  info(key: string, params?: Params): void {
    this.toaster.info(this.i18n.t(key, params));
  }

  /** It worked, but differently than expected: a dialog "Bitte beachten". */
  warning(key: string, params?: Params): void {
    void this.confirm.inform(this.i18n.t('feedback.warning_title'), this.i18n.t(key, params), this.i18n.t('actions.understood'));
  }

  /** Toast that stays until dismissed, with a translated action button. */
  persistent(key: string, actionKey: string, onAction: () => unknown): void {
    this.toaster.persistent(this.i18n.t(key), { label: this.i18n.t(actionKey), onClick: onAction });
  }
}
