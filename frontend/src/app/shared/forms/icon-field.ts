import { Component, input } from '@angular/core';
import { NgIcon } from '@ng-icons/core';

/**
 * Leading icon inside an input or select (as in banking apps: a fork in the menu select, a person in the name field).
 * Wraps only the field; label and error message stay outside as usual. The field keeps the full width (one left edge
 * with the buttons); the icon is grey, has no frame and lets taps through, so it never looks like a button.
 *
 * ```html
 * <label hlmLabel for="menu">Menü *</label>
 * <app-icon-field icon="phosphorForkKnifeFill"><select id="menu">…</select></app-icon-field>
 * ```
 * The page registers the icon with `provideIcons`.
 */
@Component({
  selector: 'app-icon-field',
  imports: [NgIcon],
  host: { class: 'relative block [&_input]:pl-10 [&_select]:pl-10', 'data-icon-field': '' },
  template: `
    <span class="pointer-events-none absolute inset-y-0 left-3 z-10 flex items-center text-muted-foreground" aria-hidden="true">
      <ng-icon [name]="icon()" size="20" />
    </span>
    <ng-content />
  `,
})
export class IconField {
  readonly icon = input.required<string>();
}
