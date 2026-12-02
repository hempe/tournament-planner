import { Component, computed, input, model, signal } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideSearch, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@ui/button';
import { HlmInputImports } from '@ui/input';
import { UserOptionDto } from '../../../core/api/generated';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { filterMembers } from './member-search';

const MAX_MATCHES = 8;

/**
 * "Mitglied hinzufügen" on the admin pages: search the members that are not registered yet and pick one.
 * The picked member is shown as a chip; the projected content (comment, menu/table, submit button)
 * appears next to it. Clearing `selected` (two-way bound) returns to an empty search.
 */
@Component({
  selector: 'app-member-picker',
  imports: [NgIcon, HlmButtonImports, HlmInputImports, TranslatePipe],
  providers: [provideIcons({ lucideSearch, lucideX })],
  host: { class: 'flex flex-col gap-2' },
  template: `
    @if (users().length === 0) {
      <p class="text-muted-foreground">{{ 'events.all_members_registered' | t }}</p>
    } @else if (selected(); as user) {
      <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
        <span data-selected class="inline-flex h-11 items-center gap-1 rounded-md border bg-muted/50 pr-1 pl-3 text-base sm:max-w-[16rem]">
          <span class="truncate pt-[0.3em] font-medium">{{ user.displayName }}</span>
          <button hlmBtn variant="ghost" size="icon-sm" type="button" class="ml-auto" [attr.aria-label]="'actions.cancel' | t" (click)="selected.set(null)">
            <ng-icon name="lucideX" />
          </button>
        </span>
        <ng-content />
      </div>
    } @else {
      <div class="relative">
        <ng-icon name="lucideSearch" class="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          hlmInput
          class="pl-8"
          data-member-search
          autocomplete="off"
          [attr.aria-label]="'events.search_member' | t"
          [attr.placeholder]="'events.search_member' | t"
          [value]="query()"
          (input)="query.set($any($event.target).value)"
          (keydown.enter)="selectFirstMatch()"
        />
      </div>
      @if (query().trim()) {
        @let found = matches();
        @if (found.users.length === 0) {
          <p class="px-2.5 text-sm text-muted-foreground">{{ 'events.no_member_found' | t }}</p>
        } @else {
          <ul data-matches class="flex flex-col">
            @for (u of found.users; track u.id) {
              <li>
                <button type="button" data-match class="w-full rounded-md px-2.5 pt-[calc(0.375rem+0.2em)] pb-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none" (click)="select(u)">
                  {{ u.displayName }}
                </button>
              </li>
            }
          </ul>
          @if (found.more > 0) {
            <p class="px-2.5 text-xs text-muted-foreground">{{ 'events.more_matches' | t: { count: found.more } }}</p>
          }
        }
      }
    }
  `,
})
export class MemberPicker {
  /** Members that can still be added. */
  readonly users = input.required<readonly UserOptionDto[]>();
  readonly selected = model<UserOptionDto | null>(null);

  protected readonly query = signal('');
  protected readonly matches = computed(() => filterMembers(this.users(), this.query(), MAX_MATCHES));

  protected select(user: UserOptionDto): void {
    this.query.set('');
    this.selected.set(user);
  }

  protected selectFirstMatch(): void {
    const first = this.matches().users[0];
    if (first) {
      this.select(first);
    }
  }
}
