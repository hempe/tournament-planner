import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideIcons } from '@ng-icons/core';
import { phosphorForkKnifeFill } from '@ng-icons/phosphor-icons/fill';
import { IconField } from './icon-field';

@Component({
  imports: [IconField],
  providers: [provideIcons({ phosphorForkKnifeFill })],
  template: `
    <app-icon-field icon="phosphorForkKnifeFill" tone="social" data-testid="menu">
      <label for="menu">Menü</label><select id="menu"></select>
    </app-icon-field>
    <app-icon-field [icon]="null" data-testid="blank"><label for="x">Nachname</label><input id="x" /></app-icon-field>
  `,
})
class Host {}

describe('IconField', () => {
  async function render() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('icon column left (hidden from screen readers), label and input in the text column like the info rows', async () => {
    const el = await render();
    const field = el.querySelector('[data-testid="menu"]')!;

    expect(field.className).toContain('grid-cols-[1.5rem_minmax(0,1fr)]');
    const icon = field.querySelector('ng-icon')!;
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.classList.contains('text-[var(--social)]')).toBe(true);
    const column = field.querySelector(':scope > div')!;
    expect(column.querySelector('label')?.textContent).toBe('Menü');
    expect(column.querySelector('select')).not.toBeNull();
  });

  it('without an icon the column stays (empty), so the input keeps its place', async () => {
    const el = await render();
    const blank = el.querySelector('[data-testid="blank"]')!;

    expect(blank.querySelector('ng-icon')).toBeNull();
    expect(blank.querySelector(':scope > span[aria-hidden="true"]')).not.toBeNull();
    expect(blank.querySelector(':scope > div input')).not.toBeNull();
  });
});
