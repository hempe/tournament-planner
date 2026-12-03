import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { routerFeatures } from './app.config';

/** Page transitions: every navigation goes through the browser's view transition (old page fades out, new one in). */
describe('routerFeatures', () => {
  afterEach(() => {
    delete (document as { startViewTransition?: unknown }).startViewTransition;
  });

  it('navigations run as a view transition', async () => {
    const start = vi.fn((update: () => Promise<void>) => {
      const updateCallbackDone = update();
      return { updateCallbackDone, ready: updateCallbackDone, finished: updateCallbackDone, skipTransition: vi.fn() };
    });
    Object.defineProperty(document, 'startViewTransition', { value: start, configurable: true });
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '**', children: [] }], ...routerFeatures)] });
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/events/3');
    await router.navigateByUrl('/');

    expect(start).toHaveBeenCalledTimes(2);
    expect(router.url).toBe('/');
  });
});
