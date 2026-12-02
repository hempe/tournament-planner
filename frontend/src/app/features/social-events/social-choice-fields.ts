import { Component, inject, input, model } from '@angular/core';
import { MenuDto, TableDto } from '../../core/api/generated';
import { I18n } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { SELECT_CLASSES } from '../../shared/forms/select';

/**
 * Menu and table selects for an admin registration (add member, change a registration).
 * Values are ids as strings, '' = none / no preference. Full tables are disabled except `ownTableId`.
 */
@Component({
  selector: 'app-social-choice-fields',
  imports: [TranslatePipe],
  host: { class: 'contents' },
  template: `
    @if (menus().length > 0) {
      <select
        [id]="idPrefix() + '-menu'"
        [class]="selectClasses + ' sm:w-auto sm:min-w-36'"
        [attr.aria-label]="'social_events.menu' | t"
        [value]="menuId()"
        (change)="menuId.set($any($event.target).value)"
      >
        <option value="">{{ 'social_events.select_menu' | t }}</option>
        @for (m of menus(); track m.id) {
          <option [value]="m.id" [selected]="String(m.id) === menuId()">{{ m.name }}</option>
        }
      </select>
    }
    @if (tables().length > 0) {
      <select
        [id]="idPrefix() + '-table'"
        [class]="selectClasses + ' sm:w-auto sm:min-w-36'"
        [attr.aria-label]="'social_events.table' | t"
        [value]="tableId()"
        (change)="tableId.set($any($event.target).value)"
      >
        <option value="">{{ 'social_events.libero' | t }}</option>
        @for (tbl of tables(); track tbl.id) {
          <option [value]="tbl.id" [selected]="String(tbl.id) === tableId()" [disabled]="tbl.available === 0 && tbl.id !== ownTableId()">
            {{ tableLabel(tbl.number) }}
          </option>
        }
      </select>
    }
  `,
})
export class SocialChoiceFields {
  readonly menus = input.required<readonly MenuDto[]>();
  readonly tables = input.required<readonly TableDto[]>();
  /** The registration's current table: selectable even when full. */
  readonly ownTableId = input<number | null>(null);
  /** Prefix for the select ids (`<prefix>-menu`, `<prefix>-table`). */
  readonly idPrefix = input.required<string>();
  readonly menuId = model('');
  readonly tableId = model('');

  private readonly i18n = inject(I18n);
  protected readonly selectClasses = SELECT_CLASSES;
  protected readonly String = String;

  protected tableLabel(number: number): string {
    return this.i18n.t('social_events.table_number', { number });
  }
}
