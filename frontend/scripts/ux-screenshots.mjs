/**
 * UX review screenshots: every screen for visitors, a member and an admin, phone (iPhone 13) and desktop (1280 px).
 *
 *   node scripts/ux-screenshots.mjs [name-filter]      (from frontend/, writes to ../docs/ux/<OUT_DIR>)
 *
 * Needs the Angular dev server on :4200 (./run.sh) and a second PHP API on :5001 that uses a scratch database, so
 * the real dev data is never touched and no real names end up in screenshots:
 *   1. copy the dev DB into TP_ux (mariadb-dump --skip-add-locks --skip-lock-tables TPDb | mariadb TP_ux),
 *      replace names/phones/comments with made-up ones, set users 'uxadmin' (admin) / 'uxmember' with known passwords
 *   2. copy the PHP app (without frontend/, but with frontend/flavors and frontend/src/i18n) to /tmp/uxapp,
 *      set DB_NAME=TP_ux in its .env AND 'name' => 'TP_ux' in config/development.php (that file wins in development)
 *   3. cd /tmp/uxapp && php -c php.ini -S localhost:5001
 * All /api calls of the browser are redirected from :4200 to :5001. Event/user ids below match the El Faro dev data.
 */
import { mkdirSync } from 'node:fs';
import { chromium, devices } from 'playwright';
const OUT = '../docs/ux/' + (process.env.OUT_DIR ?? new Date().toISOString().slice(0, 10));
mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:4200';
const users = { admin: ['uxadmin', process.env.UX_ADMIN_PASSWORD ?? 'UxAdmin123!'], member: ['uxmember', process.env.UX_MEMBER_PASSWORD ?? 'UxMember123!'] };
const phone = { ...devices['iPhone 13'], deviceScaleFactor: 2 };
const desktop = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 };

const shots = {
  anon: [
    ['calendar', '/'],
    ['login', '/login'],
    ['guest-registration', '/events/80/guests/new'],
  ],
  member: [
    ['calendar', '/'],
    ['event-registered', '/events/78'],
    ['event-open', '/events/94'],
    ['social', '/social-events/7'],
  ],
  admin: [
    ['calendar', '/'],
    ['event-list', '/events'],
    ['event-list-bulk-description', '/events', async (p) => {
      const boxes = p.locator('[data-event] input[type=checkbox], li input[type=checkbox], tr input[type=checkbox]');
      const n = await boxes.count();
      for (let i = 1; i < Math.min(n, 4); i++) await boxes.nth(i).check().catch(() => {});
      await p.getByRole('button', { name: 'Beschreibung ändern' }).first().click();
      await p.waitForTimeout(400);
    }],
    ['event-admin', '/events/80/admin'],
    ['event-new', '/events/new'],
    ['bulk-create', '/events/bulk/new'],
    ['guest-edit', '/events/80/guests/12/edit'],
    ['social-admin', '/social-events/7/admin'],
    ['user-list', '/users'],
    ['user-edit', '/users/117/edit'],
  ],
};

const browser = await chromium.launch();
const only = process.argv[2];
for (const [role, list] of Object.entries(shots)) {
  for (const [device, opts] of [['phone', phone], ['desktop', desktop]]) {
    const ctx = await browser.newContext({ ...opts, locale: 'de-DE', timezoneId: 'Atlantic/Canary' });
    const page = await ctx.newPage();
    await page.route('**/api/**', (r) => r.continue({ url: r.request().url().replace(':4200/', ':5001/') }));
    page.on('response', (r) => { if (r.status() >= 500) console.log('ERR', r.status(), r.url()); });
    if (role !== 'anon') {
      await page.goto(BASE + '/login');
      await page.getByLabel('Benutzername').fill(users[role][0]);
      await page.getByLabel('Passwort').fill(users[role][1]);
      await page.getByRole('button', { name: 'Mitglieder Anmeldung' }).click();
      await page.getByRole('button', { name: 'Logout' }).waitFor();
    }
    for (const [name, path, act] of list) {
      if (only && !name.includes(only)) continue;
      try {
        await page.goto(BASE + path);
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(700);
        if (act) await act(page);
        await page.screenshot({ path: `${OUT}/${role}-${name}-${device}.jpg`, fullPage: true, type: 'jpeg', quality: 70 });
        console.log('ok', role, name, device);
      } catch (e) { console.log('FAIL', role, name, device, e.message.split('\n')[0]); }
    }
    await ctx.close();
  }
}
await browser.close();
