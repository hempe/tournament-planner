import { TestBed } from '@angular/core/testing';
import { BAND_CREST, BAND_MIN_HEIGHT } from './band';
import { Hero } from './hero';

describe('green bands on phones (start band and tournament header band)', () => {
  it('the tournament band uses the shared minimum height and crest, so switching pages does not move edge or crest', async () => {
    const fixture = TestBed.createComponent(Hero);
    fixture.componentRef.setInput('title', 'Damen- und Herrentag');
    fixture.componentRef.setInput('overlap', true);
    await fixture.whenStable();
    const header = (fixture.nativeElement as HTMLElement).querySelector('[data-hero]')!;

    expect(header.className).toContain(BAND_MIN_HEIGHT);
    for (const cls of BAND_CREST.split(' ')) {
      expect(header.querySelector('img')!.classList.contains(cls)).toBe(true);
    }
  });
});
