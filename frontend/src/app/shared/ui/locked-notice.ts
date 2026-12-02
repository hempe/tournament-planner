import { Component, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorLockFill } from '@ng-icons/phosphor-icons/fill';
import { TranslatePipe } from '../../core/i18n/translate.pipe';

/**
 * "Anmeldung geschlossen …" as a clear notice with the filled lock (same icon as the calendar), instead of small grey
 * text next to disabled buttons. Pages show no unregister/save buttons while locked – nothing that looks clickable
 * but does nothing (older members took a disabled "abmelden" for done).
 */
@Component({
  selector: 'app-locked-notice',
  imports: [NgIcon, TranslatePipe],
  providers: [provideIcons({ phosphorLockFill })],
  template: `
    <div data-locked role="status" class="flex items-start gap-3 rounded-md bg-muted p-3">
      <ng-icon name="phosphorLockFill" size="22" class="mt-0.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <p class="pt-[0.2em]">{{ messageKey() | t }}</p>
    </div>
  `,
})
export class LockedNotice {
  readonly messageKey = input.required<string>();
}
