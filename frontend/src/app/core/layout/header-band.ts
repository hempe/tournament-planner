import { Injectable, signal } from '@angular/core';

/**
 * The green start band of the header (phones, start page and lists) and a page that wants a card to reach into it
 * (the calendar's month navigation, like the status card on the tournament page reaches into its header band).
 *
 * The header sets `available` while it shows the band and leaves room at its bottom while `overlap` is requested.
 */
@Injectable({ providedIn: 'root' })
export class HeaderBand {
  /** The header currently shows the green start band (phones). */
  readonly available = signal(false);
  /** A page puts a card over the band's lower edge: the band gets extra room at the bottom. */
  readonly overlap = signal(false);
}
