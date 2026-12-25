import { LoadError } from '../../../shared/ui/load-error';
import { Features } from '../../../core/flavor/flavor';
import { Component, computed, inject, input, resource, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorLockFill } from '@ng-icons/phosphor-icons/fill';
import { lucideChevronRight, lucideCar, lucidePencil, lucidePlus, lucideTrash2, lucideUserMinus, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@ui/button';
import { HlmCardImports } from '@ui/card';
import { HlmInputImports } from '@ui/input';
import { HlmSpinner } from '@ui/spinner';
import { ApiClient, ApiError } from '../../../core/api/api-client';
import {
  AdminGuestDto,
  AdminRegistrationDto,
  EventAdminDto,
  EventRequest,
  EventUpdateRequest,
  UserOptionDto,
  eventAdminApi,
} from '../../../core/api/generated';
import { ConfirmService } from '../../../core/feedback/confirm.service';
import { Notify } from '../../../core/feedback/notify';
import { formatDate, formatDateTime, parseApiDate } from '../../../core/format/dates';
import { I18n } from '../../../core/i18n/i18n';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { BackLink } from '../../../shared/ui/back-link';
import { Badge } from '../../../shared/ui/badge';
import { Page, PageHeader } from '../../../shared/ui/page';
import { SocialEventRow } from '../../social-events/social-event-row';
import { EventForm } from './event-form';
import { MemberPicker } from '../member-picker/member-picker';
import { CHECKBOX_CLASSES, CHECKBOX_LABEL_CLASSES } from '../../../shared/forms/checkbox';

/** Matches shown below the member search. */

interface RegistrationGroup {
  /** Heading key. */
  key: string;
  /** Appends " – Warteliste" to the heading. */
  waitlist: boolean;
  rows: AdminRegistrationDto[];
}

interface GuestGroup {
  /** Heading key, null when the event is mixed (one list). */
  key: string | null;
  rows: AdminGuestDto[];
}

@Component({
  selector: 'app-event-admin-page',
  imports: [LoadError, MemberPicker, 
    RouterLink,
    NgIcon,
    HlmButtonImports,
    HlmCardImports,
    HlmInputImports,
    HlmSpinner,
    TranslatePipe,
    EventForm,
    BackLink,
    Badge,
    Page,
    PageHeader,
    SocialEventRow,
  ],
  providers: [provideIcons({ phosphorLockFill, lucideChevronRight, lucideCar, lucidePencil, lucidePlus, lucideTrash2, lucideUserMinus, lucideX })],
  template: `
    @if (detail.hasValue()) {
      @let d = detail.value();
      <div appPage>
        <app-back-link [link]="['/events', d.event.id]" />
        <app-page-header [title]="d.event.name" [subtitle]="formatDate(d.event.date)">
          <div meta class="flex flex-wrap gap-2 empty:hidden">
            @if (d.event.isLocked) {
              <span appBadge variant="secondary" size="lg"><ng-icon name="phosphorLockFill" size="16" aria-hidden="true" />{{ 'events.locked' | t }}</span>
            }
          </div>
          <button hlmBtn variant="outline" size="sm" type="button" [disabled]="busy()" (click)="toggleLock(d)">
            {{ (d.event.isLocked ? 'events.unlock' : 'events.lock') | t }}
          </button>
          <a hlmBtn variant="outline" size="sm" [href]="exportUrl()" download>{{ 'events.export' | t }}</a>
        </app-page-header>

        @if (features.has('socialEvents')) {
          @if (d.socialEvent; as social) {
            <app-social-event-row [event]="social" [link]="['/social-events', social.id, 'admin']" note="social_events.edit" />
          } @else {
            <!-- No dinner yet: a clear box instead of a lone button between the cards (C7) -->
            <div data-no-dinner class="flex flex-col gap-2 rounded-xl border border-dashed border-[var(--social)]/40 p-4 sm:flex-row sm:items-center">
              <p class="flex-1 text-muted-foreground">{{ 'events.no_dinner' | t }}</p>
              <a hlmBtn variant="outline" class="w-full sm:w-auto" routerLink="/social-events/new" [queryParams]="{ tournamentId: d.event.id }">
                {{ 'social_events.new' | t }}
              </a>
            </div>
          }
        }

        <!-- Admins mostly manage registrations (C2): adding a member first, then the lists; the tournament form below -->
        <section hlmCard data-add-member>
          <div hlmCardHeader><h2 hlmCardTitle>{{ 'events.add_member' | t }}</h2></div>
          <div hlmCardContent class="flex flex-col gap-2">
            <app-member-picker [users]="d.availableUsers" [(selected)]="selected">
              <input
                hlmInput
                class="sm:flex-1"
                [attr.aria-label]="'events.comment' | t"
                [attr.placeholder]="'events.comment' | t"
                [value]="addComment()"
                (input)="addComment.set($any($event.target).value)"
              />
              @if (d.event.carts !== null) {
                <label [class]="checkboxLabelClasses + ' shrink-0'" [class.text-muted-foreground]="d.event.cartsAvailable === 0">
                  <input
                    type="checkbox"
                    data-add-cart
                    [class]="checkboxClasses"
                    [disabled]="d.event.cartsAvailable === 0"
                    [checked]="addCart()"
                    (change)="addCart.set($any($event.target).checked)"
                  />
                  {{ 'events.cart' | t }}
                </label>
              }
              @if (d.event.birdiePar !== null) {
                <label [class]="checkboxLabelClasses + ' shrink-0'">
                  <input type="checkbox" data-add-birdie [class]="checkboxClasses" [checked]="addBirdie()" (change)="addBirdie.set($any($event.target).checked)" />
                  {{ 'events.birdie_pool' | t }}
                </label>
              }
              <button hlmBtn type="button" [disabled]="busy()" (click)="registerUser(d, selected()!.id, selected()!.displayName)">
                {{ (d.event.available > 0 ? 'events.register' : 'events.waitlist') | t }}
              </button>
            </app-member-picker>
          </div>
        </section>

        <section hlmCard data-registrations>
          <div hlmCardHeader>
            <h2 hlmCardTitle>{{ 'events.registrations' | t }} ({{ d.event.joined }}/{{ d.event.capacity }})</h2>
            @if (d.event.carts !== null) {
              <p data-carts class="text-sm text-muted-foreground">
                {{ 'events.carts' | t }}: {{ 'events.carts_available' | t: { available: d.event.cartsAvailable ?? 0, total: d.event.carts } }}
              </p>
            }
            @if (d.event.birdiePar; as par) {
              <!-- Who pays into the pool: members and guests -->
              <p data-birdie-count class="text-sm text-muted-foreground">
                {{ 'events.birdie_pool' | t }} ({{ 'events.birdie_holes' | t: { par } }}): {{ 'events.birdie_count' | t: { count: birdieCount(d) } }}
              </p>
            }
          </div>
          <div hlmCardContent class="flex flex-col gap-4">
            @for (g of groups(); track g.key + g.waitlist) {
              @if (g.rows.length > 0) {
                <div data-group>
                  <h3 class="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    {{ g.key | t }}@if (g.waitlist) { – {{ 'events.waitlist' | t }} }<span data-count> ({{ g.rows.length }})</span>
                  </h3>
                  <ul class="divide-y">
                    @for (r of g.rows; track r.userId; let i = $index) {
                      <!-- Approved variant B (C6): name and comment, the time small on the right, one "Ändern" per row;
                           comment, cart and removing in the row's edit area – no red button next to every name -->
                      <li data-row class="flex flex-col gap-2 py-2">
                        <div class="flex items-start gap-3">
                          <div class="flex min-w-0 flex-1 flex-col pt-[0.3em]">
                            <div class="flex flex-wrap items-center gap-x-2">
                              @if (g.waitlist) {
                                <span data-place class="inline-flex size-6 items-center justify-center rounded-full bg-amber-100 pt-[0.2em] text-xs font-semibold text-amber-900">{{ i + 1 }}</span>
                              }
                              <span data-name class="font-medium">{{ r.name }}</span>
                              @if (r.cart) {
                                <span appBadge variant="outline" data-cart-badge>{{ 'events.cart' | t }}</span>
                              }
                              @if (r.birdiePool && d.event.birdiePar !== null) {
                                <span appBadge variant="outline" data-birdie-badge>{{ 'events.birdie_short' | t }}</span>
                              }
                            </div>
                            @if (r.comment && editing() !== r.userId) {
                              <span data-comment class="break-words text-muted-foreground">» {{ r.comment }}</span>
                            }
                          </div>
                          <span data-registered-at class="shrink-0 pt-[0.5em] text-sm text-muted-foreground tabular-nums" [attr.title]="formatDateTime(r.registeredAt)">
                            {{ formatShort(r.registeredAt) }}
                          </span>
                          @if (editing() !== r.userId) {
                            <button hlmBtn variant="outline" size="sm" type="button" class="shrink-0" [disabled]="busy()" (click)="editing.set(r.userId)">
                              {{ 'events.change' | t }}
                            </button>
                          }
                        </div>
                        @if (editing() === r.userId) {
                          <div data-edit-row class="flex flex-col gap-3 rounded-md border bg-muted/30 p-3">
                            <input
                              hlmInput
                              [attr.aria-label]="'events.comment' | t"
                              [attr.placeholder]="'events.comment' | t"
                              [value]="draft('r' + r.userId, r.comment)"
                              (input)="setDraft('r' + r.userId, $any($event.target).value)"
                              (keydown.enter)="saveComment(r)"
                              (keydown.escape)="cancelEdit(r)"
                            />
                            @if (d.event.carts !== null) {
                              <div class="flex flex-wrap items-center gap-2">
                                <span class="flex-1">{{ (r.cart ? 'events.has_cart' : 'events.no_cart_reserved') | t }}</span>
                                <button
                                  hlmBtn
                                  variant="outline"
                                  size="sm"
                                  type="button"
                                  data-cart-toggle
                                  [disabled]="busy() || (!r.cart && d.event.cartsAvailable === 0)"
                                  (click)="toggleCart(r)"
                                >
                                  {{ (r.cart ? 'events.return_cart' : 'events.take_cart') | t }}
                                </button>
                              </div>
                            }
                            @if (d.event.birdiePar !== null) {
                              <div class="flex flex-wrap items-center gap-2">
                                <span class="flex-1">{{ (r.birdiePool ? 'events.birdie_joined_admin' : 'events.birdie_not_joined_admin') | t }}</span>
                                <button hlmBtn variant="outline" size="sm" type="button" data-birdie-toggle [disabled]="busy()" (click)="toggleBirdie(r)">
                                  {{ (r.birdiePool ? 'events.birdie_remove' : 'events.birdie_add') | t }}
                                </button>
                              </div>
                            }
                            <div class="flex flex-col gap-2 sm:flex-row-reverse sm:items-center">
                              <button hlmBtn type="button" class="w-full sm:w-auto" [disabled]="busy()" (click)="saveComment(r)">{{ 'events.save' | t }}</button>
                              <button hlmBtn variant="outline" type="button" class="w-full sm:w-auto" (click)="cancelEdit(r)">{{ 'actions.cancel' | t }}</button>
                              <button hlmBtn variant="destructive" type="button" class="w-full sm:mr-auto sm:w-auto" data-remove [disabled]="busy()" (click)="unregister(r)">
                                {{ 'events.remove_registration' | t }}
                              </button>
                            </div>
                          </div>
                        }
                      </li>
                    }
                  </ul>
                </div>
              }
            }
            @if (d.registrations.length === 0) {
              <p class="text-muted-foreground">{{ 'events.no_participants' | t }}</p>
            }
          </div>
        </section>


        @if (features.has('guests')) {
          <section hlmCard data-guests>
            <div hlmCardHeader>
              <h2 hlmCardTitle>{{ 'guests.title' | t }} ({{ d.guests.length }})</h2>
              <a hlmCardAction hlmBtn variant="outline" size="sm" [routerLink]="['/events', d.event.id, 'guests', 'new']">
                <ng-icon name="lucidePlus" />{{ 'guests.add' | t }}
              </a>
            </div>
            <div hlmCardContent class="flex flex-col gap-4">
              @for (g of guestGroups(); track g.key) {
                @if (g.rows.length > 0) {
                  <div data-guest-group>
                    @if (g.key) {
                      <h3 class="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{{ g.key | t }} ({{ g.rows.length }})</h3>
                    }
                    <ul class="divide-y">
                      @for (guest of g.rows; track guest.id) {
                        <li data-guest class="flex items-center gap-2 py-1.5">
                          <div class="flex min-w-0 flex-1 flex-col pt-[0.3em]">
                            <div class="flex flex-wrap items-baseline gap-x-2">
                              <span class="font-medium">{{ guest.firstName }} {{ guest.lastName }}</span>
                              <span class="text-xs text-muted-foreground">{{ formatDateTime(guest.registeredAt) }}</span>
                            </div>
                            @if (d.event.birdiePar !== null) {
                              <!-- Saved at once (like the cart toggle) -->
                              <label class="flex items-center gap-2 py-1 text-sm">
                                <input
                                  type="checkbox"
                                  data-guest-birdie
                                  [class]="checkboxClasses"
                                  [checked]="guest.birdiePool"
                                  [disabled]="busy()"
                                  (change)="toggleGuestBirdie(guest, $any($event.target).checked)"
                                />
                                {{ 'events.birdie_pool' | t }}
                              </label>
                            }
                            <span class="text-sm break-words text-muted-foreground">
                              {{ guestDetails(guest) }}
                            </span>
                          </div>
                          <div class="flex shrink-0 gap-0.5">
                            <a
                              hlmBtn
                              variant="ghost"
                              size="icon-sm"
                              [attr.aria-label]="'guests.edit' | t"
                              [attr.title]="'guests.edit' | t"
                              [routerLink]="['/events', d.event.id, 'guests', guest.id, 'edit']"
                            >
                              <ng-icon name="lucidePencil" />
                            </a>
                            <button
                              hlmBtn
                              variant="ghost"
                              size="icon-sm"
                              type="button"
                              class="text-destructive hover:text-destructive"
                              [attr.aria-label]="'events.delete' | t"
                              [attr.title]="'events.delete' | t"
                              [disabled]="busy()"
                              (click)="deleteGuest(guest)"
                            >
                              <ng-icon name="lucideTrash2" />
                            </button>
                          </div>
                        </li>
                      }
                    </ul>
                  </div>
                }
              }
              @if (d.guests.length === 0) {
                <p class="text-muted-foreground">{{ 'events.no_participants' | t }}</p>
              }
            </div>
          </section>
        }

        <details data-edit-event class="group rounded-xl bg-card shadow-[0_1px_3px_rgb(30_40_10/0.08),0_6px_20px_rgb(30_40_10/0.08)] ring-1 ring-foreground/5" [open]="formError() !== null">
          <summary class="flex cursor-pointer list-none items-center gap-2 p-4 text-lg font-semibold select-none [&::-webkit-details-marker]:hidden">
            <ng-icon name="lucideChevronRight" class="transition-transform group-open:rotate-90" aria-hidden="true" />
            <span class="pt-[0.3em]">{{ 'events.edit_event' | t }}</span>
          </summary>
          <div class="px-4 pb-4">
            <app-event-form mode="edit" [initial]="formInitial()" [error]="formError()" [busy]="busy()" (save)="saveEvent($event)" />
          </div>
        </details>

        <!-- Rules PDF for tournaments with special play formats: upload, open, replace, remove -->
        <section hlmCard data-rules-admin>
          <div hlmCardHeader>
            <h2 hlmCardTitle>{{ 'events.rules' | t }}</h2>
            <p class="text-sm text-muted-foreground">{{ 'events.rules_hint' | t }}</p>
          </div>
          <div hlmCardContent class="flex flex-col gap-3">
            @if (d.event.hasRules) {
              <a hlmBtn variant="outline" data-rules-open class="w-full sm:w-auto sm:self-start" [href]="'/api/events/' + d.event.id + '/rules'" target="_blank">
                {{ 'events.rules_open' | t }}
              </a>
            }
            <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                #rulesInput
                type="file"
                accept="application/pdf,.pdf"
                data-rules-file
                class="text-base file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-2 file:font-medium"
                [attr.aria-label]="'events.rules' | t"
                [disabled]="busy()"
                (change)="uploadRules($any($event.target).files?.[0] ?? null); rulesInput.value = ''"
              />
              @if (d.event.hasRules) {
                <button hlmBtn variant="destructive" type="button" data-rules-remove class="sm:ml-auto" [disabled]="busy()" (click)="removeRules()">
                  {{ 'events.rules_remove' | t }}
                </button>
              }
            </div>
            <p class="text-xs text-muted-foreground">{{ (d.event.hasRules ? 'events.rules_replace_hint' : 'events.rules_upload_hint') | t }}</p>
          </div>
        </section>

        <!-- Deleting lives here, far from "Sperren" (C3) -->
        <section data-danger-zone class="flex flex-col gap-3 rounded-xl border border-destructive/30 p-4 sm:flex-row sm:items-center">
          <div class="flex-1">
            <h2 class="text-lg font-semibold">{{ 'events.delete_event' | t }}</h2>
            <p class="text-muted-foreground">{{ 'events.delete_event_hint' | t }}</p>
          </div>
          <button hlmBtn variant="destructive" type="button" class="w-full sm:w-auto" [disabled]="busy()" (click)="deleteEvent()">
            {{ 'events.delete' | t }}
          </button>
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
export class EventAdminPage {
  protected readonly checkboxClasses = CHECKBOX_CLASSES;
  protected readonly checkboxLabelClasses = CHECKBOX_LABEL_CLASSES;
  protected readonly features = inject(Features);
  /** From the route (withComponentInputBinding). */
  readonly id = input.required<string>();

  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(Notify);
  private readonly i18n = inject(I18n);

  protected readonly detail = resource({
    params: () => this.id(),
    loader: ({ params, abortSignal }) => eventAdminApi(this.api).show(params, { signal: abortSignal }),
  });

  protected readonly busy = signal(false);
  protected readonly formError = signal<ApiError | null>(null);
  /** Unsaved registration comments, keyed 'r<userId>'. */
  private readonly drafts = signal<Record<string, string>>({});
  /** User id of the registration whose comment is being edited. */
  protected readonly editing = signal<number | null>(null);

  /** "Mitglied hinzufügen": the picked member and the comment for the registration. */
  protected readonly selected = signal<UserOptionDto | null>(null);
  protected readonly addComment = signal('');
  protected readonly addCart = signal(false);
  protected readonly addBirdie = signal(false);

  /** Bumped after the form's own save so the form is re-seeded only then (and on load), never by other actions. */
  private readonly seedVersion = signal(0);
  protected readonly formInitial = computed(() => {
    this.seedVersion();
    const d = this.detail.hasValue() ? untracked(() => this.detail.value()) : undefined;
    if (!d) {
      return {};
    }
    return {
      name: d.event.name,
      capacity: d.event.capacity,
      mixed: d.mixed,
      description: d.description,
      priceMembers: d.priceMembers,
      priceGuests: d.priceGuests,
      registrationClose: d.registrationClose,
      carts: d.event.carts,
      birdiePar: d.event.birdiePar,
      photosUrl: d.event.photosUrl,
      startTime: d.startTime,
      location: d.location,
      handicapRelevant: d.handicapRelevant,
    };
  });

  protected readonly exportUrl = computed(() => `/api/events/${this.id()}/export`);

  protected readonly groups = computed<RegistrationGroup[]>(() => {
    if (!this.detail.hasValue()) {
      return [];
    }
    const d = this.detail.value();
    const of = (state: string, male?: boolean) => d.registrations.filter((r) => r.state === state && (male === undefined || r.male === male));
    if (d.mixed) {
      return [
        { key: 'events.participants', waitlist: false, rows: of('registered') },
        { key: 'events.waitlist', waitlist: false, rows: of('waitlist') },
      ];
    }
    return [
      { key: 'events.male', waitlist: false, rows: of('registered', true) },
      { key: 'events.female', waitlist: false, rows: of('registered', false) },
      { key: 'events.male', waitlist: true, rows: of('waitlist', true) },
      { key: 'events.female', waitlist: true, rows: of('waitlist', false) },
    ];
  });

  protected readonly guestGroups = computed<GuestGroup[]>(() => {
    if (!this.detail.hasValue()) {
      return [];
    }
    const d = this.detail.value();
    if (d.mixed) {
      return [{ key: null, rows: d.guests }];
    }
    return [
      { key: 'events.male', rows: d.guests.filter((g) => g.male) },
      { key: 'events.female', rows: d.guests.filter((g) => !g.male) },
    ];
  });

  protected formatDate(value: string): string {
    return formatDate(value, this.i18n.locale());
  }

  /** "22.11. 17:07" – the full date is in the tooltip; the old app only showed a relative age. */
  protected formatShort(value: string): string {
    return new Intl.DateTimeFormat(this.i18n.locale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
      .format(parseApiDate(value))
      .replace(',', '');
  }

  protected formatDateTime(value: string): string {
    return formatDateTime(value, this.i18n.locale());
  }

  protected draft(key: string, saved: string): string {
    return this.drafts()[key] ?? saved;
  }

  protected setDraft(key: string, value: string): void {
    this.drafts.update((d) => ({ ...d, [key]: value }));
  }

  private clearDraft(key: string): void {
    this.drafts.update((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k !== key)));
  }

  protected async saveEvent(body: EventRequest | EventUpdateRequest): Promise<void> {
    this.formError.set(null);
    await this.run(
      async () => {
        const fresh = await eventAdminApi(this.api).update(this.id(), body as EventUpdateRequest);
        this.notify.success('events.update_success');
        this.seedVersion.update((v) => v + 1);
        return fresh;
      },
      (error) => this.formError.set(error),
    );
  }

  protected async toggleLock(d: EventAdminDto): Promise<void> {
    const locked = d.event.isLocked;
    if (!(await this.confirm.ask(this.i18n.t(locked ? 'events.unlock_confirm' : 'events.lock_confirm')))) {
      return;
    }
    await this.run(async () => {
      const api = eventAdminApi(this.api);
      const fresh = await (locked ? api.unlock(this.id()) : api.lock(this.id()));
      this.notify.success(locked ? 'events.unlock_success' : 'events.lock_success');
      return fresh;
    });
  }

  protected async deleteEvent(): Promise<void> {
    if (!(await this.confirm.ask(this.i18n.t('events.delete_confirm_short'), { danger: true }))) {
      return;
    }
    this.busy.set(true);
    try {
      await eventAdminApi(this.api).delete(this.id());
      this.notify.success('events.delete_success');
      await this.router.navigateByUrl('/');
    } finally {
      this.busy.set(false);
    }
  }


  protected async registerUser(d: EventAdminDto, userId: number, name: string): Promise<void> {
    const key = d.event.available > 0 ? 'auth.register_user' : 'auth.register_user_waitlist';
    if (!(await this.confirm.ask(this.i18n.t(key, { username: name })))) {
      return;
    }
    await this.run(async () => {
      const cart = this.addCart() && d.event.carts !== null;
      const birdiePool = this.addBirdie() && d.event.birdiePar !== null;
      const fresh = await eventAdminApi(this.api).register(this.id(), userId, { comment: this.addComment(), cart, birdiePool });
      this.selected.set(null);
      this.addComment.set('');
      this.addCart.set(false);
      this.addBirdie.set(false);
      this.notify.success('events.registration_success');
      return fresh;
    });
  }

  /** Admins give or take back a cart, also when locked (the server keeps the limit). */
  protected async toggleCart(r: AdminRegistrationDto): Promise<void> {
    await this.run(() => eventAdminApi(this.api).setCart(this.id(), r.userId, { cart: !r.cart }));
  }

  /** Admins put a member into the birdie pool or take them out, also when locked. */
  protected async toggleBirdie(r: AdminRegistrationDto): Promise<void> {
    await this.run(() => eventAdminApi(this.api).setBirdiePool(this.id(), r.userId, { birdiePool: !r.birdiePool }));
  }

  protected async toggleGuestBirdie(guest: AdminGuestDto, birdiePool: boolean): Promise<void> {
    await this.run(() => eventAdminApi(this.api).setGuestBirdiePool(this.id(), guest.id, { birdiePool }));
  }

  /** Members and guests in the birdie pool (waitlist included – the admin decides who really plays). */
  protected birdieCount(d: EventAdminDto): number {
    return d.registrations.filter((r) => r.birdiePool).length + d.guests.filter((g) => g.birdiePool).length;
  }

  protected cancelEdit(r: AdminRegistrationDto): void {
    this.clearDraft(`r${r.userId}`);
    this.editing.set(null);
  }

  protected guestDetails(guest: AdminGuestDto): string {
    return [
      guest.email,
      guest.handicap === null ? null : `${this.i18n.t('guests.handicap')}: ${guest.handicap}`,
      guest.comment,
    ]
      .filter((part) => part)
      .join(' · ');
  }

  protected async unregister(r: AdminRegistrationDto): Promise<void> {
    if (!(await this.confirm.ask(this.i18n.t('events.unregister_user_confirm', { name: r.name }), { danger: true }))) {
      return;
    }
    await this.run(async () => {
      const fresh = await eventAdminApi(this.api).unregister(this.id(), r.userId);
      this.notify.success('events.unregistration_success');
      return fresh;
    });
  }

  protected async saveComment(r: AdminRegistrationDto): Promise<void> {
    await this.run(async () => {
      const fresh = await eventAdminApi(this.api).updateComment(this.id(), r.userId, { comment: this.draft(`r${r.userId}`, r.comment) });
      this.clearDraft(`r${r.userId}`);
      this.editing.set(null);
      this.notify.success('events.comment_update_success');
      return fresh;
    });
  }

  protected async deleteGuest(guest: AdminGuestDto): Promise<void> {
    if (!(await this.confirm.ask(this.i18n.t('guests.delete_confirm'), { danger: true }))) {
      return;
    }
    this.busy.set(true);
    try {
      await eventAdminApi(this.api).deleteGuest(this.id(), guest.id);
      this.notify.success('guests.delete_success');
      this.detail.reload();
    } finally {
      this.busy.set(false);
    }
  }

  /** Runs a mutation and writes the returned DTO back; 422s go to `onInvalid` when given. */
  /** Upload (or replace) the rules PDF as soon as a file is picked; errors ("keine PDF", too large) as a dialog. */
  protected async uploadRules(file: File | null): Promise<void> {
    if (file === null) {
      return;
    }
    const form = new FormData();
    form.append('file', file);
    await this.run(
      async () => {
        const fresh = await this.api.post<EventAdminDto>(`/events/${this.id()}/rules`, form);
        this.notify.success('events.rules_uploaded');
        return fresh;
      },
      (error) => {
        const field = error.fields['file'];
        void this.confirm.inform(this.i18n.t('events.rules'), this.i18n.t(field?.key ?? error.error, field?.params ?? {}), this.i18n.t('actions.understood'));
      },
    );
  }

  protected async removeRules(): Promise<void> {
    if (!(await this.confirm.ask(this.i18n.t('events.rules_remove_confirm'), { danger: true }))) {
      return;
    }
    await this.run(async () => {
      const fresh = await eventAdminApi(this.api).deleteRules(this.id());
      this.notify.success('events.rules_removed');
      return fresh;
    });
  }

  private async run(action: () => Promise<EventAdminDto>, onInvalid?: (error: ApiError) => void): Promise<void> {
    this.busy.set(true);
    try {
      this.detail.value.set(await action());
    } catch (error) {
      if (onInvalid && error instanceof ApiError && error.status === 422) {
        onInvalid(error);
        return;
      }
      throw error;
    } finally {
      this.busy.set(false);
    }
  }
}
