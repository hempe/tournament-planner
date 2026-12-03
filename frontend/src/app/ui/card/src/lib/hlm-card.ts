import { Directive, input } from '@angular/core';
import { classes } from '@ui/utils';
import { HlmCardConfig, injectHlmCardConfig } from './hlm-card.token';

@Directive({
  selector: '[hlmCard],hlm-card',
  exportAs: 'hlmCard',
  host: {
    'data-slot': 'card',
    '[attr.data-size]': 'size()',
  },
})
export class HlmCard {
  private readonly _defaultConfig = injectHlmCardConfig();
  public readonly size = input<HlmCardConfig['size']>(this._defaultConfig.size);

  // Project change (approved concept): one soft, slightly green-tinted shadow for every card instead of the Spartan
  // default (shadow-xs + a visible ring); the ring stays very light so cards remain distinct on the grey background.
  constructor() {
    classes(
      () =>
        'ring-foreground/5 bg-card text-card-foreground gap-(--card-spacing) overflow-hidden rounded-xl py-(--card-spacing) text-base shadow-[0_1px_3px_rgb(30_40_10/0.08),0_6px_20px_rgb(30_40_10/0.08)] ring-1 [--card-spacing:--spacing(3)] sm:[--card-spacing:--spacing(4)] has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(3)] *:[img:first-child]:rounded-t-xl *:[img:last-child]:rounded-b-xl group/card flex flex-col',
    );
  }
}
