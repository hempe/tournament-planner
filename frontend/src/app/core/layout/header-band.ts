import { Injectable, TemplateRef, signal } from '@angular/core';

/**
 * Lets a page put content into the green start band of the header (phones, start page, members): the calendar's
 * "‹ Dezember 2026 ›" then sits in the band instead of a plain row below it.
 *
 * The header sets `available` while it shows the band; a page registers a template while it is shown and falls back to
 * its own markup whenever the band is not there (desktop, admins, other pages).
 */
@Injectable({ providedIn: 'root' })
export class HeaderBand {
  /** The header currently shows the green start band (phones). */
  readonly available = signal(false);
  private readonly _content = signal<TemplateRef<unknown> | null>(null);
  readonly content = this._content.asReadonly();

  set(template: TemplateRef<unknown>): void {
    this._content.set(template);
  }

  /** Only clears the slot if it still holds this page's template (the next page may have set its own already). */
  clear(template: TemplateRef<unknown>): void {
    if (this._content() === template) {
      this._content.set(null);
    }
  }
}
