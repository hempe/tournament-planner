import { Component, inject, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideExternalLink } from '@ng-icons/lucide';
import { phosphorFlagPennantFill } from '@ng-icons/phosphor-icons/fill';
import { HlmButtonImports } from '@ui/button';
import { FLAVOR } from '../../core/flavor/flavor';
import { TranslatePipe } from '../../core/i18n/translate.pipe';

/**
 * Points to the club's tournament calendar (flavor.json `resultsUrl`), where start lists and results are published:
 * - `played`: the tournament is today or over – instead of "Anmeldung geschlossen".
 * - `startlist`: locked but still ahead – under the locked notice (the start list may not be out yet, but that is
 *   where members will find it).
 * Renders nothing when the flavour has no such page.
 */
@Component({
  selector: 'app-results-notice',
  imports: [NgIcon, HlmButtonImports, TranslatePipe],
  providers: [provideIcons({ phosphorFlagPennantFill, lucideExternalLink })],
  template: `
    @if (flavor.resultsUrl; as url) {
      <div data-results [attr.data-mode]="mode()" class="flex flex-col gap-3 rounded-md bg-muted p-3">
        <div class="flex items-start gap-3">
          <ng-icon name="phosphorFlagPennantFill" size="22" class="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
          <p class="pt-[0.2em]">
            @if (mode() === 'played') {
              {{ (today() ? 'events.played_today' : 'events.played') | t }}
              {{ 'events.results_hint' | t }}
            } @else {
              {{ 'events.startlist_hint' | t }}
            }
          </p>
        </div>
        <!-- External site: a new tab, so the app stays open behind it -->
        <a hlmBtn variant="outline" class="w-full bg-background sm:w-auto sm:self-end" [href]="url" target="_blank" rel="noopener">
          {{ 'events.results_link' | t }}
          <ng-icon name="lucideExternalLink" size="18" aria-hidden="true" />
        </a>
      </div>
    }
  `,
})
export class ResultsNotice {
  readonly mode = input.required<'played' | 'startlist'>();
  /** Played mode: the tournament is today ("findet heute statt") rather than over. */
  readonly today = input(false);

  protected readonly flavor = inject(FLAVOR);
}
