import { Component, computed, inject } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { phosphorFilePdfFill, phosphorHourglassFill } from '@ng-icons/phosphor-icons/fill';
import { HlmAlertDialogImports } from '@ui/alert-dialog';
import { HlmButtonImports } from '@ui/button';
import { TranslatePipe } from '../i18n/translate.pipe';
import { ConfirmService } from './confirm.service';

@Component({
  selector: 'app-confirm-dialog',
  imports: [HlmAlertDialogImports, HlmButtonImports, NgIcon, TranslatePipe],
  providers: [provideIcons({ phosphorFilePdfFill, phosphorHourglassFill })],
  template: `
    <hlm-alert-dialog [state]="state()" (closed)="confirm.answer(null)">
      <hlm-alert-dialog-content *hlmAlertDialogPortal>
        <hlm-alert-dialog-header>
          @if (confirm.pending()?.icon === 'waitlist') {
            <!-- Waitlist: the amber hourglass, so nobody takes it for a normal registration -->
            <span data-dialog-icon="waitlist" class="mx-auto mb-1 flex size-14 items-center justify-center rounded-full bg-amber-700 text-white sm:mx-0">
              <ng-icon name="phosphorHourglassFill" size="30" aria-hidden="true" />
            </span>
          }
          <h2 hlmAlertDialogTitle>{{ confirm.pending()?.title || ('calendar.confirmation' | t) }}</h2>
          <!-- Blank lines in a message are paragraphs -->
          <p hlmAlertDialogDescription class="whitespace-pre-line">{{ confirm.pending()?.message }}</p>
          @if (confirm.pending()?.link; as link) {
            <!-- Read first (rules PDF): a new tab / the phone's PDF view; the dialog stays open for the answer -->
            <a hlmBtn variant="outline" data-dialog-link class="mt-2 w-full sm:w-auto sm:self-start" [href]="link.href" target="_blank">
              <ng-icon name="phosphorFilePdfFill" size="20" aria-hidden="true" class="text-primary" />
              {{ link.label }}
            </a>
          }
        </hlm-alert-dialog-header>
        <hlm-alert-dialog-footer class="flex-col-reverse sm:flex-row">
          <button hlmAlertDialogCancel (click)="confirm.answer(null)">{{ confirm.pending()?.cancelLabel || ('actions.cancel' | t) }}</button>
          @for (action of confirm.pending()?.actions; track action.value) {
            <button
              hlmAlertDialogAction
              [variant]="action.danger ? 'destructive' : 'default'"
              [class]="action.warning ? warningClasses : ''"
              (click)="confirm.answer(action.value)"
            >
              {{ action.label || ('actions.confirm' | t) }}
            </button>
          }
        </hlm-alert-dialog-footer>
      </hlm-alert-dialog-content>
    </hlm-alert-dialog>
  `,
})
export class ConfirmDialog {
  protected readonly confirm = inject(ConfirmService);
  /** Amber 700 with white text (5:1). */
  protected readonly warningClasses = 'bg-amber-700 text-white hover:bg-amber-800 focus-visible:ring-amber-700/40';
  protected readonly state = computed(() => (this.confirm.pending() ? 'open' : 'closed'));
}
