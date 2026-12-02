import { TestBed } from '@angular/core/testing';
import { Description } from './description';

describe('Description', () => {
  async function render(text: string | null) {
    const fixture = TestBed.createComponent(Description);
    fixture.componentRef.setInput('text', text);
    await fixture.whenStable();
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('p'));
  }

  it('one paragraph per sentence with a half-line gap; typed line breaks stay inside a paragraph', async () => {
    const paragraphs = await render('Start 9 Uhr. Bitte pünktlich.\nDanke!');

    expect(paragraphs.map((p) => p.textContent)).toEqual(['Start 9 Uhr.', 'Bitte pünktlich.\nDanke!']);
    expect(paragraphs[1].className).toContain('whitespace-pre-line');
    expect(paragraphs[0].className).toContain('[&+p]:mt-[0.6em]');
  });

  it('nothing for an empty description', async () => {
    expect(await render(null)).toHaveLength(0);
    expect(await render('   ')).toHaveLength(0);
  });
});
