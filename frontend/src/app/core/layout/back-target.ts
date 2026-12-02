import { Injectable, computed, signal } from '@angular/core';

export interface BackTargetValue {
  readonly link: string | readonly (string | number)[];
  readonly queryParams: Record<string, string> | null;
}

/**
 * Where "‹ Zurück" in the top bar leads: the logical parent of the current page (not browser history, which is
 * empty or leaves the app when a member opens a link from an e-mail). Set by the page's `app-back-link`, so each
 * page defines its target in one place; null on pages without one (calendar, login).
 */
@Injectable({ providedIn: 'root' })
export class BackTarget {
  private readonly value = signal<BackTargetValue | null>(null);
  readonly current = this.value.asReadonly();
  private readonly interceptor = signal<(() => void) | null>(null);
  /** While a page has an editor open, "Zurück" closes it (like "Abbrechen") instead of leaving the page. */
  readonly intercepting = computed(() => this.interceptor() !== null);

  set(target: BackTargetValue): void {
    this.value.set(target);
  }

  /** Colour of the page's header band (`app-hero`); on phones the green bar takes it, so bar and band are one block. */
  readonly barTone = signal<'primary' | 'social'>('primary');

  /** "Zurück" runs `close` instead of navigating until `release()` – e.g. while menu/table or a guest is edited. */
  intercept(close: () => void): void {
    this.interceptor.set(close);
  }

  release(): void {
    this.interceptor.set(null);
  }

  /** Called by the back links: true when an open editor was closed (the click must not navigate). */
  handleBack(): boolean {
    const close = this.interceptor();
    if (close === null) {
      return false;
    }
    close();
    return true;
  }

  /** Clears only if `target` is still the current one (the next page's link may already have registered). */
  clear(target: BackTargetValue): void {
    if (this.value() === target) {
      this.value.set(null);
    }
  }
}
