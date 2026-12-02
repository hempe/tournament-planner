import { Component, computed, input } from '@angular/core';
import { withSentenceBreaks } from './sentence-breaks';

/**
 * A description as paragraphs: one sentence per paragraph (see `withSentenceBreaks`), about half a line of space between
 * them (chosen over a full empty line), line breaks typed by the admin kept inside a paragraph. Display only.
 */
@Component({
  selector: 'app-description',
  host: { class: 'block' },
  template: `
    @for (p of paragraphs(); track $index) {
      <p class="whitespace-pre-line [&+p]:mt-[0.6em]">{{ p }}</p>
    }
  `,
})
export class Description {
  readonly text = input<string | null>(null);
  protected readonly paragraphs = computed(() =>
    withSentenceBreaks(this.text() ?? '')
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => p !== ''),
  );
}
