import { Component, inject, input, linkedSignal, output } from '@angular/core';
import { Features } from '../../../core/flavor/flavor';
import { FormField, form, min, required, submit } from '@angular/forms/signals';
import { HlmButtonImports } from '@ui/button';
import { HlmInputImports } from '@ui/input';
import { HlmLabelImports } from '@ui/label';
import { ApiError } from '../../../core/api/api-client';
import { EventRequest, EventUpdateRequest } from '../../../core/api/generated';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { FieldError } from '../../../shared/forms/field-error';
import { CHECKBOX_CLASSES, CHECKBOX_LABEL_CLASSES } from '../../../shared/forms/checkbox';
import { SELECT_CLASSES } from '../../../shared/forms/select';

export interface EventFormValue {
  name: string;
  date: string;
  capacity: number | null;
  mixed: boolean;
  description: string | null;
  priceMembers: string | null;
  priceGuests: string | null;
  /** 'YYYY-MM-DDTHH:MM[:SS]' */
  registrationClose: string | null;
  /** Number of carts; null = the tournament offers none. */
  carts?: number | null;
  startTime?: string | null;
  location?: string | null;
  handicapRelevant?: boolean;
  /** Birdie pool holes (3, 4, 5); null = no pool. */
  birdiePar?: number | null;
  /** Link to the tournament's photos on the club site. */
  photosUrl?: string | null;
}

interface FormModel {
  name: string;
  date: string;
  capacity: number | null;
  mixed: boolean;
  description: string;
  priceMembers: string;
  priceGuests: string;
  registrationClose: string;
  carts: number | null;
  startTime: string;
  location: string;
  handicapRelevant: boolean;
  /** '' = no pool, '3' / '4' / '5' */
  birdiePar: string;
  photosUrl: string;
}

/** Presentational form shared by the create and administration pages. Emits `save` with the request body. */
@Component({
  selector: 'app-event-form',
  imports: [FormField, HlmButtonImports, HlmInputImports, HlmLabelImports, TranslatePipe, FieldError],
  template: `
    <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); send()">
      <div class="flex flex-col gap-2">
        <label hlmLabel for="name">{{ 'events.name' | t }} *</label>
        <input hlmInput id="name" [formField]="eventForm.name" />
        <app-field-error field="name" label="events.name" [error]="error()" [control]="eventForm.name()" />
      </div>
      @if (mode() === 'create') {
        <div class="flex flex-col gap-2">
          <label hlmLabel for="date">{{ 'events.date' | t }} *</label>
          <input hlmInput id="date" type="date" [formField]="eventForm.date" />
          <app-field-error field="date" label="events.date" [error]="error()" [control]="eventForm.date()" />
        </div>
      }
      <div class="flex flex-col gap-2">
        <label hlmLabel for="capacity">{{ 'events.max_participants' | t }} *</label>
        <input hlmInput id="capacity" type="number" inputmode="numeric" [formField]="eventForm.capacity" />
        <app-field-error field="capacity" label="events.max_participants" [error]="error()" [control]="eventForm.capacity()" />
      </div>
      <div class="flex flex-col gap-2">
        <label hlmLabel for="carts">{{ 'events.carts' | t }}</label>
        <input hlmInput id="carts" type="number" inputmode="numeric" class="sm:max-w-40" [formField]="eventForm.carts" />
        <p class="text-xs text-muted-foreground">{{ 'events.carts_hint' | t }}</p>
        <app-field-error field="carts" label="events.carts" [error]="error()" [control]="eventForm.carts()" />
      </div>
      @if (features.has('birdiePool')) {
        <!-- Which holes count; the rhythm (par 3 → 4 → 5) is set by bulk create, here it can be corrected -->
        <div class="flex flex-col gap-2">
          <label hlmLabel for="birdiePar">{{ 'events.birdie_pool' | t }}</label>
          <select id="birdiePar" [class]="selectClasses + ' sm:max-w-60'" [formField]="eventForm.birdiePar">
            <option value="">{{ 'events.birdie_none' | t }}</option>
            @for (par of [3, 4, 5]; track par) {
              <option [value]="'' + par">{{ 'events.birdie_holes' | t: { par } }}</option>
            }
          </select>
          <app-field-error field="birdiePar" label="events.birdie_pool" [error]="error()" />
        </div>
      }
      <!-- The club's gallery addresses carry no date, so the admin pastes the link once the photos are online -->
      <div class="flex flex-col gap-2">
        <label hlmLabel for="photosUrl">{{ 'events.photos_url' | t }}</label>
        <input hlmInput id="photosUrl" type="url" inputmode="url" placeholder="https://" aria-describedby="photosUrl-hint" [formField]="eventForm.photosUrl" />
        <p id="photosUrl-hint" class="text-xs text-muted-foreground">{{ 'events.photos_url_hint' | t }}</p>
        <app-field-error field="photosUrl" label="events.photos_url" [error]="error()" />
      </div>
      @if (features.has('genderSplit')) {
        <label [class]="checkboxLabelClasses">
          <input id="mixed" type="checkbox" [class]="checkboxClasses" [formField]="eventForm.mixed" />
          {{ 'events.play_together' | t }}
        </label>
      }
      @if (features.has('eventFacts')) {
        <!-- Facts as fields instead of description text (El Faro): shown as icon rows on the tournament page -->
        <div class="grid gap-4 sm:grid-cols-2">
          <div class="flex flex-col gap-2">
            <label hlmLabel for="startTime">{{ 'events.start_time' | t }}</label>
            <input hlmInput id="startTime" aria-describedby="startTime-hint" [formField]="eventForm.startTime" />
            <p id="startTime-hint" class="text-xs text-muted-foreground">{{ 'events.start_time_hint' | t }}</p>
            <app-field-error field="startTime" label="events.start_time" [error]="error()" />
          </div>
          <div class="flex flex-col gap-2">
            <label hlmLabel for="location">{{ 'events.location' | t }}</label>
            <input hlmInput id="location" aria-describedby="location-hint" [formField]="eventForm.location" />
            <p id="location-hint" class="text-xs text-muted-foreground">{{ 'events.location_hint' | t }}</p>
            <app-field-error field="location" label="events.location" [error]="error()" />
          </div>
        </div>
        <!-- Ticked for new tournaments: every tournament so far counted for the handicap -->
        <label [class]="checkboxLabelClasses">
          <input id="handicapRelevant" type="checkbox" [class]="checkboxClasses" [formField]="eventForm.handicapRelevant" />
          {{ 'events.handicap_relevant_label' | t }}
        </label>
      }
      @if (features.has('description')) {
        <div class="flex flex-col gap-2">
          <label hlmLabel for="description">{{ 'events.description' | t }}</label>
          <textarea hlmInput id="description" rows="4" class="h-auto" aria-describedby="description-hint" [formField]="eventForm.description"></textarea>
          <p data-description-hint id="description-hint" class="text-sm text-muted-foreground">{{ 'events.description_hint' | t }}</p>
          <app-field-error field="description" label="events.description" [error]="error()" />
        </div>
      }
      @if (features.has('prices')) {
        <div class="grid gap-4 sm:grid-cols-2">
          <div class="flex flex-col gap-2">
            <label hlmLabel for="priceMembers">{{ 'events.price_members' | t }}</label>
            <input hlmInput id="priceMembers" [formField]="eventForm.priceMembers" />
            <app-field-error field="priceMembers" label="events.price_members" [error]="error()" />
          </div>
          <div class="flex flex-col gap-2">
            <label hlmLabel for="priceGuests">{{ 'events.price_guests' | t }}</label>
            <input hlmInput id="priceGuests" [formField]="eventForm.priceGuests" />
            <app-field-error field="priceGuests" label="events.price_guests" [error]="error()" />
          </div>
        </div>
      }
      @if (features.has('deadline')) {
        <div class="flex flex-col gap-2">
          <label hlmLabel for="registrationClose">{{ 'events.registration_close' | t }}</label>
          <input hlmInput id="registrationClose" type="datetime-local" [formField]="eventForm.registrationClose" />
          <app-field-error field="registrationClose" label="events.registration_close" [error]="error()" />
        </div>
      }
      <button hlmBtn type="submit" class="w-full sm:w-auto sm:self-end" [disabled]="busy()">
        {{ 'events.save' | t }}
      </button>
    </form>
  `,
})
export class EventForm {
  protected readonly checkboxClasses = CHECKBOX_CLASSES;
  protected readonly checkboxLabelClasses = CHECKBOX_LABEL_CLASSES;
  protected readonly selectClasses = SELECT_CLASSES;
  protected readonly features = inject(Features);
  readonly initial = input<Partial<EventFormValue>>({});
  readonly mode = input<'create' | 'edit'>('create');
  /** 422 from the last save. */
  readonly error = input<ApiError | null>(null);
  readonly busy = input(false);
  readonly save = output<EventRequest | EventUpdateRequest>();

  /** Re-seeded whenever the initial value changes (e.g. after the server returned a fresh DTO). */
  protected readonly model = linkedSignal<FormModel>(() => {
    const i = this.initial();
    return {
      name: i.name ?? '',
      date: i.date ?? '',
      capacity: i.capacity ?? null,
      mixed: i.mixed ?? false,
      description: i.description ?? '',
      priceMembers: i.priceMembers ?? '',
      priceGuests: i.priceGuests ?? '',
      registrationClose: i.registrationClose?.slice(0, 16) ?? '',
      carts: i.carts ?? null,
      startTime: i.startTime ?? '',
      location: i.location ?? '',
      handicapRelevant: i.handicapRelevant ?? true,
      birdiePar: i.birdiePar ? String(i.birdiePar) : '',
      photosUrl: i.photosUrl ?? '',
    };
  });

  protected readonly eventForm = form(this.model, (path) => {
    required(path.name);
    required(path.date, { when: () => this.mode() === 'create' });
    required(path.capacity);
    min(path.capacity, 1);
    min(path.carts, 0);
  });

  protected async send(): Promise<void> {
    await submit(this.eventForm, async () => {
      const m = this.model();
      const body: EventUpdateRequest = {
        name: m.name,
        capacity: Number(m.capacity),
        // Without a gender split every event is one mixed list
        mixed: this.features.has('genderSplit') ? m.mixed : true,
        description: m.description || null,
        priceMembers: m.priceMembers || null,
        priceGuests: m.priceGuests || null,
        registrationClose: m.registrationClose || null,
        carts: m.carts === null || Number.isNaN(Number(m.carts)) ? null : Number(m.carts),
        startTime: m.startTime.trim() || null,
        location: m.location.trim() || null,
        handicapRelevant: m.handicapRelevant,
        birdiePar: this.features.has('birdiePool') && m.birdiePar !== '' ? Number(m.birdiePar) : null,
        photosUrl: m.photosUrl.trim() || null,
      };
      this.save.emit(this.mode() === 'create' ? { ...body, date: m.date } : body);
      return undefined;
    });
  }
}
