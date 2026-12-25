import { LoadError } from '../../shared/ui/load-error';
import { Component, DestroyRef, computed, effect, inject, input, resource, signal } from '@angular/core';
import { FormField, form, required, submit } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { HlmButtonImports } from '@ui/button';
import { HlmCardImports } from '@ui/card';
import { HlmInputImports } from '@ui/input';
import { HlmLabelImports } from '@ui/label';
import { HlmSpinner } from '@ui/spinner';
import { ApiClient, ApiError } from '../../core/api/api-client';
import { SocialEventDetailDto, SocialGuestDto, SocialRegistrationDto, TableDto, socialEventsApi } from '../../core/api/generated';
import { SessionStore } from '../../core/auth/session.store';
import { BackTarget } from '../../core/layout/back-target';
import { Features } from '../../core/flavor/flavor';
import { ConfirmService } from '../../core/feedback/confirm.service';
import { Notify } from '../../core/feedback/notify';
import { formatDate, formatDateTime } from '../../core/format/dates';
import { I18n } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { Description } from '../../shared/text/description';
import { SELECT_CLASSES } from '../../shared/forms/select';
import { BackLink } from '../../shared/ui/back-link';
import { LockedNotice } from '../../shared/ui/locked-notice';
import { RegistrationStatus } from '../../shared/ui/registration-status';
import { YouChip } from '../../shared/ui/you-chip';
import { InfoList } from '../../shared/ui/info-list';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorBowlSteamFill, phosphorCalendarFill, phosphorChairFill, phosphorForkKnifeFill, phosphorInfoFill, phosphorUserFill } from '@ng-icons/phosphor-icons/fill';
import { IconField } from '../../shared/forms/icon-field';
import { Page } from '../../shared/ui/page';
import { Hero } from '../../shared/ui/hero';
import { SocialChoiceFields } from './social-choice-fields';
import { tableOptionLabel } from './table-option';

@Component({
  selector: 'app-social-event-detail-page',
  providers: [provideIcons({ phosphorBowlSteamFill, phosphorCalendarFill, phosphorChairFill, phosphorForkKnifeFill, phosphorInfoFill, phosphorUserFill })],
  imports: [Description, LoadError, 
    FormField,
    RouterLink,
    HlmButtonImports,
    HlmCardImports,
    HlmInputImports,
    SocialChoiceFields,
    HlmLabelImports,
    HlmSpinner,
    TranslatePipe,
    BackLink,
    RegistrationStatus,
    YouChip,
    LockedNotice,
    InfoList,
    IconField,
    NgIcon,
    Page,
    Hero,
  ],
  template: `
    @if (detail.hasValue()) {
      @let d = detail.value();
      <div appPage>
        <app-back-link [link]="backLink(d)" [queryParams]="backQueryParams(d)" />
        <app-hero [title]="d.event.name" [subtitle]="formatDate(d.event.date)" tone="social" [overlap]="d.event.userRegistered">
          @if (session.isAdmin()) {
            <a hlmBtn variant="outline" size="sm" class="border-white/70 bg-white/10 text-white hover:bg-white/20 hover:text-white" [routerLink]="['/social-events', d.event.id, 'admin']">{{ 'social_events.edit' | t }}</a>
          }
        </app-hero>

        @if (d.description || d.registrationClose) {
          <!-- Registered: "Deine Anmeldung" (status) comes first, the details after it (CSS order in the page column) -->
          <section hlmCard [class.order-1]="d.event.userRegistered">
            <div hlmCardContent class="flex flex-col gap-4">
              <!-- Description first (info icon, no label); the facts below as icon rows (label small above the value) -->
              @if (d.description) {
                <div class="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3">
                  <ng-icon name="phosphorInfoFill" size="22" aria-hidden="true" class="mt-0.5 text-[var(--social)]" />
                  <app-description data-description [text]="d.description" />
                </div>
              }
              @if (d.registrationClose) {
              <dl appInfoList tone="social" [class.border-t]="d.description" [class.pt-4]="d.description">
              @if (d.registrationClose) {
                <div>
                  <dt><ng-icon name="phosphorCalendarFill" size="22" aria-hidden="true" /><span>{{ 'social_events.registration_close' | t }}</span></dt>
                  <dd>{{ formatDateTime(d.registrationClose) }}</dd>
                </div>
              }
              </dl>
              }
            </div>
          </section>
        }

        <!-- Registered: the status card is pulled up into the header band (concept); same width and shadow as the
             other cards -->
        <section hlmCard data-registration [class.relative]="d.event.userRegistered" [class.-mt-14]="d.event.userRegistered" [class.sm:mx-6]="d.event.userRegistered">
          @if (d.event.userRegistered && d.myRegistration) {
            <div hlmCardHeader>
              @if (editing()) {
                <h2 hlmCardTitle>{{ (changeKey(d) ?? 'social_events.change') | t }}</h2>
              } @else {
                <!-- Own menu and table in one line under the status, the same format as the guests below -->
                <app-registration-status state="registered" tone="social">
                  <p data-my-choice class="text-muted-foreground">{{ choiceLine(d.myRegistration.starterName, d.myRegistration.menuName, d.myRegistration.tableNumber) }}</p>
                </app-registration-status>
              }
            </div>
          }
          <div hlmCardContent class="flex flex-col gap-3">
            @if (d.event.userRegistered && !editing() && d.myRegistration; as mine) {
              @if (d.event.isLocked) {
                <app-locked-notice messageKey="social_events.locked_message" />
              }
              @if (d.myGuests.length > 0) {
                <div data-my-guests class="flex flex-col gap-1">
                  <h3 class="text-sm font-medium text-muted-foreground">{{ 'social_events.your_guests' | t }}</h3>
                  <ul class="divide-y">
                    @for (g of d.myGuests; track g.id) {
                      <!-- Labelled buttons, no icon-only actions: most members are 60+ -->
                      <li data-guest class="flex flex-col gap-2 py-3">
                        <!-- Phones: buttons below the name; desktop: on the right of the same line -->
                        <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <div class="flex min-w-0 flex-col sm:flex-1">
                            <span class="font-medium">{{ g.name }}</span>
                            @if (editingGuest() !== g.id) {
                              <span class="text-muted-foreground">
                                {{ choiceLine(g.starterName, g.menuName, g.tableNumber) }}
                              </span>
                            }
                          </div>
                          @if (!d.event.isLocked && editingGuest() === null) {
                            <div class="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                              <button hlmBtn variant="outline" type="button" [disabled]="busy()" (click)="startEditingGuest(g)">
                                {{ 'social_events.change_guest' | t }}
                              </button>
                              <button hlmBtn variant="destructive" type="button" [disabled]="busy()" (click)="removeGuest(g)">
                                {{ 'social_events.remove_guest' | t }}
                              </button>
                            </div>
                          }
                        </div>
                        @if (editingGuest() === g.id) {
                          <div data-edit-guest class="flex flex-col gap-3">
                            <div class="flex flex-col gap-3 sm:flex-row">
                              <app-social-choice-fields
                                idPrefix="edit-guest"
                                [labelled]="true"
                                [starters]="d.starters"
                                [menus]="d.menus"
                                [tables]="d.tables"
                                [ownTableId]="g.tableId"
                                [starterError]="editGuestStarterError()"
                                [menuError]="editGuestMenuError()"
                                [(starterId)]="editGuestStarterId"
                                [(menuId)]="editGuestMenuId"
                                [(tableId)]="editGuestTableId"
                              />
                            </div>
                            <div class="flex flex-col gap-2 sm:flex-row-reverse">
                              <button hlmBtn type="button" class="w-full sm:w-auto sm:min-w-28" [disabled]="busy()" (click)="saveGuest(g)">
                                {{ 'social_events.save' | t }}
                              </button>
                              <button hlmBtn variant="outline" type="button" class="w-full sm:w-auto" [disabled]="busy()" (click)="editingGuest.set(null)">
                                {{ 'actions.cancel' | t }}
                              </button>
                            </div>
                          </div>
                        }
                      </li>
                    }
                  </ul>
                </div>
              }
              @if (addingGuest()) {
                <div data-guest-form class="flex flex-col gap-3 rounded-md border p-3">
                  <h3 class="font-medium">{{ 'social_events.add_guest' | t }}</h3>
                  <div class="flex flex-col gap-3 sm:flex-row">
                    <div class="flex flex-col gap-2 sm:flex-1">
                      <label hlmLabel for="guest-first-name">{{ 'guests.first_name' | t }} *</label>
                      <app-icon-field icon="phosphorUserFill">
                        <input
                          hlmInput
                          id="guest-first-name"
                          autocomplete="off"
                          [attr.aria-invalid]="guestFirstNameError() ? true : null"
                          [value]="guestFirstName()"
                          (input)="guestFirstName.set($any($event.target).value)"
                        />
                      </app-icon-field>
                      @if (guestFirstNameError(); as message) {
                        <p id="guest-first-name-error" class="text-sm text-destructive">{{ message }}</p>
                      }
                    </div>
                    <div class="flex flex-col gap-2 sm:flex-1">
                      <label hlmLabel for="guest-last-name">{{ 'guests.last_name' | t }} *</label>
                      <app-icon-field icon="phosphorUserFill">
                        <input
                          hlmInput
                          id="guest-last-name"
                          autocomplete="off"
                          [attr.aria-invalid]="guestLastNameError() ? true : null"
                          [value]="guestLastName()"
                          (input)="guestLastName.set($any($event.target).value)"
                        />
                      </app-icon-field>
                      @if (guestLastNameError(); as message) {
                        <p id="guest-last-name-error" class="text-sm text-destructive">{{ message }}</p>
                      }
                    </div>
                  </div>
                  <div class="flex flex-col gap-3 sm:flex-row">
                    <app-social-choice-fields
                      idPrefix="guest"
                      [labelled]="true"
                      [starters]="d.starters"
                      [menus]="d.menus"
                      [tables]="d.tables"
                      [starterError]="guestStarterError()"
                      [menuError]="guestMenuError()"
                      [(starterId)]="guestStarterId"
                      [(menuId)]="guestMenuId"
                      [(tableId)]="guestTableId"
                    />
                  </div>
                  <!-- Never a silently disabled button: a click on an incomplete form names the missing fields -->
                  <div class="flex flex-col gap-2 sm:flex-row-reverse">
                    <button hlmBtn type="button" class="w-full sm:w-auto" [disabled]="busy()" (click)="addGuest()">
                      {{ 'social_events.add_guest' | t }}
                    </button>
                    <button hlmBtn variant="outline" type="button" class="w-full sm:w-auto" [disabled]="busy()" (click)="addingGuest.set(false)">
                      {{ 'actions.cancel' | t }}
                    </button>
                  </div>
                </div>
              } @else if (!d.event.isLocked && editingGuest() === null) {
                @if (features.has('guests') && d.event.available === 0) {
                  <p data-no-guest-places class="text-muted-foreground">{{ 'social_events.no_guest_places' | t }}</p>
                }
                <div class="flex flex-col gap-2 sm:flex-row sm:justify-end">
                  @if (changeKey(d); as key) {
                    <button hlmBtn variant="outline" type="button" class="w-full sm:w-auto" [disabled]="busy()" (click)="startEditing(mine)">
                      {{ key | t }}
                    </button>
                  }
                  @if (features.has('guests') && d.event.available !== 0) {
                    <button hlmBtn variant="outline" type="button" class="w-full sm:w-auto" [disabled]="busy()" (click)="startAddingGuest()">
                      {{ 'social_events.add_guest' | t }}
                    </button>
                  }
                  <button hlmBtn variant="destructive" type="button" class="w-full sm:w-auto" [disabled]="busy()" (click)="unregister()">
                    {{ 'social_events.unregister' | t }}
                  </button>
                </div>
              }
              <!-- Locked: greyed out but tappable – explains that unregistering is no longer possible (B11) -->
              @if (d.event.isLocked) {
                <button
                  hlmBtn
                  variant="destructive"
                  type="button"
                  data-unregister-locked
                  aria-disabled="true"
                  class="w-full opacity-50 sm:w-auto sm:self-end"
                  (click)="explainLocked()"
                >
                  {{ 'social_events.unregister' | t }}
                </button>
              }
            } @else if (d.event.isLocked) {
              <app-locked-notice messageKey="social_events.locked_message" />
            } @else if (d.event.available === 0 && !editing()) {
              <p class="text-muted-foreground">{{ 'social_events.full' | t }}</p>
            } @else {
              <form class="flex flex-col gap-3 sm:flex-row sm:items-start" novalidate (submit)="$event.preventDefault(); editing() ? save() : register()">
                <!-- Leading icons inside the fields (grey hints, labels stay above); the starter only when offered -->
                @if (d.starters.length > 0) {
                  <div class="flex flex-col gap-2 sm:flex-1">
                    <label hlmLabel for="starter">{{ 'social_events.starter' | t }} *</label>
                    <app-icon-field icon="phosphorBowlSteamFill">
                      <select id="starter" [class]="selectClasses" [formField]="registerForm.starterId">
                        <option value="">{{ 'social_events.select_starter' | t }}</option>
                        @for (m of d.starters; track m.id) {
                          <option [value]="m.id">{{ m.name }}</option>
                        }
                      </select>
                    </app-icon-field>
                    @if (starterError(); as message) {
                      <p id="starter-error" class="text-sm text-destructive">{{ message }}</p>
                    }
                  </div>
                }
                @if (d.menus.length > 0) {
                  <div class="flex flex-col gap-2 sm:flex-1">
                    <label hlmLabel for="menu">{{ 'social_events.menu' | t }} *</label>
                    <app-icon-field icon="phosphorForkKnifeFill">
                      <select id="menu" [class]="selectClasses" [formField]="registerForm.menuId">
                        <option value="">{{ 'social_events.select_menu' | t }}</option>
                        @for (m of d.menus; track m.id) {
                          <option [value]="m.id">{{ m.name }}</option>
                        }
                      </select>
                    </app-icon-field>
                    @if (menuError(); as message) {
                      <p id="menu-error" class="text-sm text-destructive">{{ message }}</p>
                    }
                  </div>
                }
                @if (d.tables.length > 0) {
                  <div class="flex flex-col gap-2 sm:flex-1">
                    <label hlmLabel for="table">{{ 'social_events.table' | t }}</label>
                    <app-icon-field icon="phosphorChairFill">
                      <select id="table" [class]="selectClasses" [formField]="registerForm.tableId">
                        <option value="">{{ 'social_events.libero' | t }}</option>
                        @for (tbl of d.tables; track tbl.id) {
                          <option [value]="tbl.id" [disabled]="tbl.available === 0 && tbl.id !== ownTableId()">{{ tableOption(tbl) }}</option>
                        }
                      </select>
                    </app-icon-field>
                    @if (tableError(); as message) {
                      <p id="table-error" class="text-sm text-destructive">{{ message }}</p>
                    }
                  </div>
                }
                <button hlmBtn type="submit" class="w-full sm:mt-[1.375rem] sm:w-auto" [disabled]="busy()">
                  {{ (editing() ? 'social_events.save' : 'social_events.register') | t }}
                </button>
                @if (editing()) {
                  <button hlmBtn variant="outline" type="button" class="w-full sm:mt-[1.375rem] sm:w-auto" [disabled]="busy()" (click)="cancelEditing()">
                    {{ 'actions.cancel' | t }}
                  </button>
                }
              </form>
            }
          </div>
        </section>

        <section hlmCard data-participants [class.order-1]="d.event.userRegistered">
          <div hlmCardHeader>
            <h2 hlmCardTitle>{{ 'social_events.participants' | t }} ({{ d.participants.length }})</h2>
          </div>
          <div hlmCardContent>
            @if (d.participants.length === 0) {
              <p class="text-muted-foreground">{{ 'events.no_participants' | t }}</p>
            } @else {
              <!-- One framed section per table: a tinted header ("Tisch 1", seats taken as a pill), the names below;
                   "Kein Wunsch" last; the own row marked with "Du". Two columns on wider screens. -->
              <div class="grid gap-4 sm:grid-cols-2">
                @for (g of tableGroups(); track g.key) {
                  <div data-table-group class="overflow-hidden rounded-lg border border-border">
                    <div class="flex items-center justify-between gap-3 border-b border-border bg-[var(--social-light)] px-3 py-2">
                      <h3 class="pt-[0.2em] text-lg font-semibold">{{ g.title }}</h3>
                      @if (g.seats) {
                        <span data-seats class="shrink-0 rounded-full bg-background px-2.5 py-0.5 pt-[0.3em] text-sm text-muted-foreground">{{ g.seats }}</span>
                      }
                    </div>
                    <ul class="divide-y divide-border px-3">
                      @for (name of g.names; track $index) {
                        <li
                          class="-mx-3 flex items-center gap-2 px-3 py-2 data-own:bg-[var(--social-light)] data-own:font-semibold"
                          [attr.data-own]="name === ownName() ? '' : null"
                        >
                          <span class="pt-[0.2em]">{{ name }}</span>
                          @if (name === ownName()) {
                            <app-you-chip />
                          }
                        </li>
                      }
                    </ul>
                  </div>
                }
              </div>
            }
          </div>
        </section>
      </div>
    } @else if (detail.error()) {
      <div appPage>
        <app-load-error [error]="detail.error()" notFoundKey="social_events.not_found" [showHome]="true" (retry)="detail.reload()" />
      </div>
    } @else {
      <div class="flex justify-center p-8"><hlm-spinner /></div>
    }
  `,
})
export class SocialEventDetailPage {
  /** From the route (withComponentInputBinding). */
  readonly id = input.required<string>();
  /** `?from=event`: opened from its tournament (dinner row, prompt after registering) – "Zurück" goes back there. */
  readonly from = input<string>();

  protected readonly session = inject(SessionStore);
  protected readonly features = inject(Features);
  private readonly api = inject(ApiClient);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(Notify);
  private readonly i18n = inject(I18n);
  protected readonly selectClasses = SELECT_CLASSES;

  protected readonly detail = resource({
    params: () => this.id(),
    loader: ({ params, abortSignal }) => socialEventsApi(this.api).show(params, { signal: abortSignal }),
  });

  /** The logged-in member's own row is highlighted in the participant list. */
  protected readonly ownName = computed(() => this.session.user()?.displayName ?? null);
  private readonly back = inject(BackTarget);
  /** Any editor open (own menu/table, add or change a guest): "Zurück" closes it like "Abbrechen". */
  private readonly editorOpen = computed(() => this.editing() || this.addingGuest() || this.editingGuest() !== null);
  private readonly backInterceptor = effect(() => {
    if (this.editorOpen()) {
      this.back.intercept(() => this.closeEditors());
    } else {
      this.back.release();
    }
  });
  private readonly releaseOnDestroy = inject(DestroyRef).onDestroy(() => this.back.release());

  protected closeEditors(): void {
    if (this.editing()) {
      this.cancelEditing();
    }
    this.addingGuest.set(false);
    this.editingGuest.set(null);
  }
  /** Participants per table (by number, with seats taken / capacity), then "Kein Wunsch". */
  protected readonly tableGroups = computed(() => {
    const d = this.current();
    if (!d) {
      return [];
    }
    const groups: { key: string; title: string; seats: string | null; names: string[] }[] = [];
    for (const table of [...d.tables].sort((x, y) => x.number - y.number)) {
      const names = d.participants.filter((p) => p.tableNumber === table.number).map((p) => p.name);
      if (names.length > 0) {
        const seats = this.i18n.t('social_events.seats_taken', { taken: table.capacity - table.available, capacity: table.capacity });
        groups.push({ key: `t${table.id}`, title: this.tableLabel(table.number), seats, names });
      }
    }
    const known = new Set(d.tables.map((t) => t.number));
    const rest = d.participants.filter((p) => p.tableNumber === null || !known.has(p.tableNumber)).map((p) => p.name);
    if (rest.length > 0) {
      groups.push({ key: 'libero', title: this.i18n.t('social_events.libero'), seats: null, names: rest });
    }
    return groups;
  });
  private readonly current = computed(() => (this.detail.hasValue() ? this.detail.value() : undefined));
  protected readonly busy = signal(false);
  /** The member is changing their existing registration (same form, PATCH instead of POST). */
  protected readonly editing = signal(false);

  /** "Gast hinzufügen": a guest the member brings (names, menu/table as ids, '' = none). */
  protected readonly addingGuest = signal(false);
  /** Registration id of the own guest whose menu/table is being changed, and the draft. */
  protected readonly editingGuest = signal<number | null>(null);
  protected readonly editGuestMenuId = signal('');
  protected readonly editGuestStarterId = signal('');
  protected readonly editGuestTableId = signal('');
  protected readonly guestFirstName = signal('');
  protected readonly guestLastName = signal('');
  protected readonly guestMenuId = signal('');
  protected readonly guestStarterId = signal('');
  protected readonly guestTableId = signal('');
  /** Set by the first click on "Gast hinzufügen" / "Speichern": from then on missing fields are named. */
  private readonly guestTried = signal(false);
  private readonly editGuestTried = signal(false);
  private readonly menuMissing = (menuId: string) => (this.current()?.menus.length ?? 0) > 0 && menuId === '';
  private readonly starterMissing = (starterId: string) => (this.current()?.starters.length ?? 0) > 0 && starterId === '';
  private required(key: string): string {
    return this.i18n.t('validation.required', { field: this.i18n.t(key) });
  }
  protected readonly guestFirstNameError = computed(() =>
    this.guestTried() && this.guestFirstName().trim() === '' ? this.required('guests.first_name') : null,
  );
  protected readonly guestLastNameError = computed(() =>
    this.guestTried() && this.guestLastName().trim() === '' ? this.required('guests.last_name') : null,
  );
  protected readonly guestMenuError = computed(() =>
    this.guestTried() && this.menuMissing(this.guestMenuId()) ? this.required('social_events.menu') : null,
  );
  protected readonly guestStarterError = computed(() =>
    this.guestTried() && this.starterMissing(this.guestStarterId()) ? this.required('social_events.starter') : null,
  );
  protected readonly editGuestStarterError = computed(() =>
    this.editGuestTried() && this.starterMissing(this.editGuestStarterId()) ? this.required('social_events.starter') : null,
  );
  protected readonly editGuestMenuError = computed(() =>
    this.editGuestTried() && this.menuMissing(this.editGuestMenuId()) ? this.required('social_events.menu') : null,
  );
  /** The member's current table is never "full" for them when changing. */
  protected readonly ownTableId = computed(() => (this.editing() ? (this.current()?.myRegistration?.tableId ?? null) : null));
  private readonly serverErrors = signal<Record<string, string>>({});

  protected readonly model = signal({ starterId: '', menuId: '', tableId: '' });
  protected readonly registerForm = form(this.model, (path) => {
    required(path.starterId, { when: () => (this.current()?.starters.length ?? 0) > 0 });
    required(path.menuId, { when: () => (this.current()?.menus.length ?? 0) > 0 });
  });


  protected readonly menuError = computed(() => {
    const field = this.registerForm.menuId();
    if (field.touched() && field.invalid()) {
      return this.i18n.t('validation.required', { field: this.i18n.t('social_events.menu') });
    }
    return this.serverErrors()['menuId'] ?? null;
  });
  protected readonly starterError = computed(() => {
    const field = this.registerForm.starterId();
    if (field.touched() && field.invalid()) {
      return this.required('social_events.starter');
    }
    return this.serverErrors()['starterId'] ?? null;
  });
  protected readonly tableError = computed(() => this.serverErrors()['tableId'] ?? null);

  protected formatDate(value: string): string {
    return formatDate(value, this.i18n.locale());
  }

  protected formatDateTime(value: string): string {
    return formatDateTime(value, this.i18n.locale());
  }

  /**
   * "Suppe · Vegetarisch · Tisch 1" – starter and main course first, then the table ("Kein Wunsch" without one); the same
   * for you and your guests.
   */
  protected choiceLine(starterName: string | null | undefined, menuName: string | null | undefined, tableNumber: number | null): string {
    const table = tableNumber === null ? this.i18n.t('social_events.libero') : this.tableLabel(tableNumber);
    return [starterName, menuName, table].filter((part) => !!part).join(' · ');
  }

  protected tableLabel(number: number): string {
    return this.i18n.t('social_events.table_number', { number });
  }

  protected tableOption(table: TableDto): string {
    return tableOptionLabel(this.i18n, table, this.ownTableId());
  }

  private fromTournament(d: SocialEventDetailDto): boolean {
    return this.from() === 'event' && d.event.tournamentId !== null;
  }

  protected backLink(d: SocialEventDetailDto): string | (string | number)[] {
    return this.fromTournament(d) ? ['/events', d.event.tournamentId!] : '/';
  }

  protected backQueryParams(d: SocialEventDetailDto): Record<string, string> | null {
    return this.fromTournament(d) ? null : { month: d.event.date.slice(0, 7) };
  }

  /** "Essen / Tisch ändern", "Essen ändern" or "Tisch ändern" – null when there is nothing to choose. */
  protected changeKey(d: SocialEventDetailDto): string | null {
    const menus = d.menus.length > 0 || d.starters.length > 0;
    const tables = d.tables.length > 0;
    return menus && tables ? 'social_events.change_choice' : menus ? 'social_events.change_menu' : tables ? 'social_events.change_table' : null;
  }

  protected startEditing(mine: SocialRegistrationDto): void {
    this.serverErrors.set({});
    this.model.set({
      starterId: mine.starterId === null ? '' : String(mine.starterId),
      menuId: mine.menuId === null ? '' : String(mine.menuId),
      tableId: mine.tableId === null ? '' : String(mine.tableId),
    });
    this.registerForm().reset();
    this.editing.set(true);
  }

  protected cancelEditing(): void {
    this.editing.set(false);
    this.serverErrors.set({});
    this.model.set({ starterId: '', menuId: '', tableId: '' });
  }

  protected register(): Promise<void> {
    return this.send(async (body) => {
      if (!(await this.confirm.ask(this.i18n.t('social_events.register_confirm')))) {
        return null;
      }
      const fresh = await socialEventsApi(this.api).register(this.id(), body);
      this.notify.success('social_events.register_success');
      return fresh;
    });
  }

  protected async save(): Promise<void> {
    await this.send(async (body) => {
      const fresh = await socialEventsApi(this.api).changeRegistration(this.id(), body);
      this.notify.success('social_events.change_saved');
      return fresh;
    });
  }

  /** Validates, sends the menu/table choice and shows the returned detail; 422 field errors go under the selects. */
  private async send(
    call: (body: { starterId: number | null; menuId: number | null; tableId: number | null }) => Promise<SocialEventDetailDto | null>,
  ): Promise<void> {
    this.serverErrors.set({});
    await submit(this.registerForm, async () => {
      const { starterId, menuId, tableId } = this.model();
      this.busy.set(true);
      try {
        const fresh = await call({
          starterId: starterId === '' ? null : Number(starterId),
          menuId: menuId === '' ? null : Number(menuId),
          tableId: tableId === '' ? null : Number(tableId),
        });
        if (fresh !== null) {
          this.detail.value.set(fresh);
          this.cancelEditing();
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 422) {
          this.serverErrors.set(
            Object.fromEntries(Object.entries(error.fields).map(([name, f]) => [name, this.i18n.t(f.key, f.params)])),
          );
          return undefined;
        }
        throw error;
      } finally {
        this.busy.set(false);
      }
      return undefined;
    });
  }

  protected startAddingGuest(): void {
    this.guestFirstName.set('');
    this.guestLastName.set('');
    this.guestMenuId.set('');
    this.guestStarterId.set('');
    this.guestTableId.set('');
    this.guestTried.set(false);
    this.addingGuest.set(true);
  }

  protected async addGuest(): Promise<void> {
    this.guestTried.set(true);
    if (this.guestFirstNameError() || this.guestLastNameError() || this.guestStarterError() || this.guestMenuError()) {
      return;
    }
    const starterId = this.guestStarterId();
    const menuId = this.guestMenuId();
    const tableId = this.guestTableId();
    this.busy.set(true);
    try {
      const fresh = await socialEventsApi(this.api).addOwnGuest(this.id(), {
        firstName: this.guestFirstName().trim(),
        lastName: this.guestLastName().trim(),
        starterId: starterId === '' ? null : Number(starterId),
        menuId: menuId === '' ? null : Number(menuId),
        tableId: tableId === '' ? null : Number(tableId),
      });
      this.detail.value.set(fresh);
      this.addingGuest.set(false);
      this.notify.success('social_events.guest_register_success');
    } finally {
      this.busy.set(false);
    }
  }

  protected startEditingGuest(guest: SocialGuestDto): void {
    this.editGuestMenuId.set(guest.menuId === null ? '' : String(guest.menuId));
    this.editGuestStarterId.set(guest.starterId === null ? '' : String(guest.starterId));
    this.editGuestTableId.set(guest.tableId === null ? '' : String(guest.tableId));
    this.editGuestTried.set(false);
    this.editingGuest.set(guest.id);
  }

  protected async saveGuest(guest: SocialGuestDto): Promise<void> {
    this.editGuestTried.set(true);
    if (this.editGuestStarterError() || this.editGuestMenuError()) {
      return;
    }
    const starterId = this.editGuestStarterId();
    const menuId = this.editGuestMenuId();
    const tableId = this.editGuestTableId();
    this.busy.set(true);
    try {
      const fresh = await socialEventsApi(this.api).changeOwnGuest(this.id(), guest.id, {
        starterId: starterId === '' ? null : Number(starterId),
        menuId: menuId === '' ? null : Number(menuId),
        tableId: tableId === '' ? null : Number(tableId),
      });
      this.detail.value.set(fresh);
      this.editingGuest.set(null);
      this.notify.success('social_events.guest_change_saved', { name: guest.name });
    } finally {
      this.busy.set(false);
    }
  }

  protected async removeGuest(guest: SocialGuestDto): Promise<void> {
    if (!(await this.confirm.ask(this.i18n.t('social_events.remove_guest_confirm', { name: guest.name }), { danger: true }))) {
      return;
    }
    this.busy.set(true);
    try {
      this.detail.value.set(await socialEventsApi(this.api).removeOwnGuest(this.id(), guest.id));
      this.notify.success('social_events.guest_removed', { name: guest.name });
    } finally {
      this.busy.set(false);
    }
  }

  protected explainLocked(): Promise<void> {
    return this.confirm.inform(
      this.i18n.t('social_events.unregister_not_possible'),
      this.i18n.t('social_events.still_registered'),
      this.i18n.t('actions.understood'),
    );
  }

  protected async unregister(): Promise<void> {
    const guests = this.current()?.myGuests ?? [];
    const message =
      guests.length > 0
        ? this.i18n.t('social_events.unregister_with_guests_confirm', { names: guests.map((g) => g.name).join(', ') })
        : this.i18n.t('social_events.unregister_confirm');
    if (!(await this.confirm.ask(message, { danger: true }))) {
      return;
    }
    this.busy.set(true);
    try {
      const fresh: SocialEventDetailDto = await socialEventsApi(this.api).unregister(this.id());
      this.detail.value.set(fresh);
      this.notify.success('social_events.unregister_success');
    } finally {
      this.busy.set(false);
    }
  }
}
