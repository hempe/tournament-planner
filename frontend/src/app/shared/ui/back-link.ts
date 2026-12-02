import { Component, DestroyRef, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft } from '@ng-icons/lucide';
import { BackTarget, BackTargetValue } from '../../core/layout/back-target';
import { TranslatePipe } from '../../core/i18n/translate.pipe';

/**
 * "← Zurück" above a page heading. The chevron sits flush with the content's left edge
 * (no button padding), so it lines up with the title below.
 * It also registers its target with `BackTarget`: on phones "‹ Zurück" is shown in the top bar instead (installed
 * PWA: no browser back button), on desktop only here, next to the content.
 */
@Component({
  selector: 'app-back-link',
  imports: [RouterLink, NgIcon, TranslatePipe],
  providers: [provideIcons({ lucideChevronLeft })],
  // Desktop only: on phones the same link sits top left in the green bar (app convention), never both
  host: { class: 'hidden sm:block' },
  template: `
    <a
      data-back-link
      [routerLink]="link()"
      [queryParams]="queryParams()"
      class="-ml-1 inline-flex h-11 items-center gap-1 rounded-md pr-2 text-base text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <ng-icon name="lucideChevronLeft" class="shrink-0 text-base" aria-hidden="true" />
      <span class="pt-[0.3em]">{{ 'nav.back' | t }}</span>
    </a>
  `,
})
export class BackLink {
  readonly link = input.required<string | readonly (string | number)[]>();
  readonly queryParams = input<Record<string, string> | null>(null);

  constructor() {
    const back = inject(BackTarget);
    let registered: BackTargetValue | null = null;
    effect(() => {
      registered = { link: this.link(), queryParams: this.queryParams() };
      back.set(registered);
    });
    inject(DestroyRef).onDestroy(() => {
      if (registered) {
        back.clear(registered);
      }
    });
  }
}
