/**
 * Link to an external page that should open in the phone's real browser.
 *
 * In the installed app (display-mode standalone) external links open in an in-app browser layer, which can't handle
 * some pages (El Faro's PDF downloads end on a blank page there). There:
 * - Android: an intent link – Android hands the address to the default browser (falls back to the plain address);
 * - iPhone/iPad: `x-safari-https://` opens Safari (iOS 17+; older versions ignore it, the button then does nothing –
 *   rare, members' phones get updates).
 * Everywhere else (normal browser, desktop) the address stays as it is and opens in a new tab.
 */
export interface RealBrowserLink {
  href: string;
  /** "_blank" for the plain address (the app stays open behind it); null when the link leaves for another app anyway. */
  target: '_blank' | null;
}

export function realBrowserLink(
  url: string,
  standalone = typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches,
  userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent,
  touchPoints = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints,
): RealBrowserLink {
  if (!standalone || !url.startsWith('https://')) {
    return { href: url, target: '_blank' };
  }
  if (/Android/i.test(userAgent)) {
    const rest = url.slice('https://'.length);
    return {
      href: `intent://${rest}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${encodeURIComponent(url)};end`,
      target: null,
    };
  }
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)) {
    return { href: `x-safari-${url}`, target: null };
  }
  return { href: url, target: '_blank' };
}
