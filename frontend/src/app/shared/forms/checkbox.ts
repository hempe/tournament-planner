/**
 * Native checkboxes in forms: 24 px box in a 44 px tall label row, so the whole line is the tap target
 * (most members are 60+). Use on the <label> that wraps the <input>.
 */
export const CHECKBOX_LABEL_CLASSES = 'flex min-h-11 cursor-pointer items-center gap-3';
export const CHECKBOX_CLASSES = 'size-6 shrink-0 accent-primary';
/** Row selection in tables (list checkboxes): a bit smaller, still well above the old 16 px. */
export const ROW_CHECKBOX_CLASSES = 'size-5 shrink-0 accent-primary';
