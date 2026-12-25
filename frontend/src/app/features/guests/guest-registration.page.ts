import { LoadError } from '../../shared/ui/load-error';
import { Component, computed, inject, input, resource, signal } from '@angular/core';
import { FormField, form, required, submit } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { HlmButtonImports } from '@ui/button';
import { HlmCardImports } from '@ui/card';
import { HlmInputImports } from '@ui/input';
import { HlmLabelImports } from '@ui/label';
import { HlmSpinner } from '@ui/spinner';
import { ApiClient, ApiError } from '../../core/api/api-client';
import { eventsApi, PublicEventDto } from '../../core/api/generated';
import { SessionStore } from '../../core/auth/session.store';
import { Notify } from '../../core/feedback/notify';
import { formatDate, isoToday } from '../../core/format/dates';
import { ResultsNotice } from '../../shared/ui/results-notice';
import { CHECKBOX_CLASSES, CHECKBOX_LABEL_CLASSES } from '../../shared/forms/checkbox';
import { I18n } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { BackLink } from '../../shared/ui/back-link';
import { Features } from '../../core/flavor/flavor';
import { EventFacts, hasEventFacts, EventFactsValue } from '../events/event-facts';
import { Page } from '../../shared/ui/page';
import { Hero } from '../../shared/ui/hero';
import { translateFieldErrors } from '../../shared/forms/field-errors';
import { SELECT_CLASSES } from '../../shared/forms/select';

@Component({
  selector: 'app-guest-registration-page',
  imports: [EventFacts, ResultsNotice, LoadError, FormField, HlmButtonImports, HlmCardImports, HlmInputImports, HlmLabelImports, HlmSpinner, TranslatePipe, BackLink, Page, Hero],
  template: `
    @if (info.hasValue()) {
      @let e = info.value();
      <div appPage>
        <app-back-link [link]="backLink()" [queryParams]="session.isAdmin() ? null : { month: e.date.slice(0, 7) }" />
        <app-hero [title]="e.name" [subtitle]="formatDate(e.date)" />

        @if (hasFacts(e)) {
          <section hlmCard>
            <app-event-facts [facts]="facts(e)" />
          </section>
        }

        @if (!e.isLocked) {
          <app-results-notice [eventId]="e.id" mode="open" />
        }
        @if (e.isLocked && !session.isAdmin()) {
          <!-- From the tournament's day on: the club's start list / results; before that the locked text and the start list -->
          @if (e.date <= today) {
            <app-results-notice [eventId]="e.id" mode="played" [today]="e.date === today" />
          } @else {
            <p class="text-sm text-muted-foreground">{{ 'events.locked_message' | t }}</p>
            <app-results-notice [eventId]="e.id" mode="startlist" />
          }
        } @else {
          <section hlmCard>
            <form hlmCardContent class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); register()">
              <div class="flex flex-col gap-2">
                <label hlmLabel for="male">{{ 'users.salutation' | t }} *</label>
                <select id="male" [class]="selectClasses" [formField]="guestForm.male">
                  <option value="">{{ 'actions.please_select' | t }}</option>
                  <option value="true">{{ 'users.mr' | t }}</option>
                  <option value="false">{{ 'users.mrs' | t }}</option>
                </select>
                @if (fieldError('male', guestForm.male(), 'users.salutation'); as message) {
                  <p id="male-error" class="text-sm text-destructive">{{ message }}</p>
                }
              </div>
              <div class="grid gap-4 sm:grid-cols-2">
                <div class="flex flex-col gap-2">
                  <label hlmLabel for="firstName">{{ 'guests.first_name' | t }} *</label>
                  <input hlmInput id="firstName" autocomplete="given-name" [formField]="guestForm.firstName" />
                  @if (fieldError('firstName', guestForm.firstName(), 'guests.first_name'); as message) {
                    <p id="firstName-error" class="text-sm text-destructive">{{ message }}</p>
                  }
                </div>
                <div class="flex flex-col gap-2">
                  <label hlmLabel for="lastName">{{ 'guests.last_name' | t }} *</label>
                  <input hlmInput id="lastName" autocomplete="family-name" [formField]="guestForm.lastName" />
                  @if (fieldError('lastName', guestForm.lastName(), 'guests.last_name'); as message) {
                    <p id="lastName-error" class="text-sm text-destructive">{{ message }}</p>
                  }
                </div>
              </div>
              <div class="grid gap-4 sm:grid-cols-2">
                <div class="flex flex-col gap-2">
                  <label hlmLabel for="email">{{ 'guests.email' | t }}@if (!session.isAdmin()) { * }</label>
                  <input hlmInput id="email" type="email" autocomplete="email" [formField]="guestForm.email" />
                  @if (fieldError('email', guestForm.email(), 'guests.email'); as message) {
                    <p id="email-error" class="text-sm text-destructive">{{ message }}</p>
                  }
                </div>
                <div class="flex flex-col gap-2">
                  <label hlmLabel for="handicap">{{ 'guests.handicap' | t }}@if (!session.isAdmin()) { * }</label>
                  <input hlmInput id="handicap" inputmode="decimal" aria-describedby="handicap-hint" [formField]="guestForm.handicap" />
                  <p id="handicap-hint" class="text-sm text-muted-foreground">{{ 'guests.handicap_hint' | t }}</p>
                  @if (fieldError('handicap', guestForm.handicap(), 'guests.handicap'); as message) {
                    <p id="handicap-error" class="text-sm text-destructive">{{ message }}</p>
                  }
                </div>
              </div>
              <div class="flex flex-col gap-2">
                <label hlmLabel for="comment">{{ 'guests.comment' | t }}</label>
                <textarea hlmInput id="comment" rows="3" class="h-auto" [formField]="guestForm.comment"></textarea>
                @if (serverErrors()['comment']; as message) {
                  <p id="comment-error" class="text-sm text-destructive">{{ message }}</p>
                }
              </div>
              @if (e.birdiePar !== null) {
                <!-- Guests may join the birdie pool too (optional) -->
                <label [class]="checkboxLabelClasses">
                  <input id="birdie" type="checkbox" [class]="checkboxClasses" [checked]="birdiePool()" (change)="birdiePool.set($any($event.target).checked)" />
                  {{ 'events.birdie_join' | t }}
                </label>
              }
              <div class="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
                <label hlmLabel for="website">{{ 'guests.website' | t }}</label>
                <input hlmInput id="website" tabindex="-1" autocomplete="off" [formField]="guestForm.website" />
              </div>
              <button hlmBtn type="submit" class="w-full sm:w-auto sm:self-end" [disabled]="busy()">
                {{ 'guests.register' | t }}
              </button>
            </form>
          </section>
        }
      </div>
    } @else if (info.error()) {
      <div appPage>
        <app-load-error [error]="info.error()" notFoundKey="events.not_found" [showHome]="true" (retry)="info.reload()" />
      </div>
    } @else {
      <div class="flex justify-center p-8"><hlm-spinner /></div>
    }
  `,
})
export class GuestRegistrationPage {
  /** From the route (withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly session = inject(SessionStore);
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly notify = inject(Notify);
  private readonly i18n = inject(I18n);
  protected readonly selectClasses = SELECT_CLASSES;
  protected readonly today = isoToday();

  protected readonly info = resource({
    params: () => this.id(),
    loader: ({ params, abortSignal }) => eventsApi(this.api).guestInfo(params, { signal: abortSignal }),
  });

  protected readonly busy = signal(false);
  protected readonly serverErrors = signal<Record<string, string>>({});
  protected readonly model = signal({ male: '', firstName: '', lastName: '', email: '', handicap: '', comment: '', website: '' });
  /** "Beim Birdie-Pool mitmachen" (only offered when the tournament has a pool). */
  protected readonly birdiePool = signal(false);
  protected readonly checkboxLabelClasses = CHECKBOX_LABEL_CLASSES;
  protected readonly checkboxClasses = CHECKBOX_CLASSES;
  protected readonly guestForm = form(this.model, (path) => {
    required(path.male);
    required(path.firstName);
    required(path.lastName);
    required(path.email, { when: () => !this.session.isAdmin() });
    required(path.handicap, { when: () => !this.session.isAdmin() });
  });

  protected readonly backLink = computed(() => (this.session.isAdmin() ? `/events/${this.id()}/admin` : '/'));

  protected formatDate(value: string): string {
    return formatDate(value, this.i18n.locale());
  }

  private readonly features = inject(Features);

  protected hasFacts(e: PublicEventDto): boolean {
    return hasEventFacts(this.facts(e), this.features);
  }

  /** The facts card with the rules PDF link (guests read the rules too). */
  protected facts(e: PublicEventDto): EventFactsValue {
    return { ...e, rulesUrl: e.hasRules ? `/api/events/${e.id}/rules` : null };
  }

  /** Required message once touched, otherwise the server's message for that field. */
  protected fieldError(name: string, field: { touched(): boolean; invalid(): boolean }, labelKey: string): string | null {
    if (field.touched() && field.invalid()) {
      return this.i18n.t('validation.required', { field: this.i18n.t(labelKey) });
    }
    return this.serverErrors()[name] ?? null;
  }

  protected async register(): Promise<void> {
    this.serverErrors.set({});
    await submit(this.guestForm, async () => {
      const m = this.model();
      this.busy.set(true);
      try {
        await eventsApi(this.api).addGuest(this.id(), {
          male: m.male === 'true',
          firstName: m.firstName,
          lastName: m.lastName,
          email: m.email || null,
          handicap: m.handicap || null,
          comment: m.comment || null,
          website: m.website,
          birdiePool: this.birdiePool() && this.info.value()?.birdiePar != null,
        });
        this.notify.success('guests.register_success');
        await this.router.navigateByUrl(this.session.isAdmin() ? `/events/${this.id()}/admin` : '/');
      } catch (error) {
        if (error instanceof ApiError && error.status === 422) {
          this.serverErrors.set(translateFieldErrors(error, this.i18n));
          return undefined;
        }
        throw error;
      } finally {
        this.busy.set(false);
      }
      return undefined;
    });
  }
}
