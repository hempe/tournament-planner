import { DestroyRef, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';

/** Path of a router URL without query string and fragment. */
export function pathOf(url: string): string {
  return url.split(/[?#]/, 1)[0];
}

/**
 * Opens every new page at the top. Without it a tournament opened from far down the calendar opened scrolled (and
 * Firefox on Android then left the sticky green bar white until the next scroll). Only a change of the path counts:
 * the calendar keeps month, day and view in the query string, switching those must not jump the page.
 * (The router's own `scrollPositionRestoration: 'top'` also fires on query changes; `'enabled'` restores before the
 * calendar has loaded its data, so the position fell back to 0 anyway.)
 */
export function scrollToTopOnPageChange(): void {
  const router = inject(Router);
  let last: string | null = null;
  const sub = router.events.subscribe((event) => {
    if (!(event instanceof NavigationEnd)) return;
    const path = pathOf(event.urlAfterRedirects);
    if (last !== null && path !== last) window.scrollTo(0, 0);
    last = path;
  });
  inject(DestroyRef).onDestroy(() => sub.unsubscribe());
}
