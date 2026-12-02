# Change own social-event registration — design

Status: approved 2026-12-02, implemented on `feature/ui-refactor`.

## Goal

While a social event is not locked, a registered member can change their **table and menu** without
unregistering (which would release the seat and risk losing it).

## Backend

`PATCH /api/social-events/{id}/registrations/me` — `AuthMiddleware`, body `SocialRegisterRequest`
(`menuId`, `tableId`), returns `SocialEventDetailDto` (same as registering).

Checks, in order:

1. Social event missing → 404 `social_events.not_found`
2. Locked → 409 `social_events.locked_message`
3. Caller not registered → 404 `social_events.not_registered`
4. Event has menus and `menuId` missing → 422 field `menuId` / `social_events.invalid_menu`
5. Menu or table not of this event → 422 field error (`invalid_menu` / `invalid_table`)
6. New table full → 409 `social_events.table_full` — **unless it is the caller's current table**

No "event full" check: a change does not add a person. The row is updated in place
(`SocialEventRepository::updateRegistration`), so the seat is never released.

## Frontend

Social-event detail page, card "Your registration": a **Change** button next to Unregister (only when not
locked). It switches the card to the menu/table form, prefilled with the current choice, with **Save** and
**Cancel**. Full tables are disabled except the member's own. Field errors are shown as on registration.
After saving the card goes back to the read-only view.

## Tests

- PHPUnit: success; locked 409; not registered 404; foreign table 422; full table 409; own full table OK;
  menu required; anonymous 401.
- Vitest: Change only when unlocked; form prefilled; save sends PATCH and returns to read-only view.
- Playwright: change table in the existing social-event spec.
