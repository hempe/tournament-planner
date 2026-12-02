import { TestBed } from '@angular/core/testing';
import { BackTarget } from './back-target';

describe('BackTarget', () => {
  it('handleBack runs the interceptor (and reports it) until it is released', () => {
    const back = TestBed.inject(BackTarget);
    const close = vi.fn();

    expect(back.handleBack()).toBe(false);
    back.intercept(close);
    expect(back.intercepting()).toBe(true);
    expect(back.handleBack()).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);

    back.release();
    expect(back.intercepting()).toBe(false);
    expect(back.handleBack()).toBe(false);
    expect(close).toHaveBeenCalledTimes(1);
  });
});
