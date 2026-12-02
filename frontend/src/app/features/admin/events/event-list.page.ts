import { LoadError } from '../../../shared/ui/load-error';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorLockFill } from '@ng-icons/phosphor-icons/fill';
import { lucideChevronRight, lucideLock, lucideLockOpen, lucidePlus, lucideTrash2 } from '@ng-icons/lucide';
import { HlmButtonImports } from '@ui/button';
import { HlmInputImports } from '@ui/input';
import { HlmSpinner } from '@ui/spinner';
import { ApiClient } from '../../../core/api/api-client';
import { EventSummaryDto, eventAdminApi } from '../../../core/api/generated';
import { ConfirmService } from '../../../core/feedback/confirm.service';
import { Features } from '../../../core/flavor/flavor';
import { Notify } from '../../../core/feedback/notify';
import { formatDate, toApiDate } from '../../../core/format/dates';
import { I18n } from '../../../core/i18n/i18n';
import { ChoicePipe } from '../../../core/i18n/choice.pipe';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { Page, PageHeader } from '../../../shared/ui/page';
import { ROW_CHECKBOX_CLASSES } from '../../../shared/forms/checkbox';

@Component({
  selector: 'app-event-list-page',
  imports: [LoadError, NgTemplateOutlet, RouterLink, NgIcon, HlmButtonImports, HlmInputImports, HlmSpinner, TranslatePipe, ChoicePipe, Page, PageHeader],
  providers: [provideIcons({ lucideChevronRight, lucidePlus, lucideTrash2, lucideLock, lucideLockOpen, phosphorLockFill })],
  template: `
    <div appPage width="wide">
      <app-page-header [title]="'events.title' | t">
        <a hlmBtn size="sm" routerLink="/events/new"><ng-icon name="lucidePlus" />{{ 'events.add' | t }}</a>
        <a hlmBtn variant="outline" size="sm" routerLink="/events/bulk/new">{{ 'events.bulk_create' | t }}</a>
      </app-page-header>

      @if (events.hasValue()) {
        <ng-template #list let-rows>
          <!-- below sm every row is a compact stacked card -->
          <!-- sm and up: same white panel as the user list and the calendar -->
          <div class="sm:overflow-hidden sm:rounded-lg sm:border sm:border-border sm:bg-background sm:shadow-xs">
          <table class="block w-full text-sm sm:table">
            <thead class="hidden sm:table-header-group">
              <tr class="border-b border-border bg-muted/60 text-left text-xs text-muted-foreground">
                @if (selectable()) {
                  <th class="w-10 pt-3.5 pb-2 pl-4">
                    <input
                      type="checkbox"
                      data-select-all
                      [class]="rowCheckboxClasses"
                      [attr.aria-label]="'events.select_all' | t"
                      [checked]="allSelected(rows)"
                      (change)="selectAll(rows, $any($event.target).checked)"
                    />
                  </th>
                }
                <th class="pt-3.5 pb-2 pr-2 pl-4 font-medium">{{ 'events.date' | t }}</th>
                <th class="px-2 pt-3.5 pb-2 font-medium">{{ 'events.name' | t }}</th>
                <th class="px-2 pt-3.5 pb-2 text-right font-medium">{{ 'events.max_participants' | t }}</th>
                <th class="px-2 pt-3.5 pb-2 text-right font-medium">{{ 'events.registered' | t }}</th>
                <th class="px-2 pt-3.5 pb-2 text-right font-medium">{{ 'events.waitlist' | t }}</th>
                <th class="w-20 pt-3.5 pb-2 pr-3 pl-2"><span class="sr-only">{{ 'events.delete' | t }}</span></th>
              </tr>
            </thead>
            <tbody class="flex flex-col gap-2 sm:table-row-group">
              @for (e of rows; track e.id) {
                <tr
                  data-event-row
                  class="relative block cursor-pointer rounded-lg border bg-card py-2 pr-20 pl-3 hover:bg-muted/50 sm:table-row sm:rounded-none sm:border-0 sm:border-b sm:bg-transparent sm:p-0 sm:last:border-b-0"
                  [class.pl-11]="selectable()"
                  [class.bg-primary/5]="isSelected(e)"
                  (click)="open(e)"
                >
                  @if (selectable()) {
                    <!-- phones: checkbox on the left of the card; sm and up: its own column -->
                    <td class="absolute top-1/2 left-3 -translate-y-1/2 sm:static sm:table-cell sm:w-10 sm:translate-y-0 sm:py-2.5 sm:pl-4" (click)="$event.stopPropagation()">
                      <input
                        type="checkbox"
                        data-select
                        [class]="rowCheckboxClasses"
                        [attr.aria-label]="e.name"
                        [checked]="isSelected(e)"
                        (change)="toggleSelected(e, $any($event.target).checked)"
                      />
                    </td>
                  }
                  <td class="block text-xs text-muted-foreground sm:table-cell sm:py-2.5 sm:pr-2 sm:pl-4 sm:text-sm sm:whitespace-nowrap">{{ formatDate(e.date) }}</td>
                  <td class="block font-medium sm:table-cell sm:px-2 sm:py-2.5">
                    <a class="hover:underline" [routerLink]="['/events', e.id, 'admin']" (click)="$event.stopPropagation()">{{ e.name }}</a>
                    @if (e.isLocked) {
                      <!-- locked by hand, or registration deadline / date passed -->
                      <ng-icon data-locked name="phosphorLockFill" size="14" class="ml-1.5 align-[-2px] text-muted-foreground" [attr.aria-label]="'events.locked' | t" [attr.title]="'events.locked' | t" />
                    }
                  </td>
                  <td class="inline text-xs text-muted-foreground tabular-nums sm:table-cell sm:px-2 sm:py-2.5 sm:text-right sm:text-sm sm:text-foreground">
                    <span class="sm:hidden">{{ 'events.max_participants' | t }}: </span>{{ e.capacity }}
                  </td>
                  <td class="inline text-xs text-muted-foreground tabular-nums sm:table-cell sm:px-2 sm:py-2.5 sm:text-right sm:text-sm sm:text-foreground">
                    <span class="sm:hidden"> · {{ 'events.registered' | t }}: </span>{{ e.joined }}
                  </td>
                  <td class="inline text-xs text-muted-foreground tabular-nums sm:table-cell sm:px-2 sm:py-2.5 sm:text-right sm:text-sm sm:text-foreground">
                    <span class="sm:hidden"> · {{ 'events.waitlist' | t }}: </span>{{ e.waitlist }}
                  </td>
                  <td class="absolute top-1/2 right-1.5 -translate-y-1/2 flex gap-0.5 sm:static sm:table-cell sm:translate-y-0 sm:py-1 sm:pr-3 sm:pl-2 sm:text-right sm:whitespace-nowrap">
                    <button
                      hlmBtn
                      variant="ghost"
                      size="icon-sm"
                      type="button"
                      data-lock-toggle
                      [class]="e.manuallyLocked ? 'text-destructive' : 'text-muted-foreground hover:text-foreground'"
                      [attr.aria-label]="(e.manuallyLocked ? 'events.unlock' : 'events.lock') | t"
                      [attr.title]="(e.manuallyLocked ? 'events.unlock' : 'events.lock') | t"
                      [disabled]="busy() === e.id"
                      (click)="toggleLock($event, e)"
                    >
                      <ng-icon [name]="e.manuallyLocked ? 'lucideLock' : 'lucideLockOpen'" />
                    </button>
                    <button
                      hlmBtn
                      variant="ghost"
                      size="icon-sm"
                      type="button"
                      class="text-muted-foreground hover:text-destructive"
                      [attr.aria-label]="'events.delete' | t"
                      [attr.title]="'events.delete' | t"
                      (click)="remove($event, e)"
                    >
                      <ng-icon name="lucideTrash2" />
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
          </div>
        </ng-template>

        @if (selectedEvents().length > 0) {
          <div data-selection-bar class="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border bg-background p-2 pl-3 shadow-sm">
            <span class="pt-[0.3em] text-sm font-medium sm:flex-1">{{ 'events.selected_count' | tc: selectedEvents().length }}</span>
            @if (!editingDescription()) {
              <button hlmBtn size="sm" type="button" (click)="startDescription()">{{ 'events.bulk_description' | t }}</button>
            }
            <button hlmBtn variant="outline" size="sm" type="button" (click)="clearSelection()">{{ 'events.clear_selection' | t }}</button>
          </div>
          @if (editingDescription()) {
            <section data-description-panel class="flex flex-col gap-3 rounded-lg border bg-background p-3 shadow-xs">
              <h2 class="text-sm font-medium">{{ 'events.bulk_description_title' | tc: selectedEvents().length }}</h2>
              <ul class="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                @for (e of selectedEvents(); track e.id) {
                  <li>{{ formatDate(e.date) }} · {{ e.name }}</li>
                }
              </ul>
              @if (differing().length > 0) {
                <div data-description-warning role="alert" class="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-sm text-destructive">
                  {{ 'events.bulk_description_differs' | t: { name: selectedEvents()[0].name } }}
                  <ul class="mt-1 list-disc pl-5">
                    @for (e of differing(); track e.id) {
                      <li>{{ formatDate(e.date) }} · {{ e.name }}</li>
                    }
                  </ul>
                </div>
              }
              <textarea
                hlmInput
                id="bulk-description"
                rows="5"
                class="h-auto"
                [attr.aria-label]="'events.description' | t"
                [value]="descriptionDraft()"
                (input)="descriptionDraft.set($any($event.target).value)"
              ></textarea>
              <div class="flex flex-col gap-2 sm:flex-row-reverse">
                <button hlmBtn type="button" class="w-full sm:w-auto" [disabled]="savingDescription()" (click)="saveDescription()">
                  {{ 'events.bulk_description_apply' | tc: selectedEvents().length }}
                </button>
                <button hlmBtn variant="outline" type="button" class="w-full sm:w-auto" (click)="editingDescription.set(false)">{{ 'actions.cancel' | t }}</button>
              </div>
            </section>
          }
        }

        @if (upcoming().length > 0) {
          <section data-upcoming class="flex flex-col gap-2">
            <h2 class="text-sm font-medium text-muted-foreground">{{ 'events.upcoming_events' | t }} ({{ upcoming().length }})</h2>
            <ng-container *ngTemplateOutlet="list; context: { $implicit: upcoming() }" />
          </section>
        } @else {
          <p class="text-muted-foreground">{{ 'events.no_events' | t }}</p>
        }

        @if (past().length > 0) {
          <details data-past class="group flex flex-col gap-2">
            <summary class="flex cursor-pointer list-none items-center gap-1 text-sm font-medium text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
              <ng-icon name="lucideChevronRight" class="transition-transform group-open:rotate-90" aria-hidden="true" />
              <span class="pt-[0.3em]">{{ 'events.past_events' | t }} ({{ past().length }})</span>
            </summary>
            <div class="mt-2">
              <ng-container *ngTemplateOutlet="list; context: { $implicit: past() }" />
            </div>
          </details>
        }
      } @else if (events.error()) {
        <app-load-error [error]="events.error()" (retry)="events.reload()" />
      } @else {
        <div class="flex justify-center p-8"><hlm-spinner /></div>
      }
    </div>
  `,
})
export class EventListPage {
  protected readonly rowCheckboxClasses = ROW_CHECKBOX_CLASSES;
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly notify = inject(Notify);
  private readonly i18n = inject(I18n);
  private readonly features = inject(Features);

  protected readonly events = resource({
    loader: ({ abortSignal }) => eventAdminApi(this.api).index({ signal: abortSignal }),
  });

  /** Upcoming events (today included) oldest first, past events newest first. The API already sorts by date. */
  private readonly today = toApiDate(new Date());
  private readonly sorted = computed(() =>
    this.events.hasValue() ? [...this.events.value()].sort((a, b) => a.date.localeCompare(b.date)) : [],
  );
  protected readonly upcoming = computed(() => this.sorted().filter((e) => e.date >= this.today));
  protected readonly past = computed(() => this.sorted().filter((e) => e.date < this.today).reverse());

  protected formatDate(value: string): string {
    return formatDate(value, this.i18n.locale());
  }

  protected open(event: EventSummaryDto): void {
    void this.router.navigate(['/events', event.id, 'admin']);
  }

  /** Event id whose lock is being toggled (disables its button). */
  protected readonly busy = signal<number | null>(null);

  /** Quick lock/unlock: no confirmation (easy to undo); only the affected row is replaced. */
  protected async toggleLock(click: Event, event: EventSummaryDto): Promise<void> {
    click.stopPropagation();
    this.busy.set(event.id);
    try {
      const admin = eventAdminApi(this.api);
      const result = event.manuallyLocked ? await admin.unlock(event.id) : await admin.lock(event.id);
      this.events.update((list) => list?.map((e) => (e.id === event.id ? result.event : e)));
      this.notify.success(event.manuallyLocked ? 'events.unlock_success' : 'events.lock_success');
    } finally {
      this.busy.set(null);
    }
  }

  /**
   * Selection for the bulk description edit (only where the flavour has descriptions). Ids, so a reload
   * keeps the selection; `selectedEvents` follows the list order (date).
   */
  protected readonly selectable = computed(() => this.features.has('description'));
  private readonly selectedIds = signal<ReadonlySet<number>>(new Set());
  protected readonly selectedEvents = computed(() => this.sorted().filter((e) => this.selectedIds().has(e.id)));

  protected isSelected(event: EventSummaryDto): boolean {
    return this.selectedIds().has(event.id);
  }

  protected toggleSelected(event: EventSummaryDto, selected: boolean): void {
    this.selectedIds.update((ids) => {
      const next = new Set(ids);
      if (selected) {
        next.add(event.id);
      } else {
        next.delete(event.id);
      }
      return next;
    });
  }

  protected allSelected(rows: readonly EventSummaryDto[]): boolean {
    return rows.length > 0 && rows.every((e) => this.selectedIds().has(e.id));
  }

  protected selectAll(rows: readonly EventSummaryDto[], selected: boolean): void {
    this.selectedIds.update((ids) => {
      const next = new Set(ids);
      for (const e of rows) {
        if (selected) {
          next.add(e.id);
        } else {
          next.delete(e.id);
        }
      }
      return next;
    });
  }

  protected clearSelection(): void {
    this.selectedIds.set(new Set());
    this.editingDescription.set(false);
  }

  /** Bulk description: starts with the first selected tournament's text, which then replaces all of them. */
  protected readonly editingDescription = signal(false);
  protected readonly descriptionDraft = signal('');
  protected readonly savingDescription = signal(false);
  /** Selected tournaments whose current description differs from the first one's (their own text would be lost). */
  protected readonly differing = computed(() => {
    const [first, ...rest] = this.selectedEvents();
    const text = (e: EventSummaryDto) => (e.description ?? '').trim();
    return first ? rest.filter((e) => text(e) !== text(first)) : [];
  });

  protected startDescription(): void {
    this.descriptionDraft.set(this.selectedEvents()[0]?.description ?? '');
    this.editingDescription.set(true);
  }

  protected async saveDescription(): Promise<void> {
    const selected = this.selectedEvents();
    const differing = this.differing();
    let message = this.i18n.choice('events.bulk_description_confirm', selected.length);
    if (differing.length > 0) {
      message += ' ' + this.i18n.t('events.bulk_description_confirm_differs', { names: differing.map((e) => e.name).join(', ') });
    }
    if (!(await this.confirm.ask(message, { danger: differing.length > 0 }))) {
      return;
    }
    this.savingDescription.set(true);
    try {
      const list = await eventAdminApi(this.api).setDescriptions({
        eventIds: selected.map((e) => e.id),
        description: this.descriptionDraft().trim() || null,
      });
      this.events.set(list);
      this.notify.success('events.bulk_description_success');
      this.clearSelection();
    } finally {
      this.savingDescription.set(false);
    }
  }

  protected async remove(click: Event, event: EventSummaryDto): Promise<void> {
    click.stopPropagation();
    if (!(await this.confirm.ask(this.i18n.t('events.delete_confirm', { name: event.name }), { danger: true }))) {
      return;
    }
    await eventAdminApi(this.api).delete(event.id);
    this.notify.success('events.delete_success');
    this.events.reload();
  }
}
