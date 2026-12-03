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
      'flex flex-col gap-3',
      '[&>div]:grid [&>div]:grid-cols-[1.5rem_minmax(0,1fr)] [&>div]:items-start [&>div]:gap-x-3',
      '[&_dt]:contents [&_dt>span]:pt-[0.3em] [&_dt>span]:text-sm [&_dt>span]:text-muted-foreground',
      '[&_dt>ng-icon]:row-span-2 [&_dt>ng-icon]:mt-1',
      '[&_dd]:col-start-2 [&_dd]:break-words',
      this.tone() === 'social' ? '[&_dt>ng-icon]:text-[var(--social)]' : '[&_dt>ng-icon]:text-primary',
    ]);
  }
}
