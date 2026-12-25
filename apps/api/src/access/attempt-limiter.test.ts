import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AttemptLimiter } from './attempt-limiter';

const RULE = { window: 60, max: 3 };

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('AttemptLimiter (H251)', () => {
  it('refuse au-delà du nombre, et rouvre quand le plus ancien essai a une minute', () => {
    const limiter = new AttemptLimiter();
    const attempt = () => limiter.consume('a', RULE);
    for (let i = 0; i < 3; i++) {
      expect(attempt()).toEqual({ allowed: true, retryAfter: null });
      vi.advanceTimersByTime(10_000);
    }
    expect(attempt()).toEqual({ allowed: false, retryAfter: 30 });
    vi.advanceTimersByTime(29_999);
    expect(attempt()).toEqual({ allowed: false, retryAfter: 1 });
    vi.advanceTimersByTime(1);
    expect(attempt().allowed).toBe(true);
    // Le deuxième essai compte encore.
    expect(attempt()).toEqual({ allowed: false, retryAfter: 10 });
  });

  it('compte chaque clé à part', () => {
    const limiter = new AttemptLimiter();
    for (let i = 0; i < 4; i++) limiter.consume('a', RULE);
    expect(limiter.consume('a', RULE).allowed).toBe(false);
    expect(limiter.consume('b', RULE).allowed).toBe(true);
  });

  it('ne bloque jamais des essais assez espacés', () => {
    const limiter = new AttemptLimiter();
    for (let i = 0; i < 20; i++) {
      expect(limiter.consume('a', RULE).allowed).toBe(true);
      vi.advanceTimersByTime(20_000);
    }
  });
});
