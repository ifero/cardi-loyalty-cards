import { renderHook } from '@testing-library/react-native';

import { encodeShareToken, type SharePayloadV1 } from '@/core/sharing';

import { resolveImportedCard, useImportCard } from './useImportCard';

let mockAddCardResult: { addCard: jest.Mock; isLoading: boolean; error: string | null } = {
  addCard: jest.fn(),
  isLoading: false,
  error: null
};

jest.mock('@/features/cards/hooks/useAddCard', () => ({
  useAddCard: () => mockAddCardResult
}));

const payload = (overrides: Partial<SharePayloadV1> = {}): SharePayloadV1 => ({
  v: 1,
  n: 'Conad',
  b: '1234567890123',
  f: 'EAN13',
  i: 'conad',
  c: 'red',
  ...overrides
});

describe('resolveImportedCard', () => {
  it('fits a crafted link to what the schema and the duplicate check expect', () => {
    expect(resolveImportedCard(payload({ n: ` ${'x'.repeat(60)}`, b: ' 123 ' }))).toMatchObject({
      name: 'x'.repeat(50),
      barcode: '123'
    });
    // The 50-character cut falls inside the emoji: no lone surrogate is left behind.
    expect(resolveImportedCard(payload({ n: `${'x'.repeat(49)}😀` })).name).toBe('x'.repeat(49));
  });

  it('resolves a known format, brand and colour key', () => {
    expect(resolveImportedCard(payload())).toEqual({
      name: 'Conad',
      barcode: '1234567890123',
      format: 'EAN13',
      knownFormat: 'EAN13',
      brandId: 'conad',
      color: 'red',
      colorKnown: true
    });
  });

  it('keeps an unknown format verbatim and marks it unknown (18.3 unknown-format state)', () => {
    const card = resolveImportedCard(payload({ f: 'PDF417' }));
    expect(card.format).toBe('PDF417');
    expect(card.knownFormat).toBeNull();
  });

  it('keeps a custom card with a null brandId', () => {
    expect(resolveImportedCard(payload({ i: null, c: 'green' }))).toMatchObject({
      brandId: null,
      color: 'green',
      colorKnown: true
    });
  });

  it('falls back to the default colour when c is null or not a frozen key', () => {
    expect(resolveImportedCard(payload({ c: null }))).toMatchObject({
      color: 'grey',
      colorKnown: false
    });
    expect(resolveImportedCard(payload({ c: 'purple' }))).toMatchObject({
      color: 'grey',
      colorKnown: false
    });
  });
});

describe('useImportCard', () => {
  beforeEach(() => {
    mockAddCardResult = { addCard: jest.fn(), isLoading: false, error: null };
  });

  it('decodes a valid token into the resolved card', () => {
    const token = encodeShareToken(payload({ i: null, n: 'Bar Sport', c: 'green' }));
    const { result } = renderHook(() => useImportCard(token));

    expect(result.current.result).toEqual({
      ok: true,
      payload: payload({ i: null, n: 'Bar Sport', c: 'green' })
    });
    expect(result.current.card).toEqual({
      name: 'Bar Sport',
      barcode: '1234567890123',
      format: 'EAN13',
      knownFormat: 'EAN13',
      brandId: null,
      color: 'green',
      colorKnown: true
    });
  });

  it.each([
    [
      'a tampered token',
      (token: string) => `${token.slice(0, -1)}${token.endsWith('0') ? '1' : '0'}`
    ],
    ['garbage', () => 'not-a-token']
  ])('reports a decode failure for %s and no card', (_label, mangle) => {
    const token = mangle(encodeShareToken(payload()));
    const { result } = renderHook(() => useImportCard(token));

    expect(result.current.result.ok).toBe(false);
    expect(result.current.card).toBeNull();
  });

  it('treats a missing token as malformed input', () => {
    const { result } = renderHook(() => useImportCard(undefined));
    expect(result.current.result).toEqual({ ok: false, reason: 'malformed-base64' });
    expect(result.current.card).toBeNull();
  });

  it('exposes useAddCard loading and error as isSaving and saveError', () => {
    mockAddCardResult = { addCard: jest.fn(), isLoading: true, error: 'Failed to add card' };
    const { result } = renderHook(() => useImportCard(encodeShareToken(payload())));

    expect(result.current.isSaving).toBe(true);
    expect(result.current.saveError).toBe('Failed to add card');
  });
});
