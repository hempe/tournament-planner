import { Component, computed, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorHourglassFill, phosphorUserCheckFill } from '@ng-icons/phosphor-icons/fill';
import { TranslatePipe } from '../../core/i18n/translate.pipe';

/**
 * The member's own state as the heading of the "Deine Anmeldung" card: the filled calendar icon in a round field
 * plus "Du bist angemeldet" / "Du stehst auf der Warteliste" in large text (instead of a small pill under the title).
 * `tone="social"` uses the dinner colours. Projected content is a detail line under the heading.
 */
@Component({
  selector: 'app-registration-status',
  imports: [NgIcon, TranslatePipe],
  providers: [provideIcons({ phosphorUserCheckFill, phosphorHourglassFill })],
  template: `
    <div data-status [attr.data-state]="state()" class="flex items-center gap-3">
      <span class="flex size-11 shrink-0 items-center justify-center rounded-full" [class]="circleClasses()">
        <ng-icon [name]="state() === 'waitlist' ? 'phosphorHourglassFill' : 'phosphorUserCheckFill'" size="24" aria-hidden="true" />
      </span>
      <div class="min-w-0">
        <h2 class="pt-[0.3em] text-lg leading-tight font-semibold">
          {{ (state() === 'waitlist' ? 'events.status_waitlist' : 'events.status_registered') | t }}
        </h2>
        <!-- Optional detail line under the heading (dinner: "Vegetarisch · Tisch 1") -->
        <ng-content />
      </div>
    </div>
  `,
})
export class RegistrationStatus {
  readonly state = input.required<'registered' | 'waitlist'>();
  readonly tone = input<'primary' | 'social'>('primary');

  /** Registered: solid club colour with a white icon (concept; like the solid icons of the info rows). The calendar
   *  keeps its pale "done" colour – this is the detail page only. Waitlist: solid amber with the hourglass, so it is
   *  never taken for "registered" (members don't read, they look at the colour). */
  protected readonly circleClasses = computed(() => {
    if (this.state() === 'waitlist') {
      return 'bg-amber-700 text-white';
    }
    return this.tone() === 'social' ? 'bg-[var(--social)] text-white' : 'bg-primary text-primary-foreground';
  });
}
