import { renderHook } from '@testing-library/react-native';

import catalogueData from '@/catalogue/italy.json';
import type { CatalogueBrand } from '@/catalogue/types';

import { useBrandLogo } from './useBrandLogo';

describe('useBrandLogo', () => {
  it('returns brand when brandId matches', () => {
    const { result } = renderHook(() => useBrandLogo('esselunga'));
    expect(result.current).toBeDefined();
    expect(result.current?.id).toBe('esselunga');
  });

  it('returns undefined when brandId is null', () => {
    const { result } = renderHook(() => useBrandLogo(null));
    expect(result.current).toBeUndefined();
  });

  it('returns undefined when brand not found', () => {
    const { result } = renderHook(() => useBrandLogo('non-existent'));
    expect(result.current).toBeUndefined();
  });

  // Story 18.6 — a catalogue OTA update that gains the brand is the whole 'auto-upgrade':
  // the stored id is untouched and the hook resolves the new entry on the next mount after
  // the catalogue bundle updates (it memoises on the id, so a live mutation does not re-render).
  it('resolves an unknown brand once a catalogue update carries it', () => {
    const before = renderHook(() => useBrandLogo('future-brand'));
    expect(before.result.current).toBeUndefined();
    before.unmount();

    const brands = catalogueData.brands as CatalogueBrand[];
    brands.push({ id: 'future-brand', name: 'Future', color: '#0C843C', logo: '', aliases: [] });
    try {
      const after = renderHook(() => useBrandLogo('future-brand'));
      expect(after.result.current?.name).toBe('Future');
      after.unmount();
    } finally {
      brands.pop();
    }
  });
});
