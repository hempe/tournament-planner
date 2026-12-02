import { Component } from '@angular/core';
import { TranslatePipe } from '../../core/i18n/translate.pipe';

/** Small "Du" chip after the member's own name in participant lists (easier to find than a light row highlight). */
@Component({
  selector: 'app-you-chip',
  imports: [TranslatePipe],
  host: {
    'data-you': '',
    class: 'inline-flex h-6 shrink-0 items-center rounded-full bg-primary px-2.5 pt-[0.3em] text-xs leading-none font-semibold text-primary-foreground',
  },
  template: `{{ 'events.you' | t }}`,
})
export class YouChip {}
