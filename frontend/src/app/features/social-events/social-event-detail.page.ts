import { LoadError } from '../../shared/ui/load-error';
import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { FormField, form, required, submit } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePencil, lucideUserMinus, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@ui/button';
import { HlmCardImports } from '@ui/card';
import { HlmInputImports } from '@ui/input';
import { HlmLabelImports } from '@ui/label';
import { HlmSpinner } from '@ui/spinner';
import { ApiClient, ApiError } from '../../core/api/api-client';
import { SocialEventDetailDto, SocialGuestDto, SocialRegistrationDto, TableDto, socialEventsApi } from '../../core/api/generated';
import { SessionStore } from '../../core/auth/session.store';
import { Features } from '../../core/flavor/flavor';
import { ConfirmService } from '../../core/feedback/confirm.service';
import { formatDate, formatDateTime } from '../../core/format/dates';
import { I18n } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { SELECT_CLASSES } from '../../shared/forms/select';
import { BackLink } from '../../shared/ui/back-link';
import { Badge } from '../../shared/ui/badge';
import { DetailList } from '../../shared/ui/detail-list';
import { Page, PageHeader } from '../../shared/ui/page';
import { SocialChoiceFields } from './social-choice-fields';

@Component({
  selector: 'app-social-event-detail-page',
  imports: [LoadError, 
    FormField,
    RouterLink,
    NgIcon,
    HlmButtonImports,
    HlmCardImports,
    HlmInputImports,
    SocialChoiceFields,
    HlmLabelImports,
    HlmSpinner,
    TranslatePipe,
    BackLink,
    Badge,
    DetailList,
    Page,
    PageHeader,
  ],
  providers: [provideIcons({ lucidePencil, lucideUserMinus, lucideX })],
  template: `
    @if (detail.hasValue()) {
      @let d = detail.value();
      <div appPage>
        <app-back-link link="/" [queryParams]="{ month: d.event.date.slice(0, 7) }" />
        <app-page-header [title]="d.event.name" [subtitle]="formatDate(d.event.date)">
          <div meta class="flex flex-wrap gap-2 empty:hidden">
            @if (d.event.userRegistered) {
              <span appBadge>{{ 'social_events.registered' | t }}</span>
            }
          </div>
          @if (session.isAdmin()) {
            <a hlmBtn variant="outline" size="sm" [routerLink]="['/social-events', d.event.id, 'admin']">{{ 'social_events.edit' | t }}</a>
          }
        </app-page-header>

        @if (d.description || d.registrationClose) {
          <section hlmCard>
            <dl hlmCardContent appDetailList>
              @if (d.description) {
                <div>
                  <dt>{{ 'social_events.description' | t }}</dt>
                  <dd class="whitespace-pre-line">{{ d.description }}</dd>
                </div>
              }
              @if (d.registrationClose) {
                <div>
                  <dt>{{ 'social_events.registration_close' | t }}</dt>
                  <dd>{{ formatDateTime(d.registrationClose) }}</dd>
                </div>
              }
            </dl>
          </section>
        }

        <section hlmCard data-registration>
          @if (d.event.userRegistered && d.myRegistration) {
            <div hlmCardHeader>
              <h2 hlmCardTitle>{{ (editing() ? 'social_events.change' : 'events.your_registration') | t }}</h2>
            </div>
          }
          <div hlmCardContent class="flex flex-col gap-3">
            @if (d.event.userRegistered && !editing() && d.myRegistration; as mine) {
              <dl appDetailList>
                @if (mine.menuName) {
                  <div>
                    <dt>{{ 'social_events.menu' | t }}</dt>
                    <dd>{{ mine.menuName }}</dd>
                  </div>
                }
                <div>
                  <dt>{{ 'social_events.table' | t }}</dt>
                  <dd>{{ mine.tableNumber === null ? ('social_events.libero' | t) : tableLabel(mine.tableNumber) }}</dd>
                </div>
              </dl>
              @if (d.myGuests.length > 0) {
                <div data-my-guests class="flex flex-col gap-1">
                  <h3 class="text-sm font-medium text-muted-foreground">{{ 'social_events.your_guests' | t }}</h3>
                  <ul class="divide-y">
                    @for (g of d.myGuests; track g.id) {
                      <li data-guest class="flex items-center gap-2 py-1.5">
                        <div class="flex min-w-0 flex-1 flex-col pt-[0.3em]">
                          <span class="font-medium">{{ g.name }}</span>
                          @if (editingGuest() === g.id) {
                            <div data-edit-guest class="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center">
                              <app-social-choice-fields
                                idPrefix="edit-guest"
                                [menus]="d.menus"
                                [tables]="d.tables"
                                [ownTableId]="g.tableId"
                                [(menuId)]="editGuestMenuId"
                                [(tableId)]="editGuestTableId"
                              />
                              <div class="flex items-center gap-1">
                                <button
                                  hlmBtn
                                  size="sm"
                                  type="button"
                                  class="flex-1 sm:min-w-28 sm:flex-none"
                                  [disabled]="busy() || (d.menus.length > 0 && editGuestMenuId() === '')"
                                  (click)="saveGuest(g)"
                                >
                                  {{ 'social_events.save' | t }}
                                </button>
                                <button hlmBtn variant="ghost" size="icon-sm" type="button" [attr.aria-label]="'actions.cancel' | t" (click)="editingGuest.set(null)">
                                  <ng-icon name="lucideX" />
                                </button>
                              </div>
                            </div>
                          } @else {
                            <span class="text-sm text-muted-foreground">
                              {{ g.tableNumber === null ? ('social_events.libero' | t) : tableLabel(g.tableNumber) }}@if (g.menuName) { · {{ g.menuName }} }
                            </span>
                          }
                        </div>
                        @if (!d.event.isLocked && editingGuest() !== g.id) {
                          <button
                            hlmBtn
                            variant="ghost"
                            size="icon-sm"
                            type="button"
                            class="shrink-0"
                            [attr.aria-label]="'social_events.change_guest' | t"
                            [attr.title]="'social_events.change_guest' | t"
                            [disabled]="busy()"
                            (click)="startEditingGuest(g)"
                          >
                            <ng-icon name="lucidePencil" />
                          </button>
                        }
                        @if (!d.event.isLocked) {
                          <button
                            hlmBtn
                            variant="ghost"
                            size="icon-sm"
                            type="button"
                            class="shrink-0 text-destructive hover:text-destructive"
                            [attr.aria-label]="'social_events.remove_guest' | t"
                            [attr.title]="'social_events.remove_guest' | t"
                            [disabled]="busy()"
                            (click)="removeGuest(g)"
                          >
                            <ng-icon name="lucideUserMinus" />
                          </button>
                        }
                      </li>
                    }
                  </ul>
                </div>
              }
              @if (addingGuest()) {
                <div data-guest-form class="flex flex-col gap-2 rounded-md border p-3">
                  <h3 class="text-sm font-medium">{{ 'social_events.add_guest' | t }}</h3>
                  <div class="flex flex-col gap-2 sm:flex-row">
                    <input
                      hlmInput
                      id="guest-first-name"
                      class="sm:flex-1"
                      [attr.aria-label]="'guests.first_name' | t"
                      [attr.placeholder]="'guests.first_name' | t"
                      [value]="guestFirstName()"
                      (input)="guestFirstName.set($any($event.target).value)"
                    />
                    <input
                      hlmInput
                      id="guest-last-name"
                      class="sm:flex-1"
                      [attr.aria-label]="'guests.last_name' | t"
                      [attr.placeholder]="'guests.last_name' | t"
                      [value]="guestLastName()"
                      (input)="guestLastName.set($any($event.target).value)"
                    />
                  </div>
                  <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <app-social-choice-fields idPrefix="guest" [menus]="d.menus" [tables]="d.tables" [(menuId)]="guestMenuId" [(tableId)]="guestTableId" />
                  </div>
                  <div class="flex flex-col gap-2 sm:flex-row">
                    <button hlmBtn type="button" class="w-full sm:w-auto" [disabled]="busy() || !guestComplete()" (click)="addGuest()">
                      {{ 'social_events.add_guest' | t }}
                    </button>
                    <button hlmBtn variant="ghost" type="button" class="w-full sm:w-auto" [disabled]="busy()" (click)="addingGuest.set(false)">
                      {{ 'actions.cancel' | t }}
                    </button>
                  </div>
                </div>
              } @else if (!d.event.isLocked) {
                <div class="flex flex-col gap-2 sm:flex-row">
                  <button hlmBtn variant="outline" type="button" class="w-full sm:w-auto" [disabled]="busy()" (click)="startEditing(mine)">
                    {{ 'social_events.change' | t }}
                  </button>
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
            } @else if (d.event.isLocked) {
              <p class="text-sm text-muted-foreground">{{ 'social_events.locked_message' | t }}</p>
            } @else if (d.event.available === 0 && !editing()) {
              <p class="text-muted-foreground">{{ 'social_events.full' | t }}</p>
            } @else {
              <form class="flex flex-col gap-3 sm:flex-row sm:items-start" novalidate (submit)="$event.preventDefault(); editing() ? save() : register()">
                @if (d.menus.length > 0) {
                  <div class="flex flex-col gap-2 sm:flex-1">
                    <label hlmLabel for="menu">{{ 'social_events.menu' | t }} *</label>
                    <select id="menu" [class]="selectClasses" [formField]="registerForm.menuId">
                      <option value="">{{ 'social_events.select_menu' | t }}</option>
                      @for (m of d.menus; track m.id) {
                        <option [value]="m.id">{{ m.name }}</option>
                      }
                    </select>
                    @if (menuError(); as message) {
                      <p id="menu-error" class="text-sm text-destructive">{{ message }}</p>
                    }
                  </div>
                }
                @if (d.tables.length > 0) {
                  <div class="flex flex-col gap-2 sm:flex-1">
                    <label hlmLabel for="table">{{ 'social_events.table' | t }}</label>
                    <select id="table" [class]="selectClasses" [formField]="registerForm.tableId">
                      <option value="">{{ 'social_events.libero' | t }}</option>
                      @for (tbl of d.tables; track tbl.id) {
                        <option [value]="tbl.id" [disabled]="tbl.available === 0 && tbl.id !== ownTableId()">{{ tableOption(tbl) }}</option>
                      }
                    </select>
                    @if (tableError(); as message) {
                      <p id="table-error" class="text-sm text-destructive">{{ message }}</p>
                    }
                  </div>
                }
                <button hlmBtn type="submit" class="w-full sm:mt-[1.375rem] sm:w-auto" [disabled]="busy()">
                  {{ (editing() ? 'social_events.save' : 'social_events.register') | t }}
                </button>
                @if (editing()) {
                  <button hlmBtn variant="ghost" type="button" class="w-full sm:mt-[1.375rem] sm:w-auto" [disabled]="busy()" (click)="cancelEditing()">
                    {{ 'actions.cancel' | t }}
                  </button>
                }
              </form>
            }
          </div>
        </section>

        <section hlmCard data-participants>
          <div hlmCardHeader>
            <h2 hlmCardTitle>{{ 'social_events.participants' | t }} ({{ d.participants.length }})</h2>
          </div>
          <div hlmCardContent>
            @if (d.participants.length === 0) {
              <p class="text-muted-foreground">{{ 'events.no_participants' | t }}</p>
            } @else {
              <table class="-mx-2 w-[calc(100%+1rem)] text-left">
                <thead>
                  <tr class="border-b text-xs text-muted-foreground">
                    <th class="w-28 px-2 pb-1.5 font-medium sm:w-40">{{ 'social_events.table' | t }}</th>
                    <th class="px-2 pb-1.5 font-medium">{{ 'social_events.name' | t }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (p of d.participants; track $index) {
                    <tr class="border-b last:border-b-0 data-own:bg-primary/10 data-own:font-medium" [attr.data-own]="p.name === ownName() ? '' : null">
                      <td class="px-2 py-1.5 align-top" [class.text-muted-foreground]="p.tableNumber === null">
                        {{ p.tableNumber ?? ('social_events.libero' | t) }}
                      </td>
                      <td class="px-2 py-1.5 align-top">{{ p.name }}</td>
                    </tr>
                  }
                </tbody>
              </table>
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

  protected readonly session = inject(SessionStore);
  protected readonly features = inject(Features);
  private readonly api = inject(ApiClient);
  private readonly confirm = inject(ConfirmService);
  private readonly i18n = inject(I18n);
  protected readonly selectClasses = SELECT_CLASSES;

  protected readonly detail = resource({
    params: () => this.id(),
    loader: ({ params, abortSignal }) => socialEventsApi(this.api).show(params, { signal: abortSignal }),
  });

  /** The logged-in member's own row is highlighted in the participant list. */
  protected readonly ownName = computed(() => this.session.user()?.displayName ?? null);
  private readonly current = computed(() => (this.detail.hasValue() ? this.detail.value() : undefined));
  protected readonly busy = signal(false);
  /** The member is changing their existing registration (same form, PATCH instead of POST). */
  protected readonly editing = signal(false);

  /** "Gast hinzufügen": a guest the member brings (names, menu/table as ids, '' = none). */
  protected readonly addingGuest = signal(false);
  /** Registration id of the own guest whose menu/table is being changed, and the draft. */
  protected readonly editingGuest = signal<number | null>(null);
  protected readonly editGuestMenuId = signal('');
  protected readonly editGuestTableId = signal('');
  protected readonly guestFirstName = signal('');
  protected readonly guestLastName = signal('');
  protected readonly guestMenuId = signal('');
  protected readonly guestTableId = signal('');
  protected readonly guestComplete = computed(
    () =>
      this.guestFirstName().trim() !== '' &&
      this.guestLastName().trim() !== '' &&
      ((this.current()?.menus.length ?? 0) === 0 || this.guestMenuId() !== ''),
  );
  /** The member's current table is never "full" for them when changing. */
  protected readonly ownTableId = computed(() => (this.editing() ? (this.current()?.myRegistration?.tableId ?? null) : null));
  private readonly serverErrors = signal<Record<string, string>>({});

  protected readonly model = signal({ menuId: '', tableId: '' });
  protected readonly registerForm = form(this.model, (path) => {
    required(path.menuId, { when: () => (this.current()?.menus.length ?? 0) > 0 });
  });


  protected readonly menuError = computed(() => {
    const field = this.registerForm.menuId();
    if (field.touched() && field.invalid()) {
      return this.i18n.t('validation.required', { field: this.i18n.t('social_events.menu') });
    }
    return this.serverErrors()['menuId'] ?? null;
  });
  protected readonly tableError = computed(() => this.serverErrors()['tableId'] ?? null);

  protected formatDate(value: string): string {
    return formatDate(value, this.i18n.locale());
  }

  protected formatDateTime(value: string): string {
    return formatDateTime(value, this.i18n.locale());
  }

  protected tableLabel(number: number): string {
    return this.i18n.t('social_events.table_number', { number });
  }

  protected tableOption(table: TableDto): string {
    return this.tableLabel(table.number);
  }

  protected startEditing(mine: SocialRegistrationDto): void {
    this.serverErrors.set({});
    this.model.set({ menuId: mine.menuId === null ? '' : String(mine.menuId), tableId: mine.tableId === null ? '' : String(mine.tableId) });
    this.registerForm().reset();
    this.editing.set(true);
  }

  protected cancelEditing(): void {
    this.editing.set(false);
    this.serverErrors.set({});
    this.model.set({ menuId: '', tableId: '' });
  }

  protected register(): Promise<void> {
    return this.send(async (body) => {
      if (!(await this.confirm.ask(this.i18n.t('social_events.register_confirm')))) {
        return null;
      }
      return socialEventsApi(this.api).register(this.id(), body);
    });
  }

  protected async save(): Promise<void> {
    await this.send((body) => socialEventsApi(this.api).changeRegistration(this.id(), body));
  }

  /** Validates, sends the menu/table choice and shows the returned detail; 422 field errors go under the selects. */
  private async send(
    call: (body: { menuId: number | null; tableId: number | null }) => Promise<SocialEventDetailDto | null>,
  ): Promise<void> {
    this.serverErrors.set({});
    await submit(this.registerForm, async () => {
      const { menuId, tableId } = this.model();
      this.busy.set(true);
      try {
        const fresh = await call({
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
    this.guestTableId.set('');
    this.addingGuest.set(true);
  }

  protected async addGuest(): Promise<void> {
    const menuId = this.guestMenuId();
    const tableId = this.guestTableId();
    this.busy.set(true);
    try {
      const fresh = await socialEventsApi(this.api).addOwnGuest(this.id(), {
        firstName: this.guestFirstName().trim(),
        lastName: this.guestLastName().trim(),
        menuId: menuId === '' ? null : Number(menuId),
        tableId: tableId === '' ? null : Number(tableId),
      });
      this.detail.value.set(fresh);
      this.addingGuest.set(false);
    } finally {
      this.busy.set(false);
    }
  }

  protected startEditingGuest(guest: SocialGuestDto): void {
    this.editGuestMenuId.set(guest.menuId === null ? '' : String(guest.menuId));
    this.editGuestTableId.set(guest.tableId === null ? '' : String(guest.tableId));
    this.editingGuest.set(guest.id);
  }

  protected async saveGuest(guest: SocialGuestDto): Promise<void> {
    const menuId = this.editGuestMenuId();
    const tableId = this.editGuestTableId();
    this.busy.set(true);
    try {
      const fresh = await socialEventsApi(this.api).changeOwnGuest(this.id(), guest.id, {
        menuId: menuId === '' ? null : Number(menuId),
        tableId: tableId === '' ? null : Number(tableId),
      });
      this.detail.value.set(fresh);
      this.editingGuest.set(null);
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
    } finally {
      this.busy.set(false);
    }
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
    } finally {
      this.busy.set(false);
    }
  }
}
