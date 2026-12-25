import { Component, computed, inject, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  phosphorBirdFill,
  phosphorCalendarFill,
  phosphorFilePdfFill,
  phosphorCarProfileFill,
  phosphorChartLineUpFill,
  phosphorClockFill,
  phosphorCurrencyEurFill,
  phosphorImagesFill,
  phosphorInfoFill,
  phosphorMapPinFill,
} from '@ng-icons/phosphor-icons/fill';
import { HlmButtonImports } from '@ui/button';
import { HlmCardImports } from '@ui/card';
import { Features } from '../../core/flavor/flavor';
import { formatDateTime } from '../../core/format/dates';
import { I18n } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { Description } from '../../shared/text/description';
import { InfoList } from '../../shared/ui/info-list';
import { realBrowserLink } from '../../shared/real-browser';

/** What the tournament and guest pages show about a tournament. */
export interface EventFactsValue {
  description: string | null;
  priceMembers: string | null;
  priceGuests: string | null;
  registrationClose: string | null;
  startTime: string | null;
  location: string | null;
  handicapRelevant: boolean;
  /** Member page only; null = no carts. */
  carts?: { available: number; total: number } | null;
  /** Birdie pool holes (3, 4, 5); null / missing = no pool. */
  birdiePar?: number | null;
  /** The tournament's rules PDF (/api/events/{id}/rules); null / missing = none uploaded. */
  rulesUrl?: string | null;
  /** Photos of the tournament on the club site (opened in the browser); null / missing = none. */
  photosUrl?: string | null;
}

/** Whether the card has anything to show (the pages leave it out otherwise). With `eventFacts` the "Vorgabewirksam"
 *  row is always there. */
export function hasEventFacts(f: EventFactsValue, features: Features): boolean {
  return features.has('eventFacts') || !!(f.description || f.priceMembers || f.priceGuests || f.registrationClose || f.carts || f.birdiePar || f.rulesUrl || f.photosUrl);
}

/**
 * The details card content, in the order of the questions before deciding: start and course (when/where), deadline
 * (until when, with the club rule for guests), prices, "Vorgabewirksam", carts; then the description – by now only the
 * remark that no field covers.
 * Start, course and "Vorgabewirksam" only for flavours with `eventFacts` (Amigos: always the same, hidden).
 */
@Component({
  selector: 'app-event-facts',
  imports: [NgIcon, HlmButtonImports, HlmCardImports, TranslatePipe, Description, InfoList],
  providers: [
    provideIcons({
      phosphorBirdFill,
      phosphorCalendarFill,
      phosphorFilePdfFill,
      phosphorCarProfileFill,
      phosphorChartLineUpFill,
      phosphorClockFill,
      phosphorCurrencyEurFill,
      phosphorImagesFill,
      phosphorInfoFill,
      phosphorMapPinFill,
    }),
  ],
  template: `
    @let f = facts();
    <div hlmCardContent class="flex flex-col gap-4">
      @if (hasRows()) {
        <!-- In the order of the questions before deciding: when/where → until when → cost → what kind → extras -->
        @if (showFacts() && (f.startTime || f.location)) {
          <dl appInfoList>
            @if (f.startTime) {
              <div data-start-time [attr.data-half]="f.location ? '' : null">
                <dt><ng-icon name="phosphorClockFill" size="22" aria-hidden="true" /><span>{{ 'events.start_time' | t }}</span></dt>
                <dd>{{ f.startTime }}</dd>
              </div>
            }
            @if (f.location) {
              <div data-location [attr.data-half]="f.startTime ? '' : null">
                <dt><ng-icon name="phosphorMapPinFill" size="22" aria-hidden="true" /><span>{{ 'events.location' | t }}</span></dt>
                <dd>{{ f.location }}</dd>
              </div>
            }
          </dl>
        }
        @if (f.registrationClose) {
          <dl appInfoList>
            <div data-registration-close>
              <dt><ng-icon name="phosphorCalendarFill" size="22" aria-hidden="true" /><span>{{ 'events.registration_close' | t }}</span></dt>
              <dd>{{ formatDateTime(f.registrationClose) }}</dd>
            </div>
          </dl>
          @if (showRule()) {
            <!-- The club rule ("innerhalb der Anmeldefrist"): under the deadline, else under the prices -->
            <p data-guest-priority [class]="ruleClasses">{{ 'events.guest_priority' | t }}</p>
          }
        }
        @if (f.priceMembers || f.priceGuests) {
          <dl appInfoList>
            @if (f.priceMembers) {
              <div data-price-members [attr.data-half]="pricesSideBySide() ? '' : null">
                <dt><ng-icon name="phosphorCurrencyEurFill" size="22" aria-hidden="true" /><span>{{ 'events.price_members' | t }}</span></dt>
                <dd>{{ f.priceMembers }}</dd>
              </div>
            }
            @if (f.priceGuests) {
              <div data-price-guests [attr.data-half]="pricesSideBySide() ? '' : null">
                <dt><ng-icon name="phosphorCurrencyEurFill" size="22" aria-hidden="true" /><span>{{ 'events.price_guests' | t }}</span></dt>
                <dd>{{ f.priceGuests }}</dd>
              </div>
            }
          </dl>
          @if (showRule() && !f.registrationClose) {
            <p data-guest-priority [class]="ruleClasses">{{ 'events.guest_priority' | t }}</p>
          }
        }
        @if (showFacts() || f.carts || f.birdiePar) {
          <dl appInfoList>
            @if (showFacts()) {
              <div data-handicap>
                <dt><ng-icon name="phosphorChartLineUpFill" size="22" aria-hidden="true" /><span>{{ 'events.handicap' | t }}</span></dt>
                <dd>{{ (f.handicapRelevant ? 'events.handicap_relevant' : 'events.handicap_not_relevant') | t }}</dd>
              </div>
            }
            @if (f.birdiePar; as par) {
              <!-- Which holes count for the birdie pool this time (rhythm par 3 → 4 → 5) -->
              <div data-birdie>
                <dt><ng-icon name="phosphorBirdFill" size="22" aria-hidden="true" /><span>{{ 'events.birdie_pool' | t }}</span></dt>
                <dd>{{ 'events.birdie_holes' | t: { par } }}</dd>
              </div>
            }
            @if (f.carts; as carts) {
              <div data-carts>
                <dt><ng-icon name="phosphorCarProfileFill" size="22" aria-hidden="true" /><span>{{ 'events.carts' | t }}</span></dt>
                <dd>{{ 'events.carts_available' | t: { available: carts.available, total: carts.total } }}</dd>
              </div>
            }
          </dl>
        }
      }
      @if (f.rulesUrl; as url) {
        <!-- Special play formats (e.g. 6 holes best ball, 6 holes scramble …): the admin's PDF, opened in a new tab /
             the phone's PDF view (our own address, shown inline) -->
        <a hlmBtn variant="outline" data-rules class="w-full sm:w-auto sm:self-start" [href]="url" target="_blank">
          <ng-icon name="phosphorFilePdfFill" size="20" aria-hidden="true" class="text-primary" />
          {{ 'events.rules_open' | t }}
        </a>
      }
      @if (f.photosUrl; as url) {
        <!-- The club's photo gallery: the real browser in the installed app (like the club calendar) -->
        @let link = photosLink(url);
        <a hlmBtn variant="outline" data-photos class="w-full sm:w-auto sm:self-start" [href]="link.href" [attr.target]="link.target" rel="noopener">
          <ng-icon name="phosphorImagesFill" size="20" aria-hidden="true" class="text-primary" />
          {{ 'events.photos_open' | t }}
        </a>
      }
      @if (f.description) {
        <!-- The remark no field covers: info icon instead of a label, below the facts -->
        <div class="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3" [class.border-t]="hasRows()" [class.pt-4]="hasRows()">
          <ng-icon name="phosphorInfoFill" size="22" aria-hidden="true" class="mt-0.5 text-primary" />
          <app-description data-description [text]="f.description" />
        </div>
      }
    </div>
  `,
})
export class EventFacts {
  readonly facts = input.required<EventFactsValue>();

  protected readonly features = inject(Features);
  private readonly i18n = inject(I18n);
  protected readonly showFacts = computed(() => this.features.has('eventFacts'));
  protected readonly ruleClasses = '-mt-2 pl-9 text-sm text-muted-foreground';
  /** "Mitglieder haben Vorrang vor Gästen …": flavours with guests, tournaments with a guest price. */
  protected readonly showRule = computed(() => !!this.facts().priceGuests && this.features.has('guests'));
  protected readonly hasRows = computed(() => {
    const f = this.facts();
    return this.showFacts() || !!(f.priceMembers || f.priceGuests || f.registrationClose || f.carts || f.birdiePar);
  });

  /** Short prices ("10 € + Greenfee") share a line; long ones ("… inkl. 3-Gänge-Menü und Getränke") take the full width
   *  instead of wrapping over four lines in a half column. */
  protected readonly pricesSideBySide = computed(() => {
    const f = this.facts();
    return Math.max(f.priceMembers?.length ?? 0, f.priceGuests?.length ?? 0) <= EventFacts.SHORT_PRICE;
  });
  static readonly SHORT_PRICE = 22;

  protected photosLink(url: string) {
    return realBrowserLink(url);
  }

  protected formatDateTime(value: string): string {
    return formatDateTime(value, this.i18n.locale());
  }
}
