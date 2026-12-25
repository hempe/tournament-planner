import { Component, computed, inject, input, resource } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideExternalLink, lucideFileText } from '@ng-icons/lucide';
import { phosphorFlagPennantFill } from '@ng-icons/phosphor-icons/fill';
import { HlmButtonImports } from '@ui/button';
import { ApiClient } from '../../core/api/api-client';
import { eventsApi } from '../../core/api/generated';
import { FLAVOR } from '../../core/flavor/flavor';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { realBrowserLink } from '../real-browser';

/**
 * Start list and results of the club (El Faro; flavor.json `resultsUrl`):
 * - `played`: the tournament is today or over – instead of "Anmeldung geschlossen".
 * - `startlist`: locked but still ahead – under the locked notice.
 * - `open`: registration still open – only once the club has published the start list (it is usually out days
 *   before); otherwise nothing.
 *
 * When the club has published the PDFs for the tournament's day, they are buttons ("Startliste", "Resultate"), passed
 * through by our API (GET /api/events/{id}/club-files/…): the club sends them as forced downloads, which the installed
 * app's in-app browser can't open. Otherwise (none yet, club site unreachable) a link to the club's tournament calendar
 * that opens in the phone's real browser (see realBrowserLink). Renders nothing when the flavour has no such page.
 */
@Component({
  selector: 'app-results-notice',
  imports: [NgIcon, HlmButtonImports, TranslatePipe],
  providers: [provideIcons({ phosphorFlagPennantFill, lucideExternalLink, lucideFileText })],
  template: `
    @if (flavor.resultsUrl && (mode() !== 'open' || files.value()?.startlist)) {
      @let url = flavor.resultsUrl;
      <div data-results [attr.data-mode]="mode()" class="flex flex-col gap-3 rounded-md bg-muted p-3">
        <div class="flex items-start gap-3">
          <ng-icon name="phosphorFlagPennantFill" size="22" class="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
          <p class="pt-[0.2em]">
            @if (mode() === 'played') {
              {{ (today() ? 'events.played_today' : 'events.played') | t }}
              @if (files.isLoading() || !hasFiles()) {
                {{ 'events.results_hint' | t }}
              }
            } @else if (files.value()?.startlist) {
              {{ 'events.startlist_ready' | t }}
            } @else {
              {{ 'events.startlist_hint' | t }}
            }
          </p>
        </div>
        @if (!files.isLoading()) {
          @if (hasFiles()) {
            <div class="flex flex-wrap gap-2 sm:justify-end">
              @for (file of shownFiles(); track file.kind) {
                <!-- Our own address (same site): a new tab / the in-app layer, which can show an inline PDF -->
                <a
                  hlmBtn
                  variant="outline"
                  [attr.data-club-file]="file.kind"
                  class="flex-1 bg-background sm:flex-none"
                  [href]="'/api/events/' + eventId() + '/club-files/' + file.kind"
                  target="_blank"
                >
                  <ng-icon name="lucideFileText" size="18" aria-hidden="true" />
                  {{ file.label | t }}
                </a>
              }
            </div>
          } @else {
            <!-- The club's page: in the installed app via the real browser (its PDF downloads fail in the in-app layer) -->
            @let link = calendarLink(url);
            <a hlmBtn variant="outline" data-club-calendar class="w-full bg-background sm:w-auto sm:self-end" [href]="link.href" [attr.target]="link.target" rel="noopener">
              {{ 'events.results_link' | t }}
              <ng-icon name="lucideExternalLink" size="18" aria-hidden="true" />
            </a>
          }
        }
      </div>
    }
  `,
})
export class ResultsNotice {
  readonly eventId = input.required<number>();
  readonly mode = input.required<'played' | 'startlist' | 'open'>();
  /** Played mode: the tournament is today ("findet heute statt") rather than over. */
  readonly today = input(false);

  protected readonly flavor = inject(FLAVOR);
  private readonly api = inject(ApiClient);

  /** Which PDFs the club has for that day; any failure counts as "none" (the calendar link is shown, no error). */
  protected readonly files = resource({
    params: () => (this.flavor.resultsUrl ? this.eventId() : undefined),
    loader: ({ params, abortSignal }) =>
      eventsApi(this.api)
        .clubFiles(params, { signal: abortSignal })
        .catch(() => ({ startlist: false, results: false })),
  });

  /** Before the tournament only the start list matters; afterwards both. */
  protected readonly shownFiles = computed(() => {
    const files = this.files.value();
    return [
      ...(files?.startlist ? [{ kind: 'startlist', label: 'events.club_startlist' }] : []),
      ...(files?.results && this.mode() === 'played' ? [{ kind: 'results', label: 'events.club_results' }] : []),
    ];
  });
  protected readonly hasFiles = computed(() => this.shownFiles().length > 0);

  protected calendarLink(url: string | null) {
    return realBrowserLink(url ?? '');
  }
}
