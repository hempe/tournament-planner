import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCalendarDays, lucideTrophy, lucideUsers } from '@ng-icons/lucide';
import { SessionStore } from '../auth/session.store';
import { TranslatePipe } from '../i18n/translate.pipe';

/**
 * Admins on phones: Startseite, Anlässe and Benutzer as a tab bar at the bottom (within thumb reach, on every page).
 * Members have no tab bar (one area only; a bottom bar felt old-fashioned there); desktop keeps the menu in the header.
 * The admin's start page then gets the same green band as the members'.
 */
@Component({
  selector: 'app-admin-tab-bar',
  imports: [RouterLink, RouterLinkActive, NgIcon, TranslatePipe],
  providers: [provideIcons({ lucideCalendarDays, lucideTrophy, lucideUsers })],
  template: `
    @if (session.isAdmin()) {
      <nav
        data-admin-tabs
        class="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-background pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(30_40_10/0.06)] sm:hidden"
        [attr.aria-label]="'nav.admin' | t"
      >
        <a routerLink="/" routerLinkActive #home="routerLinkActive" [routerLinkActiveOptions]="{ exact: true }" [class]="tab" [class.text-primary]="home.isActive" [attr.aria-current]="home.isActive ? 'page' : null">
          <ng-icon name="lucideCalendarDays" size="24" aria-hidden="true" /><span>{{ 'nav.home' | t }}</span>
        </a>
        <!-- "Anlässe" is also active on the dinner admin pages (/social-events/…) -->
        <span routerLinkActive #events="routerLinkActive" class="contents">
          <a routerLink="/events" [class]="tab" [class.text-primary]="events.isActive" [attr.aria-current]="events.isActive ? 'page' : null">
            <ng-icon name="lucideTrophy" size="24" aria-hidden="true" /><span>{{ 'nav.events' | t }}</span>
          </a>
          <a routerLink="/social-events" hidden tabindex="-1" aria-hidden="true"></a>
        </span>
        <a routerLink="/users" routerLinkActive #users="routerLinkActive" [class]="tab" [class.text-primary]="users.isActive" [attr.aria-current]="users.isActive ? 'page' : null">
          <ng-icon name="lucideUsers" size="24" aria-hidden="true" /><span>{{ 'nav.users' | t }}</span>
        </a>
      </nav>
    }
  `,
})
export class AdminTabBar {
  protected readonly session = inject(SessionStore);
  /** 64 px tall tap targets, label under the icon; inactive in grey, the active one in the club colour. */
  protected readonly tab =
    'flex h-16 flex-1 flex-col items-center justify-center gap-0.5 pt-1 text-sm font-medium text-muted-foreground focus-visible:bg-muted focus-visible:outline-none';
}
