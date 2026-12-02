import { Injectable, signal } from '@angular/core';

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

  set(target: BackTargetValue): void {
    this.value.set(target);
  }

  /** Clears only if `target` is still the current one (the next page's link may already have registered). */
  clear(target: BackTargetValue): void {
    if (this.value() === target) {
      this.value.set(null);
    }
  }
}
