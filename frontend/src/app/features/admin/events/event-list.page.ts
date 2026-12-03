import { LoadError } from '../../../shared/ui/load-error';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorLockFill } from '@ng-icons/phosphor-icons/fill';
import { lucideChevronRight, lucidePlus, lucideX } from '@ng-icons/lucide';
import { HlmButtonImports } from '@ui/button';
import { HlmInputImports } from '@ui/input';
import { HlmSpinner } from '@ui/spinner';
import { ApiClient } from '../../../core/api/api-client';
import { EventSummaryDto, eventAdminApi } from '../../../core/api/generated';
import { ConfirmService } from '../../../core/feedback/confirm.service';
import { Features, FeatureSwitch } from '../../../core/flavor/flavor';
import { Notify } from '../../../core/feedback/notify';
import { formatDate, parseApiDate, toApiDate } from '../../../core/format/dates';
import { I18n } from '../../../core/i18n/i18n';
import { ChoicePipe } from '../../../core/i18n/choice.pipe';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { Page, PageHeader } from '../../../shared/ui/page';
import { CHECKBOX_CLASSES, CHECKBOX_LABEL_CLASSES, ROW_CHECKBOX_CLASSES } from '../../../shared/forms/checkbox';

type StatusKind = 'open' | 'almost' | 'full' | 'locked';
type FilterKey = 'all' | 'almost' | 'full' | 'waitlist' | 'locked';

type BulkField = 'description' | 'startTime' | 'location' | 'handicapRelevant';

/** The details the admin list can change for several tournaments at once, with their label and feature switch. */
const BULK_FIELDS: { key: BulkField; label: string; feature: FeatureSwitch }[] = [
  { key: 'description', label: 'events.description', feature: 'description' },
  { key: 'startTime', label: 'events.start_time', feature: 'eventFacts' },
  { key: 'location', label: 'events.location', feature: 'eventFacts' },
  { key: 'handicapRelevant', label: 'events.handicap_relevant', feature: 'eventFacts' },
];

function bulkValue(e: EventSummaryDto, field: BulkField): string | boolean {
  return field === 'handicapRelevant' ? e.handicapRelevant : (e[field] ?? '').trim();
}

@Component({
  selector: 'app-event-list-page',
  imports: [LoadError, NgTemplateOutlet, RouterLink, NgIcon, HlmButtonImports, HlmInputImports, HlmSpinner, TranslatePipe, ChoicePipe, Page, PageHeader],
  providers: [provideIcons({ lucideChevronRight, lucidePlus, lucideX, phosphorLockFill })],
  template: `
    <div appPage width="wide">
      <app-page-header [title]="'events.title' | t">
        <a hlmBtn size="sm" routerLink="/events/new"><ng-icon name="lucidePlus" />{{ 'events.add' | t }}</a>
        <a hlmBtn variant="outline" size="sm" routerLink="/events/bulk/new">{{ 'events.bulk_create' | t }}</a>
      </app-page-header>

      @if (events.hasValue()) {
        <ng-template #list let-rows>
          <!-- below sm every row is a compact stacked card; sm and up: a white table panel. Rows show states only
               (C1/C5) – locking and deleting happen via the selection bar or on the tournament's admin page -->
          <div class="sm:overflow-hidden sm:rounded-lg sm:border sm:border-border sm:bg-background sm:shadow-xs">
          <table class="block w-full text-sm sm:table">
            <thead class="hidden sm:table-header-group">
              <tr class="border-b border-border bg-muted/60 text-left text-xs text-muted-foreground">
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
                <th class="pt-3.5 pb-2 pr-2 pl-4 font-medium">{{ 'events.date' | t }}</th>
                <th class="px-2 pt-3.5 pb-2 font-medium">{{ 'events.name' | t }}</th>
                <th class="px-2 pt-3.5 pb-2 text-right font-medium">{{ 'events.occupancy' | t }}</th>
                <th class="pt-3.5 pr-4 pb-2 pl-2 font-medium">{{ 'events.status' | t }}</th>
              </tr>
            </thead>
            <tbody class="flex flex-col gap-2 sm:table-row-group">
              @for (e of rows; track e.id) {
                @let st = status(e);
                <tr
                  data-event-row
                  class="relative block cursor-pointer rounded-lg border bg-card py-2 pr-3 pl-11 hover:bg-muted/50 sm:table-row sm:rounded-none sm:border-0 sm:border-b sm:bg-transparent sm:p-0 sm:last:border-b-0"
                  [class.bg-primary/5]="isSelected(e)"
                  (click)="open(e)"
                >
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
                  <td class="block text-xs text-muted-foreground sm:table-cell sm:py-2.5 sm:pr-2 sm:pl-4 sm:text-sm sm:whitespace-nowrap">{{ formatDate(e.date) }}</td>
                  <td class="block font-medium sm:table-cell sm:px-2 sm:py-2.5">
                    <a class="hover:underline" [routerLink]="['/events', e.id, 'admin']" (click)="$event.stopPropagation()">{{ e.name }}</a>
                    <!-- The linked dinner, one tap away (C7) -->
                    @if (e.socialEventId !== null) {
                      <a
                        data-dinner-link
                        class="mt-1 flex w-fit items-center gap-1 rounded-full bg-[var(--social-light)] px-2.5 pt-[0.3em] pb-0.5 text-xs font-semibold text-[var(--social)] hover:underline"
                        [routerLink]="['/social-events', e.socialEventId, 'admin']"
                        (click)="$event.stopPropagation()"
                      >
                        {{ 'events.dinner' | t }}
                      </a>
                    }
                  </td>
                  <td data-occupancy class="inline text-sm tabular-nums sm:table-cell sm:px-2 sm:py-2.5 sm:text-right sm:whitespace-nowrap">
                    {{ e.joined }} / {{ e.capacity }}
                  </td>
                  <td class="ml-2 inline sm:ml-0 sm:table-cell sm:py-2 sm:pr-4 sm:pl-2">
                    <span data-status-chip [attr.data-status]="st.kind" class="inline-flex h-6 items-center gap-1 rounded-full px-2.5 pt-[0.3em] text-xs leading-none font-semibold whitespace-nowrap" [class]="chipClasses[st.kind]">
                      @if (st.kind === 'locked') {
                        <ng-icon name="phosphorLockFill" size="12" class="-mt-[0.3em]" aria-hidden="true" />
                      }
                      {{ st.label }}
                    </span>
                  </td>
                </tr>
              }
            </tbody>
          </table>
          </div>
        </ng-template>

        @if (selectedEvents().length > 0) {
          <!-- Desktop: sticky above the list; phones: fixed at the bottom (the green bar is sticky at the top) -->
          <div
            data-selection-bar
            class="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border bg-background p-2 pl-3 shadow-sm max-sm:fixed max-sm:inset-x-0 max-sm:top-auto max-sm:bottom-0 max-sm:z-30 max-sm:rounded-none max-sm:border-x-0 max-sm:border-b-0 max-sm:pb-[calc(0.5rem+env(safe-area-inset-bottom))] max-sm:shadow-[0_-4px_16px_rgba(0,0,0,0.08)]"
          >
            <span class="pt-[0.3em] text-sm font-medium sm:flex-1">{{ 'events.selected_count' | tc: selectedEvents().length }}</span>
            @if (!editingDescription()) {
              @if (selectable()) {
                <button hlmBtn size="sm" type="button" data-bulk-edit (click)="startDescription()">{{ 'events.bulk_edit' | t }}</button>
              }
              <button hlmBtn variant="outline" size="sm" type="button" data-bulk-lock [disabled]="bulkBusy()" (click)="bulkLock()">
                {{ (allSelectedLocked() ? 'events.bulk_unlock' : 'events.bulk_lock') | t }}
              </button>
              <button hlmBtn variant="destructive" size="sm" type="button" data-bulk-delete [disabled]="bulkBusy()" (click)="bulkDelete()">
                {{ 'events.bulk_delete' | t }}
              </button>
            }
            <button hlmBtn variant="outline" size="sm" type="button" (click)="clearSelection()">{{ 'events.clear_selection' | t }}</button>
          </div>
          @if (editingDescription()) {
            <section data-description-panel class="flex flex-col gap-3 rounded-lg border bg-background p-3 shadow-xs">
              <h2 class="text-sm font-medium">{{ 'events.bulk_edit_title' | tc: selectedEvents().length }}</h2>
              @if (fields().length > 1) {
                <!-- One detail at a time: fixing the start can't overwrite the course by accident -->
                <fieldset data-bulk-fields class="flex flex-col gap-1">
                  <legend class="mb-1 text-sm text-muted-foreground">{{ 'events.bulk_edit_what' | t }}</legend>
                  <div class="flex flex-wrap gap-x-5">
                    @for (f of fields(); track f.key) {
                      <label [class]="checkboxLabelClasses">
                        <input type="radio" name="bulk-field" [class]="checkboxClasses" [value]="f.key" [checked]="field() === f.key" (change)="chooseField(f.key)" />
                        {{ f.label | t }}
                      </label>
                    }
                  </div>
                </fieldset>
              }
              <!-- The selection as chips; ✕ takes one tournament out (C4) -->
              <ul data-selected-chips class="flex flex-wrap gap-2">
                @for (e of selectedEvents(); track e.id) {
                  <li class="inline-flex h-9 items-center gap-1 rounded-full border bg-muted/40 pr-1 pl-3 text-sm">
                    <span class="pt-[0.3em]">{{ formatDate(e.date) }} · {{ e.name }}</span>
                    <button
                      type="button"
                      data-unselect
                      class="inline-flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                      [attr.aria-label]="'events.unselect' | t: { name: e.name }"
                      [attr.title]="'events.unselect' | t: { name: e.name }"
                      (click)="toggleSelected(e, false)"
                    >
                      <ng-icon name="lucideX" size="16" aria-hidden="true" />
                    </button>
                  </li>
                }
              </ul>
              @if (differing().length > 0) {
                <div data-description-warning role="alert" class="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-sm text-destructive">
                  {{ 'events.bulk_edit_differs' | t: { name: selectedEvents()[0].name } }}
                  <ul class="mt-1 list-disc pl-5">
                    @for (e of differing(); track e.id) {
                      <li>{{ formatDate(e.date) }} · {{ e.name }}</li>
                    }
                  </ul>
                </div>
              }
              @switch (field()) {
                @case ('description') {
                  <textarea
                    hlmInput
                    id="bulk-description"
                    rows="5"
                    class="h-auto"
                    [attr.aria-label]="'events.description' | t"
                    [value]="descriptionDraft()"
                    aria-describedby="description-hint"
                    (input)="descriptionDraft.set($any($event.target).value)"
                  ></textarea>
                  <p data-description-hint id="description-hint" class="text-sm text-muted-foreground">{{ 'events.description_hint' | t }}</p>
                }
                @case ('handicapRelevant') {
                  <div data-bulk-flag class="flex flex-col">
                    <label [class]="checkboxLabelClasses">
                      <input type="radio" name="bulk-flag" [class]="checkboxClasses" [checked]="flagDraft()" (change)="flagDraft.set(true)" />
                      {{ 'events.handicap_relevant' | t }}
                    </label>
                    <label [class]="checkboxLabelClasses">
                      <input type="radio" name="bulk-flag" [class]="checkboxClasses" [checked]="!flagDraft()" (change)="flagDraft.set(false)" />
                      {{ 'events.handicap_not_relevant' | t }}
                    </label>
                  </div>
                }
                @default {
                  <input
                    hlmInput
                    id="bulk-value"
                    [attr.aria-label]="fieldLabel() | t"
                    aria-describedby="bulk-value-hint"
                    [value]="descriptionDraft()"
                    (input)="descriptionDraft.set($any($event.target).value)"
                  />
                  <p id="bulk-value-hint" class="text-sm text-muted-foreground">
                    {{ (field() === 'startTime' ? 'events.start_time_hint' : 'events.location_hint') | t }} · {{ 'events.bulk_edit_empty_hint' | t }}
                  </p>
                }
              }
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
            <!-- Filters with counts (C5): where are full tournaments, waiting lists, locked ones -->
            <div data-filters class="flex flex-wrap gap-2" role="group">
              @for (f of filters(); track f.key) {
                <button
                  type="button"
                  [attr.data-filter]="f.key"
                  class="inline-flex h-9 items-center gap-1.5 rounded-full border px-3 pt-[0.3em] text-sm font-medium"
                  [class]="filter() === f.key ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:bg-muted'"
                  [attr.aria-pressed]="filter() === f.key"
                  (click)="filter.set(f.key)"
                >
                  {{ f.label | t }} <span class="tabular-nums opacity-80">{{ f.count }}</span>
                </button>
              }
            </div>
            <!-- Weekday filter: e.g. all Thursday tournaments, then "Alle auswählen" + "Beschreibung ändern" -->
            @if (weekdays().length > 1) {
              <div data-weekdays class="flex flex-wrap gap-2" role="group">
                <button
                  type="button"
                  data-weekday="all"
                  class="inline-flex h-9 items-center rounded-full border px-3 pt-[0.3em] text-sm font-medium"
                  [class]="weekday() === null ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:bg-muted'"
                  [attr.aria-pressed]="weekday() === null"
                  (click)="weekday.set(null)"
                >
                  {{ 'events.filter_all_days' | t }}
                </button>
                @for (w of weekdays(); track w.day) {
                  <button
                    type="button"
                    [attr.data-weekday]="w.day"
                    class="inline-flex h-9 items-center gap-1.5 rounded-full border px-3 pt-[0.3em] text-sm font-medium"
                    [class]="weekday() === w.day ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:bg-muted'"
                    [attr.aria-pressed]="weekday() === w.day"
                    (click)="weekday.set(w.day)"
                  >
                    {{ w.label }} <span class="tabular-nums opacity-80">{{ w.count }}</span>
                  </button>
                }
              </div>
            }
            @if (filteredUpcoming().length > 0) {
              <ng-container *ngTemplateOutlet="list; context: { $implicit: filteredUpcoming() }" />
            } @else {
              <p class="text-muted-foreground">{{ 'events.no_filter_match' | t }}</p>
            }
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

  /** State of a tournament as one chip (C5): locked, full (+ waiting list), almost full (≤ 10 %, at least 2 free), open. */
  protected status(e: EventSummaryDto): { kind: StatusKind; label: string } {
    if (e.isLocked) {
      return { kind: 'locked', label: this.i18n.t('events.locked') };
    }
    if (e.available <= 0) {
      const full = this.i18n.t('events.status_full');
      return { kind: 'full', label: e.waitlist > 0 ? `${full} · ${this.i18n.t('events.status_chip_waitlist', { count: e.waitlist })}` : full };
    }
    if (e.available <= Math.max(2, Math.floor(e.capacity * 0.1))) {
      return { kind: 'almost', label: this.i18n.choice('events.status_almost_full', e.available) };
    }
    return { kind: 'open', label: this.i18n.t('events.status_open') };
  }

  protected readonly chipClasses: Record<StatusKind, string> = {
    open: 'bg-[var(--primary-light)] text-primary',
    almost: 'bg-amber-100 text-amber-900',
    full: 'bg-destructive/10 text-destructive',
    locked: 'bg-muted text-muted-foreground',
  };

  /** Filter chips over the upcoming tournaments. */
  protected readonly filter = signal<FilterKey>('all');
  private matches(e: EventSummaryDto, key: FilterKey): boolean {
    const kind = this.status(e).kind;
    switch (key) {
      case 'almost':
        return kind === 'almost';
      case 'full':
        return kind === 'full';
      case 'waitlist':
        return e.waitlist > 0;
      case 'locked':
        return kind === 'locked';
      default:
        return true;
    }
  }
  protected readonly filters = computed(() =>
    (
      [
        ['all', 'events.filter_all'],
        ['almost', 'events.filter_almost_full'],
        ['full', 'events.filter_full'],
        ['waitlist', 'events.filter_waitlist'],
        ['locked', 'events.filter_locked'],
      ] as const
    )
      .map(([key, label]) => ({ key, label, count: this.upcoming().filter((e) => this.matches(e, key)).length }))
      .filter((f) => f.key === 'all' || f.count > 0),
  );
  /** Weekday filter (0 = Sunday … 6 = Saturday, null = all), combined with the status filter. */
  protected readonly weekday = signal<number | null>(null);
  private dayOf(e: EventSummaryDto): number {
    return parseApiDate(e.date).getDay();
  }
  protected readonly weekdays = computed(() => {
    const counts = new Map<number, number>();
    for (const e of this.upcoming()) {
      counts.set(this.dayOf(e), (counts.get(this.dayOf(e)) ?? 0) + 1);
    }
    const name = new Intl.DateTimeFormat(this.i18n.locale(), { weekday: 'long' });
    return [...counts.entries()]
      .sort(([a], [b]) => ((a + 6) % 7) - ((b + 6) % 7))
      .map(([day, count]) => ({ day, count, label: name.format(new Date(2024, 0, 7 + day)) }));
  });
  protected readonly filteredUpcoming = computed(() =>
    this.upcoming().filter((e) => this.matches(e, this.filter()) && (this.weekday() === null || this.dayOf(e) === this.weekday())),
  );

  /** Bulk lock/unlock and delete for the selection (C1/C3): no per-row icons any more. */
  protected readonly bulkBusy = signal(false);
  protected readonly allSelectedLocked = computed(() => {
    const selected = this.selectedEvents();
    return selected.length > 0 && selected.every((e) => e.manuallyLocked);
  });

  protected async bulkLock(): Promise<void> {
    const unlock = this.allSelectedLocked();
    const targets = this.selectedEvents().filter((e) => e.manuallyLocked === unlock);
    this.bulkBusy.set(true);
    try {
      const admin = eventAdminApi(this.api);
      for (const e of targets) {
        const result = unlock ? await admin.unlock(e.id) : await admin.lock(e.id);
        this.events.update((list) => list?.map((x) => (x.id === e.id ? result.event : x)));
      }
      this.notify.successCount(unlock ? 'events.bulk_unlock_success' : 'events.bulk_lock_success', targets.length);
    } finally {
      this.bulkBusy.set(false);
    }
  }

  protected async bulkDelete(): Promise<void> {
    const selected = this.selectedEvents();
    const message = this.i18n.choice('events.bulk_delete_confirm', selected.length, {
      names: selected.map((e) => `${this.formatDate(e.date)} ${e.name}`).join(', '),
    });
    if (!(await this.confirm.ask(message, { danger: true }))) {
      return;
    }
    this.bulkBusy.set(true);
    try {
      for (const e of selected) {
        await eventAdminApi(this.api).delete(e.id);
      }
      this.notify.successCount('events.bulk_delete_success', selected.length);
      this.clearSelection();
      this.events.reload();
    } finally {
      this.bulkBusy.set(false);
    }
  }

  /**
   * Selection for the bulk description edit (only where the flavour has descriptions). Ids, so a reload
   * keeps the selection; `selectedEvents` follows the list order (date).
   */
  protected readonly selectable = computed(() => this.features.has('description') || this.features.has('eventFacts'));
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

  /**
   * Bulk "Ändern": one detail of the selected tournaments at once (description; with eventFacts also start, course,
   * "Vorgabewirksam"). Starts with the first selected tournament's value, which then replaces all of them.
   */
  protected readonly editingDescription = signal(false);
  protected readonly field = signal<BulkField>('description');
  /** Text value (description, start, course). */
  protected readonly descriptionDraft = signal('');
  /** Yes/no value ("Vorgabewirksam"). */
  protected readonly flagDraft = signal(true);
  protected readonly savingDescription = signal(false);
  protected readonly checkboxClasses = CHECKBOX_CLASSES;
  protected readonly checkboxLabelClasses = CHECKBOX_LABEL_CLASSES;
  protected readonly fields = computed(() =>
    BULK_FIELDS.filter((f) => this.features.has(f.feature)),
  );
  protected readonly fieldLabel = computed(() => BULK_FIELDS.find((f) => f.key === this.field())!.label);
  /** Selected tournaments whose current value differs from the first one's (their own value would be lost). */
  protected readonly differing = computed(() => {
    const [first, ...rest] = this.selectedEvents();
    const field = this.field();
    return first ? rest.filter((e) => bulkValue(e, field) !== bulkValue(first, field)) : [];
  });

  protected startDescription(): void {
    this.chooseField(this.fields()[0]?.key ?? 'description');
    this.editingDescription.set(true);
  }

  protected chooseField(field: BulkField): void {
    this.field.set(field);
    const first = this.selectedEvents()[0];
    if (field === 'handicapRelevant') {
      this.flagDraft.set(first?.handicapRelevant ?? true);
    } else {
      this.descriptionDraft.set(first ? String(bulkValue(first, field)) : '');
    }
  }

  protected async saveDescription(): Promise<void> {
    const selected = this.selectedEvents();
    const differing = this.differing();
    const field = this.field();
    let message = this.i18n.choice('events.bulk_edit_confirm', selected.length).replace(':field', this.i18n.t(this.fieldLabel()));
    if (differing.length > 0) {
      message += ' ' + this.i18n.t('events.bulk_edit_confirm_differs', { names: differing.map((e) => e.name).join(', ') });
    }
    if (!(await this.confirm.ask(message, { danger: differing.length > 0 }))) {
      return;
    }
    this.savingDescription.set(true);
    try {
      const list = await eventAdminApi(this.api).setDetails({
        eventIds: selected.map((e) => e.id),
        field,
        value: field === 'handicapRelevant' ? null : this.descriptionDraft().trim() || null,
        flag: field === 'handicapRelevant' ? this.flagDraft() : null,
      });
      this.events.set(list);
      this.notify.success('events.bulk_edit_success');
      this.clearSelection();
    } finally {
      this.savingDescription.set(false);
    }
  }

}
