import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { BackTarget } from '../../core/layout/back-target';
import { BackLink } from './back-link';
import { Badge } from './badge';
import { InfoList } from './info-list';
import { Page, PageHeader } from './page';

@Component({
  imports: [BackLink, Badge, InfoList, Page, PageHeader],
  template: `
    <div appPage width="wide" data-testid="page">
      <app-back-link [link]="['/events', 3]" [queryParams]="{ month: '2099-06' }" />
      <app-page-header title="Titel" subtitle="Samstag">
        <div meta><span appBadge variant="secondary" data-testid="badge">Auf Warteliste</span></div>
        <button type="button">Aktion</button>
      </app-page-header>
      <app-page-header title="Ohne" data-testid="plain" />
      <dl appInfoList data-testid="green">
        <div><dt><span>Menü</span></dt><dd>Fisch</dd></div>
      </dl>
      <dl appInfoList tone="social" data-testid="blue">
        <div><dt><span>Tisch</span></dt><dd>Tisch 2</dd></div>
      </dl>
    </div>
  `,
})
class Host {}

describe('shared UI', () => {
  async function render() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(I18n).use('de', { nav: { back: 'Zurück' } });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('back link: chevron + translated text, link with query params, flush left', async () => {
    const el = await render();
    const link = el.querySelector<HTMLAnchorElement>('[data-back-link]')!;

    expect(link.getAttribute('href')).toBe('/events/3?month=2099-06');
    expect(link.textContent?.trim()).toBe('Zurück');
    expect(link.querySelector('ng-icon')?.getAttribute('name')).toBe('lucideChevronLeft');
    expect(link.className).toContain('-ml-1');
    // desktop only: on phones the top bar shows "Zurück" instead
    expect(link.closest('app-back-link')?.className).toBe('hidden sm:block');
  });

  it('back link: registers its target for the top bar and clears it when the page goes away', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const back = TestBed.inject(BackTarget);
    const first = TestBed.createComponent(BackLink);
    first.componentRef.setInput('link', ['/events', 3]);
    first.componentRef.setInput('queryParams', { month: '2099-06' });
    await first.whenStable();
    expect(back.current()).toEqual({ link: ['/events', 3], queryParams: { month: '2099-06' } });

    // navigating: the next page's link registers before the old one is destroyed
    const next = TestBed.createComponent(BackLink);
    next.componentRef.setInput('link', '/users');
    await next.whenStable();
    first.destroy();
    expect(back.current()).toEqual({ link: '/users', queryParams: null });

    next.destroy();
    expect(back.current()).toBeNull();
  });

  it('page header: subtitle above the h1, meta content and actions', async () => {
    const el = await render();
    const header = el.querySelector('app-page-header')!;

    expect(header.querySelector('[data-subtitle]')?.textContent).toContain('Samstag');
    expect(header.querySelector('h1')?.textContent).toContain('Titel');
    expect(header.querySelector('[data-testid="badge"]')).not.toBeNull();
    expect(header.querySelector('button')?.textContent).toContain('Aktion');
    expect(el.querySelector('[data-testid="plain"] [data-subtitle]')).toBeNull();
  });

  it('page: centred column with the chosen width', async () => {
    const el = await render();
    const page = el.querySelector('[data-testid="page"]')!;

    expect(page.className).toContain('max-w-5xl');
    expect(page.className).toContain('mx-auto');
  });

  it('badge: pill with variant colours and the Hind Guntur top nudge', async () => {
    const el = await render();
    const badge = el.querySelector('[data-testid="badge"]')!;

    expect(badge.getAttribute('data-slot')).toBe('badge');
    expect(badge.className).toContain('rounded-full');
    expect(badge.className).toContain('bg-secondary');
    expect(badge.className).toContain('pt-[0.3em]');
  });

  it('info list: icon column left, label and value stacked right; icon in club green or dinner blue', async () => {
    const el = await render();
    const green = el.querySelector('[data-testid="green"]')!;
    const blue = el.querySelector('[data-testid="blue"]')!;

    expect(green.getAttribute('data-slot')).toBe('info-list');
    expect(green.className).toContain('[&>div]:grid-cols-[1.5rem_minmax(0,1fr)]');
    expect(green.className).toContain('[&_dt]:contents');
    // full-width rows by default, data-half rows pair up from 375 px
    expect(green.className).toContain('min-[375px]:grid-cols-2');
    expect(green.className).toContain('[&>div:not([data-half])]:col-span-full');
    expect(green.className).toContain('[&_dt>ng-icon]:text-primary');
    expect(blue.className).toContain('[&_dt>ng-icon]:text-[var(--social)]');
    expect(blue.className).not.toContain('[&_dt>ng-icon]:text-primary');
  });
});
