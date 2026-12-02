import { TableDto } from '../../core/api/generated';
import { I18n } from '../../core/i18n/i18n';

/**
 * Text of a table in a select: "Tisch 1 – 2 Plätze frei", "Tisch 2 – voll", or "Tisch 3 – dein Platz" for the
 * registration's current table (selectable even when full). Full tables stay disabled options, but now say why.
 */
export function tableOptionLabel(i18n: I18n, table: TableDto, ownTableId: number | null = null): string {
  if (table.id === ownTableId) {
    return i18n.t('social_events.table_option_own', { number: table.number });
  }
  if (table.available <= 0) {
    return i18n.t('social_events.table_option_full', { number: table.number });
  }
  return i18n.choice('social_events.table_option_free', table.available, { number: table.number });
}
