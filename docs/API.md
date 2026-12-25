# JSON API

The Angular frontend talks to PHP through a JSON API under `/api/*`. API controllers live in
`src/Controllers/Api/`. PHP serves nothing but this API and `/health`; the UI is the Angular app in `frontend/`.

## Conventions

- Request and response bodies are JSON (`Content-Type: application/json`). JSON values are read
  through the normal `Request` getters (`getString()`, `getInt()`, `getBool()`, `validate()`).
- Every API controller has `#[Middleware(CsrfMiddleware::class)]` at class level.
- Every `/api/*` response has `X-App-Version` (contents of `version.txt`, `dev` in the
  repository) and `Cache-Control: no-store`.

## Errors

```json
{ "error": "validation.failed",
  "fields": { "username": { "key": "validation.required" },
              "code":     { "key": "validation.min", "params": { "min": 3 } } } }
```

`error` and every `fields.*.key` are translation keys (`frontend/src/i18n/*.json`); the frontend
translates them. Use `Response::apiError($key, $status, $validation->fieldErrors())`.

Errors that are not tied to a field may carry `params` for the translation, e.g.
`{ "error": "social_events.menu_in_use", "params": { "menu": "Fisch", "count": 3 } }`. Repository
code throws `UserFacingException($key, $params)` for such cases; the controller returns it with
`Response::apiError($e->key, HttpStatus::CONFLICT, [], $e->params)`.

| Status | Meaning | Typical key |
|---|---|---|
| 400 | Body is not valid JSON | `errors.invalid_json` |
| 401 | Not logged in | `auth.login_required` |
| 403 | Logged in but not allowed, or bad CSRF token | `errors.forbidden`, `errors.csrf` |
| 404 | Unknown route or resource | `errors.not_found` |
| 409 | Conflict (event full, locked, registration closed) | feature-specific |
| 422 | Validation failed / wrong credentials | `validation.failed`, `auth.login_failed` |
| 429 | Rate limit hit | `auth.too_many_attempts` (with `params.minutes`), `errors.too_many_requests` |
| 500 | Unexpected error | `errors.server_error` |

## Rate limits

File-based (`src/Core/RateLimiter.php`, counters in `storage/cache/rate-limits/`), keyed by the client IP
(`Request::clientIp()`, which ignores spoofable forwarding headers).

| Where | Limit | When exceeded |
|---|---|---|
| `POST /api/auth/login` | 5 failed logins per IP and user name in 15 minutes; a successful login resets the counter | `429 auth.too_many_attempts` with `params.minutes` (wait time); checked before the password |
| `POST .../{id}/guests` (tournament and social event, non-admins) | 10 registrations per IP and hour | `429 errors.too_many_requests` |
| `POST /api/client-errors` | 20 reports per IP in 10 minutes | report silently dropped, still `204` |

## Honeypot (guest registration)

`GuestRegistrationRequest` and `SocialGuestRequest` have an optional `website` field. The forms render it
hidden; humans leave it empty. If it is not empty the API answers `204` as if it worked and stores nothing.

## CSRF

Double-submit token: every API response sets a readable `XSRF-TOKEN` cookie (`SameSite=Strict`,
`Secure` when `APP_SECURE` is true). Requests other than GET/HEAD/OPTIONS must send the same
value in the `X-XSRF-TOKEN` header, otherwise `403 errors.csrf`. A 403 response also carries a
fresh cookie, so clients retry once.

## Auth endpoints

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/auth/me` | – | `{ "user": User \| null }` |
| POST | `/api/auth/login` | `{ "username", "password", "remember"? }` | `200 { "user": User }`, `422 auth.login_failed`; `remember` (default `true`) sets the `tp_remember` cookie |
| POST | `/api/auth/logout` | – | `204` (requires login); also ends "Angemeldet bleiben" on this device |

**"Angemeldet bleiben" (`TP\Core\RememberMe`):** a login with `remember` sets the httpOnly cookie `tp_remember`
(`selector:secret`, 1 year). The table `remember_tokens` keeps the selector and the SHA-256 of the secret. When an API
request has no logged-in session but a valid cookie, `Application` logs the member in again (user loaded fresh from the
database) and renews the cookie for another year. A known selector with a wrong secret deletes all tokens of that member
(copied cookie); expired, unknown or malformed cookies are cleared. Logout deletes the device's token, a password change
(`UserRepository::setPassword`) all tokens of the member, deleting the user removes them (foreign key).

`username` may also be the person's name as "first last" or "last first" (case and extra spaces don't matter).
The exact login name is tried first; a name that matches more than one user never logs in.

`User` = `UserDto` = `{ id, username, firstName, lastName, displayName, isAdmin }`. Responses are DTOs from `src/Api/Dto/`, never hand-built arrays (plan 2 generates TypeScript from them).

## Client error reports

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/api/client-errors` | `ClientErrorReport` `{ message, stack?, url, appVersion }` | `204`; public; `422 validation.failed`. Sanitised and truncated, then written to the app log as `Client error` (with IP, user id, user agent) |

## Member endpoints

Formats: dates are `YYYY-MM-DD`; date-times are local time (Europe/Zurich) as
`YYYY-MM-DDTHH:MM:SS` without offset. `RegistrationState` is `'none' | 'registered' | 'waitlist'`.
Mutating member endpoints return the fresh detail DTO, so the UI re-renders from one response.
Members act only on their own registration (`/registrations/me`).

### Calendar

| Method | Path | Access | Returns | Errors |
|---|---|---|---|---|
| GET | `/api/calendar/{month}` (`YYYY-MM`) | public (guests see fewer events) | `CalendarDto` | 404 for an invalid month; `months` = the phone month strip relative to today: the current month, the unbroken run of months with entries before it (running season) and every month with entries in the next 12 months (visitors: tournaments only) |

### Club news (`/api/club-news`)

| Method | Path | Access | Body | Returns | Errors |
|---|---|---|---|---|---|
| GET | `` | public | – | `ClubNewsLatestDto` | El Faro (flavor.json `newsUrl`): `latest` = the newest post of the club's news page (`title`, `url`), null when it couldn't be read; 404 `errors.not_found` for flavours without a news page |

`src/Services/ClubNews.php` reads the first `.title-member` link of the news page, cached 30 minutes next to the start
lists (`ClubFiles::directory()`); when the site is down the last post stays. `.env` `CLUB_SITE_OFFLINE=1` (the E2E stack)
stops every request to the club site (no banner, no start lists).

### Tournaments (`/api/events`)

| Method | Path | Access | Body | Returns | Errors |
|---|---|---|---|---|---|
| GET | `/{id}` | user | – | `EventDetailDto` | 404 `events.not_found`; the waitlist comes in promotion order (who moves up next), registered members alphabetically; `comment` on participants and guests only for admins and the "Kommentare lesen" role (`users.comment_reader`), else null; `event.carts` / `event.cartsAvailable` (null when the tournament offers no carts), `myRegistration.cart`, `myRegistration.waitlistPosition` (own place on the waitlist, 1 = moves up next; null when registered) |
| POST | `/{id}/registrations` | user | `RegisterRequest` | `EventDetailDto` | 404, 409 `events.locked_message`; `cart: true` takes a cart if one is left (waitlist too), else the member is registered without one (`myRegistration.cart` false) |
| PATCH | `/{id}/registrations/me` | user | `CommentRequest` | `EventDetailDto` | 404, 404 `auth.not_registered`, 409 `events.locked_message` |
| GET | `/{id}/rules` | public | – | PDF | the tournament's rules PDF, `Content-Disposition: inline`, `Cache-Control: no-cache`; 404 `events.rules_none` (no file / no tournament). `EventSummaryDto.hasRules` / `PublicEventDto.hasRules` say whether there is one |
| PUT | `/{id}/registrations/me/birdie-pool` | user | `BirdiePoolRequest` | `EventDetailDto` | `birdiePool` feature (El Faro): join (`true`) or leave the birdie pool while open; 404, 404 `auth.not_registered`; 409 `events.locked_message`, `events.no_birdie_pool` (the tournament has none) |
| PUT | `/{id}/registrations/me/cart` | user | `CartRequest` | `EventDetailDto` | take (`cart: true`) or give back a cart while open; 404, 404 `auth.not_registered`; 409 `events.locked_message`, `events.no_carts` (none offered), `events.no_cart_left` |
| DELETE | `/{id}/registrations/me` | user | – | `EventDetailDto` | 404, 409 `events.locked_message` |
| GET | `/{id}/club-files` | public (guests see them on the guest page) | – | `ClubFilesDto` | El Faro (flavor.json `resultsTable`): which PDFs the club has published for the tournament's day (`startlist`, `results`), read from the club's month table and matched by date; 404 `events.not_found` (also for flavours without `resultsTable`) |
| GET | `/{id}/club-files/{kind}` | public (the installed app's in-app browser has no login cookie; the PDFs are public on the club site) | – | PDF | `kind` = `startlist` / `results`: the club's PDF passed through with `Content-Disposition: inline` (the club sends a forced download, which the installed app's in-app browser shows as a blank page); 302 to flavor.json `resultsUrl` when the club has none or doesn't deliver; 404 unknown kind / no `resultsTable` |
| GET | `/{id}/guest-info` | public | – | `PublicEventDto` | 404 `events.not_found` |
| POST | `/{id}/guests` | public | `GuestRegistrationRequest` | `204` | 404; 409 `events.locked_message` (non-admins); 422 `validation.failed` + `fields` |

Club files (`src/Services/ClubFiles.php`): the club's month table is cached for 30 minutes in `storage/cache/club-files/`;
when the club site can't be reached the last table stays and the next try waits 5 minutes. Only links from that table on
the configured host are fetched. Tests replace the HTTP call (`ClubFiles::$fetch`) – no test contacts the club site.

`ParticipantDto.handicap` is filled only in flavours with the `handicap` user field (Amigos), otherwise `null`.

Registering on a full event puts the user on the waitlist. Waitlist promotion is first come, first served; in the
Amigos flavour (`waitlistOrder: "priority"`) by `priority` ascending (users without one last), then registration time. Registering again updates the comment.
Locked means manually locked, date passed or registration deadline passed. Guest registration is
rejected on locked events unless the caller is an admin; email and handicap are optional for admins.

### Social events (`/api/social-events`)

| Method | Path | Access | Body | Returns | Errors |
|---|---|---|---|---|---|
| GET | `/{id}` | user | – | `SocialEventDetailDto` | 404 `social_events.not_found` |
| POST | `/{id}/registrations` | user | `SocialRegisterRequest` | `SocialEventDetailDto` | 404; 409 `social_events.locked_message`, `social_events.event_full`, `social_events.table_full`; 422 `validation.failed` with `fields.starterId` / `fields.menuId` / `fields.tableId` = `social_events.invalid_starter` / `invalid_menu` / `invalid_table` |
| PATCH | `/{id}/registrations/me` | user | `SocialRegisterRequest` | `SocialEventDetailDto` | change own menu/table in place; 404, 404 `social_events.not_registered`; 409 `social_events.locked_message`, `social_events.table_full` (own current table never counts as full; no event-full check); 422 as for POST |
| DELETE | `/{id}/registrations/me` | user | – | `SocialEventDetailDto` | also removes the guests the member brought; 404; 409 `social_events.locked_message` |
| POST | `/{id}/registrations/me/guests` | user, `guests` feature | `SocialMemberGuestRequest` | `SocialEventDetailDto` | registered member brings a guest (no email; linked via `guestOfUserId`, listed in `myGuests`); 404, 404 `social_events.not_registered`; 409 `locked_message`, `event_full`, `table_full`; 422 names / menu / table |
| PATCH | `/{id}/registrations/me/guests/{registrationId}` | user, `guests` feature | `SocialRegisterRequest` | `SocialEventDetailDto` | change menu/table of an own guest (rules as for `PATCH /registrations/me`); 404 for other people's registrations; 409 `locked_message`, `table_full`; 422 |
| DELETE | `/{id}/registrations/me/guests/{registrationId}` | user, `guests` feature | – | `SocialEventDetailDto` | remove one of the own guests; 404 for other people's registrations; 409 `locked_message` |
| GET | `/{id}/guest-info` | public | – | `SocialGuestInfoDto` | 404 `social_events.not_found` |
| POST | `/{id}/guests` | public | `SocialGuestRequest` | `204` | 404; 409 locked (non-admins), full event, full table; 422 validation / invalid menu / invalid table |

Registering when already registered returns the current detail (idempotent). Events without menus
ignore `menuId`. Starters (Vorspeisen, `starters` in the detail and guest-info DTOs): when a social event offers any, every
registration needs a `starterId` (members, their guests, guests on their own, admins) – 422 `social_events.invalid_starter`
(guest form: `validation.failed` with `fields.starterId`); events without starters ignore it. Registrations carry
`starterId` / `starterName` next to the main course (`menuId` / `menuName`).

## Admin endpoints

Admin routes live in separate controllers (`EventAdminController`, `SocialEventAdminController`,
`UserAdminController`) with `CsrfMiddleware` and `AdminMiddleware` at class level, under the same
REST paths as the member API: anonymous gets 401, a member 403. Date-time inputs use
`YYYY-MM-DDTHH:MM` (HTML `datetime-local`); they are stored as `YYYY-MM-DD HH:MM:00`. Booleans
(`male`, `mixed`) must be present in the body (missing: 422 `validation.required`).

**Route order:** routes are sorted by specificity when loaded (literal segments before `{param}`
segments), so declaration order no longer matters.

**`#[RawResponse]`:** marks a route that returns a non-JSON body (CSV export). The TypeScript
generator skips it; the UI links to the URL directly.

### Tournaments (`/api/events`)

| Route | Body | Returns | Notes / errors |
|---|---|---|---|
| `GET /` | – | `EventSummaryDto[]` | all events by date; `socialEventId` = the linked dinner (null without one or when the `socialEvents` feature is off) |
| `POST /` | `EventRequest` | `EventAdminDto` | 422 (name, date, capacity >= 1, `carts` empty or a whole number >= 0, `startTime` <= 100 / `location` <= 255 characters); `startTime`, `location` optional text, `handicapRelevant` defaults to true |
| `PUT /description` | `BulkDescriptionRequest` | `EventSummaryDto[]` | `description` feature; sets the description of all `eventIds` in one statement (empty = remove); 422 `fields.eventIds` when empty or when one id is unknown (then nothing changes); returns the whole list |
| `PUT /details` | `BulkDetailsRequest` | `EventSummaryDto[]` | admin list "Ändern": one detail of all `eventIds` at once – `field` `description` (`description` switch), `startTime` (≤ 100), `location` (≤ 255) as text in `value` (empty = remove) or `handicapRelevant` as `flag` (`eventFacts` switch); 422 for an unknown or switched-off field, a missing `flag`, too long text, no or an unknown id (then nothing changes); returns the whole list (with `startTime`, `location`, `handicapRelevant`) |
| `GET /{id}/admin` | – | `EventAdminDto` | 404 `events.not_found` |
| `PUT /{id}` | `EventUpdateRequest` | `EventAdminDto` | 404; 422; the date is not editable |
| `DELETE /{id}` | – | 204 | 404 |
| `PUT /{id}/lock`, `DELETE /{id}/lock` | – | `EventAdminDto` | lock / unlock |
| `POST /{id}/rules` | multipart `file` | `EventAdminDto` | upload or replace the rules PDF (form data, not JSON – the frontend calls `ApiClient.post` with a `FormData`); 422 `fields.file` = `events.rules_not_pdf` / `events.rules_upload_failed` (`params.max` = the real limit in MB: 10 or PHP's `upload_max_filesize` / `post_max_size` if lower); stored as `storage/uploads/rules/<id>.pdf`, removed with the tournament |
| `DELETE /{id}/rules` | – | `EventAdminDto` | remove the rules PDF |
| `PUT /{id}/registrations/{userId}/birdie-pool` | `BirdiePoolRequest` | `EventAdminDto` | `birdiePool` feature: admin puts a member into the pool or takes them out, also when locked; 404 `auth.not_registered` |
| `PUT /{id}/guests/{guestId}/birdie-pool` | `BirdiePoolRequest` | `EventAdminDto` | `birdiePool` feature: the same for a guest; 404 `guests.not_found` |
| `PUT /{id}/registrations/{userId}/cart` | `CartRequest` | `EventAdminDto` | admin gives or takes back a cart, also when locked; the limit still applies (409 `events.no_cart_left`, `events.no_carts`); 404 `auth.not_registered` |
| `GET /{id}/export` | – | CSV (`#[RawResponse]`) | CSV file download: name, gender, guest, member number, RFEG, timestamp, comment, and "Cart" (Ja/Nein) when the tournament offers carts; cells starting with `=`, `+`, `-`, `@` get a leading `'` so spreadsheets don't run them as formulas |
| `POST /{id}/registrations/{userId}` | `RegisterRequest` | `EventAdminDto` | 404 event / `users.not_found`; works also when locked or past (admins handle the "bitte anrufen" cases; members stay blocked) |
| `PATCH /{id}/registrations/{userId}` | `CommentRequest` | `EventAdminDto` | 404 `auth.not_registered`; also when locked |
| `DELETE /{id}/registrations/{userId}` | – | `EventAdminDto` | also when locked; promotes from the waitlist |
| `GET /{id}/guests/{guestId}` | – | `AdminGuestDto` | 404 `events.not_found` / `guests.not_found` (also for another event's guest) |
| `PUT /{id}/guests/{guestId}` | `GuestRegistrationRequest` | `AdminGuestDto` | email/handicap optional; 404; 422 |
| `DELETE /{id}/guests/{guestId}` | – | 204 | 404 |
| `POST /bulk/preview` | `BulkRequest` | `BulkPreviewDto` | computes the events, stores nothing; 422; carries `startTime`, `location`, `handicapRelevant` into every event |
| `POST /bulk` | `BulkCreateRequest` | `BulkResultDto` | the client sends the (edited) preview list back; events start locked; 422 per `events.N.field` |

### Social events (`/api/social-events`)

| Route | Body | Returns | Notes / errors |
|---|---|---|---|
| `POST /` | `SocialEventRequest` | `SocialEventAdminDto` | name and date required; 422; `tournamentId` optional |
| `GET /{id}/admin` | – | `SocialEventAdminDto` | 404 `social_events.not_found`; `menus` / `starters` / `tables` are the comma-separated edit strings (`starterOptions` like `menuOptions`); removing a starter someone chose: 409 `social_events.starter_in_use`; `availableUsers` = members not yet registered |
| `PUT /{id}` | `SocialEventRequest` | `SocialEventAdminDto` | `tournamentId` ignored; 409 with `params` for `social_events.menu_in_use`, `table_in_use`, `table_capacity_too_low` |
| `DELETE /{id}` | – | 204 | 404 |
| `PUT /{id}/lock`, `DELETE /{id}/lock` | – | `SocialEventAdminDto` | lock / unlock |
| `POST /{id}/registrations/{userId}` | `SocialRegisterRequest` | `SocialEventAdminDto` | register a member, also when locked; 404 `users.not_found`; 409 `social_events.already_registered`, `event_full`, `table_full`; 422 menu required / invalid menu / invalid table |
| `PATCH /{id}/registrations/{registrationId}` | `SocialRegisterRequest` | `SocialEventAdminDto` | change menu/table of a member or guest registration, also when locked; own current table never counts as full, no event-full check; 404 when the registration belongs to another social event; 409 `table_full`; 422 as above |
| `DELETE /{id}/registrations/{registrationId}` | – | `SocialEventAdminDto` | removing a member also removes the guests they brought (`guestOf` on each registration names the member); 404 when the registration belongs to another social event |

### Users (`/api/users`)

| Route | Body | Returns | Notes / errors |
|---|---|---|---|
| `GET /` | – | `AdminUserDto[]` | ordered by last name, first name, username |
| `GET /export` | – | CSV (`#[RawResponse]`) | file download `benutzer_YYYY-MM-DD.csv`: username, first name, last name, "Anrede" (with the men/women split) and the flavour's user fields (El Faro: member number, RFEG; Amigos: phone, handicap, priority) – no id, roles or password; same formula guard as the tournament export (`TP\Services\Csv`) |
| `POST /` | `UserCreateRequest` | `AdminUserDto` | 422; taken username: `fields.username = { key: "users.username_taken", params: { username } }` |
| `GET /{id}` | – | `AdminUserDto` | 404 `users.not_found` |
| `PUT /{id}` | `UserUpdateRequest` | `AdminUserDto` | empty/missing `password` keeps the old one; 422 as above (own username is fine) |
| `PUT /{id}/admin`, `DELETE /{id}/admin` | – | `AdminUserDto` | grant / revoke admin |
| `PUT /{id}/comment-reader`, `DELETE /{id}/comment-reader` | – | `AdminUserDto` | grant / revoke the role "Kommentare lesen" (`commentReader`); checked in the database on every request, so it applies without a new login |
| `DELETE /{id}` | – | 204 | 409 `errors.forbidden` when an admin deletes themselves |

Optional fields per flavour (`flavor.json` → `features.userFields`): `rfeg`, `memberNumber` (El Faro), `phone`,
`handicap` (−10…54), `priority` (0…99999, lower = first off the waitlist) (Amigos). Fields the flavour doesn't use are
returned as `null` and ignored on save (the stored value is kept). Without `genderSplit`, `male` is optional.
`AdminUserDto.nameConflict` is `true` when another user has the same name or uses it as login name: name login is
then ambiguous for this user (warning only, saving is never blocked).

## Flavour switches (`#[Feature]`)

Routes of features a flavour switches off answer **404 `errors.not_found`** (checked before authentication), as if
they didn't exist. Annotate a controller class or method with `#[Feature('<switch>')]`:

| Switch | Routes |
|---|---|
| `socialEvents` | all of `/api/social-events/*` |
| `birdiePool` | `PUT /api/events/{id}/registrations/me/birdie-pool`, the admin's member and guest birdie-pool routes |
| `guests` | `GET /api/events/{id}/guest-info`, `POST /api/events/{id}/guests`, `GET|PUT|DELETE /api/events/{id}/guests/{guestId}`, the social-event guest routes |

Prices, description, deadline, the men/women split and `eventFacts` (start, course, "Vorgabewirksam") are only hidden in
the UI (the API accepts and returns them). `EventDetailDto`, `EventAdminDto` and `PublicEventDto` carry `startTime`,
`location` and `handicapRelevant`.

Birdie pool (`birdiePool`, El Faro): `events.birdie_par` = the holes that count (3 / 4 / 5 = par 3 / 4 / 5 holes, null = no
pool). `EventSummaryDto.birdiePar` / `PublicEventDto.birdiePar` (null when the flavour has no birdie pool), the admin
sets `birdiePar` in `EventRequest` / `EventUpdateRequest` (422 `validation.in` for anything but 3, 4, 5, null).
`RegisterRequest.birdiePool` and `GuestRegistrationRequest.birdiePool` join on registration (ignored without a pool or
the switch); `MyRegistrationDto` / `AdminRegistrationDto` / `AdminGuestDto` carry `birdiePool`; the CSV export gets a
"Birdie-Pool" column for pool tournaments. Bulk create: `BulkRequest.birdiePool` – the preview numbers the holes in
the rhythm 3 → 4 → 5 → 3, continuing from the last pool tournament before the first date (3 when there was none);
`BulkEventDto.birdiePar` is stored as previewed.

Photos: `EventRequest` / `EventUpdateRequest.photosUrl` = link to the tournament's photos on the club site (https only,
≤ 500 characters, empty = none; 422 `events.photos_url_invalid`); `EventSummaryDto.photosUrl` / `PublicEventDto.photosUrl`.
The club's gallery addresses carry no date, so the admin pastes it.

## Testing

Use `$this->json($method, $uri, $data)` in integration tests; it sends the session's CSRF token
automatically (`withCsrf: false` to test rejection). `$this->apiLoginAs($user, $pass)` logs in
through the API. Responses expose `->json()`, `->headers` and `->cookies`.
