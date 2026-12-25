import { Component, computed, inject, input, model } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { provideIcons } from '@ng-icons/core';
import { phosphorBowlSteamFill, phosphorChairFill, phosphorForkKnifeFill } from '@ng-icons/phosphor-icons/fill';
import { HlmLabelImports } from '@ui/label';
import { IconField } from '../../shared/forms/icon-field';
import { hlm } from '@ui/utils';
import { MenuDto, TableDto } from '../../core/api/generated';
import { I18n } from '../../core/i18n/i18n';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { SELECT_CLASSES } from '../../shared/forms/select';
import { tableOptionLabel } from './table-option';

/**
 * Starter, main course and table selects (admin registrations inline, members' guests with `labelled`). The starter
 * only when the social event offers starters (then it is required, like the main course).
 * Values are ids as strings, '' = none / no preference. Full tables are disabled except `ownTableId`.
 * `labelled` shows visible labels above the selects (members: never a bare "Kein Wunsch" without "Tisch").
 */
@Component({
  selector: 'app-social-choice-fields',
  imports: [HlmLabelImports, NgTemplateOutlet, TranslatePipe, IconField],
  providers: [provideIcons({ phosphorBowlSteamFill, phosphorChairFill, phosphorForkKnifeFill })],
  host: { class: 'contents' },
  template: `
    <!-- Member screens (labelled): label above, a grey leading icon inside the select; admin rows: bare selects -->
    @if (starters().length > 0) {
      <div [class]="fieldClasses()">
        @if (labelled()) {
          <label hlmLabel [for]="idPrefix() + '-starter'">{{ 'social_events.starter' | t }} *</label>
          <app-icon-field icon="phosphorBowlSteamFill"><ng-container *ngTemplateOutlet="starterSelect" /></app-icon-field>
        } @else {
          <ng-container *ngTemplateOutlet="starterSelect" />
        }
        @if (starterError(); as message) {
          <p [id]="idPrefix() + '-starter-error'" class="text-sm text-destructive">{{ message }}</p>
        }
      </div>
    }
    @if (menus().length > 0) {
      <div [class]="fieldClasses()">
        @if (labelled()) {
          <label hlmLabel [for]="idPrefix() + '-menu'">{{ 'social_events.menu' | t }} *</label>
          <app-icon-field icon="phosphorForkKnifeFill"><ng-container *ngTemplateOutlet="menuSelect" /></app-icon-field>
        } @else {
          <ng-container *ngTemplateOutlet="menuSelect" />
        }
        @if (menuError(); as message) {
          <p [id]="idPrefix() + '-menu-error'" class="text-sm text-destructive">{{ message }}</p>
        }
      </div>
    }
    @if (tables().length > 0) {
      <div [class]="fieldClasses()">
        @if (labelled()) {
          <label hlmLabel [for]="idPrefix() + '-table'">{{ 'social_events.table' | t }}</label>
          <app-icon-field icon="phosphorChairFill"><ng-container *ngTemplateOutlet="tableSelect" /></app-icon-field>
        } @else {
          <ng-container *ngTemplateOutlet="tableSelect" />
        }
      </div>
    }
    <ng-template #starterSelect>
      <select
        [id]="idPrefix() + '-starter'"
        [class]="selectClasses()"
        [attr.aria-label]="labelled() ? null : ('social_events.starter' | t)"
        [attr.aria-invalid]="starterError() ? true : null"
        [attr.aria-describedby]="starterError() ? idPrefix() + '-starter-error' : null"
        [value]="starterId()"
        (change)="starterId.set($any($event.target).value)"
      >
        <option value="">{{ 'social_events.select_starter' | t }}</option>
        @for (m of starters(); track m.id) {
          <option [value]="m.id" [selected]="String(m.id) === starterId()">{{ m.name }}</option>
        }
      </select>
    </ng-template>
    <ng-template #menuSelect>
      <select
        [id]="idPrefix() + '-menu'"
        [class]="selectClasses()"
        [attr.aria-label]="labelled() ? null : ('social_events.menu' | t)"
        [attr.aria-invalid]="menuError() ? true : null"
        [attr.aria-describedby]="menuError() ? idPrefix() + '-menu-error' : null"
        [value]="menuId()"
        (change)="menuId.set($any($event.target).value)"
      >
        <option value="">{{ 'social_events.select_menu' | t }}</option>
        @for (m of menus(); track m.id) {
          <option [value]="m.id" [selected]="String(m.id) === menuId()">{{ m.name }}</option>
        }
      </select>
    </ng-template>
    <ng-template #tableSelect>
      <select
        [id]="idPrefix() + '-table'"
        [class]="selectClasses()"
        [attr.aria-label]="labelled() ? null : ('social_events.table' | t)"
        [value]="tableId()"
        (change)="tableId.set($any($event.target).value)"
      >
        <option value="">{{ 'social_events.libero' | t }}</option>
        @for (tbl of tables(); track tbl.id) {
          <option [value]="tbl.id" [selected]="String(tbl.id) === tableId()" [disabled]="tbl.available === 0 && tbl.id !== ownTableId()">
            {{ tableOption(tbl) }}
          </option>
        }
      </select>
    </ng-template>
  `,
})
export class SocialChoiceFields {
  readonly menus = input.required<readonly MenuDto[]>();
  /** Starters (Vorspeisen); none: no starter select. */
  readonly starters = input<readonly MenuDto[]>([]);
  readonly tables = input.required<readonly TableDto[]>();
  /** The registration's current table: selectable even when full. */
  readonly ownTableId = input<number | null>(null);
  /** Prefix for the select ids (`<prefix>-menu`, `<prefix>-table`). */
  readonly idPrefix = input.required<string>();
  readonly menuId = model('');
  readonly starterId = model('');
  readonly tableId = model('');
  /** Visible "Menü *" / "Tisch" labels above the selects (member screens); otherwise aria-labels only. */
  readonly labelled = input(false);
  /** Shown under the menu select (e.g. "Das Feld Menü ist erforderlich."). */
  readonly menuError = input<string | null>(null);
  readonly starterError = input<string | null>(null);

  private readonly i18n = inject(I18n);
  protected readonly fieldClasses = computed(() => (this.labelled() ? 'flex flex-col gap-2 sm:flex-1' : 'contents'));
  protected readonly selectClasses = computed(() => hlm(SELECT_CLASSES, this.labelled() ? '' : 'sm:w-auto sm:min-w-36'));
  protected readonly String = String;

  protected tableOption(table: TableDto): string {
    return tableOptionLabel(this.i18n, table, this.ownTableId());
  }
}
