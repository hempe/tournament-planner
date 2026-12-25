import { expect, test } from '@playwright/test';
import { confirmDialog, login, resetDatabase, toast, USERS, selectTable } from './support';

test.beforeEach(async ({ page }) => {
  resetDatabase();
  await login(page, USERS.admin);
});

test('create an event', async ({ page }) => {
  await page.goto('/events/new');
  await page.locator('#name').fill('E2E Neu');
  await page.getByLabel('Datum').fill('2099-08-03');
  await page.getByLabel('Max. Teilnehmer').fill('12');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(toast(page, 'Anlass erfolgreich aktualisiert')).toBeVisible();
  await expect(page).toHaveURL(/\/events\/\d+\/admin$/);

  await page.goto('/events');
  await expect(page.getByRole('link', { name: 'E2E Neu' })).toBeVisible();
});

test('bulk create with preview', async ({ page }) => {
  // Saturdays in September 2099, counted the same way the server does.
  let saturdays = 0;
  for (let d = 1; d <= 30; d++) {
    if (new Date(Date.UTC(2099, 8, d)).getUTCDay() === 6) saturdays++;
  }

  await page.goto('/events/bulk/new');
  await page.getByLabel('Startdatum').fill('2099-09-01');
  await page.getByLabel('Enddatum').fill('2099-09-30');
  await page.getByLabel('Wochentag').selectOption({ label: 'Samstag' });
  await page.locator('#name').fill('E2E Bulk');
  await page.getByLabel('Max. Teilnehmer').fill('8');
  await page.getByRole('button', { name: 'Vorschau anzeigen' }).click();

  await expect(
    page.getByRole('heading', { name: `Vorschau: ${saturdays} Termine werden erstellt` }),
  ).toBeVisible();
  await expect(page.locator('[data-preview-row]')).toHaveCount(saturdays);
  await page.getByRole('button', { name: 'Alle erstellen' }).click();

  await expect(toast(page, `${saturdays} Termine erfolgreich erstellt`)).toBeVisible();
  await expect(page).toHaveURL(/\/events$/);
  await expect(page.getByRole('link', { name: 'E2E Bulk' })).toHaveCount(saturdays);
});

test('limit the carts of a tournament in the form', async ({ page }) => {
  await page.goto('/events/5/admin');
  // the tournament form is collapsed below the registrations
  await page.getByText('Turnier bearbeiten').click();
  await page.getByLabel('Carts').fill('8');
  await page.getByRole('button', { name: 'Speichern' }).first().click();
  await expect(toast(page, 'Anlass erfolgreich aktualisiert')).toBeVisible();
  await expect(page.locator('[data-carts]')).toContainText('8 von 8 frei');
  await page.reload();
  await page.getByText('Turnier bearbeiten').click();
  await expect(page.getByLabel('Carts')).toHaveValue('8');
});

test('start, course and "Vorgabewirksam" as fields: the member page shows them as rows', async ({
  page,
}) => {
  await page.goto('/events/5/admin');
  await page.getByText('Turnier bearbeiten').click();
  await expect(page.getByLabel('Vorgabewirksam (zählt fürs Handicap)')).toBeChecked();
  await page.getByLabel('Start', { exact: true }).fill('9:32');
  await page.getByLabel('Ort', { exact: true }).fill('Golfplatz Meloneras');
  await page.getByLabel('Vorgabewirksam (zählt fürs Handicap)').uncheck();
  await page.getByRole('button', { name: 'Speichern' }).first().click();
  await expect(toast(page, 'Anlass erfolgreich aktualisiert')).toBeVisible();

  await page.goto('/events/5');
  await expect(page.locator('[data-start-time]')).toContainText('9:32');
  await expect(page.locator('[data-location]')).toContainText('Golfplatz Meloneras');
  await expect(page.locator('[data-handicap]')).toContainText('Nicht vorgabewirksam');
});

test('set the description of several tournaments at once', async ({ page }) => {
  await page.goto('/events');
  await page.getByRole('checkbox', { name: 'E2E Turnier', exact: true }).check();
  await page.getByRole('checkbox', { name: 'E2E Admin', exact: true }).check();
  await expect(page.locator('[data-selection-bar]')).toContainText('2 Turniere ausgewählt');
  await page.getByRole('button', { name: 'Ändern', exact: true }).click();
  await page.locator('#bulk-description').fill('Kanonenstart 9 Uhr');
  await page.getByRole('button', { name: 'Für 2 Turniere übernehmen' }).click();
  await confirmDialog(page);
  await expect(toast(page, 'Turniere aktualisiert')).toBeVisible();
  await expect(page.locator('[data-selection-bar]')).toHaveCount(0);

  for (const id of [1, 5]) {
    await page.goto(`/events/${id}`);
    await expect(page.getByText('Kanonenstart 9 Uhr')).toBeVisible();
  }
});

test('set the start of several tournaments at once', async ({ page }) => {
  await page.goto('/events');
  await page.getByRole('checkbox', { name: 'E2E Turnier', exact: true }).check();
  await page.getByRole('checkbox', { name: 'E2E Admin', exact: true }).check();
  await page.getByRole('button', { name: 'Ändern', exact: true }).click();
  await page.getByRole('radio', { name: 'Start' }).check();
  await page.locator('#bulk-value').fill('9:16, 9:24 / 11:32');
  await page.getByRole('button', { name: 'Für 2 Turniere übernehmen' }).click();
  await confirmDialog(page);
  await expect(toast(page, 'Turniere aktualisiert')).toBeVisible();

  for (const id of [1, 5]) {
    await page.goto(`/events/${id}`);
    await expect(page.locator('[data-start-time]')).toContainText('9:16, 9:24 / 11:32');
  }
});

test('admins add members also to a locked tournament (members are told to call them)', async ({
  page,
}) => {
  await page.goto('/events/3/admin');
  const add = page.locator('[data-add-member]');
  await add.getByLabel('Mitglied suchen').fill('olga');
  await add.locator('[data-match]').first().click();
  await add.getByRole('button', { name: /^(Anmelden|Warteliste)$/ }).click();
  await confirmDialog(page);
  // no "Anmeldung geschlossen" for the admin
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.locator('[data-registrations]')).toContainText('Olga');
});

test('lock and unlock an event', async ({ page }) => {
  await page.goto('/events/5/admin');
  await page.getByRole('button', { name: 'Sperren', exact: true }).click();
  await confirmDialog(page);
  await expect(toast(page, 'Anlass gesperrt')).toBeVisible();

  await page.getByRole('button', { name: 'Entsperren', exact: true }).click();
  await confirmDialog(page);
  await expect(toast(page, 'Anlass entsperrt')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sperren', exact: true })).toBeVisible();
});

test('export all users as CSV (no id, roles or password)', async ({ page }) => {
  await page.goto('/users');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Exportieren (CSV)' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^benutzer_\d{4}-\d{2}-\d{2}\.csv$/);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  const csv = Buffer.concat(chunks).toString('utf8');
  expect(csv.split('\r\n')[0]).toContain('"Benutzername","Vorname","Nachname"');
  expect(csv).toContain('"member","Max","Muster"');
  expect(csv).not.toContain('argon2');
});

test('export the participants as CSV', async ({ page }) => {
  await page.goto('/events/2/admin');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Exportieren' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.csv$/);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  const csv = Buffer.concat(chunks).toString('utf8');
  expect(csv).toContain('Olga Other');
  expect(csv).toContain('"Bringe Schläger mit"');
});

test('a member with "Kommentare lesen" sees the comments on the tournament page', async ({
  page,
}) => {
  await page.goto('/users');
  const max = page.locator('[data-user]', { hasText: 'Max Muster' });
  // Roles are labelled buttons on the edit page, not icons in the list
  await max.getByRole('link', { name: 'Max Muster' }).click();
  const role = page.locator('[data-permissions] [data-role="comment-reader"]');
  await role.getByRole('button', { name: 'Darf Kommentare lesen' }).click();
  await confirmDialog(page);
  await expect(role).toContainText('Darf die Kommentare aller Anmeldungen lesen.');
  await page.goto('/users');
  await expect(max.locator('[data-comment-reader-badge]')).toBeVisible();

  await page.context().clearCookies();
  await login(page, USERS.member);
  await page.goto('/events/2');
  await expect(page.locator('[data-participants] [data-comment]')).toHaveText(
    'Bringe Schläger mit',
  );

  await page.context().clearCookies();
  await login(page, USERS.other);
  await page.goto('/events/2');
  await expect(page.locator('[data-participants]')).toContainText('Olga Other');
  await expect(page.locator('[data-participants] [data-comment]')).toHaveCount(0);
});

test('add a member to a dinner with menu and table, then change a registration', async ({
  page,
}) => {
  await page.goto('/social-events/1/admin');
  const add = page.locator('[data-add-member]');
  await add.getByLabel('Mitglied suchen').fill('olga');
  await add.locator('[data-match]').first().click();
  await add.getByLabel('Hauptgang').selectOption({ label: 'Fisch' });
  await selectTable(add.getByLabel('Tisch', { exact: true }), 2);
  await add.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await confirmDialog(page);
  await expect(toast(page, 'Erfolgreich angemeldet')).toBeVisible();
  const olga = page.locator('[data-participant]', { hasText: 'Olga' });
  await expect(olga).toContainText('Tisch 2');
  await expect(olga).toContainText('Fisch');

  await page.goto('/social-events/2/admin');
  const max = page.locator('[data-participant]', { hasText: 'Max' });
  await expect(max).toContainText('Tisch 1');
  await max.getByRole('button', { name: 'Ändern' }).click();
  await max.getByLabel('Tisch', { exact: true }).selectOption({ label: 'Kein Wunsch' });
  await max.getByRole('button', { name: 'Speichern' }).click();
  await expect(toast(page, 'Anlass erfolgreich aktualisiert')).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-participant]', { hasText: 'Max' })).toContainText('Kein Wunsch');
});

test('create a user', async ({ page }) => {
  await page.goto('/users/new');
  await page.getByLabel('Anrede').selectOption({ label: 'Frau' });
  await page.getByLabel('Benutzername').fill('e2e-neu');
  await page.getByLabel('Passwort').fill('Sup3rSecret!pass');
  await page.getByLabel('Vorname').fill('Nora');
  await page.getByLabel('Nachname').fill('Neu');
  await page.locator('form button[type=submit]').click();
  await expect(toast(page, 'Benutzer erfolgreich erstellt')).toBeVisible();
  await expect(page).toHaveURL(/\/users$/);
  await expect(page.locator('[data-username]', { hasText: 'e2e-neu' })).toBeVisible();
});

test('rules PDF: the admin uploads it, members and guests open it from the tournament, the admin removes it', async ({
  page,
  request,
}) => {
  await page.goto('/events/5/admin');
  const card = page.locator('[data-rules-admin]');
  await card.locator('[data-rules-file]').setInputFiles({
    name: 'regeln.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n6 Loecher Bestball\n%%EOF'),
  });
  await expect(toast(page, 'Spielregeln hochgeladen')).toBeVisible();
  await expect(card.getByRole('link', { name: 'Spielregeln ansehen' })).toBeVisible();

  // the member page shows the button; the file comes back inline, also without a login (guests)
  await page.goto('/events/5');
  await expect(page.locator('[data-rules]')).toHaveAttribute('href', '/api/events/5/rules');
  // registering asks to read the rules first and links them in the dialog
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('bitte lies sie vor dem Anmelden');
  await expect(dialog.getByRole('link', { name: 'Spielregeln ansehen' })).toHaveAttribute(
    'href',
    '/api/events/5/rules',
  );
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
  const pdf = await request.get('/api/events/5/rules', { headers: { Cookie: '' } });
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect(pdf.headers()['content-disposition']).toContain('inline');
  expect((await pdf.body()).toString()).toContain('6 Loecher Bestball');

  // not a PDF: explained in a dialog
  await page.goto('/events/5/admin');
  await card.locator('[data-rules-file]').setInputFiles({
    name: 'regeln.docx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('PK word'),
  });
  await expect(page.getByRole('alertdialog')).toContainText('Bitte eine PDF-Datei auswählen.');
  await page.getByRole('button', { name: 'Verstanden' }).click();

  await card.getByRole('button', { name: 'PDF entfernen' }).click();
  await confirmDialog(page);
  await expect(toast(page, 'Spielregeln entfernt')).toBeVisible();
  expect((await request.get('/api/events/5/rules')).status()).toBe(404);
});

test('photos link: the admin pastes the gallery address, the member page shows "Fotos ansehen"', async ({
  page,
}) => {
  await page.goto('/events/5/admin');
  await page.getByText('Turnier bearbeiten').click();
  await page.getByLabel('Fotos (Link)').fill('https://www.golfelfaro.es/de/galleries');
  await page.getByRole('button', { name: 'Speichern' }).first().click();
  await expect(toast(page, 'Anlass erfolgreich aktualisiert')).toBeVisible();

  await page.goto('/events/5');
  await expect(page.getByRole('link', { name: 'Fotos ansehen' })).toHaveAttribute(
    'href',
    'https://www.golfelfaro.es/de/galleries',
  );
});
