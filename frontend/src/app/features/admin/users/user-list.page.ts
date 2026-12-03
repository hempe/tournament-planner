import { LoadError } from '../../../shared/ui/load-error';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronRight, lucidePlus, lucideSearch } from '@ng-icons/lucide';
import { HlmButtonImports } from '@ui/button';
import { HlmInputImports } from '@ui/input';
import { HlmSpinner } from '@ui/spinner';
import { ApiClient } from '../../../core/api/api-client';
import { AdminUserDto, userAdminApi } from '../../../core/api/generated';
import { I18n } from '../../../core/i18n/i18n';
import { Features } from '../../../core/flavor/flavor';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { matchesWords, queryWords } from '../../../shared/search';
import { Badge } from '../../../shared/ui/badge';
import { Page, PageHeader } from '../../../shared/ui/page';

@Component({
  selector: 'app-user-list-page',
  imports: [LoadError, RouterLink, NgIcon, HlmButtonImports, HlmInputImports, HlmSpinner, TranslatePipe, Badge, Page, PageHeader],
  providers: [
    provideIcons({ lucideChevronRight, lucidePlus, lucideSearch }),
  ],
  template: `
    <div appPage width="wide">
      <app-page-header [title]="'users.title' | t">
        <!-- CSV of all users (personal columns; no id, roles or password) – a file download, the page stays -->
        <a hlmBtn variant="outline" size="sm" data-export-users href="/api/users/export" download>{{ 'users.export' | t }}</a>
        <a hlmBtn size="sm" routerLink="/users/new"><ng-icon name="lucidePlus" />{{ 'users.add_user' | t }}</a>
      </app-page-header>

      @if (users.hasValue()) {
        <div class="relative sm:max-w-sm">
          <ng-icon name="lucideSearch" class="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            hlmInput
            class="pl-8"
            data-user-search
            autocomplete="off"
            [attr.aria-label]="'users.search' | t"
            [attr.placeholder]="'users.search' | t"
            [value]="query()"
            (input)="query.set($any($event.target).value)"
          />
        </div>
        <!-- A–Z by last name (the list is sorted by last name): tapping a letter filters, combined with the search -->
        <div data-letters class="flex flex-wrap gap-1.5" role="group" [attr.aria-label]="'users.letter_filter' | t">
          <button
            type="button"
            data-letter="all"
            class="inline-flex h-9 min-w-9 items-center justify-center rounded-full border px-3 pt-[0.3em] text-sm font-medium"
            [class]="letter() === null ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:bg-muted'"
            [attr.aria-pressed]="letter() === null"
            (click)="letter.set(null)"
          >
            {{ 'users.all_letters' | t }}
          </button>
          @for (l of letters(); track l) {
            <button
              type="button"
              [attr.data-letter]="l"
              class="inline-flex size-9 items-center justify-center rounded-full border pt-[0.3em] text-sm font-medium"
              [class]="letter() === l ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:bg-muted'"
              [attr.aria-pressed]="letter() === l"
              (click)="letter.set(l)"
            >
              {{ l }}
            </button>
          }
        </div>
        @if (filtered().length === 0) {
          <p class="text-muted-foreground">{{ 'users.no_users_found' | t }}</p>
        } @else {
          <ul class="divide-y divide-border rounded-lg border border-border bg-background px-3 text-sm shadow-xs sm:px-4">
            @for (u of filtered(); track u.id) {
              <!-- The whole row opens the user (no pencil/trash icons; deleting is on the edit page) -->
              <li
                data-user
                tabindex="-1"
                class="-mx-3 flex cursor-pointer items-center gap-2 px-3 py-2.5 hover:bg-muted/50 sm:-mx-4 sm:px-4"
                (click)="open(u)"
                (keydown.enter)="open(u)"
              >
                <div class="flex min-w-0 flex-1 flex-col pt-[0.3em] sm:flex-row sm:items-baseline sm:gap-3">
                  <span class="flex items-center gap-2">
                    <a class="truncate font-medium hover:underline" [routerLink]="['/users', u.id, 'edit']" (click)="$event.stopPropagation()">{{ u.displayName }}</a>
                    @if (u.isAdmin) {
                      <span appBadge variant="outline" data-admin-badge>{{ 'users.admin' | t }}</span>
                    }
                    @if (u.commentReader) {
                      <span appBadge variant="outline" data-comment-reader-badge>{{ 'users.comment_reader' | t }}</span>
                    }
                    @if (u.nameConflict) {
                      <span
                        data-name-conflict
                        class="inline-flex h-5 items-center rounded-full bg-destructive/10 px-2 pt-[0.3em] text-xs leading-none font-semibold whitespace-nowrap text-destructive"
                        [attr.title]="'users.name_conflict' | t"
                        >{{ 'users.name_conflict_short' | t }}</span
                      >
                    }
                  </span>
                  @if (u.username !== u.displayName) {
                    <span data-username class="truncate text-sm text-muted-foreground">{{ u.username }}</span>
                  }
                  @if (features.userField('phone') && u.phone) {
                    <a data-phone class="truncate text-sm text-muted-foreground hover:underline" [href]="'tel:' + u.phone" (click)="$event.stopPropagation()">{{ u.phone }}</a>
                  }
                  @if (features.userField('priority') && u.priority !== null) {
                    <span data-priority class="text-sm text-muted-foreground tabular-nums">{{ 'users.priority_short' | t }} {{ u.priority }}</span>
                  }
                </div>
                <ng-icon name="lucideChevronRight" class="shrink-0 text-muted-foreground" aria-hidden="true" />
              </li>
            }
          </ul>
        }
      } @else if (users.error()) {
        <app-load-error [error]="users.error()" (retry)="users.reload()" />
      } @else {
        <div class="flex justify-center p-8"><hlm-spinner /></div>
      }
    </div>
  `,
})
export class UserListPage {
  protected readonly features = inject(Features);
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18n);

  protected readonly users = resource({
    loader: ({ abortSignal }) => userAdminApi(this.api).index({ signal: abortSignal }),
  });

  /** Filters by display name and username (every word must match). */
  protected readonly query = signal('');
  /** First letter of the last name (sorting key of the list), else of the username. */
  private initial(u: AdminUserDto): string {
    return (u.lastName?.trim() || u.username).charAt(0).toLocaleUpperCase('de');
  }
  protected readonly letter = signal<string | null>(null);
  protected readonly letters = computed(() =>
    [...new Set((this.users.hasValue() ? this.users.value() : []).map((u) => this.initial(u)))].sort((a, b) => a.localeCompare(b, 'de')),
  );

  protected open(user: AdminUserDto): void {
    void this.router.navigate(['/users', user.id, 'edit']);
  }

  protected readonly filtered = computed(() => {
    const all = this.users.hasValue() ? this.users.value() : [];
    const list = this.letter() === null ? all : all.filter((u) => this.initial(u) === this.letter());
    const words = queryWords(this.query());
    return words.length === 0 ? list : list.filter((u) => matchesWords(`${u.displayName} ${u.username}`, words));
  });

}
