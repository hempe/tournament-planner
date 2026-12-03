import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { SessionStore } from '../auth/session.store';
import { I18n } from '../i18n/i18n';
import { AdminTabBar } from './admin-tab-bar';

@Component({ template: '' })
class Blank {}

describe('AdminTabBar', () => {
  const isAdmin = signal(true);

  async function render(url = '/') {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: Blank }]),
        { provide: SessionStore, useValue: { isAdmin: computed(() => isAdmin()) } },
      ],
    });
    TestBed.inject(I18n).use('de', { nav: { home: 'Startseite', events: 'Anlässe', users: 'Benutzer', admin: 'Administration' } });
    await TestBed.inject(Router).navigateByUrl(url);
    const fixture = TestBed.createComponent(AdminTabBar);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => isAdmin.set(true));

  it('admins on phones: Startseite, Anlässe, Benutzer at the bottom (hidden from sm up)', async () => {
    const el = await render();
    const nav = el.querySelector('[data-admin-tabs]')!;

    expect(nav.className).toContain('fixed');
    expect(nav.className).toContain('bottom-0');
    expect(nav.className).toContain('sm:hidden');
    const tabs = Array.from(nav.querySelectorAll('a:not([hidden])'));
    expect(tabs.map((a) => a.textContent?.trim())).toEqual(['Startseite', 'Anlässe', 'Benutzer']);
    expect(tabs.map((a) => a.getAttribute('href'))).toEqual(['/', '/events', '/users']);
  });

  it('marks the current area; "Anlässe" also for the dinner admin pages', async () => {
    let el = await render('/users');
    expect(el.querySelector('a[href="/users"]')?.getAttribute('aria-current')).toBe('page');
    expect(el.querySelector('a[href="/"]')?.getAttribute('aria-current')).toBeNull();

    TestBed.resetTestingModule();
    el = await render('/social-events/3/admin');
    expect(el.querySelector('a[href="/events"]')?.getAttribute('aria-current')).toBe('page');
  });

  it('members get no tab bar', async () => {
    isAdmin.set(false);
    const el = await render();

    expect(el.querySelector('[data-admin-tabs]')).toBeNull();
  });
});
