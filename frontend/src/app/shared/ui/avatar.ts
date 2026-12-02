import { Component, computed, input } from '@angular/core';

/** Soft background/text pairs; a name always gets the same one. */
const PALETTE = [
  'bg-[#d0e8b7] text-[#3a560b]',
  'bg-[#f3e1c7] text-[#7a4b0b]',
  'bg-[#dbe6f4] text-[#1d4f86]',
  'bg-[#eadcf2] text-[#5d2a7a]',
  'bg-[#dcefe9] text-[#155e4c]',
  'bg-[#f6dada] text-[#8a2a2a]',
];

/** Initials avatar ("HM") in front of names in participant lists. Decorative: the name is always written next to it. */
@Component({
  selector: 'app-avatar',
  host: {
    'aria-hidden': 'true',
    class: 'inline-flex size-9 shrink-0 items-center justify-center rounded-full pt-[0.3em] text-sm leading-none font-semibold',
    '[class]': 'colour()',
  },
  template: `{{ initials() }}`,
})
export class Avatar {
  readonly name = input.required<string>();

  /** First letters of the first and the last word ("Max Muster · HCP 12.4" → "MM"). */
  protected readonly initials = computed(() => {
    const words = this.name().split('·')[0].trim().split(/\s+/).filter((w) => /\p{L}/u.test(w));
    if (words.length === 0) {
      return '?';
    }
    const first = words[0][0];
    const last = words.length > 1 ? words[words.length - 1][0] : '';
    return (first + last).toUpperCase();
  });

  protected readonly colour = computed(() => {
    let hash = 0;
    for (const ch of this.name()) {
      hash = (hash * 31 + ch.charCodeAt(0)) | 0;
    }
    return PALETTE[Math.abs(hash) % PALETTE.length];
  });
}
