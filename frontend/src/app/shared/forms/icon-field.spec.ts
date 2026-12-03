import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideIcons } from '@ng-icons/core';
import { phosphorForkKnifeFill } from '@ng-icons/phosphor-icons/fill';
import { IconField } from './icon-field';

@Component({
  imports: [IconField],
  providers: [provideIcons({ phosphorForkKnifeFill })],
  template: `
    <label for="menu">Menü</label>
    <app-icon-field icon="phosphorForkKnifeFill"><select id="menu"></select></app-icon-field>
  `,
})
class Host {}

describe('IconField (leading icon inside the field)', () => {
  it('grey icon inside the field on the left: no frame, taps go through, hidden from screen readers', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const field = (fixture.nativeElement as HTMLElement).querySelector('app-icon-field')!;

    const icon = field.querySelector('span')!;
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.className).toContain('pointer-events-none');
    expect(icon.className).toContain('absolute');
    expect(icon.className).toContain('text-muted-foreground');
    expect(icon.querySelector('ng-icon')).not.toBeNull();
  });

  it('the field keeps the full width and makes room for the icon; the label stays outside', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const field = el.querySelector('app-icon-field')!;

    expect(field.className).toContain('[&_select]:pl-10');
    expect(field.className).toContain('[&_input]:pl-10');
    expect(field.querySelector('select#menu')).not.toBeNull();
    expect(field.querySelector('label')).toBeNull();
  });
});
