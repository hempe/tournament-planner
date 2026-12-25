import { LoadError } from '../../shared/ui/load-error';
import { Component, DestroyRef, computed, effect, inject, input, linkedSignal, resource, signal } from '@angular/core';
import { BackTarget } from '../../core/layout/back-target';
import { HlmLabelImports } from '@ui/label';
import { RouterLink } from '@angular/router';
import { HlmButtonImports } from '@ui/button';
import { HlmCardImports } from '@ui/card';
import { HlmInputImports } from '@ui/input';
import { HlmSpinner } from '@ui/spinner';
import { ApiClient } from '../../core/api/api-client';
import { EventDetailDto, ParticipantDto, eventsApi } from '../../core/api/generated';
import { SessionStore } from '../../core/auth/session.store';
import { Notify } from '../../core/feedback/notify';
import { ConfirmService } from '../../core/feedback/confirm.service';
import { formatDate, isoToday } from '../../core/format/dates';
import { I18n } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { BackLink } from '../../shared/ui/back-link';
import { LockedNotice } from '../../shared/ui/locked-notice';
import { RegistrationStatus } from '../../shared/ui/registration-status';
import { YouChip } from '../../shared/ui/you-chip';
import { Avatar } from '../../shared/ui/avatar';
import { ChoicePipe } from '../../core/i18n/choice.pipe';
import { FLAVOR, Features } from '../../core/flavor/flavor';
import { ResultsNotice } from '../../shared/ui/results-notice';
import { EventFacts, EventFactsValue, hasEventFacts } from './event-facts';
import { Page } from '../../shared/ui/page';
import { Hero } from '../../shared/ui/hero';
import { SocialEventRow } from '../social-events/social-event-row';
import { RegistrationFlow } from './registration-flow';
import { CHECKBOX_CLASSES, CHECKBOX_LABEL_CLASSES } from '../../shared/forms/checkbox';

@Component({
  selector: 'app-event-detail-page',
  imports: [EventFacts, ResultsNotice, LoadError, 
    RouterLink,
    HlmButtonImports,
    HlmCardImports,
    HlmInputImports,
    HlmLabelImports,
    HlmSpinner,
    TranslatePipe,
    BackLink,
    RegistrationStatus,
    YouChip,
    Avatar,
    ChoicePipe,
    LockedNotice,
    Page,
    Hero,
    SocialEventRow,
  ],
  template: `
    @if (detail.hasValue()) {
      @let d = detail.value();
      <div appPage>
        <app-back-link link="/" [queryParams]="{ month: d.event.date.slice(0, 7) }" />
        <app-hero [title]="d.event.name" [subtitle]="formatDate(d.event.date)" [overlap]="registered()">
          @if (session.isAdmin()) {
            <a hlmBtn variant="outline" size="sm" class="border-white/70 bg-white/10 text-white hover:bg-white/20 hover:text-white" [routerLink]="['/events', d.event.id, 'admin']">{{ 'events.edit' | t }}</a>
          }
        </app-hero>

        @if (hasFacts(d)) {
          <!-- Registered: "Deine Anmeldung" (status) comes first, the details after it (CSS order in the page column) -->
          <section hlmCard [class.order-1]="registered() || played()">
            <app-event-facts [facts]="facts(d)" />
          </section>
        }

        <!-- Registered: the status card is pulled up into the header band (concept); same shadow as the other cards.
             Phones: full width; desktop: inset, so the band's rounded corners stay visible beside it -->
        <section hlmCard data-registration [class.relative]="registered()" [class.-mt-14]="registered()" [class.sm:mx-6]="registered()">
          @if (registered()) {
            <!-- The own state as the card heading (B2), not a small pill under the title -->
            <div hlmCardHeader>
              <app-registration-status [state]="d.event.userState === 'waitlist' ? 'waitlist' : 'registered'">
                @if (d.myRegistration?.waitlistPosition; as position) {
                  <!-- Waitlist: the own place and that moving up happens by itself -->
                  <!-- From the tournament day on, no promise of moving up any more: only the place -->
                  <p data-waitlist-position class="text-muted-foreground">{{ (played() ? 'events.waitlist_place' : 'events.waitlist_position') | t: { position } }}</p>
                }
                @if (d.event.birdiePar !== null) {
                  <p data-my-birdie class="text-muted-foreground">
                    {{ (d.myRegistration?.birdiePool ? 'events.birdie_joined' : 'events.birdie_not_joined') | t }}
                  </p>
                }
                @if (d.event.carts !== null) {
                  <!-- The own cart as a line under the status (like menu · table on the dinner page), no extra box -->
                  <p data-my-cart class="text-muted-foreground">
                    {{ (d.myRegistration?.cart ? 'events.has_cart' : 'events.no_cart_reserved') | t }}
                  </p>
                }
              </app-registration-status>
            </div>
          }
          <div hlmCardContent class="flex flex-col gap-3">
            @if (played()) {
              <!-- Today or over: not "Anmeldung geschlossen, bitte anrufen" but where the start list and results are
                   (falls back to the locked notice for flavours without such a page) -->
              @if (flavor.resultsUrl) {
                <app-results-notice [eventId]="d.event.id" mode="played" [today]="d.event.date === today" />
              } @else {
                <app-locked-notice messageKey="events.locked_message" />
              }
            } @else if (d.event.isLocked) {
              <app-locked-notice messageKey="events.locked_message" />
              <app-results-notice [eventId]="d.event.id" mode="startlist" />
            } @else {
              <!-- Still open: the club's start list as soon as it is published (usually days before) -->
              <app-results-notice [eventId]="d.event.id" mode="open" />
            }
            @if (d.event.carts !== null && (registered() || !d.event.isLocked)) {
              @if (registered()) {
                @if (!d.myRegistration?.cart && d.event.cartsAvailable === 0 && !d.event.isLocked) {
                  <p class="text-sm text-muted-foreground">{{ 'events.no_cart_left' | t }}</p>
                }
              } @else {
                <!-- Large checkbox and a 44 px tall row: the whole line is the tap target -->
                <label [class]="checkboxLabelClasses" [class.text-muted-foreground]="d.event.cartsAvailable === 0">
                  <input
                    id="cart"
                    type="checkbox"
                    [class]="checkboxClasses"
                    [attr.aria-disabled]="d.event.cartsAvailable === 0 ? 'true' : null"
                    [disabled]="busy()"
                    [checked]="wantCart() && d.event.cartsAvailable !== 0"
                    (click)="onCartBoxClick($event, d)"
                    (change)="wantCart.set($any($event.target).checked)"
                  />
                  {{ 'events.need_cart' | t }}
                  @if (d.event.cartsAvailable === 0) {
                    <span class="text-sm">({{ 'events.no_cart_left' | t }})</span>
                  }
                </label>
              }
            }
            @if (d.event.birdiePar !== null && !registered() && !d.event.isLocked) {
              <!-- Birdie pool: optional, ticked by the member (the amount comes from the club's texts) -->
              <label [class]="checkboxLabelClasses">
                <input id="birdie" type="checkbox" [class]="checkboxClasses" [disabled]="busy()" [checked]="wantBirdie()" (change)="wantBirdie.set($any($event.target).checked)" />
                {{ 'events.birdie_join' | t }}
              </label>
            }
            @if (d.event.isLocked) {
              <!-- Locked: the comment as plain text, no disabled field or buttons -->
              @if (registered() && comment()) {
                <p data-my-comment><span class="text-muted-foreground">{{ 'events.your_comment' | t }}:</span> {{ comment() }}</p>
              }
              <!-- Greyed out but tappable: explains that unregistering is no longer possible (B11); not once it is played -->
              @if (registered() && !played()) {
                <button
                  hlmBtn
                  variant="destructive"
                  type="button"
                  data-unregister-locked
                  aria-disabled="true"
                  class="w-full opacity-50 sm:w-auto sm:self-end"
                  (click)="explainLocked()"
                >
                  {{ 'events.unregister' | t }}
                </button>
              }
            } @else {
              @if (registered()) {
                @if (editingComment()) {
                  <!-- Editing: field with "Kommentar speichern" and "Abbrechen", both always there ("Zurück" = Abbrechen) -->
                  <div data-comment-editor class="flex flex-col gap-2">
                    <label hlmLabel for="my-comment">{{ 'events.comment' | t }}</label>
                    <input hlmInput id="my-comment" [value]="comment()" [disabled]="busy()" (input)="comment.set($any($event.target).value)" />
                    <!-- Phones: main action on top; desktop: right, main action last -->
                    <div class="flex flex-col gap-2 sm:flex-row-reverse sm:justify-start">
                      <button hlmBtn type="button" data-save-comment [disabled]="busy()" (click)="saveComment(d)">
                        {{ 'events.save_comment' | t }}
                      </button>
                      <button hlmBtn variant="outline" type="button" data-cancel-comment [disabled]="busy()" (click)="cancelComment()">
                        {{ 'actions.cancel' | t }}
                      </button>
                    </div>
                  </div>
                } @else {
                  <!-- The comment as text with a clear "ändern" button – no field whose button appears while typing -->
                  @if (d.myRegistration?.comment; as saved) {
                    <p data-my-comment><span class="text-muted-foreground">{{ 'events.your_comment' | t }}:</span> {{ saved }}</p>
                  }
                  <!-- Cart, comment, unregister: side by side in their natural proportions (no forced 50:50), filling the line; when they don't fit
                       (long labels, narrow phones) each wraps to the full width. Desktop: compact, right-aligned -->
                  <div class="flex flex-row flex-wrap gap-2 sm:justify-end">
                    @if (d.event.carts !== null) {
                      <!-- The cart in the same row (saved at once, separate from the comment) -->
                      <button
                        hlmBtn
                        variant="outline"
                        type="button"
                        data-cart-toggle
                        class="grow aria-disabled:opacity-50 sm:grow-0"
                        [attr.aria-disabled]="noCartLeft(d) ? 'true' : null"
                        [disabled]="busy()"
                        (click)="noCartLeft(d) ? explainNoCart() : toggleCart(d)"
                      >
                        {{ (d.myRegistration?.cart ? 'events.return_cart' : 'events.take_cart') | t }}
                      </button>
                    }
                    @if (d.event.birdiePar !== null) {
                      <button hlmBtn variant="outline" type="button" data-birdie-toggle class="grow sm:grow-0" [disabled]="busy()" (click)="toggleBirdie(d)">
                        {{ (d.myRegistration?.birdiePool ? 'events.birdie_leave' : 'events.birdie_join_button') | t }}
                      </button>
                    }
                    <button hlmBtn variant="outline" type="button" data-edit-comment class="grow sm:grow-0" [disabled]="busy()" (click)="editingComment.set(true)">
                      {{ (d.myRegistration?.comment ? 'events.edit_comment' : 'events.add_comment') | t }}
                    </button>
                    <button hlmBtn variant="destructive" type="button" class="grow sm:grow-0" [disabled]="busy()" (click)="unregister(d)">
                      {{ 'events.unregister' | t }}
                    </button>
                  </div>
                }
              } @else {
              <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  hlmInput
                  class="sm:flex-1"
                  [attr.placeholder]="'events.comment' | t"
                  [attr.aria-label]="'events.comment' | t"
                  [value]="comment()"
                  [disabled]="busy()"
                  (input)="comment.set($any($event.target).value)"
                />
                  <button hlmBtn type="button" [disabled]="busy()" (click)="register(d)">
                    {{ (d.event.available <= 0 ? 'events.waitlist' : 'events.register') | t }}
                  </button>
              </div>
              }
            }
          </div>
        </section>

        @if (d.socialEvent; as social) {
          <app-social-event-row [class.order-1]="registered() || played()" [event]="social" [link]="['/social-events', social.id]" [queryParams]="{ from: 'event' }" />
        }

        <section hlmCard data-participants [class.order-1]="registered() || played()">
          <div hlmCardHeader>
            <h2 hlmCardTitle>{{ 'events.participants' | t }}</h2>
            <!-- How full it is, for members too (B4) -->
            <p data-capacity class="text-muted-foreground">
              {{ 'events.capacity_taken' | t: { joined: d.event.joined, capacity: d.event.capacity } }}@if (d.event.waitlist > 0) { · {{ 'events.waitlist_count' | tc: d.event.waitlist }} }
            </p>
            <div data-capacity-bar class="mt-1 h-2 overflow-hidden rounded-full bg-[var(--primary-light)]" aria-hidden="true">
              <div class="h-full rounded-full bg-primary" [style.width.%]="fill(d)"></div>
            </div>
          </div>
          <div hlmCardContent class="flex flex-col gap-4">
            @for (g of participantGroups(); track g.key) {
              @if (g.entries.length > 0) {
                <div data-participant-group>
                  <h3 class="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{{ g.key | t }} ({{ g.entries.length }})</h3>
                  <ul class="gap-x-6 sm:columns-2">
                    @for (e of g.entries; track $index) {
                      <li
                        class="-mx-2 flex break-inside-avoid items-center gap-3 rounded-md px-2 py-1.5 data-own:bg-[var(--primary-light)] data-own:font-semibold"
                        [attr.data-own]="isOwn(e.name) ? '' : null"
                      >
                        <app-avatar [name]="e.name" />
                        <div class="min-w-0 flex-1 pt-[0.2em]">
                        <span data-name>{{ e.name }}</span>
                        @if (isOwn(e.name)) {
                          <app-you-chip class="ml-1" />
                        }
                        @if (e.comment) {
                          <span data-comment class="block text-sm font-normal break-words text-muted-foreground">{{ e.comment }}</span>
                        }
                        </div>
                      </li>
                    }
                  </ul>
                </div>
              }
            }
            @if (participantCount() === 0) {
              <p class="text-muted-foreground">{{ 'events.no_participants' | t }}</p>
            }
          </div>
        </section>
      </div>
    } @else if (detail.error()) {
      <div appPage>
        <app-load-error [error]="detail.error()" notFoundKey="events.not_found" [showHome]="true" (retry)="detail.reload()" />
      </div>
    } @else {
      <div class="flex justify-center p-8"><hlm-spinner /></div>
    }
  `,
})
export class EventDetailPage {
  protected readonly checkboxClasses = CHECKBOX_CLASSES;
  protected readonly checkboxLabelClasses = CHECKBOX_LABEL_CLASSES;
  /** From the route (withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly session = inject(SessionStore);
  private readonly api = inject(ApiClient);
  private readonly flow = inject(RegistrationFlow);
  private readonly notify = inject(Notify);
  private readonly confirm = inject(ConfirmService);
  private readonly i18n = inject(I18n);

  protected readonly detail = resource({
    params: () => this.id(),
    loader: ({ params, abortSignal }) => eventsApi(this.api).show(params, { signal: abortSignal }),
  });

  private readonly current = computed(() => (this.detail.hasValue() ? this.detail.value() : undefined));
  protected readonly comment = linkedSignal(() => this.current()?.myRegistration?.comment ?? '');
  protected readonly busy = signal(false);
  /** "Ich brauche einen Cart" before registering. */
  protected readonly wantCart = signal(false);
  /** "Beim Birdie-Pool mitmachen" ticked before registering. */
  protected readonly wantBirdie = signal(false);
  protected readonly registered = computed(() => (this.current()?.event.userState ?? 'none') !== 'none');
  /** The logged-in member's own entry is highlighted in the participant list. */
  protected readonly ownName = computed(() => this.session.user()?.displayName ?? null);
  /** Seats bar: share of the places taken (capped at 100 %). */
  protected fill(d: EventDetailDto): number {
    return d.event.capacity > 0 ? Math.min(100, Math.round((d.event.joined / d.event.capacity) * 100)) : 0;
  }

  protected isOwn(label: string): boolean {
    const own = this.ownName();
    return own !== null && (label === own || label.startsWith(`${own} · `));
  }
  protected readonly participantGroups = computed(() => {
    const d = this.current();
    if (!d) {
      return [];
    }
    return [
      // `comment` is only sent to admins and the "Kommentare lesen" role (null for everyone else)
      { key: 'events.registered', entries: d.participants.filter((p) => p.state === 'registered').map((p) => this.entry(p)) },
      { key: 'events.waitlist', entries: d.participants.filter((p) => p.state === 'waitlist').map((p) => this.entry(p)) },
      { key: 'guests.title', entries: d.guests.map((g) => ({ name: `${g.firstName} ${g.lastName}`, comment: g.comment })) },
    ];
  });
  /** "Max Muster · HCP 12.4" when the flavour shows handicaps (the API sends null otherwise). */
  private entry(p: ParticipantDto): { name: string; comment: string | null } {
    const name = p.handicap === null ? p.name : `${p.name} · ${this.i18n.t('events.handicap_short')} ${p.handicap}`;
    return { name, comment: p.comment };
  }
  protected readonly participantCount = computed(() => this.participantGroups().reduce((sum, g) => sum + g.entries.length, 0));


  protected formatDate(value: string): string {
    return formatDate(value, this.i18n.locale());
  }

  private readonly features = inject(Features);
  protected readonly flavor = inject(FLAVOR);
  protected readonly today = isoToday();
  /** Today or in the past: the tournament is (being) played – results instead of "Anmeldung geschlossen". */
  protected readonly played = computed(() => {
    const d = this.current();
    return d !== undefined && d.event.date <= this.today;
  });

  protected hasFacts(d: EventDetailDto): boolean {
    return hasEventFacts(this.facts(d), this.features);
  }

  protected facts(d: EventDetailDto): EventFactsValue {
    return {
      ...d,
      carts: d.event.carts === null ? null : { available: d.event.cartsAvailable ?? 0, total: d.event.carts },
      birdiePar: d.event.birdiePar,
      rulesUrl: d.event.hasRules ? `/api/events/${d.event.id}/rules` : null,
      photosUrl: d.event.photosUrl,
    };
  }

  protected register(d: EventDetailDto): Promise<void> {
    const cart = this.wantCart() && d.event.carts !== null && d.event.cartsAvailable !== 0;
    return this.run(() =>
      this.flow.register(
        d.event.id,
        this.comment(),
        { available: d.event.available, isLocked: d.event.isLocked, capacity: d.event.capacity, rulesUrl: this.facts(d).rulesUrl },
        cart,
        this.wantBirdie() && d.event.birdiePar !== null,
      ),
    );
  }

  protected noCartLeft(d: EventDetailDto): boolean {
    return !d.myRegistration?.cart && d.event.cartsAvailable === 0;
  }

  protected explainNoCart(): Promise<void> {
    return this.confirm.inform(this.i18n.t('events.no_cart_title'), this.i18n.t('events.no_cart_left'), this.i18n.t('actions.understood'));
  }

  /** With no cart left the checkbox looks unavailable but answers a tap instead of silently doing nothing. */
  protected onCartBoxClick(event: Event, d: EventDetailDto): void {
    if (d.event.cartsAvailable === 0) {
      event.preventDefault();
      void this.explainNoCart();
    }
  }

  protected explainLocked(): Promise<void> {
    return this.confirm.inform(
      this.i18n.t('events.unregister_not_possible'),
      // The title says it is no longer possible; the text only says what that means (no "geschlossen" twice)
      this.i18n.t('events.unregister_locked_explain'),
      this.i18n.t('actions.understood'),
    );
  }

  /** Take or give back a cart while the tournament is open. */
  protected toggleCart(d: EventDetailDto): Promise<void> {
    const take = !d.myRegistration?.cart;
    return this.run(async () => {
      const fresh = await eventsApi(this.api).setCart(d.event.id, { cart: take });
      this.notify.success(take ? 'events.cart_taken' : 'events.cart_returned');
      return fresh;
    });
  }

  /** Join or leave the birdie pool while the tournament is open. */
  protected toggleBirdie(d: EventDetailDto): Promise<void> {
    const join = !d.myRegistration?.birdiePool;
    return this.run(async () => {
      const fresh = await eventsApi(this.api).setBirdiePool(d.event.id, { birdiePool: join });
      this.notify.success(join ? 'events.birdie_joined_toast' : 'events.birdie_left_toast');
      return fresh;
    });
  }

  protected unregister(d: EventDetailDto): Promise<void> {
    return this.run(() => this.flow.unregister(d.event.id, d.socialEvent));
  }

  /** Own comment: shown as text, edited only after "Kommentar ändern / hinzufügen". */
  protected readonly editingComment = signal(false);
  private readonly back = inject(BackTarget);
  /** While editing, "Zurück" in the top bar cancels the edit (as on the dinner page). */
  private readonly backInterceptor = effect(() => {
    if (this.editingComment()) {
      this.back.intercept(() => this.cancelComment());
    } else {
      this.back.release();
    }
  });
  private readonly releaseOnDestroy = inject(DestroyRef).onDestroy(() => this.back.release());

  protected cancelComment(): void {
    this.comment.set(this.current()?.myRegistration?.comment ?? '');
    this.editingComment.set(false);
  }

  protected async saveComment(d: EventDetailDto): Promise<void> {
    await this.run(() => this.flow.updateComment(d.event.id, this.comment()));
    // Saved (fresh detail with the new comment): back to the text view; cancelled confirm keeps the editor open
    if ((this.current()?.myRegistration?.comment ?? '') === this.comment()) {
      this.editingComment.set(false);
    }
  }

  private async run(action: () => Promise<EventDetailDto | null>): Promise<void> {
    this.busy.set(true);
    try {
      const fresh = await action();
      if (fresh) {
        this.detail.value.set(fresh);
      }
    } finally {
      this.busy.set(false);
    }
  }
}
