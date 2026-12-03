# UX backlog – next batch

Living list of UX work for the member app (most members are 60+) and the admin screens. Each item says what is
wrong, why it matters and what to do. Screenshots of the state on 2026-12-02 (after commit `1403fab`) are in
[`2026-12-02/`](2026-12-02/) – `anon-*` logged out, `member-*`, `admin-*`, each `-phone` (iPhone 13) and
`-desktop` (1280 px). They were taken against an anonymised copy of the dev database (all names made up), long
pages are cut off at the bottom.

Priority: **P1** = causes mistakes or support calls, **P2** = clearly better, **P3** = polish.

## Status (updated with every commit)

✅ done · ⏳ open · ✖ dropped · 🗣 organisational

| Item | Status | What / commit |
|---|---|---|
| A1 desktop button placement | ✅ | all forms: desktop bottom right, main action last; phones full width, main on top; admin guest edit: "Löschen" far left |
| A2 desktop text 14 → 16 px | ✅ | turned out to be 14 px in all cards on phones too: card base 16 px, titles 18 px |
| A3 contrast of the club green | ✅ | darker `#4f7410` incl. calendar, pale green derived (`10a5f24`, `a4e6e40`); Amigos' green optional |
| B1 calendar card colours | ✖ | members know them – effect (pale/strong) kept |
| B2 "Du bist angemeldet" status | ✅ | status line heading "Deine Anmeldung", card first when registered (`0677ee8`) |
| B3 own name in participant lists | ✅ | highlight + "Du" chip (`7374ebe`) |
| B4 seats taken shown to members | ✅ | "51 von 80 Plätzen belegt · 8 auf der Warteliste" (`7374ebe`) |
| B5 free seats per table | ✅ | "Tisch 1 – 2 Plätze frei / voll / dein Platz", dinner list grouped by table (`7374ebe`) |
| B6 no login button on /login | ✅ | `04251d2` |
| B7 login help | ✅ | eye button, member-card hint after a failed login (El Faro) (`04251d2`, `65fa8fc`) |
| B8 guest form details | ✅ | "Bitte wählen", "E-Mail", handicap hint (`a2f049f`) |
| B9 "Heute" in the calendar | ✅ | only shown away from the current month (`ec7819f`) |
| B10 ALL CAPS texts | 🗣 + ✅ | product owner talks to the admin; every description field now has a hint: Enter for new lines (shown as written, `white-space: pre-line`), no ALL CAPS |
| B11 no dead taps (greyed out + explain on tap) | ✅ | "Turnier/Anlass abmelden" while locked, cart when none left → info dialog; "Kommentar speichern" only after a change |
| C1 list shows states, lock on edit page | ✅ | status chips, no row icons; lock/unlock in the selection bar or on the tournament page |
| C2 registrations first on admin pages | ✅ | "Mitglied hinzufügen" first, registrations, form collapsed (tournament and dinner) |
| C3 delete on edit page / bulk delete | ✅ | own section at the end of the admin pages; bulk "Löschen" in the selection bar |
| C4 bulk description panel | ✅ | selection as chips with ✕ to take one out; selected rows highlighted, bar sticky (desktop) / fixed at the bottom (phones) |
| C5 admin list status chips + filters (variant B) | ✅ | chips + "51 / 80", filter chips with counts, selection bar at the bottom on phones |
| C6 registrations list (variant B) | ✅ | name + comment, short time right (full date as tooltip), waitlist place numbers, one "Ändern" → comment, cart, "Aus dem Turnier entfernen" in the row |
| C7 dinner reachable from the admin list | ✅ | blue "Gesellschaftlicher Anlass" chip under the tournament name (API: `socialEventId` in the admin list); "no dinner yet" box with "Neuer gesellschaftlicher Anlass" on the tournament admin page |
| C8 menu/table repeater | ✖ | no seating order, no complaints |
| C9 user list | ✅ | whole row opens the user, no pencil/trash; A–Z filter by last name; "Doppelter Name" chip instead of "!"; deleting on the edit page (own section at the end) |
| C10 "Speichern" in the user form | ✅ | `a2f049f` |
| C11 German date pickers | ✖ | browser language is right |
| C12 larger checkboxes | ✅ | `a2f049f` |
| Tournament page redesign (concept, faded crest) | ✅ | `e4e8dc4`: header band with faded crest (full width on phones), status card reaching into it, seats bar, initials avatars, soft Logout pill – also on the dinner page |
| *Extra:* D4 A info rows with icons | ✅ | labels kept, description with an info icon, member/guest prices side by side (`57c4c32`, `e25ddb3`) |
| *Extra:* D4 B fixed bottom action bar | ✖ | not wanted: "Turnier abmelden" / "Kommentar" as sticky buttons felt wrong |
| *Extra:* dinner: own menu and table as one line under the status | ✅ | "Vegetarisch · Tisch 1", guests in the same "menu · table" order (`dc4ea7e`) |
| *Extra:* dinner forms with leading icons inside the fields | ✅ | grey fork / chair / person in the field (an icon column beside the inputs looked off) (`ee15da9`) |
| *Extra:* phone calendar cards with the fill bar | ✅ | as in the desktop list (`d0ccd06`) |
| *Extra:* "Angemeldet bleiben" | ✅ | ticked by default, 1 year, token table `remember_tokens` (`197917d`) |
| *Extra:* phones: no name in the bar, "Hallo <Vorname>" on the start page | ✅ | `9343f51` |
| *Extra:* admin list name search | ✖ | the weekday and status chips cover it |
| *Extra:* "Zurück" from a dinner opened via its tournament | ✅ | back to the tournament (`06e98fd`) |
| *Extra:* start page band and dinner-coloured bar on phones | ✅ | `a8028a5` |
| *Extra:* guest registration pages with the header band, login as a pill | ✅ | `ff869bb` |
| *Extra:* weekday filter in the admin list ("Donnerstag 13") | ✅ | combines with the status filter; "Alle auswählen" then selects exactly those (product owner request) |
| *Extra:* descriptions one sentence per paragraph | ✅ | display only: ". " starts a new paragraph with a half-line gap (chosen after comparing single, double and half) (not after "z. B.", "3.", "inkl." …); stored text unchanged (product owner request) |
| *Extra:* dinners in the calendar for visitors | ✖ | stays as in the old app: visitors see tournaments only; the dinner guest form is reached via the admin page or a link from the club |
| *Extra:* "Zurück" while editing closes the editor; "Abbrechen" with a border | ✅ | dinner page; all labelled buttons outline instead of bare text (`47393ee`) |

## Decisions (review with the product owner, 2026-12-02)

| Item | Decision |
|---|---|
| A1, A2 | **Do.** |
| A3 | **Done for El Faro:** `--primary` #4f7410 everywhere incl. the calendar, pale "registered" green derived from it (#d0e8b7) – the pale/strong effect is what members know, not the exact lime; Amigos' #029062 is 4.06 : 1 – optional, their brand. **Decided after the example:** darker green for everything that carries text – neither white nor black reads well on the lime. Calendar cards excluded. Previously: **Example made** – [`concept-a3-contrast.jpg`](2026-12-02/concept-a3-contrast.jpg) (today vs darker green, normal and with simulated age-related vision). Decide after looking at it. The calendar cards are excluded either way. |
| B1 | **No.** Members are used to the calendar colours (pale green = registered, strong green = open) and complained when only the registered icon changed. Calendar card colours and the filled registered icons stay. |
| B2 | **Do, as part of a new design** (status card on the tournament page); colours may follow later. |
| B3, B4, B5, B6, B8, B9 | **Do.** |
| B7 | **Done** (`65fa8fc`): eye button in the password field; El Faro's hint "Benutzername und Passwort stehen auf deiner Mitgliedskarte." appears after a failed login only (Amigos: none). Members cannot change their password; no "forgot password" flow. |
| B11 | **Do – no dead taps:** member actions that are currently not possible look greyed out but stay clickable (`aria-disabled`, not `disabled`); a tap opens a dialog that says why and states the current outcome ("Die Anmeldung ist geschlossen. Du bist weiterhin angemeldet. Für Änderungen bitte anrufen."). Applies to "Turnier abmelden" while locked (today the button is hidden, see `6dcaf0c`), "Cart reservieren" / "Ich brauche ein Cart" when none are left. "Kommentar speichern" only appears after a change. The locked notice stays. Only the sub-second busy state may use real `disabled`. |
| B10 | **Organisational:** the product owner asks the admin to stop writing in ALL CAPS. |
| C1 | **Do, variant:** the list shows states only (chip "Gesperrt"/"Offen"); locking/unlocking happens on the event admin (edit) page. |
| C2 | **Do.** |
| C3 | **Do, like C1:** no delete in the header next to "Sperren". Delete on the edit page in a separate section, and/or as a bulk action: select with the existing checkboxes, "Löschen" in the selection bar on top of the list (next to "Beschreibung ändern"). |
| C4 | **Do.** |
| C5 | **Mock-ups ready** – [`concept-c5-desktop.jpg`](2026-12-02/concept-c5-desktop.jpg), [`concept-c5-phone.jpg`](2026-12-02/concept-c5-phone.jpg) ([`concept/c5-event-list.html`](concept/c5-event-list.html)): A occupancy bar + chips only for exceptions, **B (recommended)** one status chip per row (Offen / Fast voll · 2 frei / Voll · Warteliste 8 / Gesperrt) + "51 / 80", selection bar replacing the table header (Beschreibung ändern · Sperren · Löschen), C "29 frei" as the big number with month groups and filter chips. **Approved: variant B, plus the filter chips from C.** |
| C6 | **Mock-ups ready** – [`concept-c6-desktop.jpg`](2026-12-02/concept-c6-desktop.jpg), [`concept-c6-phone.jpg`](2026-12-02/concept-c6-phone.jpg) ([`concept/c6-registrations.html`](concept/c6-registrations.html)). Old app (branch `main`): one card per group (Herren, Damen, Warteliste…), columns Benutzer · Kommentar · remove icon, the time only as small relative text under the name ("10 Tage 3 Std."), comment editable in the row, members added from a "Nicht angemeldet" card listing everyone. Variants: A compact table Name · Angemeldet am ("22.11. 17:07") · Kommentar · "Ändern"/"Entfernen"; **B (recommended)** grouped list (name, comment, small time right, only "Ändern"), member search + "Mitglied hinzufügen" on top, jump chips to the groups, waitlist with its place number, removing inside the "Anmeldung ändern" dialog. **Approved: variant B.** |
| C7 | **Do.** |
| C8 | **No.** There is no seating order, and admins have not complained about the comma lists. |
| C9, C10, C12 | **Do.** |
| C11 | **No.** Native date pickers follow the browser language, which is right for a multilingual site (the `mm/dd/yyyy` in the screenshots came from the English test browser). |
| D2 (tabs) | ~~"Kalender" and "Meine Termine" are right (admins: plus "Verwaltung"); no "Profil" tab~~ **Dropped (2026-12-03):** no bottom tab bar at all – members have no profile to edit, and a tab bar feels like old-fashioned app design. |
| Concept start page | **Not as drawn:** keep the calendar colours and icons. "Deine nächsten Termine", date tiles and "Heute" can still be proposed on top of today's card colours (no tab bar, see D2). |
| Concept tournament page | **Agreed** as direction – keep the header band with the **faded club crest** behind the title (product owner liked it). |

## A. Carried over (open points from the last round)

| # | Prio | Item | Screenshot |
|---|---|---|---|
| A1 | P2 | **Desktop button placement on the other screens.** Only the social-event page was changed to "actions on the right" on desktop. Check and align: tournament page (`event-detail`), guest registration (tournament + social event), event form, bulk create, description panel in the event list, guest edit, social-event form, user form. Rule (docs/FRONTEND.md): row actions on the row's line, form buttons bottom-right with the main action last. | – |
| A2 | P1 | **Desktop body text is ~14 px, buttons 16 px.** Labels, list rows, participant names, table cells are `text-sm` on desktop (see `member-event-registered-desktop.jpg`, `admin-event-list-desktop.jpg`). Raise the base to 16 px (also fixes buttons looking bigger than the text around them); keep 14 px only for secondary meta (timestamps). | `*-desktop.jpg` |
| A3 | P1 | **Contrast of the club green fails WCAG.** White on `#87b723` (green bar, open-tournament cards, every primary button) and `#87b723` text on white (active admin tab, links) are **2.38 : 1** – AA needs 4.5 : 1 for normal text. For older eyes this is the single biggest readability problem. Keep the lime as an accent (bars, borders, icons, the logo) and use a darker shade of the same green for anything carrying text: `#4f7410` gives 5.47 : 1 with white. Same check for the Amigos theme. | all |

## B. Member screens (new findings)

| # | Prio | Item | Screenshot |
|---|---|---|---|
| B1 | P1 | **Own registrations are the least visible cards in the calendar.** "Angemeldet" cards are pale green with a small dark icon, while open tournaments are saturated green with a big "+" tile. A member scanning the month should see *their* dates first. Make registered cards strong (e.g. dark green / white text, filled user-check kept as is) and open ones calmer (white card, green accent + "Anmelden"). Keep the filled user-check icon (members complained about outline). | `member-calendar-phone.jpg` |
| B2 | P1 | **No clear "you are registered" statement on the tournament page.** Only a small "Angemeldet" pill under the title. Add a status line at the top of "Deine Anmeldung": ✓ "Du bist angemeldet" / "Du stehst auf der Warteliste (Platz 3)". | `member-event-registered-phone.jpg` |
| B3 | P2 | **Own name in the participant list is hard to find** (very light green row, 50+ names). Stronger highlight plus "(Du)" after the name; optionally show it first. | same |
| B4 | P2 | **Capacity is not shown to members on the tournament page** ("Angemeldet (51)" but not "von 80"). Show "51 von 80 Plätzen belegt" near the title or in the details card. | same |
| B5 | P2 | **Table choice without occupancy.** The table select only says "Tisch 1 … Tisch 5"; full tables are disabled without saying so. Options like "Tisch 1 – 2 Plätze frei" / "Tisch 2 – voll". The participant list could be grouped by table with "Tisch 1 (9/10)" headers instead of a two-column table with the number repeated. | `member-social-phone.jpg` |
| B6 | P2 | **Login page shows the "Mitglieder Anmeldung" button in the green bar** although the user is already on the login page – three times the same words on one screen. Hide the bar button on `/login`. | `anon-login-phone.jpg` |
| B7 | P2 | **Login help for forgotten passwords** is missing. A short line "Passwort vergessen? Bitte im Sekretariat melden" (flavour text) and a show/hide toggle for the password field (typing errors are a typical 60+ problem). | same |
| B8 | P3 | **Guest form details:** "Anrede" select starts empty (no "Bitte wählen"), "eMail" should be "E-Mail", Handicap has no format hint ("z. B. 24,5"). | `anon-guest-registration-phone.jpg` |
| B9 | P3 | **"Heute" button in the calendar** to jump back to the current month after paging. | `member-calendar-*.jpg` |
| B10 | P3 | **ALL-CAPS tournament names and descriptions** (data from the old app) are harder to read. Option: display names in title case via CSS is not possible for German; better ask the admins to write normal case, and let the bulk description panel help (see C4). | all |

## C. Admin screens

| # | Prio | Item | Screenshot |
|---|---|---|---|
| C1 | P1 | **Lock and delete icons side by side in every row** of the event list, icon-only, 40 px. The lock shows an *open* lock even on a locked tournament (row 5 Dec), so it is unclear whether the icon is the state or the action. Replace with a labelled "Sperren"/"Entsperren" state chip in its own column and move "Löschen" to the event admin page only (it is already there). | `admin-event-list-desktop.jpg` |
| C2 | P1 | **Event admin page: the edit form comes first, the registrations far below** (form ≈ 700 px; "Mitglied hinzufügen" after 54 rows). Admins mostly manage registrations. Put registrations (with "Mitglied hinzufügen" on top) first, the tournament form collapsed ("Turnier bearbeiten ▸") or on a second tab. Same for the social-event admin page. | `admin-event-admin-*.jpg`, `admin-social-admin-desktop.jpg` |
| C3 | P1 | **"Löschen" next to "Sperren"/"Exportieren" in the page header.** One slip deletes a tournament (with a confirm, but still). Move "Löschen" to the end of the page in a "Gefahrenzone" section. | same |
| C4 | P2 | **Bulk description panel:** selected tournaments are listed as grey run-on text; selected rows are not highlighted in the table; on a long list the panel is far away from the checkboxes. Highlight selected rows, list the selection as chips with an ✕ each, and make the selection bar sticky at the bottom of the screen while something is selected. | `admin-event-list-bulk-description-desktop.jpg` |
| C5 | P2 | **Full / waitlist not visible at a glance** in the event list (32 / 32 / 8 are plain numbers). Show a small occupancy bar or a "Voll" / "Warteliste 8" chip. | `admin-event-list-desktop.jpg` |
| C6 | P2 | **Registration timestamp on every row** ("Sonntag, 22. November 2026 um 17:07") is noise; show it only on hover/tap or as a short "22.11." Keep the comment, which matters. | `admin-event-admin-desktop.jpg` |
| C7 | P2 | **Social events are not reachable from the admin list** – only via the tournament's admin page ("Neuer gesellschaftlicher Anlass" button floating between two cards). Show the linked dinner as a sub-row/chip in the event list and as a proper card on the event admin page. | `admin-event-admin-desktop.jpg` |
| C8 | P2 | **Menus and tables as comma-separated text** ("10, 10, 10, 10, 8"). Error-prone; replace with a small repeater (one row per menu / per table with capacity, "+ Tisch"). Also show a seating overview: "Tisch 1 9/10, Tisch 2 7/10 …". | `admin-social-admin-desktop.jpg` |
| C9 | P2 | **User list:** 333 rows without paging or alphabet jump, edit + trash icons per row (trash = one tap from deleting a member). Move delete into the user edit page ("Gefahrenzone"), make the whole row clickable to edit, add A–Z jump or paging. The red "!" name-conflict marker is cryptic – use a "Doppelter Name" chip. | `admin-user-list-desktop.jpg` |
| C10 | P3 | **Inconsistent verbs:** user form "Aktualisieren", other forms "Speichern"; "Bearbeiten" as a subtitle above the name. Use "Speichern" everywhere. | `admin-user-edit-phone.jpg` |
| C11 | P3 | **Native date/time inputs** follow the browser language (screenshots show `mm/dd/yyyy` from the test browser); on German devices they show `TT.MM.JJJJ`. Fine functionally; a German-formatted picker would look consistent. | `admin-bulk-create-desktop.jpg` |
| C12 | P3 | **"Gemischt" checkbox** is a 16 px native checkbox with 14 px text (event form, bulk create) – same treatment as the cart checkbox (24 px box, 44 px row). | `admin-event-new-*.jpg` |

## D. From "functional" to "nice app" – what makes it look cheap

The UX is now solid; the *look* still reads like a website form tool. What separates it from an app people
enjoy opening:

1. **One loud colour for everything.** The lime green is the top bar, every open tournament card, every primary
   button and the selected tab. When everything shouts, nothing stands out (B1 is a symptom). An app uses the brand
   colour sparingly – app bar or accents – on calm neutral surfaces, plus a small palette of tints (green 50/100/700)
   for states. The blue of social events next to lime clashes; a muted teal or the green's dark tone would fit.
2. **Website header instead of an app shell.** Logo + two-line club name in a white band under a coloured bar is the
   2010 club-website pattern. App pattern: one compact bar (small logo, page title, account) – and on phones a
   bottom tab bar for the 2–3 main places ("Kalender", "Meine Anmeldungen", admins: "Verwaltung"). Thumbs reach the
   bottom; 60+ users know this from WhatsApp and banking apps.
3. **Card-in-card and grey borders everywhere.** Every section is a bordered card on a white page, lists inside have
   their own borders. Apps use whitespace, a slightly tinted page background (already on desktop) with white cards
   and *one* soft shadow level instead of outlines.
4. **Typography without hierarchy.** Title 22 px, everything else 14–16 px, many grey labels in the same size. A
   clear scale (e.g. 28/20/16/14), bolder titles, tabular numbers for counts, sentence case instead of ALL CAPS.
5. **Lists are plain text.** 50 names in a column look like a printout. Initials avatars (coloured circle "HM"),
   your own row marked, groups with sticky headers (Herren / Damen / Gäste, or per table) make it feel alive.
6. **No imagery or personality.** A golf club has course photos. A hero photo on the start page (and per tournament
   type), the club crest as app icon/splash, and friendly empty states ("Noch keine Anmeldungen – sei die/der
   Erste!") with an icon instead of grey text.
7. **No motion.** Pages swap instantly with a spinner in between. Angular view transitions (fade/slide between list
   and detail), skeleton placeholders while loading, pressed states on cards, a small check animation after
   "Angemeldet" – subtle motion is what makes an app feel finished.
8. **Status as tiny pills.** Apps show the important state big: a "Deine nächsten Termine" strip at the top of the
   start page ("Do 3.12. Damen- und Herrentag – angemeldet ✓"), a status banner on the detail page (B2).
9. **Mixed icon sets.** Lucide outline + Phosphor fill (+ native select arrows / date pickers). Pick one family with
   outline *and* fill variants (Phosphor has both) and keep the registered user-check filled.
10. **Footer "GOLF EL FARO · dev"** and the empty white area at the bottom of every phone page (150 px bottom padding)
    look unfinished; the version belongs in a small "Über" line or the account menu.

### Concept (mock-up, not implemented)

Static HTML mock-ups in [`concept/`](concept/) (open in a browser from the repo; they use the club font and crest
from `frontend/`), rendered for iPhone 13:

| Start page | Start page, scrolled | Tournament | Tournament, scrolled |
|---|---|---|---|
| ![](2026-12-02/concept-calendar-phone.jpg) | ![](2026-12-02/concept-calendar-phone-scrolled.jpg) | ![](2026-12-02/concept-event-phone.jpg) | ![](2026-12-02/concept-event-phone-scrolled.jpg) |

Compare with `member-calendar-phone.jpg` and `member-event-registered-phone.jpg`. What changed:

- **Darker club green for everything with text** (A3), lime only for progress bars and accents.
- **Compact app bar** with crest and initials avatar (account menu: name, Logout); **bottom tab bar** "Kalender /
  Meine Termine" (admins get "Verwaltung"). The "Profil" tab in the drawing is dropped (see decisions).
- **"Deine nächsten Termine"** strip at the top – own registrations and dinner seat at a glance (B1).
- **Calendar rows:** big day number + weekday, white cards with an occupancy bar, own registration with a green
  edge and "Du bist angemeldet" (filled user-check kept), one clear "+ Anmelden" per open tournament, full ones
  amber with "Auf die Warteliste", dinners in a calm teal instead of strong blue, "Heute" button (B9).
- **Tournament page:** header band with the date and name, a **status card** ("Du bist angemeldet – abmelden bis
  …", B2), info rows with icons, **"51 von 80 Plätzen"** bar (B4), participants with initials avatars and a "Du"
  chip (B3), actions in a **fixed bottom bar** ("Turnier abmelden" / "Kommentar").
- Sentence case for names (would need the admins to enter them that way, or a display-name field).

## Suggested order

1. Quick wins: A1, A2, B3–B9, C1, C3, C10, C12 (A3 once decided).
2. Admin restructuring: C2, C4, C7, C9; C5 and C6 after their mock-ups.
3. Visual refresh (tournament page as in the concept incl. B2, D3–D5, D8) as its own branch with before/after
   screenshots for the club – calendar card colours and icons unchanged.
4. Polish: the P3 items, D6, D7, D9, D10.

## How the screenshots were made

`frontend/scripts/ux-screenshots.mjs` logs in as a member and an admin and saves all screens for phone and
desktop. It needs the Angular dev server on :4200 and an API on :5001 against a scratch database
(copy of the dev DB with anonymised names; see the comment at the top of the script).
