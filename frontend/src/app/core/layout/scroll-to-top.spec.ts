import { Component, EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pathOf, scrollToTopOnPageChange } from './scroll-to-top';

@Component({ template: '' })
class Blank {}

describe('scrollToTopOnPageChange', () => {
  let scrollTo: ReturnType<typeof vi.spyOn>;
  let router: Router;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '**', component: Blank }])] });
    scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    router = TestBed.inject(Router);
    runInInjectionContext(TestBed.inject(EnvironmentInjector), scrollToTopOnPageChange);
    await router.navigateByUrl('/?month=2099-06');
  });

  afterEach(() => scrollTo.mockRestore());

  it('scrolls to the top when the page changes', async () => {
    await router.navigateByUrl('/events/1');
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('does not scroll when only the query changes (calendar month, day, view)', async () => {
    await router.navigateByUrl('/?month=2099-07');
    await router.navigateByUrl('/?month=2099-07&view=list');
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('does not scroll on the first page load', () => {
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('pathOf strips query and fragment', () => {
    expect(pathOf('/events/1?from=event#x')).toBe('/events/1');
    expect(pathOf('/')).toBe('/');
  });
});
