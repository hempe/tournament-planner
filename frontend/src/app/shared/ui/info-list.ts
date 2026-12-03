import { Directive, input } from '@angular/core';
import { classes } from '@ui/utils';

/**
 * Facts of a tournament or dinner as icon rows (approved concept): a filled icon in the club colour on the left, the
 * small grey label and the value below it on the right.
 *
 * ```html
 * <dl appInfoList>
 *   <div><dt><ng-icon name="phosphorCurrencyEurFill" aria-hidden="true" /><span>Preis für Mitglieder</span></dt><dd>45 €</dd></div>
 * </dl>
 * ```
 *
 * The `dt` dissolves (`display: contents`) so icon, label and value share one grid: icon left over both lines, label
 * and value stacked right of it. `dt`/`dd` stay the label/value pair for screen readers.
 *
 * Rows take the full width; rows marked `data-half` (short pairs: menu + table, member + guest price) share a line,
 * from 375 px up (narrower phones stack them again).
 */
@Directive({
  selector: 'dl[appInfoList]',
  host: { 'data-slot': 'info-list' },
})
export class InfoList {
  /** Icon colour: club green, or the dinner blue. */
  readonly tone = input<'primary' | 'social'>('primary');

  constructor() {
    classes(() => [
      'grid grid-cols-1 gap-x-4 gap-y-3 min-[375px]:grid-cols-2 [&>div:not([data-half])]:col-span-full',
      '[&>div]:grid [&>div]:grid-cols-[1.5rem_minmax(0,1fr)] [&>div]:content-start [&>div]:items-start [&>div]:gap-x-3',
      '[&_dt]:contents [&_dt>span]:pt-[0.3em] [&_dt>span]:text-sm [&_dt>span]:text-muted-foreground',
      '[&_dt>ng-icon]:row-span-2 [&_dt>ng-icon]:mt-1',
      '[&_dd]:col-start-2 [&_dd]:break-words',
      this.tone() === 'social' ? '[&_dt>ng-icon]:text-[var(--social)]' : '[&_dt>ng-icon]:text-primary',
    ]);
  }
}
