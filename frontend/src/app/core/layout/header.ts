import { Component, computed, effect, inject, linkedSignal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft, lucideCircleUserRound, lucideLogIn, lucideLogOut } from '@ng-icons/lucide';
import { HlmButtonImports } from '@ui/button';
import { SessionStore } from '../auth/session.store';
import { FLAVOR } from '../flavor/flavor';
import { Notify } from '../feedback/notify';
import { BackTarget, BackTargetValue } from './back-target';
import { HeaderBand } from './header-band';
import { BAND_CREST, BAND_MIN_HEIGHT } from '../../shared/ui/band';
import { TranslatePipe } from '../i18n/translate.pipe';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, NgIcon, HlmButtonImports, TranslatePipe],
  providers: [provideIcons({ lucideChevronLeft, lucideCircleUserRound, lucideLogIn, lucideLogOut })],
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
          <!-- Phones only (app convention, an installed PWA has no browser back button; desktop keeps the page's own
               "‹ Zurück"). "‹ Zurück" and "Hallo <Vorname>" share one spot and crossfade: both stay in the DOM, the one not
               in use is transparent, inert and hidden from screen readers – no element pops in or vanishes, and an
               opacity-only transition with whole-pixel text offsets doesn't snap the text by a pixel when it ends -->
          <div data-top-left class="mr-auto grid min-w-0 sm:hidden">
            @if (shownBack(); as target) {
              <!-- While the page has an editor open, "Zurück" is a button that closes it (same look) -->
              @if (back.intercepting()) {
                <button
                  type="button"
                  data-top-back
                  [class]="backClasses + ' ' + swapState(backVisible())"
                  [attr.aria-hidden]="backVisible() ? null : 'true'"
                  [attr.inert]="backVisible() ? null : ''"
                  (click)="back.handleBack()"
                >
                  <ng-icon name="lucideChevronLeft" size="24" aria-hidden="true" /><span class="pt-[5px]">{{ 'nav.back' | t }}</span>
                </button>
              } @else {
                <a
                  data-top-back
                  [routerLink]="target.link"
                  [queryParams]="target.queryParams"
                  [class]="backClasses + ' ' + swapState(backVisible())"
                  [attr.aria-hidden]="backVisible() ? null : 'true'"
                  [attr.inert]="backVisible() ? null : ''"
                >
                  <ng-icon name="lucideChevronLeft" size="24" aria-hidden="true" /><span class="pt-[5px]">{{ 'nav.back' | t }}</span>
                </a>
              }
            }
            @if (session.user(); as user) {
              <!-- Start page: who is logged in (couples share a phone); full name without a first name -->
              <span
                data-greeting
                [class]="greetingClasses + ' ' + swapState(!backVisible())"
                [attr.aria-hidden]="backVisible() ? 'true' : null"
                ><ng-icon name="lucideCircleUserRound" size="24" aria-hidden="true" class="shrink-0" /><span class="truncate pt-[5px]">{{
                  'nav.greeting' | t: { name: user.firstName || user.displayName }
                }}</span></span
              >
            }
          </div>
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
        class="relative flex flex-wrap items-center gap-x-4 gap-y-2 overflow-hidden bg-background p-[10px] max-sm:content-start max-sm:items-start"
        [class]="homeBand() ? bandClasses : 'max-sm:border-b max-sm:border-border'"
        [class.max-sm:pb-16]="homeBand() && band.overlap()"
        [class.max-sm:hidden]="back.current() !== null"
      >
        <!-- Phones: the content is pinned to the top of the band (content-start): when a page's card stops reaching into the
             band (navigating away from the calendar), its bottom padding shrinks – centred content dropped by 24 px -->
        <!-- Phones, start page / login (members and admins – admins have their menu in the tab bar): the band look of the tournament page – club name in white on the club
             green, the crest faded behind (the crest itself stays in full colour) -->
        @if (homeBand()) {
          <img [src]="flavor.logo" alt="" aria-hidden="true" [class]="'pointer-events-none absolute opacity-[0.1] select-none sm:hidden ' + bandCrest" />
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
        @if (session.isAdmin()) {
          <!-- Admin navigation in the style of the website menu: active item green and underlined. Desktop only – on phones
               the admin has the tab bar at the bottom (AdminTabBar) and the same green start band as members -->
          <nav data-admin-nav class="flex w-full justify-center gap-5 text-[15px] max-sm:hidden md:ml-auto md:w-auto md:justify-end md:pr-2">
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
  /** Phones: the logo row of the start page and login looks like the tournament page's header band – for admins too
   *  (their menu is the tab bar at the bottom on phones). */
  protected readonly homeBand = computed(() => this.back.current() === null);
  protected readonly bandClasses =
    'max-sm:bg-linear-to-br max-sm:from-primary max-sm:to-[color-mix(in_oklch,var(--primary)_70%,black)] max-sm:pb-4 ' + BAND_MIN_HEIGHT;
  protected readonly bandCrest = BAND_CREST;
  private readonly notify = inject(Notify);
  private readonly router = inject(Router);

  /** "‹ Zurück" and "Hallo <Vorname>" share one grid cell; opacity only (no transform, which snapped the text by a pixel
   *  at the end), off for "reduce motion". */
  private static readonly swap = '[grid-area:1/1] transition-opacity motion-reduce:transition-none';

  /**
   * A crossfade tuned by eye so one text "morphs" into the other: the incoming one fades in at once (ease-in, 300 ms),
   * the outgoing one holds for 50 ms and then fades linearly (250 ms) – both done after 300 ms. `starting:` makes a
   * newly created "‹ Zurück" start transparent too (without it, it popped in at full opacity).
   */
  protected swapState(visible: boolean): string {
    return visible ? 'opacity-100 duration-[300ms] delay-0 ease-in starting:opacity-0' : 'pointer-events-none opacity-0 duration-[250ms] delay-[50ms] ease-linear';
  }
  /** Not interactive: lets every tap through to "‹ Zurück" underneath (the transparent greeting caught the taps). */
  /** Same box as "‹ Zurück" (icon 24 px, -ml-1 / pl-1 / gap-1), so both texts start at the same x. */
  protected readonly greetingClasses = `${Header.swap} pointer-events-none -ml-1 flex min-w-0 items-center gap-1 self-center py-1.5 pl-1 font-semibold`;
  /** Is there a page to go back to (sub-page)? */
  protected readonly backVisible = computed(() => this.back.current() !== null);
  /** The last back target, kept while "‹ Zurück" fades out on the way to the start page. */
  protected readonly shownBack = linkedSignal<BackTargetValue | null, BackTargetValue | null>({
    source: () => this.back.current(),
    computation: (current, previous) => current ?? previous?.value ?? null,
  });
  protected readonly band = inject(HeaderBand);
  /** Tell pages whether the green start band is there (the calendar then pulls its month card into it). */
  private readonly bandAvailable = effect(() => this.band.available.set(this.homeBand()));
  protected readonly backClasses = `${Header.swap} -ml-1 flex shrink-0 items-center gap-1 self-center rounded-md py-1.5 pr-3 pl-1 font-semibold hover:bg-primary-foreground/15 focus-visible:ring-4 focus-visible:ring-primary-foreground/60 focus-visible:outline-none`;

  protected async logout(): Promise<void> {
    await this.session.logout();
    this.notify.success('auth.logout_success');
    await this.router.navigateByUrl('/');
  }
}
