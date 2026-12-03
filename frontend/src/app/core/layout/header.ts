import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft, lucideLogIn, lucideLogOut } from '@ng-icons/lucide';
import { HlmButtonImports } from '@ui/button';
import { SessionStore } from '../auth/session.store';
import { FLAVOR } from '../flavor/flavor';
import { Notify } from '../feedback/notify';
import { BackTarget } from './back-target';
import { HeaderBand } from './header-band';
import { TranslatePipe } from '../i18n/translate.pipe';

@Component({
  selector: 'app-header',
  imports: [NgTemplateOutlet, RouterLink, RouterLinkActive, NgIcon, HlmButtonImports, TranslatePipe],
  providers: [provideIcons({ lucideChevronLeft, lucideLogIn, lucideLogOut })],
  // The host and (on phones) the <header> box dissolve, so the sticky green bar is not limited to the header's height
  host: { class: 'contents' },
  template: `
    <header class="border-b border-border bg-background max-sm:contents">
      <!-- Green bar as on www.golfelfaro.es: account actions in white. Sticky on phones: "Zurück" and "Logout" stay
           reachable on long pages (no hide-on-scroll; below dialogs and toasts) -->
      <div
        data-top-bar
        class="bg-primary text-primary-foreground transition-colors duration-300 max-sm:sticky max-sm:top-0 max-sm:z-40 max-sm:transform-gpu"
        [class.max-sm:bg-[var(--social)]]="back.barTone() === 'social'"
      >
        <!-- Large on purpose: most members are 60+, the login must be impossible to miss -->
        <div class="flex h-14 items-center justify-end gap-2 px-3 text-lg md:h-16">
          <!-- Phones only (app convention, an installed PWA has no browser back button); desktop keeps the page's own
               "‹ Zurück" next to the content. Same target as that link. -->
          @if (back.current(); as target) {
            <!-- While the page has an editor open, "Zurück" is a button that closes it (same look) -->
            @if (back.intercepting()) {
              <button type="button" data-top-back [class]="backClasses" (click)="back.handleBack()">
                <ng-icon name="lucideChevronLeft" size="24" aria-hidden="true" /><span class="pt-[0.3em]">{{ 'nav.back' | t }}</span>
              </button>
            } @else {
              <a data-top-back [routerLink]="target.link" [queryParams]="target.queryParams" [class]="backClasses">
                <ng-icon name="lucideChevronLeft" size="24" aria-hidden="true" /><span class="pt-[0.3em]">{{ 'nav.back' | t }}</span>
              </a>
            }
          } @else if (session.user(); as user) {
            <!-- Phones, start page: "Hallo <first name>" in the place of "‹ Zurück", both fade in – a page change is a soft
                 swap in the same spot, not a jump. Shows who is logged in (couples share a phone); full name without a first
                 name -->
            <span data-greeting [class]="greetingClasses">{{ 'nav.greeting' | t: { name: user.firstName || user.displayName } }}</span>
          }
          @if (session.loggedIn()) {
            <!-- Desktop only: on phones long names didn't fit next to "Zurück" (the start page greets "Hallo <first name>") -->
            <span data-user-name class="truncate pt-[0.3em] font-medium max-sm:hidden md:max-w-[20rem]">{{
              session.user()?.displayName
            }}</span>
            <button
              type="button"
              data-logout
              class="flex h-10 items-center gap-2 rounded-full bg-primary-foreground/15 px-4 font-semibold hover:bg-primary-foreground/25 focus-visible:ring-4 focus-visible:ring-primary-foreground/60 focus-visible:outline-none"
              (click)="logout()"
            >
              <ng-icon name="lucideLogOut" size="22" aria-hidden="true" /><span class="pt-[0.3em]">{{ 'nav.logout' | t }}</span>
            </button>
          } @else {
            <a
              routerLink="/login"
              data-login
              routerLinkActive="hidden"
              [routerLinkActiveOptions]="{ paths: 'exact', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' }"
              class="flex h-10 items-center gap-2 rounded-full bg-primary-foreground px-4 font-semibold whitespace-nowrap text-primary shadow-sm hover:bg-primary-foreground/90 focus-visible:ring-4 focus-visible:ring-primary-foreground/60 focus-visible:outline-none max-[359px]:px-3 max-[359px]:text-base"
            >
              <!-- Very narrow phones (320 px) with "Zurück" beside it: slightly smaller, so the label stays on one line -->
              <ng-icon name="lucideLogIn" size="22" aria-hidden="true" /><span class="pt-[0.3em]">{{ 'auth.login' | t }}</span>
            </a>
          }
        </div>
      </div>
      <!-- Branding as on the previous site: logo 100px (75px below md), club name 21px/13px Hind Guntur.
           Phones: only on pages without "Zurück" (start page, login, lists) - on sub-pages the content starts higher;
           the admin menu in this row stays. Desktop: always. -->
      <div
        data-branding-row
        class="relative flex flex-wrap items-center gap-x-4 gap-y-2 overflow-hidden bg-background p-[10px]"
        [class]="homeBand() ? bandClasses : 'max-sm:border-b max-sm:border-border'"
        [class.max-sm:hidden]="back.current() !== null && !session.isAdmin()"
      >
        <!-- Phones, start page / login (members): the band look of the tournament page – club name in white on the club
             green, the crest faded behind (the crest itself stays in full colour) -->
        @if (homeBand()) {
          <img [src]="flavor.logo" alt="" aria-hidden="true" class="pointer-events-none absolute -top-10 -right-12 size-52 opacity-[0.1] select-none sm:hidden" />
        }
        <div data-branding class="flex min-w-0 gap-5" [class.max-sm:hidden]="back.current() !== null">
          <!-- Logo from flavor.json; links to the club website when the flavour has one -->
          @if (flavor.website; as website) {
            <!-- Leaves the app: a new tab / the phone's browser layer, so the app is never navigated away -->
            <a [href]="website" target="_blank" rel="noopener" class="shrink-0"><img [src]="flavor.logo" [alt]="flavor.name" class="size-[75px] md:size-[100px]" /></a>
          } @else {
            <a routerLink="/" class="shrink-0"><img [src]="flavor.logo" [alt]="flavor.name" class="size-[75px] md:size-[100px]" /></a>
          }
          <a
            routerLink="/"
            class="site-name relative min-w-0 basis-[300px] pt-[27px] text-[13px] leading-[1.1em] md:pt-[35px] md:text-[21px]"
            [class.max-sm:text-white]="homeBand()"
            [class.max-sm:font-semibold]="homeBand()"
            data-testid="site-name"
          >
            {{ 'app.club_name_line1' | t }}<br />{{ 'app.club_name_line2' | t }}
          </a>
        </div>
        @if (homeBand()) {
          @if (band.content(); as bandContent) {
            <!-- Content a page puts into the band (the calendar's month navigation), phones only -->
            <div data-band-slot class="relative w-full sm:hidden"><ng-container *ngTemplateOutlet="bandContent" /></div>
          }
        }
        @if (session.isAdmin()) {
          <!-- Admin navigation in the style of the website menu: active item green and underlined -->
          <nav class="flex w-full justify-center gap-5 text-[15px] md:ml-auto md:w-auto md:justify-end md:pr-2">
            <a
              routerLink="/"
              routerLinkActive="text-primary! border-primary!"
              [routerLinkActiveOptions]="{ exact: true }"
              class="border-b-2 border-transparent py-2 hover:text-primary"
              >{{ 'nav.home' | t }}</a
            >
            <!-- active for /events/* and /social-events/* (RouterLinkActive on a wrapper checks all links inside) -->
            <span routerLinkActive="[&>a:first-child]:text-primary! [&>a:first-child]:border-primary!" class="contents">
              <a routerLink="/events" class="border-b-2 border-transparent py-2 hover:text-primary">{{ 'nav.events' | t }}</a>
              <a routerLink="/social-events" hidden tabindex="-1" aria-hidden="true"></a>
            </span>
            <a routerLink="/users" routerLinkActive="text-primary! border-primary!" class="border-b-2 border-transparent py-2 hover:text-primary">{{ 'nav.users' | t }}</a>
          </nav>
        }
      </div>
    </header>
  `,
})
export class Header {
  protected readonly session = inject(SessionStore);
  protected readonly flavor = inject(FLAVOR);
  protected readonly back = inject(BackTarget);
  /** Phones: the logo row of the start page and login looks like the tournament page's header band (not for admins –
   *  their menu sits in this row). */
  protected readonly homeBand = computed(() => this.back.current() === null && !this.session.isAdmin());
  protected readonly bandClasses =
    'max-sm:bg-linear-to-br max-sm:from-primary max-sm:to-[color-mix(in_oklch,var(--primary)_70%,black)] max-sm:pb-4';
  private readonly notify = inject(Notify);
  private readonly router = inject(Router);

  /** Phones: "Zurück" eases in (fade, short slide) instead of popping in on every page change. Off for "reduce motion". */
  protected readonly greetingClasses =
    'mr-auto min-w-0 truncate pt-[0.3em] font-semibold sm:hidden motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300 motion-safe:ease-out';
  protected readonly band = inject(HeaderBand);
  /** Tell pages whether the green start band is there (they put e.g. the month navigation into it). */
  private readonly bandAvailable = effect(() => this.band.available.set(this.homeBand()));
  protected readonly backClasses =
    'motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-left-3 motion-safe:duration-300 motion-safe:ease-out mr-auto -ml-1 flex shrink-0 sm:hidden items-center gap-1 rounded-md py-1.5 pr-3 pl-1 font-semibold hover:bg-primary-foreground/15 focus-visible:ring-4 focus-visible:ring-primary-foreground/60 focus-visible:outline-none';

  protected async logout(): Promise<void> {
    await this.session.logout();
    this.notify.success('auth.logout_success');
    await this.router.navigateByUrl('/');
  }
}
