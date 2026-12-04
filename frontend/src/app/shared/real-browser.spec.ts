import { realBrowserLink } from './real-browser';

const URL = 'https://www.golfelfaro.es/de/maspalomas/turnierkalender';
const ANDROID = 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';

describe('realBrowserLink', () => {
  it('in a normal browser: the plain address in a new tab', () => {
    expect(realBrowserLink(URL, false, ANDROID)).toEqual({ href: URL, target: '_blank' });
    expect(realBrowserLink(URL, false, IPHONE)).toEqual({ href: URL, target: '_blank' });
  });

  it('installed app on Android: an intent link to the default browser, with the plain address as fallback', () => {
    const link = realBrowserLink(URL, true, ANDROID);
    expect(link.target).toBeNull();
    expect(link.href).toBe(
      'intent://www.golfelfaro.es/de/maspalomas/turnierkalender#Intent;scheme=https;action=android.intent.action.VIEW;' +
        'category=android.intent.category.BROWSABLE;S.browser_fallback_url=https%3A%2F%2Fwww.golfelfaro.es%2Fde%2Fmaspalomas%2Fturnierkalender;end',
    );
  });

  it('installed app on iPhone and iPad (which reports itself as a Mac with touch): Safari', () => {
    expect(realBrowserLink(URL, true, IPHONE)).toEqual({ href: `x-safari-${URL}`, target: null });
    expect(realBrowserLink(URL, true, IPAD, 5)).toEqual({ href: `x-safari-${URL}`, target: null });
  });

  it('installed app on a desktop (a Mac without touch, Windows) and non-https addresses: unchanged', () => {
    expect(realBrowserLink(URL, true, IPAD, 0)).toEqual({ href: URL, target: '_blank' });
    expect(realBrowserLink(URL, true, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toEqual({ href: URL, target: '_blank' });
    expect(realBrowserLink('http://x.example/', true, ANDROID)).toEqual({ href: 'http://x.example/', target: '_blank' });
  });
});
