# Frontend (Angular)

The new UI lives in `frontend/` — an Angular 22 single-page app that talks to the PHP JSON API
(`docs/API.md`). Node is only needed for development and building; production serves static files.

## Commands (inside `frontend/`)

| Command | What it does |
|---|---|
| `npm start` | regenerate the API client, then `ng serve` on :4200 (proxies `/api` to :5000) |
| `npm test` | Vitest unit/component tests |
| `npm run lint` | ESLint (incl. the RxJS/HttpClient ban) |
| `npm run check:i18n` | fail on translation keys that don't exist or appear twice in one object |
| `npm run build` | regenerate the API client, then production build |
| `npm run api` | regenerate `src/app/core/api/generated.ts` |
| `npm run e2e` | Playwright E2E against Apache + MariaDB in Docker (needs Docker; see `docs/TESTING.md`) |

From the repository root, `./run.sh` starts PHP and the Angular dev server together.

## Structure

```
src/app/
├── core/       api/ (ApiClient + generated.ts), auth/, i18n/, feedback/, errors/, layout/, init.ts, version.ts
├── features/   one folder per area, each lazy-loaded from app.routes.ts
└── ui/         Spartan components — copied into the repo, ours to change
src/i18n/       de.json, en.json, es.json — club-neutral base texts (also read by PHP)
flavors/<name>/ flavor.json, theme.css, index.html, i18n/{de,en,es}.json (overrides), assets/ (icons, manifest, logo)
```

## Flavours

- `angular.json` has one configuration per flavour; combine it with `production`/`development`:
  `ng build -c production,amigos`, `ng serve -c development-amigos` (`./run.sh amigos` does this). The default is El Faro,
  and **unit tests always compile El Faro**.
- The configuration swaps `core/flavor/active-flavor.ts` for `active-flavor.amigos.ts`, and sets that flavour's
  `index.html`, `theme.css` and `assets/`. Only `active-flavor*.ts` may import from `flavors/`.
- In code: `inject(Features).has('guests')`, `.userField('handicap')`; `inject(FLAVOR)` for name, logo, website and
  `resultsUrl` (the club's tournament calendar with start lists and results; El Faro only, German page for all languages).
  `resultsTable` (El Faro) is the club's month table behind it; only the PHP API reads it (start list / results PDFs).
  Routes of switched-off features use `featureGuard('…')` (→ `/not-found`).
- Texts: base file deep-merged with the flavour override at load time (same rule in PHP). Overrides may only use keys
  that exist in the base texts (`npm run check:i18n` and a PHPUnit test check this). Club names live only in overrides.
- Specs: `provideTestFlavor()` in the providers and `setTestFlavor(amigosFlavor)` inside a test (from
  `core/flavor/testing.ts`; reset with `setTestFlavor(null)` in `afterEach`).

## Screens

| URL | Component | Access |
|---|---|---|
| `/` (`?month=YYYY-MM`, legacy `?date=`) | `features/calendar/calendar.page` | everyone (anonymous: tournaments only) |
| `/login` | `features/login/login.page` | anonymous only (`guestGuard`) |
| `/events/:id` | `features/events/event-detail.page` | members (`authGuard`) |
| `/events/:id/guests/new` | `features/guests/guest-registration.page` | everyone |
| `/social-events/:id` | `features/social-events/social-event-detail.page` | members (`authGuard`) |
| `/social-events/:id/guests/new` | `features/guests/social-guest-registration.page` | everyone |
| `/events` | `features/admin/events/event-list.page` | admins (`adminGuard`) |
| `/events/new` (`?date=YYYY-MM-DD`) | `features/admin/events/event-create.page` | admins |
| `/events/bulk/new` | `features/admin/events/bulk-create.page` (form, then preview) | admins |
| `/events/:id/admin` | `features/admin/events/event-admin.page` | admins |
| `/events/:id/guests/:guestId/edit` | `features/admin/events/guest-edit.page` | admins |
| `/social-events/new` (`?tournamentId=`) | `features/admin/social-events/social-event-create.page` | admins |
| `/social-events/:id/admin` | `features/admin/social-events/social-event-admin.page` | admins |
| `/users` | `features/admin/users/user-list.page` (A–Z filter, "Exportieren (CSV)" → `GET /api/users/export`) | admins |
| `/users/new` | `features/admin/users/user-create.page` | admins |
| `/users/:id/edit` | `features/admin/users/user-edit.page` | admins |
| anything else | `features/not-found/not-found.page` | everyone |

`RegistrationFlow` (`features/events/registration-flow.ts`) holds register / unregister / comment update
including confirmations, toasts and the dinner prompt after registering; the calendar and the tournament
detail page both use it. Each method resolves with the fresh detail DTO, or `null` when the user cancelled.

`ConfirmService.choose({ message, actions })` is the general dialog: it resolves with the `value` of the
chosen action, or `null` when cancelled (`ask()` is the yes/no shortcut). The unregister dialog uses it for
"tournament only" / "tournament & dinner".

Admin pages share form components (`event-form`, `social-event-form`, `user-form`) that emit the request
body; the pages own the API call. A 422 is shown under the matching input (`app-field-error` in
`shared/forms/`), every other error (e.g. 409 with params) reaches the global error handler as a toast. The
administration pages write the DTO returned by each mutation back into their `resource`, but re-seed the edit
form only on load and after its own save, so unsaved edits survive other actions (lock, registrations, …).

"Mitglied hinzufügen" on the tournament and social-event admin pages is `app-member-picker`
(`features/admin/member-picker/`): search the `availableUsers`, pick one, and the page's own controls
(comment, or menu/table) are projected next to the picked member. On the social-event admin page
`app-social-choice-fields` renders the menu/table selects for adding a member and for changing any
registration's menu/table inline ("Ändern" button per participant; the remove buttons hide while one is edited);
members change their own registration with "Menü / Tisch ändern" ("Menü ändern" / "Tisch ändern" when the event
has only one of them, no button when it has neither) on the social-event detail page.
There, registered members also bring guests ("Gast hinzufügen": labelled name, menu and table fields; `guests`
feature, unlocked events with free seats; when full, a note says there are no places for guests). The add button is
never disabled: a click on an incomplete guest names the missing fields. Guests are listed under "Deine Gäste"
with labelled "Gast ändern" / "Gast abmelden" buttons; while a guest is edited (labelled selects, "Speichern" /
"Abbrechen") the other actions are hidden. The unregister dialog names the guests that leave with the member.
Every change on this page (register, change, guest add/change/remove, unregister) confirms with a toast.
`app-social-choice-fields` with `[labelled]="true"` shows visible "Vorspeise *" / "Hauptgang *" / "Tisch" labels and
their errors. Starters (Vorspeisen): the admin lists them in the dinner form like the main courses (empty = no choice);
when a dinner offers starters, the starter select comes first and is required everywhere (own registration, own guests,
guest form, admin); the detail line reads "Suppe · Vegetarisch · Tisch 1" and "Essen / Tisch ändern" changes both.

Participant lists: the tournament page shows "x von y Plätzen belegt" (plus "n auf der Warteliste") under the heading; the dinner page shows one framed section per table (tinted header "Tisch 1" with "9 von 10 Plätzen" as a pill, the names below; "Kein Wunsch" last; two columns from `sm`). Table selects say "Tisch 1 – 2 Plätze frei" / "Tisch 2 – voll" / "Tisch 3 – dein Platz" (`social-events/table-option.ts`); E2E picks tables with `selectTable(select, number)`.

On the tournament page the participant list shows each comment under the name when the API sends one (admins
and the "Kommentare lesen" role, in normal text size). Roles are set on the user edit page in the "Berechtigungen"
card: admin and "Kommentare lesen" each with the current state spelled out and a labelled button (no comment-role
button for admins); the user list only shows badges.

Club news (El Faro, flavor.json `newsUrl`): the start page shows the club's newest news post as a banner
(`features/calendar/club-news-banner.ts`, "News vom Club" + title). A tap opens it in the browser (`realBrowserLink`:
the real browser in the installed app); it and "×" store the post's address in localStorage (`tp.clubNews.seen`, per
device, guests too), and the banner comes back only for a newer post. Photos: the tournament form has "Fotos (Link)";
with a link the tournament and guest pages show "Fotos ansehen" (`[data-photos]`) in the details card, opened like the
club calendar.

Rules PDF: the admin page has a "Spielregeln (PDF)" card – picking a file uploads it at once (`FormData`; a refused
file is explained in a dialog), "Spielregeln ansehen" opens it, "PDF entfernen" after a confirmation. The tournament and
guest pages show "Spielregeln ansehen" as a button in the details card (`[data-rules]`, new tab / the phone's PDF view)
when `hasRules`. Registering for such a tournament (tournament page and calendar card, also the waitlist dialog) adds
"Für dieses Turnier gibt es besondere Spielregeln – bitte lies sie vor dem Anmelden." to the confirmation and a
"Spielregeln ansehen" link in it (`ConfirmRequest.link`, `[data-dialog-link]`: new tab, the dialog stays open).
`ApiClient` sends a `FormData` body as is (no JSON content type, XSRF header as usual).

Birdie pool (`birdiePool` switch, El Faro): a tournament with `event.birdiePar` shows "Birdie-Pool · Par-4-Löcher" in
the facts (`[data-birdie]`, after "Vorgabewirksam"), an optional "Beim Birdie-Pool mitmachen" checkbox before
registering (also on the guest form), and once registered a grey line under the status ("Du machst beim Birdie-Pool
mit." `[data-my-birdie]`) with "Beim Birdie-Pool mitmachen" / "Aus dem Birdie-Pool austreten" in the action row until the
lock. The amount lives only in El Faro's text overrides ("(5 €)"). Admins: a "Birdie-Pool" select (kein / Par 3 / 4 / 5)
in the tournament form, a checkbox in bulk create (the preview shows the holes per date, rhythm 3 → 4 → 5 continued from
the last pool tournament), the count "n dabei" over the registrations, a "Birdie" badge per member, join/leave in the
row's edit area, a checkbox per guest and one when adding a member. Amigos: none of it.

Carts: when a tournament has a cart limit (`event.carts`), the tournament page shows "x von y frei", a "Ich brauche
ein Cart" checkbox before registering (24 px box in a 44 px row, disabled when none are left) and, under "Deine
Anmeldung", a boxed "Du hast (k)ein Cart reserviert." line with a reserve/return button that saves at once (toast)
while open — separate from the comment's "Kommentar speichern"; the admin page has a cart toggle per registration and a cart checkbox for "Mitglied
hinzufügen". The tournament form has the optional "Carts" field (empty = none offered).

Colours: El Faro's `--primary` is the darker club green `#4f7410` (white text 5.5:1; the website lime `#87b723`
gave only 2.4:1), everywhere including open tournaments in the calendar. `--primary-light` (registered cards) is
derived from it (`#d0e8b7`: same OKLCH hue, lightness 0.90) – members are used to the contrast pale = registered,
strong = open, not to an exact colour. Tournament cards show the fill bar ("54 von 80", `[data-capacity]`) in the
phone list and the desktop list, not in the desktop month grid (cells too small).
In the lists the card icons (state, register button) sit top right, so the fill bar has the full width; in the month
grid they stay bottom right. Phones, start page: "Hallo <Vorname>" sits in the green bar where "‹ Zurück" appears on
sub-pages (both fade in). The month navigation is a white card reaching into the green band (like the status card on the
tournament page; `core/layout/header-band.ts`: the calendar asks the header for room at the band's bottom) holding a
month strip: the current month ("heute"), the running season's months before it and every month with entries ahead
(`CalendarDto.months`, only months with entries), the year under the first month of a new year, "Dezember 2026 · 6
Turniere" below. The strip keeps its months while the next month loads (no collapse). Mock-ups:
`docs/ux/2026-12-03/concept-month-strip.jpg`. Desktop keeps the page's own row with arrows.

Page transitions: the router uses view transitions (`withViewTransitions()`, `routerFeatures` in `app.config.ts`) – on
every navigation the old page fades out while the new one fades in, the browser's own crossfade at 0.5 s (`styles.css`;
off for "reduce motion"; browsers without the API just switch). Custom curves were tried and dropped: with different
curves for old and new, the page background shone through mid-fade. On phones the band's content is pinned to the top
(`content-start`): when the calendar's card stops reaching into the band, the band's bottom padding shrinks, and centred
content dropped by 24 px.

Admins on phones (`core/layout/admin-tab-bar.ts`): Startseite, Anlässe and Benutzer as a tab bar at the bottom (members
have none); the menu row under the logo is desktop only, so admins get the same green start band. The tournament list's
selection bar sits just above the tab bar.

Tournament facts (`features/events/event-facts.ts`, tournament and guest pages), in the order of the questions a member
asks before deciding (the same in every language): Start + Ort (when/where; side by side only when both are set),
Anmeldeschluss (until when) with the club rule "Mitglieder haben Vorrang vor Gästen…" as a grey line under it (no
deadline: under the prices instead; never after the carts, where it read like a note on them), prices (side by side only
when both are short, ≤ 22 characters), Handicap ("Vorgabewirksam" / "Nicht vorgabewirksam (Spassturnier)"), carts; then
the description with the info icon (only the remark no field covers). Start, Ort and Handicap only with the `eventFacts`
switch (Amigos: off, always the same there); the club rule only for flavours with guests. The own status card is full
width on phones and inset by 1.5 rem on desktop (so the header band's rounded corners stay visible).
Keep these fields language-neutral ("35 € + Greenfee", "9:16, 9:24, … / 11:32, …", "Meloneras"): the labels are
translated, so English and Spanish members see a complete page; only the description is German. The admin form and bulk
create have the fields (hints with such examples); "Vorgabewirksam" is ticked for new tournaments.

External links (club website behind the logo, tournament calendar) always use `target="_blank" rel="noopener"`: the app
is never navigated away – a new tab in the browser, the phone's browser layer in the installed app (no need to detect
`display-mode: standalone`).

Played and locked tournaments (`shared/ui/results-notice.ts`): the own status ("Du bist angemeldet" / "Du stehst auf der
Warteliste", from the tournament day on only "Platz n", no "rückst nach") stays, so members know whether to look for
themselves in the start list. From the tournament's day on, the page shows "Das Turnier
hat stattgefunden / findet heute statt." instead of "Anmeldung geschlossen", and that card comes first; no greyed
"Turnier abmelden" any more. Locked but still ahead: the locked notice plus the start list. When the club has published
the PDFs for that day (El Faro, `GET /api/events/{id}/club-files`), they are buttons "Startliste" / "Resultate" (before
the tournament only "Startliste", "Die Startliste ist veröffentlicht."), opened through our API as inline PDFs – the
club's own links are forced downloads, which end on a blank page in the installed app. Otherwise ("Startliste und
Resultate findest du im Turnierkalender des Clubs." / "Die Startliste erscheint …") the link "Zum Turnierkalender"
(flavor.json `resultsUrl`): a new tab in the browser; in the installed app it goes to the phone's real browser
(`shared/real-browser.ts`: an Android intent link, `x-safari-https://` on iPhone/iPad) because the club page's PDF
downloads fail in the in-app layer. Flavours without `resultsUrl` (Amigos) keep the locked notice.
The guest registration page shows the same notice for locked tournaments (guests see the start list too); the
club-files routes are public. Still open (tournament page and guest page): the notice appears only once the club has
published the start list (usually days before) – "Die Startliste ist veröffentlicht." with the button; before that,
nothing.

Own comment (registered, tournament open): shown as text "Dein Kommentar: …" with "Kommentar ändern" ("hinzufügen" when
empty); the editor has "Kommentar speichern" and "Abbrechen" from the start, "Zurück" cancels it (as on the dinner page)
– no field whose save button only appears while typing. Not registered: the comment field above "Anmelden" as before.

Own cart (tournaments with carts): a grey line under the status ("Du hast ein Cart reserviert." `[data-my-cart]`) and
a plain outline button "Cart reservieren / zurückgeben" (`[data-cart-toggle]`) – no framed box inside the card. Cart,
"Kommentar ändern" and "Turnier abmelden" share one wrapping row (`grow`, natural proportions; desktop right-aligned).

Waitlist (full tournament): its own dialog (`ConfirmRequest.icon: 'waitlist'`, amber hourglass, "Turnier ist voll",
"noch nicht angemeldet", amber button "Auf die Warteliste" via `ConfirmAction.warning`) instead of the green
"Bestätigen"; afterwards an amber toast (`Notify.warning`) "Du stehst auf der Warteliste (Platz n)" instead of
"Erfolgreich angemeldet", and no dinner offer. The status card on the tournament page has a solid amber circle and
"Platz n · Du rückst automatisch nach…" (`myRegistration.waitlistPosition`). Members don't read – the colour says it.

Cards (`hlmCard`): one soft, slightly green-tinted shadow for all (concept) and a very light ring instead of the Spartan
default border; the own status card on the tournament/dinner page has the same width and shadow and only reaches into
the header band.

Icons: Lucide (outline) everywhere, except the status icons on the calendar cards (registered, waitlist, locked) and
the lock in the admin tournament list, which use filled Phosphor icons (`@ng-icons/phosphor-icons/fill`); the
register action on the cards stays outline. "Registered" is the filled user-check (`phosphorUserCheckFill`) on
tournament and social-event cards alike — never an outline icon (members complained about the outline version).

Admin tournament list: columns Datum · Name · Belegung ("51 / 80") · Status chip (Offen / Fast voll · n frei (≤ 10 %,
at least 2) / Voll · Warteliste n / Gesperrt); filter chips with counts above the upcoming list, plus weekday chips ("Donnerstag 13", only weekdays that occur) –
both combine, and "select all" selects exactly the filtered rows. Rows have no lock or
delete icons: checkboxes per row and "select all" per list; with a selection a bar (desktop: sticky above the list,
phones: fixed at the bottom) offers "Ändern", "Sperren"/"Entsperren" and "Löschen" (danger confirmation naming the
tournaments). "Ändern" changes one detail at a time ("Was ändern?": Beschreibung, and with `eventFacts` Start, Ort,
Vorgabewirksam as yes/no; `PUT /api/events/details`). The inline panel starts with the value of the first selected
tournament (by date); tournaments with a different value are listed as a warning and named again in the confirmation;
an empty text removes the value.

Header: the green top bar is deliberately large (56/64 px, 18 px text) because most members are 60+; logged out it
shows "Mitglieder Anmeldung" as a solid white pill in the inverse theme colours (`bg-primary-foreground text-primary`),
logged in the name and "Logout" as a soft semi-transparent white pill (40 px, no hard frame). Back navigation: on phones (below `sm`) sub-pages show "‹ Zurück"
top left in the bar (app convention; an installed PWA has no browser back button) and the page's own back link is
hidden; on desktop only the page's `app-back-link` above the title shows. Both lead to the same target: the page's
`app-back-link` registers it with `BackTarget` (`core/layout/back-target.ts`) — the logical parent, not browser
history. While a page has an editor open (dinner page: own menu/table, adding or changing a guest) it calls
`BackTarget.intercept(close)`: both "Zurück" links then close the editor like "Abbrechen" instead of leaving the page.
Next to the bar's "Zurück" the member name is hidden; below 360 px the login button uses 16 px text so it
stays on one line. On `/login` itself the bar's login button is hidden (`routerLinkActive="hidden"`).
Login page: after a failed login, a hint below the error from the flavour text `auth.credentials_hint` (El Faro:
"Benutzername und Passwort stehen auf deiner Mitgliedskarte." – members cannot change their password; empty in the
base texts = no hint), and an eye button inside the password field to show/hide it ("Passwort anzeigen" /
"Passwort verbergen" for screen readers). A social event opened from its tournament (`?from=event`: dinner row on
the tournament page, dinner prompt after registering) goes "Zurück" to that tournament, otherwise to the calendar
month.
The branding row below the bar (logo, club name) shows on phones only on pages without a back target (start page,
login, admin lists) — on sub-pages the content starts right under the bar; admins keep their menu row. From `sm` up it
is always shown. On the start page and login (members, phones) that row looks like the tournament header band: club
green with the club name in white and the crest faded behind. On pages with an `app-hero`, the phone's green bar takes
the band's colour (`BackTarget.barTone`; dinner pages: dinner blue), so bar and band are one block.
On phones the green bar is sticky (`max-sm:sticky top-0 z-40`, below dialogs and toasts, no hide-on-scroll), so
"Zurück" and "Logout" stay reachable on long pages; the `app-header` host and, on phones, the `<header>` are
`display: contents` so the bar is not limited to the header's box. Desktop scrolls it away as before.
The bar has its own layer (`max-sm:transform-gpu`): Firefox on Android sometimes left it white after a page change.
"‹ Zurück" and "(user icon) Hallo <Vorname>" crossfade in the same spot (incoming ease-in 300 ms at once, outgoing linear 250 ms after 50 ms, opacity only, whole-pixel text offset, `starting:opacity-0` for a new "Zurück", the hidden one transparent + inert) and the bar blends its colour change (green/blue), so page
changes don't feel like a flicker. The member name is in the bar on desktop only (long names didn't fit next to
"Zurück"); on phones the start page greets "Hallo <first name>" (`[data-greeting]`, full name without a first name) in the
branding row.
`scrollToTopOnPageChange` (`core/layout/scroll-to-top.ts`, app initializer) opens every new page at the top; query-only
changes (calendar month, day, view) don't scroll. The router's `scrollPositionRestoration` was not used: `'top'` also
fires on query changes, `'enabled'` restores before the calendar has loaded its data.

## Rules

- **No RxJS, no HttpClient** in app code (lint error). Use signals, `computed()`, `resource()` and Promises.
- **Talk to PHP only through the generated client:** `authApi(inject(ApiClient)).me()`. Never hand-write
  API types — change the PHP DTO, run `composer api:generate`, commit `generated.ts`. A PHPUnit test fails
  if the file is stale.
- **Language:** the browser's languages pick de/en/es (fallback de). For testing, `?lang=de|en|es` on any URL stores
  the choice on the device (`localStorage` `tp.lang`, wins from then on) and is removed from the address bar
  (`resolveLocale` / `withoutLangParam` in `core/i18n/i18n.ts`).
- **All text through i18n:** `{{ 'key' | t }}` in templates, `i18n.t('key')` in code, `notify.error('key')`
  for toasts. API errors are keys too (`ApiError.error`, `ApiError.fields[*].key`).
- **Feedback:** `notify.success()` is a toast (done, all good). `notify.error()` and `notify.warning()` open a dialog
  ("Das hat nicht geklappt" / "Bitte beachten", button "Verstanden") – errors and warnings must not fade away unread
  (members are 60+). Every API error ends up there through the global error handler.
- **Confirmations:** `if (await confirm.ask(i18n.t('…'), { danger: true })) { … }` (`ConfirmService`).
- **Forms:** signal forms (`form()`, `[formField]`, `submit()`) from `@angular/forms/signals`.
- **Tests:** jsdom does not submit a form when a submit button is clicked — dispatch
  `new Event('submit', { cancelable: true })` on the form instead.

## Shared layout pieces (`shared/ui/`)

Use these instead of hand-rolled markup so pages look the same:

| Piece | Use |
|---|---|
| `<div appPage width="wide\|medium\|narrow">` | page column: `wide` (max-w-5xl) for the calendar and admin lists, `medium` (max-w-3xl, default) for detail pages and forms, `narrow` for the login |
| `<app-page-header [title] [subtitle]>` | page heading: optional date line above the `h1`, badges in a `<div meta>` child, any other content becomes the right-aligned actions (use `size="sm"` buttons) |
| `<app-back-link [link] [queryParams]>` | "‹ Zurück" above the heading, flush with the content's left edge (desktop only); on phones it sets the top bar's "‹ Zurück" instead |
| `<span appBadge variant="primary\|secondary\|outline\|social" size="sm\|lg">` | status pills: `lg` (28 px, filled icon) for a state under an admin page title ("Gesperrt"), default `sm` for labels in list rows ("Admin", "Gast", "Cart"); `primary` is the pale calendar green |
| `<app-hero [title] [subtitle] [tone] [overlap]>` | header band of the tournament and dinner pages (member and guest registration): date + title in white on the club colour (`tone="social"`: dinner blue), the club crest faded in the background; full width on phones, a rounded card from `sm` up; projected content (admin "Bearbeiten") on the right; `overlap` lets the own status card reach into the band |
| `<app-avatar [name]>` | initials avatar ("HM") in front of names in participant lists, a soft colour per name; decorative (`aria-hidden`) – the name is written next to it in `[data-name]` |
| `<app-you-chip />` | "Du" chip after the member's own name in participant lists (row also highlighted in the calendar "registered" colour) |
| `<app-locked-notice messageKey="…">` | "Anmeldung geschlossen …" with the filled lock in a muted box, shown while an event is locked; the own choice/comment appear as plain text |
| `<app-registration-status [state] [tone]>` | the member's own state as heading of the "Deine Anmeldung" card: filled icon in a round field + "Du bist angemeldet" / "Du stehst auf der Warteliste" (`tone="social"` in dinner blue). When registered, that card comes right after the title (details card `order-1`) |
| `<app-load-error [error]="r.error()" (retry)="r.reload()" notFoundKey="…" [showHome]>` | failed data load: message + "Nochmal versuchen" (not for 404/401/403); use it for every `resource()` error state |
| `<dl appInfoList [tone]><div><dt><ng-icon/><span>Label</span></dt><dd/></div></dl>` | facts of a tournament/dinner/guest page as icon rows (filled Phosphor icon in club green or dinner blue, small label above the value); the description sits above it with an info icon instead of a label, divided by a line |
| `<app-icon-field icon><input/select/></app-icon-field>` | leading icon inside the field (grey, no frame, taps go through; the field gets `pl-10`); wraps only the field, label and error stay outside (dinner register and guest forms) |
| `<app-registration-status state tone>line</app-registration-status>` | "Du bist angemeldet" / waitlist with the filled icon (registered: white icon in a solid club-green / dinner-blue circle as in the concept; the calendar keeps its pale "done" colour; waitlist: light grey); projected content is a detail line under the heading (dinner: "Vegetarisch · Tisch 1", the same "menu · table" format as the own guests) |

Hind Guntur draws its glyphs high in the line box. Buttons, inputs, selects and badges compensate with
`pt-[0.3em]`; do the same when vertically centring text next to icons (e.g. list rows with icon buttons).

No dead taps on member screens (B11): an action that is not possible right now looks greyed out but stays tappable
(`aria-disabled`, not `disabled`) and opens `ConfirmService.inform(title, message, "Verstanden")` saying why and what
the current state is – "Turnier/Anlass abmelden" while locked ("Du bist weiterhin angemeldet" + the club's call
hint), "Cart reservieren" / "Ich brauche ein Cart" with no cart left. "Kommentar speichern" only appears after a
change. Only the sub-second busy state uses real `disabled`.

Sizes are for members who are mostly 60+: text in cards is 16 px (`hlmCard` base, card titles 18 px; 14 px only for
secondary meta like timestamps and hints), buttons, inputs and selects are 44 px high with 16 px text (`size="sm"`
buttons 40 px, `icon` 44 px, `icon-sm` 40 px), the back link too. Member screens use labelled buttons, never
icon-only actions, visible labels above fields (not placeholders only), and no silently disabled submit buttons.
Button placement: on phones action buttons are full width and stacked (main action on top); from `sm` up they sit
on the right — row actions on the same line as the row's text, form buttons bottom-right with the main action last
(`sm:flex-row-reverse`), card action rows `sm:justify-end`.
Icon-only ghost buttons (`size="icon-sm"` with `aria-label`/`title`) are acceptable only in admin lists. Buttons with a text label are never `ghost` (bare text): "Abbrechen" and other secondary actions use `outline`.
Checkboxes use the shared classes in `shared/forms/checkbox.ts` (`CHECKBOX_CLASSES` 24 px in a
`CHECKBOX_LABEL_CLASSES` 44 px label row; `ROW_CHECKBOX_CLASSES` 20 px for table row selection); selects start with
"Bitte wählen" (`actions.please_select`) instead of an empty option.

Plurals: `{{ 'social_events.available' | tc: count }}` (`ChoicePipe`) or `i18n.choice(key, count)` with a
`"one|many"` translation.

## Spartan UI components

Components in `src/app/ui/` were generated once by the Spartan CLI and are now regular source files.
`@spartan-ng/brain` (the headless primitives underneath) is pinned to an exact version. To add a component:

```bash
cd frontend
npm i -D @spartan-ng/cli@<same version as @spartan-ng/brain>
npx ng g @spartan-ng/cli:ui <name> --defaults      # uses components.json
npm uninstall @spartan-ng/cli
```

Available names: see `npx ng g @spartan-ng/cli:ui --help` while the CLI is installed.

## PWA and update prompt

Home-screen icons (`flavors/<name>/assets/site.webmanifest`): the crest as `"purpose": "any"` (192/512) plus
`web-app-manifest-maskable-*.png` (the crest at 80 % on white, inside the safe zone Android's masks never cut) as
`"maskable"`. Firefox on Android ignores maskable-only icons and installs the app with a blank icon – keep an `any`
icon (the E2E manifest test checks it). The maskable files were made with
`magick -size 512x512 xc:white \( web-app-manifest-512x512.png -resize 410x410 \) -gravity center -composite …`.

The production build registers the Angular service worker (`ngsw-worker.js`, `registerWhenStable:30000`;
disabled in dev mode). `ngsw-config.json`: the `core` group (index, manifest, main/polyfills/styles bundles) is
prefetched; everything else under `/app/**` and the icons are cached lazily. `/api/**` is never cached, and
navigation requests fall back to `index.html`.

`build.sh` puts all hashed assets in `app/<version>/` (the build sets `--deploy-url=/app/<version>/`) and keeps
`index.html`, `ngsw.json` and `version.txt` at the root; they are uploaded last (see `docs/DEPLOYMENT.md`) and
served with `Cache-Control: no-cache`.

`UpdateService` (`core/update/`) calls `SwUpdate.checkForUpdate()` on start and whenever the tab becomes visible
again. When a new release is ready it shows a persistent toast ("Neue Version verfügbar" / "Neu laden"); the action
calls `activateUpdate()` and reloads. Without a service worker, the toast is offered when the `X-App-Version` header of
an API response differs from the version compiled into the app (`APP_BUILD_VERSION`, `core/version.ts`). The version is
also shown in the footer.

Admin tournament and dinner pages: "Mitglied hinzufügen" first, then the registrations (and guests); the edit form is
collapsed under "Turnier/Anlass bearbeiten". Tournament registration rows: name, comment, the registration time
short on the right ("22.11. 17:07", full date as tooltip), place numbers on the waitlist, one "Ändern" opening comment,
cart and "Aus dem Turnier entfernen" in the row. The form is (opens itself on a validation error); deleting lives in its own section at
the end, away from "Sperren" and "Exportieren" in the header.
User list (admins): the whole row opens the user (no pencil/trash icons), A–Z chips filter by the first letter of the
last name (the list's sort key) and combine with the search, name conflicts show a "Doppelter Name" chip. Deleting a
user lives in its own section at the end of the user edit page.
Descriptions are shown with `<app-description [text]>` (`shared/text/`): one sentence per paragraph – a full stop
followed by whitespace starts a new paragraph, with about half a line of space in between (chosen over a full empty
line) – display only, the stored text is unchanged; not after a single letter ("z. B."), a digit ("3. Dezember") or a
common abbreviation ("inkl.", "ca.", "Nr." …). Line breaks the admin types stay inside a paragraph.
