import { LoadError } from '../../../shared/ui/load-error';
import { Component, ErrorHandler, computed, inject, input, resource, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorLockFill } from '@ng-icons/phosphor-icons/fill';
import { lucideChevronRight, lucidePlus, lucideUserMinus } from '@ng-icons/lucide';
import { HlmButtonImports } from '@ui/button';
import { HlmCardImports } from '@ui/card';
import { HlmSpinner } from '@ui/spinner';
import { ApiClient, ApiError } from '../../../core/api/api-client';
import {
  AdminSocialRegistrationDto,
  SocialEventAdminDto,
  SocialEventRequest,
  SocialRegisterRequest,
  UserOptionDto,
  socialEventAdminApi,
} from '../../../core/api/generated';
import { ConfirmService } from '../../../core/feedback/confirm.service';
import { Notify } from '../../../core/feedback/notify';
import { formatDate } from '../../../core/format/dates';
import { I18n } from '../../../core/i18n/i18n';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { BackLink } from '../../../shared/ui/back-link';
import { Badge } from '../../../shared/ui/badge';
import { Page, PageHeader } from '../../../shared/ui/page';
import { MemberPicker } from '../member-picker/member-picker';
import { SocialChoiceFields } from '../../social-events/social-choice-fields';
import { SocialEventForm } from './social-event-form';

@Component({
  selector: 'app-social-event-admin-page',
  imports: [
    LoadError,
    RouterLink,
    NgIcon,
    HlmButtonImports,
    HlmCardImports,
    HlmSpinner,
    TranslatePipe,
    SocialEventForm,
    SocialChoiceFields,
    MemberPicker,
    BackLink,
    Badge,
    Page,
    PageHeader,
  ],
  providers: [provideIcons({ lucideChevronRight, phosphorLockFill, lucidePlus, lucideUserMinus })],
  template: `
    @if (detail.hasValue()) {
      @let d = detail.value();
      <div appPage>
        <app-back-link [link]="backUrl()" />
        <app-page-header [title]="d.event.name" [subtitle]="formatDate(d.event.date)">
          <div meta class="flex flex-wrap gap-2 empty:hidden">
            @if (d.event.isLocked) {
              <span appBadge variant="secondary" size="lg"><ng-icon name="phosphorLockFill" size="16" aria-hidden="true" />{{ 'events.locked' | t }}</span>
            }
          </div>
          <button hlmBtn variant="outline" size="sm" type="button" [disabled]="busy()" (click)="toggleLock(d)">
            {{ (d.event.isLocked ? 'social_events.unlock' : 'social_events.lock') | t }}
          </button>
        </app-page-header>


        <!-- Registrations first (C2): adding a member on top; the dinner form collapsed below -->
        <section hlmCard data-add-member>
          <div hlmCardHeader><h2 hlmCardTitle>{{ 'events.add_member' | t }}</h2></div>
          <div hlmCardContent>
            <app-member-picker [users]="d.availableUsers" [(selected)]="selected">
              <app-social-choice-fields
                idPrefix="add"
                [starters]="d.starterOptions"
                [menus]="d.menuOptions"
                [tables]="d.tableOptions"
                [(starterId)]="addStarterId"
                [(menuId)]="addMenuId"
                [(tableId)]="addTableId"
              />
              <button hlmBtn type="button" [disabled]="busy() || !choiceComplete(d, addMenuId(), addStarterId())" (click)="registerMember(d, selected()!)">
                {{ 'social_events.register' | t }}
              </button>
            </app-member-picker>
          </div>
        </section>

        <section hlmCard data-participants>
          <div hlmCardHeader>
            <h2 hlmCardTitle>{{ 'social_events.participants' | t }} ({{ d.registrations.length }})</h2>
            <a hlmCardAction hlmBtn variant="outline" size="sm" [routerLink]="['/social-events', d.event.id, 'guests', 'new']">
              <ng-icon name="lucidePlus" />{{ 'social_events.add_guest' | t }}
            </a>
          </div>
          <div hlmCardContent>
            @if (d.registrations.length === 0) {
              <p class="text-muted-foreground">{{ 'events.no_participants' | t }}</p>
            } @else {
              <ul class="divide-y">
                @for (r of d.registrations; track r.id) {
                  <li data-participant class="flex items-center gap-2 py-1.5">
                    <div class="flex min-w-0 flex-1 flex-col pt-[0.3em]">
                      <div class="flex flex-wrap items-center gap-x-2">
                        <span class="font-medium">{{ r.name }}</span>
                        @if (r.isGuest) {
                          <span appBadge variant="outline">{{ 'guests.guest' | t }}</span>
                        }
                        @if (r.guestOf) {
                          <span data-guest-of class="text-sm text-muted-foreground">{{ 'social_events.guest_of' | t: { name: r.guestOf } }}</span>
                        }
                      </div>
                      @if (editing() === r.id) {
                        <div data-edit-choice class="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center">
                          <app-social-choice-fields
                            idPrefix="edit"
                            [starters]="d.starterOptions"
                            [menus]="d.menuOptions"
                            [tables]="d.tableOptions"
                            [ownTableId]="r.tableId"
                            [(starterId)]="editStarterId"
                            [(menuId)]="editMenuId"
                            [(tableId)]="editTableId"
                          />
                          <div class="flex items-center gap-1">
                            <button hlmBtn size="sm" type="button" [disabled]="busy() || !choiceComplete(d, editMenuId(), editStarterId())" (click)="saveChoice(d, r)">
                              {{ 'social_events.save' | t }}
                            </button>
                            <button hlmBtn variant="outline" size="sm" type="button" (click)="editing.set(null)">
                              {{ 'actions.cancel' | t }}
                            </button>
                          </div>
                        </div>
                      } @else {
                        <span class="text-sm text-muted-foreground">
                          {{ r.tableNumber === null ? ('social_events.libero' | t) : ('social_events.table_number' | t: { number: r.tableNumber }) }}@if (r.starterName) { · {{ r.starterName }} }@if (r.menuName) { · {{ r.menuName }} }
                        </span>
                      }
                    </div>
                    @if (editing() === null) {
                      <div class="flex shrink-0 gap-1">
                        <button hlmBtn variant="outline" size="sm" type="button" [disabled]="busy()" (click)="startEditing(r)">
                          {{ 'social_events.change' | t }}
                        </button>
                        <button
                          hlmBtn
                          variant="ghost"
                          size="icon-sm"
                          type="button"
                          class="text-destructive hover:text-destructive"
                          [attr.aria-label]="'social_events.unregister' | t"
                          [attr.title]="'social_events.unregister' | t"
                          [disabled]="busy()"
                          (click)="removeRegistration(d, r)"
                        >
                          <ng-icon name="lucideUserMinus" />
                        </button>
                      </div>
                    }
                  </li>
                }
              </ul>
            }
          </div>
        </section>


        <details data-edit-event class="group rounded-xl bg-card shadow-[0_1px_3px_rgb(30_40_10/0.08),0_6px_20px_rgb(30_40_10/0.08)] ring-1 ring-foreground/5" [open]="formError() !== null">
          <summary class="flex cursor-pointer list-none items-center gap-2 p-4 text-lg font-semibold select-none [&::-webkit-details-marker]:hidden">
            <ng-icon name="lucideChevronRight" class="transition-transform group-open:rotate-90" aria-hidden="true" />
            <span class="pt-[0.3em]">{{ 'social_events.edit_event' | t }}</span>
          </summary>
          <div class="px-4 pb-4">
            <app-social-event-form
                [initial]="formInitial()"
                [tournamentId]="d.event.tournamentId"
                [error]="formError()"
                [busy]="busy()"
                (save)="saveEvent($event)"
              />
          </div>
        </details>

        <!-- Deleting lives here, far from "Sperren" (C3) -->
        <section data-danger-zone class="flex flex-col gap-3 rounded-xl border border-destructive/30 p-4 sm:flex-row sm:items-center">
          <div class="flex-1">
            <h2 class="text-lg font-semibold">{{ 'social_events.delete_event' | t }}</h2>
            <p class="text-muted-foreground">{{ 'social_events.delete_event_hint' | t }}</p>
          </div>
          <button hlmBtn variant="destructive" type="button" class="w-full sm:w-auto" [disabled]="busy()" (click)="deleteEvent(d)">
            {{ 'social_events.delete' | t }}
          </button>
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
export class SocialEventAdminPage {
  /** From the route (withComponentInputBinding). */
  readonly id = input.required<string>();

  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(Notify);
  private readonly i18n = inject(I18n);
  private readonly errorHandler = inject(ErrorHandler);

  protected readonly detail = resource({
    params: () => this.id(),
    loader: ({ params, abortSignal }) => socialEventAdminApi(this.api).show(params, { signal: abortSignal }),
  });

  protected readonly busy = signal(false);

  /** "Mitglied hinzufügen": the picked member and their menu/table ('' = none). */
  protected readonly selected = signal<UserOptionDto | null>(null);
  protected readonly addMenuId = signal('');
  protected readonly addStarterId = signal('');
  protected readonly addTableId = signal('');

  /** Registration whose menu/table is being changed, and the draft choice. */
  protected readonly editing = signal<number | null>(null);
  protected readonly editMenuId = signal('');
  protected readonly editStarterId = signal('');
  protected readonly editTableId = signal('');
  protected readonly formError = signal<ApiError | null>(null);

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
      date: d.event.date,
      description: d.description,
      registrationClose: d.registrationClose,
      menus: d.menus,
      starters: d.starters,
      tables: d.tables,
    };
  });

  protected readonly backUrl = computed(() => {
    const tournamentId = this.detail.hasValue() ? this.detail.value().event.tournamentId : null;
    return tournamentId === null ? '/' : `/events/${tournamentId}/admin`;
  });


  protected formatDate(value: string): string {
    return formatDate(value, this.i18n.locale());
  }

  protected async saveEvent(body: SocialEventRequest): Promise<void> {
    this.formError.set(null);
    await this.run(
      async () => {
        const fresh = await socialEventAdminApi(this.api).update(this.id(), body);
        this.notify.success('events.update_success');
        this.seedVersion.update((v) => v + 1);
        return fresh;
      },
      (error) => this.formError.set(error),
    );
  }

  protected async toggleLock(d: SocialEventAdminDto): Promise<void> {
    const locked = d.event.isLocked;
    if (!(await this.confirm.ask(this.i18n.t(locked ? 'social_events.unlock_confirm' : 'social_events.lock_confirm')))) {
      return;
    }
    await this.run(async () => {
      const api = socialEventAdminApi(this.api);
      const fresh = await (locked ? api.unlock(this.id()) : api.lock(this.id()));
      this.notify.success(locked ? 'events.unlock_success' : 'events.lock_success');
      return fresh;
    });
  }

  protected async deleteEvent(d: SocialEventAdminDto): Promise<void> {
    if (!(await this.confirm.ask(this.i18n.t('social_events.delete_confirm'), { danger: true }))) {
      return;
    }
    this.busy.set(true);
    try {
      await socialEventAdminApi(this.api).delete(this.id());
      this.notify.success('events.delete_success');
      await this.router.navigateByUrl(d.event.tournamentId === null ? '/' : `/events/${d.event.tournamentId}/admin`);
    } catch (error) {
      this.errorHandler.handleError(error);
    } finally {
      this.busy.set(false);
    }
  }

  /** A main course must be chosen when the event has menus, a starter when it has starters. */
  protected choiceComplete(d: SocialEventAdminDto, menuId: string, starterId: string): boolean {
    return (d.menuOptions.length === 0 || menuId !== '') && (d.starterOptions.length === 0 || starterId !== '');
  }

  protected async registerMember(d: SocialEventAdminDto, user: UserOptionDto): Promise<void> {
    if (!(await this.confirm.ask(this.i18n.t('auth.register_user', { username: user.displayName })))) {
      return;
    }
    await this.run(async () => {
      const fresh = await socialEventAdminApi(this.api).registerMember(d.event.id, user.id, this.body(this.addMenuId(), this.addTableId(), this.addStarterId()));
      this.selected.set(null);
      this.addMenuId.set('');
      this.addStarterId.set('');
      this.addTableId.set('');
      this.notify.success('events.registration_success');
      return fresh;
    });
  }

  protected startEditing(r: AdminSocialRegistrationDto): void {
    this.editMenuId.set(r.menuId === null ? '' : String(r.menuId));
    this.editStarterId.set(r.starterId === null ? '' : String(r.starterId));
    this.editTableId.set(r.tableId === null ? '' : String(r.tableId));
    this.editing.set(r.id);
  }

  protected async saveChoice(d: SocialEventAdminDto, r: AdminSocialRegistrationDto): Promise<void> {
    await this.run(async () => {
      const fresh = await socialEventAdminApi(this.api).changeRegistration(d.event.id, r.id, this.body(this.editMenuId(), this.editTableId(), this.editStarterId()));
      this.editing.set(null);
      this.notify.success('events.update_success');
      return fresh;
    });
  }

  private body(menuId: string, tableId: string, starterId: string): SocialRegisterRequest {
    return {
      starterId: starterId === '' ? null : Number(starterId),
      menuId: menuId === '' ? null : Number(menuId),
      tableId: tableId === '' ? null : Number(tableId),
    };
  }

  protected async removeRegistration(d: SocialEventAdminDto, r: AdminSocialRegistrationDto): Promise<void> {
    // A member's guests leave with them (the server removes them too), so the dialog names them.
    const guests = r.isGuest ? [] : d.registrations.filter((g) => g.guestOf === r.name).map((g) => g.name);
    const message =
      guests.length > 0
        ? this.i18n.t('social_events.remove_with_guests_confirm', { name: r.name, names: guests.join(', ') })
        : this.i18n.t('events.unregister_user_confirm', { name: r.name });
    if (!(await this.confirm.ask(message, { danger: true }))) {
      return;
    }
    await this.run(async () => {
      const fresh = await socialEventAdminApi(this.api).deleteRegistration(d.event.id, r.id);
      this.notify.success('events.unregistration_success');
      return fresh;
    });
  }

  /**
   * Runs a mutation and writes the returned DTO back. 422s go to `onInvalid` when given; every other error
   * (e.g. 409 with params) goes to the global error handler, which shows it as a toast.
   */
  private async run(action: () => Promise<SocialEventAdminDto>, onInvalid?: (error: ApiError) => void): Promise<void> {
    this.busy.set(true);
    try {
      this.detail.value.set(await action());
    } catch (error) {
      if (onInvalid && error instanceof ApiError && error.status === 422) {
        onInvalid(error);
        return;
      }
      this.errorHandler.handleError(error);
    } finally {
      this.busy.set(false);
    }
  }
}
