import { Directive, input } from '@angular/core';
import { classes } from '@ui/utils';

export type BadgeVariant = 'primary' | 'secondary' | 'outline' | 'social';
export type BadgeSize = 'sm' | 'lg';

const VARIANTS: Record<BadgeVariant, string> = {
  // "Angemeldet": the same pale green as registered cards in the calendar (not a heavy solid fill)
  primary: 'border-transparent bg-[var(--primary-light)] text-foreground',
  secondary: 'border-transparent bg-secondary text-secondary-foreground',
  outline: 'border-border text-muted-foreground',
  social: 'border-transparent bg-[var(--social)]/10 text-[var(--social)]',
};

/**
 * Status pill: `<span appBadge variant="secondary">…</span>`. `size="lg"` (28 px, 14 px text, room for a filled
 * status icon) for the state under a page title; the default small size for labels inside list rows.
 * Hind Guntur places its glyphs high in the line box, so the text gets the same
 * top nudge as buttons (pt-[0.3em]) to look vertically centred.
 */
@Directive({
  selector: '[appBadge]',
  host: { 'data-slot': 'badge' },
})
export class Badge {
  readonly variant = input<BadgeVariant>('primary');
  readonly size = input<BadgeSize>('sm');

  constructor() {
    classes(() => [
      'inline-flex shrink-0 items-center rounded-full border pt-[0.3em] leading-none font-medium whitespace-nowrap align-middle',
      this.size() === 'lg' ? 'h-7 gap-1.5 px-3 text-sm [&_ng-icon]:-mt-[0.3em]' : 'h-5 gap-1 px-2 text-xs',
      VARIANTS[this.variant()],
    ]);
  }
}
