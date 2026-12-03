import { Component, DestroyRef, computed, effect, inject, input } from '@angular/core';
import { BackTarget } from '../../core/layout/back-target';
import { FLAVOR } from '../../core/flavor/flavor';
import { BAND_CREST, BAND_MIN_HEIGHT } from './band';

/**
 * Header band of the tournament and dinner pages: date and title in white on the club colour, the club crest faded
 * in the background (as in the approved concept). Full width on phones, a rounded card on larger screens. Projected content (e.g. the admin "Bearbeiten" link) sits on the
 * right. `overlap` leaves room at the bottom for a card that is pulled up into the band (the own status card).
 */
@Component({
  selector: 'app-hero',
  // Phones: edge to edge, joining the green bar into one app header (cancels the page padding of <main>);
  // from sm up a rounded card above the content column
  host: { class: 'block max-sm:-mx-4 max-sm:-mt-6' },
  template: `
    <!-- Phones: at least as tall as the start band (BAND_MIN_HEIGHT), so switching pages doesn't move the band's edge -->
    <header data-hero class="relative overflow-hidden px-5 pt-5 text-white sm:rounded-2xl sm:shadow-sm" [class]="bandClasses()">
      <!-- Phones: the faded crest has the same size and place as in the start band (BAND_CREST), so it doesn't move -->
      <img [src]="flavor.logo" alt="" aria-hidden="true" [class]="crestClasses" />
      <div class="relative flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div class="min-w-0">
          <p data-hero-subtitle class="pt-[0.3em] text-white/85">{{ subtitle() }}</p>
          <h1 class="text-2xl leading-tight font-bold [overflow-wrap:anywhere] hyphens-auto sm:text-3xl">{{ title() }}</h1>
        </div>
        <div class="flex shrink-0 gap-2 empty:hidden"><ng-content /></div>
      </div>
    </header>
  `,
})
export class Hero {
  protected readonly crestClasses = `pointer-events-none absolute opacity-[0.1] select-none ${BAND_CREST} sm:-top-12 sm:-right-12 sm:size-60`;
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  readonly tone = input<'primary' | 'social'>('primary');
  readonly overlap = input(false);

  protected readonly flavor = inject(FLAVOR);
  private readonly back = inject(BackTarget);
  /** Phones: the green bar above takes the band's colour (a blue dinner band under a green bar looked broken). */
  private readonly syncBar = effect(() => this.back.barTone.set(this.tone()));
  private readonly resetBar = inject(DestroyRef).onDestroy(() => this.back.barTone.set('primary'));
  protected readonly bandClasses = computed(() =>
    [
      this.tone() === 'social'
        ? 'bg-linear-to-br from-[var(--social)] to-[color-mix(in_oklch,var(--social)_70%,black)]'
        : 'bg-linear-to-br from-primary to-[color-mix(in_oklch,var(--primary)_70%,black)]',
      this.overlap() ? 'pb-16' : 'pb-6',
      BAND_MIN_HEIGHT,
    ].join(' '),
  );
}
