import { Injectable, signal } from '@angular/core';

export interface ConfirmAction {
  value: string;
  label: string;
  danger?: boolean;
  /** Amber instead of green: an outcome the member must not mistake for the usual "yes" (waitlist). */
  warning?: boolean;
}

export interface ConfirmRequest {
  /** Already translated. Defaults to the "Bestätigung" title in the dialog. */
  title?: string;
  message: string;
  actions: ConfirmAction[];
  /** Already translated. Defaults to "actions.cancel". */
  cancelLabel?: string;
  /** Big icon above the title: the hourglass for "you only get on the waitlist". */
  icon?: 'waitlist';
  /** A document to read before answering (e.g. the tournament's rules PDF): opens in a new tab, the dialog stays. */
  link?: { href: string; label: string };
}

/**
 * `if (await confirm.ask(i18n.t('…'))) { … }` for yes/no,
 * `await confirm.choose({ message, actions })` for several options (null = cancelled).
 * Rendered by <app-confirm-dialog> in the app shell.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly _pending = signal<ConfirmRequest | null>(null);
  readonly pending = this._pending.asReadonly();
  private resolve: ((value: string | null) => void) | null = null;

  /** Yes/no question; the confirm button uses the "actions.confirm" label. */
  async ask(message: string, options: { danger?: boolean; confirmLabel?: string; link?: ConfirmRequest['link'] } = {}): Promise<boolean> {
    const answer = await this.choose({
      message,
      actions: [{ value: 'confirm', label: options.confirmLabel ?? '', danger: options.danger }],
      link: options.link,
    });
    return answer === 'confirm';
  }

  /**
   * Information only ("why can't I?"): title, message and a single "Verstanden" button. Used where an action is
   * greyed out but still tappable, so no tap goes unanswered (older members took a dead button for done).
   */
  async inform(title: string, message: string, okLabel: string): Promise<void> {
    await this.choose({ title, message, actions: [], cancelLabel: okLabel });
  }

  choose(request: ConfirmRequest): Promise<string | null> {
    this.resolve?.(null);
    return new Promise<string | null>((resolve) => {
      this.resolve = resolve;
      this._pending.set(request);
    });
  }

  /** `true`/`false` keep working for ask(); `null` cancels. */
  answer(value: string | boolean | null): void {
    const resolve = this.resolve;
    this.resolve = null;
    this._pending.set(null);
    resolve?.(value === true ? 'confirm' : value === false ? null : value);
  }
}
