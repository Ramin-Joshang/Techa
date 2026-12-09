import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  findInvalidKavenegarTokens,
  KAVENEGAR_TEMPLATE_NAME_REGEX,
} from '@techa/shared';
import {
  clearRecentSearches,
  readRecentSearches,
  removeRecentSearch,
  saveRecentSearch,
  splitHighlightSegments,
} from '../../src/lib/platform-features-client';

describe('Frontend Platform Features: Quick Search Highlight, Recent Searches & Kavenegar Helpers', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
    };
    (globalThis as any).window = { localStorage: mockStorage };
  });

  afterEach(() => {
    (globalThis as any).window = originalWindow;
  });

  it('highlights search matches safely without breaking regex metacharacters', () => {
    const segments = splitHighlightSegments('آموزش کامل Next.js و React 19', 'Next.js');
    expect(segments).toEqual([
      { text: 'آموزش کامل ', match: false },
      { text: 'Next.js', match: true },
      { text: ' و React 19', match: false },
    ]);

    const special = splitHighlightSegments('مقایسه C++ و TypeScript', 'c++');
    expect(special.some((s) => s.match && s.text === 'C++')).toBe(true);

    // Queries shorter than 2 chars should not highlight
    expect(splitHighlightSegments('React', 'R')).toEqual([{ text: 'React', match: false }]);
  });

  it('persists up to 5 deduplicated recent searches in localStorage', () => {
    saveRecentSearch('React');
    saveRecentSearch('Next.js');
    saveRecentSearch('TypeScript');
    saveRecentSearch('Tailwind');
    saveRecentSearch('MongoDB');
    saveRecentSearch('Docker');

    const stored = readRecentSearches();
    expect(stored).toEqual(['Docker', 'MongoDB', 'Tailwind', 'TypeScript', 'Next.js']);

    // Re-searching moves term to front without duplicate
    const updated = saveRecentSearch('Tailwind');
    expect(updated[0]).toBe('Tailwind');
    expect(updated.length).toBe(5);

    const afterRemove = removeRecentSearch('MongoDB');
    expect(afterRemove).not.toContain('MongoDB');

    expect(clearRecentSearches()).toEqual([]);
  });

  it('validates Kavenegar template names and token whitelist on the client', () => {
    expect(KAVENEGAR_TEMPLATE_NAME_REGEX.test('techa-otp-1')).toBe(true);
    expect(KAVENEGAR_TEMPLATE_NAME_REGEX.test('techa_otp')).toBe(false);
    expect(findInvalidKavenegarTokens('کد %token و %token20')).toEqual([]);
    expect(findInvalidKavenegarTokens('کد %token و %token4')).toEqual(['%token4']);
  });
});
