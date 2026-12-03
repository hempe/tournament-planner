import { Component, input } from '@angular/core';
import { NgIcon } from '@ng-icons/core';

/**
 * A form field in the layout of the info rows (`InfoList`): the filled icon in a 1.5rem column on the left at the
 * height of the label, label + input + error message in the text column. So inputs line up with the text of the
 * details card above.
 *
 * ```html
 * <app-icon-field icon="phosphorForkKnifeFill" tone="social">
 *   <label hlmLabel for="menu">Menü *</label>
 *   <select id="menu">…</select>
 * </app-icon-field>
 * ```
 * The page registers the icon with `provideIcons`.
 */
@Component({
  selector: 'app-icon-field',
  imports: [NgIcon],
  host: { class: 'grid grid-cols-[1.5rem_minmax(0,1fr)] items-start gap-x-3', 'data-icon-field': '' },
  template: `
    @if (icon(); as name) {
      <ng-icon
        [name]="name"
        size="22"
        aria-hidden="true"
        class="mt-px"
        [class.text-primary]="tone() === 'primary'"
        [class.text-[var(--social)]]="tone() === 'social'"
      />
    } @else {
      <span aria-hidden="true"></span>
    }
    <div class="flex min-w-0 flex-col gap-2"><ng-content /></div>
  `,
})
export class IconField {
  /** Registered icon name; null keeps the empty column (e.g. the last name next to the first name's icon). */
  readonly icon = input.required<string | null>();
  /** Club green, or the dinner blue. */
  readonly tone = input<'primary' | 'social'>('primary');
}
