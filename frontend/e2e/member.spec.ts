import { expect, test } from '@playwright/test';
import { confirmDialog, login, resetDatabase, toast, USERS, selectTable } from './support';

test.beforeEach(async ({ page }) => {
  resetDatabase();
  await login(page, USERS.member);
});

test('register with a comment from the detail page', async ({ page }) => {
  await page.goto('/events/1');
  await page.getByLabel('Kommentar').fill('Bringe einen Gast mit');
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await confirmDialog(page);
  await expect(toast(page, 'Erfolgreich angemeldet')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Du bist angemeldet' })).toBeVisible();

  await page.reload();
  // registered: the comment as text with "Kommentar ändern", not an open field
  await expect(page.locator('[data-my-comment]')).toContainText('Bringe einen Gast mit');
  await expect(page.getByRole('button', { name: 'Turnier abmelden' })).toBeVisible();

  await page.getByRole('button', { name: 'Kommentar ändern' }).click();
  await page.getByLabel('Kommentar').fill('Bringe zwei Gäste mit');
  await page.getByRole('button', { name: 'Kommentar speichern' }).click();
  await confirmDialog(page);
  await expect(page.locator('[data-my-comment]')).toContainText('Bringe zwei Gäste mit');
  await page.reload();
  await expect(page.locator('[data-my-comment]')).toContainText('Bringe zwei Gäste mit');
});

test('registering for a tournament with a dinner offers the dinner and registers for it with menu and table', async ({
  page,
}) => {
  await page.goto('/events/4');
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await confirmDialog(page);
  await expect(page.getByRole('alertdialog')).toContainText(
    "Möchtest du auch an 'E2E Abendessen' teilnehmen?",
  );
  await confirmDialog(page, 'Ja, anmelden');
  await expect(page).toHaveURL(/\/social-events\/1\?from=event$/);

  await page.getByLabel('Hauptgang').selectOption({ label: 'Fisch' });
  await selectTable(page.getByLabel('Tisch', { exact: true }), 2);
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await confirmDialog(page);

  await expect(page.getByRole('heading', { name: 'Du bist angemeldet' })).toBeVisible();
  await expect(page.getByText('Fisch')).toBeVisible();
  await expect(page.getByText('Tisch 2').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anlass abmelden' })).toBeVisible();
});

test('declining the dinner prompt stays on the tournament', async ({ page }) => {
  await page.goto('/events/4');
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await confirmDialog(page);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Nein danke' }).click();
  await expect(page).toHaveURL(/\/events\/4$/);
  await expect(page.getByRole('button', { name: 'Turnier abmelden' })).toBeVisible();
});

test('unregistering from "Turnier & Abendessen" removes both registrations', async ({ page }) => {
  await page.goto('/events/6');
  await page.getByRole('button', { name: 'Turnier abmelden' }).click();
  await expect(page.getByRole('alertdialog')).toContainText(
    'Von welchem Anlass möchtest du dich abmelden?',
  );
  await confirmDialog(page, 'Turnier & Abendessen');
  await expect(toast(page, 'Erfolgreich abgemeldet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anmelden', exact: true })).toBeVisible();

  await page.goto('/social-events/2');
  await expect(page.getByRole('button', { name: 'Anlass abmelden' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Anmelden', exact: true })).toBeVisible();
});

test('changing the table of an existing dinner registration keeps the registration', async ({
  page,
}) => {
  await page.goto('/social-events/2');
  const card = page.locator('[data-registration]');
  await expect(card).toContainText('Tisch 1');

  await card.getByRole('button', { name: 'Essen / Tisch ändern' }).click();
  await expect(card.getByLabel('Hauptgang')).toHaveValue('3');
  await card.getByLabel('Tisch', { exact: true }).selectOption({ label: 'Kein Wunsch' });
  await card.getByRole('button', { name: 'Speichern' }).click();
  await expect(toast(page, 'Änderung gespeichert')).toBeVisible();

  await expect(card.getByRole('button', { name: 'Anlass abmelden' })).toBeVisible();
  await expect(card).toContainText('Kein Wunsch');
  await page.reload();
  await expect(page.locator('[data-registration]')).toContainText('Kein Wunsch');
  await expect(page.locator('[data-registration]')).toContainText('Pasta');
});

test('a member brings a guest to the dinner, removes them, and unregistering removes the guest too', async ({
  page,
}) => {
  await page.goto('/social-events/2');
  const card = page.locator('[data-registration]');
  const addGuest = async () => {
    await card.getByRole('button', { name: 'Gast hinzufügen' }).click();
    const form = card.locator('[data-guest-form]');
    await form.getByLabel('Vorname').fill('Maria');
    await form.getByLabel('Nachname').fill('Muster');
    await form.getByLabel('Hauptgang').selectOption({ label: 'Pasta' });
    await form.getByRole('button', { name: 'Gast hinzufügen' }).click();
    await expect(card.locator('[data-my-guests]')).toContainText('Maria Muster');
  };

  // An incomplete guest is not sent; the missing fields are named instead of a silently disabled button
  await card.getByRole('button', { name: 'Gast hinzufügen' }).click();
  await card.locator('[data-guest-form]').getByRole('button', { name: 'Gast hinzufügen' }).click();
  await expect(card.locator('[data-guest-form]')).toContainText(
    'Das Feld Vorname ist erforderlich.',
  );
  await card.locator('[data-guest-form]').getByRole('button', { name: 'Abbrechen' }).click();

  await addGuest();
  await page.reload();
  await expect(card.locator('[data-my-guests]')).toContainText('Maria Muster');
  await expect(page.locator('[data-participants]')).toContainText('Maria Muster');

  const guest = card.locator('[data-guest]');
  await expect(guest).toContainText('Kein Wunsch');
  await guest.getByRole('button', { name: 'Gast ändern' }).click();
  await selectTable(guest.getByLabel('Tisch', { exact: true }), 1);
  await guest.getByRole('button', { name: 'Speichern' }).click();
  await expect(toast(page, 'Änderung für Maria Muster gespeichert')).toBeVisible();
  await expect(guest).toContainText('Tisch 1');
  await page.reload();
  await expect(card.locator('[data-guest]')).toContainText('Tisch 1');

  await card.locator('[data-guest]').getByRole('button', { name: 'Gast abmelden' }).click();
  await confirmDialog(page);
  await expect(card.locator('[data-my-guests]')).toHaveCount(0);

  await addGuest();
  await card.getByRole('button', { name: 'Anlass abmelden' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Maria Muster');
  await confirmDialog(page);
  await expect(page.getByRole('button', { name: 'Anmelden', exact: true })).toBeVisible();
  await expect(page.locator('[data-participants]')).not.toContainText('Maria Muster');
});

test('a member registers with the last cart, gives it back and takes it again', async ({
  page,
}) => {
  await page.goto('/events/7');
  await expect(page.locator('[data-carts]')).toContainText('1 von 1 frei');
  await page.getByLabel('Ich brauche ein Cart').check();
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await confirmDialog(page);
  await expect(toast(page, 'Erfolgreich angemeldet')).toBeVisible();
  await expect(page.locator('[data-my-cart]')).toContainText('Du hast ein Cart reserviert.');
  await expect(page.locator('[data-carts]')).toContainText('0 von 1 frei');

  await page.getByRole('button', { name: 'Cart zurückgeben' }).click();
  await expect(toast(page, 'Cart zurückgegeben')).toBeVisible();
  await expect(page.locator('[data-my-cart]')).toContainText('Du hast kein Cart reserviert.');
  await page.reload();
  await expect(page.locator('[data-carts]')).toContainText('1 von 1 frei');
  await page.getByRole('button', { name: 'Cart reservieren' }).click();
  await expect(page.locator('[data-my-cart]')).toContainText('Du hast ein Cart reserviert.');
});

test('registering for a full tournament puts the member on the waitlist', async ({ page }) => {
  await page.goto('/events/2');
  await page.getByRole('button', { name: 'Warteliste', exact: true }).click();
  // Its own dialog: "Turnier ist voll", not registered yet, amber button instead of the green "Bestätigen"
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Turnier ist voll');
  await expect(dialog).toContainText('noch nicht angemeldet');
  await expect(dialog.getByRole('button', { name: 'Bestätigen' })).toHaveCount(0);
  await confirmDialog(page, 'Auf die Warteliste');
  // afterwards a dialog (to be acknowledged), not a toast that fades away
  await expect(dialog).toContainText('Du stehst auf der Warteliste');
  await expect(dialog).toContainText('Platz 1');
  await dialog.getByRole('button', { name: 'Verstanden' }).click();
  await expect(toast(page, 'Erfolgreich angemeldet')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Du stehst auf der Warteliste' })).toBeVisible();
  await expect(page.locator('[data-waitlist-position]')).toContainText('Platz 1');
});

test('quick registration from the calendar card', async ({ page }) => {
  await page.goto('/?month=2099-06');
  const card = page
    .locator('[data-card]:visible')
    .filter({ hasText: 'E2E Turnier' })
    .filter({ hasNotText: /Voll|Gesperrt|Dinner|Admin/ })
    .first();
  await card.getByRole('button', { name: 'Anmelden' }).click();
  await confirmDialog(page);
  await expect(toast(page, 'Erfolgreich angemeldet')).toBeVisible();
  await expect(card).toContainText('Angemeldet');
});

test('a tournament opened from far down the calendar starts at the top', async ({ page }) => {
  await page.goto('/?month=2099-06');
  const link = page.locator('[data-card]:visible a[href^="/events/"]').last();
  await link.scrollIntoViewIfNeeded();
  // Make sure the page really is scrolled (the desktop calendar may fit, then force a little offset)
  await page.evaluate(() => window.scrollBy(0, 40));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

  await link.click();
  await expect(page).toHaveURL(/\/events\/\d+$/);
  await expect(page.locator('[data-hero]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('"Zurück" on a dinner opened from its tournament leads back to the tournament, from the calendar to the calendar', async ({
  page,
}) => {
  // Only the visible back link counts: phones show it in the green bar, desktop above the title
  const back = page.getByRole('link', { name: 'Zurück', exact: true });

  await page.goto('/events/4');
  await page.locator('a[href="/social-events/1?from=event"]').click();
  await expect(page.getByRole('heading', { name: 'E2E Abendessen' })).toBeVisible();
  await back.click();
  await expect(page).toHaveURL(/\/events\/4$/);

  await page.goto('/social-events/1');
  await back.click();
  await expect(page).toHaveURL(/\/\?month=2099-06$/);
});

test('"Zurück" while changing menu/table closes the form and stays on the dinner page', async ({
  page,
}) => {
  await page.goto('/social-events/2');
  const card = page.locator('[data-registration]');
  await card.getByRole('button', { name: 'Essen / Tisch ändern' }).click();
  await expect(card.getByRole('button', { name: 'Speichern' })).toBeVisible();

  // while the form is open, "Zurück" is a button that closes it
  await page.getByRole('button', { name: 'Zurück', exact: true }).click();
  await expect(card.getByRole('button', { name: 'Speichern' })).toHaveCount(0);
  await expect(page).toHaveURL(/\/social-events\/2$/);
});

test.describe('club start list / results (El Faro)', () => {
  // page.route doesn't see requests made through the app's service worker
  test.use({ serviceWorkers: 'block' });

  test("locked tournament: the club's start list as a button once it is published, otherwise the club calendar", async ({
    page,
  }) => {
    // the backend asks the club site; here the browser gets the answer directly (no request to the real club site)
    await page.route('**/api/events/3/club-files', (route) =>
      route.fulfill({ json: { startlist: true, results: false } }),
    );
    await page.goto('/events/3');
    const notice = page.locator('[data-results]');
    await expect(notice).toContainText('Die Startliste ist veröffentlicht.');
    const button = notice.getByRole('link', { name: 'Startliste' });
    await expect(button).toHaveAttribute('href', '/api/events/3/club-files/startlist');
    await expect(button).toHaveAttribute('target', '_blank');
    await expect(notice.locator('[data-club-calendar]')).toHaveCount(0);

    await page.unroute('**/api/events/3/club-files');
    await page.route('**/api/events/3/club-files', (route) =>
      route.fulfill({ json: { startlist: false, results: false } }),
    );
    await page.reload();
    await expect(notice.getByRole('link', { name: 'Zum Turnierkalender' })).toHaveAttribute(
      'href',
      'https://www.golfelfaro.es/de/maspalomas/turnierkalender',
    );
    await expect(notice.locator('[data-club-file]')).toHaveCount(0);
  });
});

test('a dinner with starters: the member picks starter and main course, both show in the own line', async ({
  page,
}) => {
  await page.goto('/social-events/3');
  await page.getByLabel('Vorspeise').selectOption({ label: 'Salat' });
  await page.getByLabel('Hauptgang').selectOption({ label: 'Fisch' });
  await selectTable(page.getByLabel('Tisch', { exact: true }), 1);
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await confirmDialog(page);
  await expect(page.locator('[data-my-choice]')).toHaveText('Salat · Fisch · Tisch 1');
  // the table section lists the member under "Tisch 1"
  await expect(page.locator('[data-table-group]').filter({ hasText: 'Tisch 1' })).toContainText(
    '1 von 6 Plätzen',
  );
});

test('birdie pool: the holes in the facts, joining when registering (El Faro: 5 €), leaving again', async ({
  page,
}) => {
  await page.goto('/events/8');
  await expect(page.locator('[data-birdie]')).toContainText('Par-4-Löcher');
  await page.getByLabel('Beim Birdie-Pool mitmachen (5 €)').check();
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await confirmDialog(page);
  await expect(page.locator('[data-my-birdie]')).toHaveText(
    'Du machst beim Birdie-Pool mit (5 €).',
  );

  await page.getByRole('button', { name: 'Aus dem Birdie-Pool austreten' }).click();
  await expect(page.locator('[data-my-birdie]')).toHaveText(
    'Du machst beim Birdie-Pool nicht mit.',
  );
});

test.describe('club news banner (El Faro)', () => {
  // page.route doesn't see requests made through the app's service worker
  test.use({ serviceWorkers: 'block' });

  test('the newest club post as a banner; once opened it stays hidden until a newer one', async ({
    page,
  }) => {
    let latest = {
      title: 'COPA 2026 / WEIHNACHTSFEIER',
      url: 'https://www.golfelfaro.es/de/maspalomas/copa-2026',
    };
    await page.route('**/api/club-news', (route) => route.fulfill({ json: { latest } }));
    await page.goto('/');
    const banner = page.locator('[data-club-news]');
    await expect(banner).toContainText('Neu beim Club');
    await expect(banner).toContainText('COPA 2026 / WEIHNACHTSFEIER');
    await expect(banner.locator('[data-club-news-link]')).toHaveAttribute('href', latest.url);

    // opening it (a new tab) hides the banner, also after a reload
    const popup = page.waitForEvent('popup');
    await banner.locator('[data-club-news-link]').click();
    await (await popup).close();
    await expect(banner).toHaveCount(0);
    const answered = page.waitForResponse('**/api/club-news');
    await page.reload();
    await answered;
    await expect(banner).toHaveCount(0);

    latest = { title: 'NEUES TURNIER', url: 'https://www.golfelfaro.es/de/maspalomas/neu' };
    await page.reload();
    await expect(banner).toContainText('NEUES TURNIER');
  });
});
