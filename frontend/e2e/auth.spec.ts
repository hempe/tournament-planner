import { expect, test } from '@playwright/test';
import { login, resetDatabase, toast, USERS } from './support';

test.beforeEach(() => resetDatabase());

test('anonymous visitors see a login link and no logout button', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Mitglieder Anmeldung' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Logout' })).toHaveCount(0);
});

test('wrong credentials show an error and keep the user on the login page', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Benutzername').fill('member');
  await page.getByLabel('Passwort', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: 'Mitglieder Anmeldung' }).click();
  await expect(page.getByRole('alert')).toHaveText('Anmeldung fehlgeschlagen');
  // El Faro: after a failed login, the reminder where the login data is
  await expect(page.locator('[data-credentials-hint]')).toContainText('Mitgliedskarte');
  await expect(page).toHaveURL(/\/login$/);
});

test('login and logout', async ({ page }) => {
  await login(page, USERS.member);
  await expect(page).toHaveURL('/');
  await expect(page.locator('header')).toContainText('Max Muster');

  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(toast(page, 'Erfolgreich ausgeloggt')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mitglieder Anmeldung' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Logout' })).toHaveCount(0);
});

test('a protected page redirects to the login and returns after signing in', async ({ page }) => {
  await page.goto('/events/1');
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel('Benutzername').fill('member');
  await page.getByLabel('Passwort', { exact: true }).fill('Member123!');
  await page.getByRole('button', { name: 'Mitglieder Anmeldung' }).click();
  await expect(page).toHaveURL(/\/events\/1$/);
  await expect(page.getByRole('heading', { name: 'E2E Turnier' })).toBeVisible();
});

test('a member cannot open admin pages', async ({ page }) => {
  await login(page, USERS.member);
  await page.goto('/users');
  await expect(page.getByRole('heading', { name: 'Benutzer', exact: true })).toHaveCount(0);
});

test('branding header: green account bar above the logo and club name', async ({ page, isMobile }) => {
  await page.goto('/');
  const logo = page.locator('header img[src="/favicon.svg"]:not([aria-hidden])');
  await expect(logo).toBeVisible();
  await expect(page.getByTestId('site-name')).toContainText('EL FARO DE MASPALOMAS');

  const logoBox = (await logo.boundingBox())!;
  expect(logoBox.width).toBe(isMobile ? 75 : 100);

  // Login lives in the green bar at the top (as the utility bar on www.golfelfaro.es), right-aligned
  const login = page.getByRole('link', { name: 'Mitglieder Anmeldung' });
  const loginBox = (await login.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(loginBox.y + loginBox.height).toBeLessThanOrEqual(logoBox.y);
  expect(loginBox.x + loginBox.width).toBeGreaterThan(viewport.width - 40);
  const barColour = await login.evaluate((el) => getComputedStyle(el.closest('.bg-primary')!).backgroundColor);
  // Darker club green for the bar (white text 5.5:1) ...
  expect(barColour).toBe('rgb(79, 116, 16)');
  // ... and the same strong green for open tournaments in the calendar (pale = registered, strong = open)
  await page.goto('/?month=2099-06');
  const openCard = page.locator('[data-card][data-state="open"]:visible').first();
  await expect(openCard).toBeVisible();
  expect(await openCard.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(79, 116, 16)');
});

test('?lang= switches the language for testing, is remembered on the device and leaves the address bar', async ({ page }) => {
  await page.goto('/?lang=en');
  await expect(page.locator('[data-login]')).toHaveText('Member Login');
  await expect(page).not.toHaveURL(/lang=/);

  // remembered: a normal visit (German browser) stays English
  await page.goto('/');
  await expect(page.locator('[data-login]')).toHaveText('Member Login');

  // and back
  await page.goto('/?lang=de');
  await expect(page.locator('[data-login]')).toHaveText('Mitglieder Anmeldung');
});

test('"Angemeldet bleiben": without a session the device logs in again; unticked it does not', async ({ page, context }) => {
  const dropSession = async () => {
    const session = (await context.cookies()).filter((c) => c.name === 'PHPSESSID');
    expect(session.length).toBe(1);
    await context.clearCookies({ name: 'PHPSESSID' });
  };

  // ticked by default
  await login(page, USERS.member);
  expect((await context.cookies()).find((c) => c.name === 'tp_remember')?.httpOnly).toBe(true);
  await dropSession();
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Logout' })).toBeVisible();

  // logout ends it on this device
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page.locator('[data-login]')).toBeVisible();
  expect((await context.cookies()).find((c) => c.name === 'tp_remember')).toBeUndefined();

  // unticked: a lost session means logging in again
  await page.goto('/login');
  await page.getByLabel('Benutzername').fill(USERS.member.username);
  await page.getByLabel('Passwort', { exact: true }).fill(USERS.member.password);
  await page.getByLabel('Angemeldet bleiben').uncheck();
  await page.getByRole('button', { name: 'Mitglieder Anmeldung' }).click();
  await expect(page.getByRole('button', { name: 'Logout' })).toBeVisible();
  await dropSession();
  await page.goto('/');
  await expect(page.locator('[data-login]')).toBeVisible();
});
