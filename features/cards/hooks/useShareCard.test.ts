import { act, renderHook } from '@testing-library/react-native';
import { Platform, Share } from 'react-native';

import type { LoyaltyCard } from '@/core/schemas';
import { decodeShareToken } from '@/core/sharing';
import { logger } from '@/core/utils/logger';

import { useShareCard } from './useShareCard';

const makeCard = (overrides: Partial<LoyaltyCard> = {}): LoyaltyCard => ({
  id: '123e4567-e89b-12d3-a456-426614174000',
  name: 'Conad',
  barcode: '1234567890123',
  barcodeFormat: 'EAN13',
  brandId: 'conad',
  color: 'red',
  isFavorite: false,
  lastUsedAt: null,
  usageCount: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides
});

const tokenFromUrl = (url: string) => url.slice(url.indexOf('#') + 1);

describe('useShareCard', () => {
  let shareSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
  });

  afterEach(() => {
    shareSpy.mockRestore();
    jest.restoreAllMocks();
  });

  it('shares the URL alone on iOS: { url } naming every v1 field', async () => {
    const { result } = renderHook(() => useShareCard());
    await act(async () => {
      await result.current.shareCard(makeCard());
    });

    expect(shareSpy).toHaveBeenCalledTimes(1);
    const arg = shareSpy.mock.calls[0][0];
    expect(Object.keys(arg)).toEqual(['url']);
    expect(arg.url).toMatch(/^https:\/\/cardiapp\.eu\/card\/#/);
    expect(decodeShareToken(tokenFromUrl(arg.url))).toEqual({
      ok: true,
      payload: {
        v: 1,
        n: 'Conad',
        b: '1234567890123',
        f: 'EAN13',
        i: 'conad',
        c: 'red'
      }
    });
  });

  it('shares the same URL as { message } on Android', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const { result } = renderHook(() => useShareCard());
    await act(async () => {
      await result.current.shareCard(makeCard());
    });

    const arg = shareSpy.mock.calls[0][0];
    expect(Object.keys(arg)).toEqual(['message']);
    expect(arg.message).toBe('https://cardiapp.eu/card/#' + tokenFromUrl(arg.message));
  });

  it('shares a custom card with i: null, name and colour', async () => {
    const { result } = renderHook(() => useShareCard());
    await act(async () => {
      await result.current.shareCard(
        makeCard({ brandId: null, name: 'Bar Sport', color: 'green' })
      );
    });

    const url: string = shareSpy.mock.calls[0][0].url;
    expect(decodeShareToken(tokenFromUrl(url))).toEqual({
      ok: true,
      payload: {
        v: 1,
        n: 'Bar Sport',
        b: '1234567890123',
        f: 'EAN13',
        i: null,
        c: 'green'
      }
    });
  });

  it('round-trips a 50-character name', async () => {
    const name = 'A'.repeat(50);
    const { result } = renderHook(() => useShareCard());
    await act(async () => {
      await result.current.shareCard(makeCard({ name }));
    });

    const url: string = shareSpy.mock.calls[0][0].url;
    const decoded = decodeShareToken(tokenFromUrl(url));
    expect(decoded.ok && decoded.payload.n).toBe(name);
  });

  it('logs a rejected share and exposes the failure message', async () => {
    const logSpy = jest.spyOn(logger, 'error').mockImplementation(() => {});
    shareSpy.mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(() => useShareCard());

    await act(async () => {
      await result.current.shareCard(makeCard());
    });

    expect(logSpy).toHaveBeenCalled();
    expect(result.current.shareError).toBe("Couldn't share the link. Try again.");
    logSpy.mockRestore();
  });

  it('leaves shareError null when the sheet is dismissed', async () => {
    shareSpy.mockResolvedValueOnce({ action: Share.dismissedAction });
    const { result } = renderHook(() => useShareCard());
    await act(async () => {
      await result.current.shareCard(makeCard());
    });
    expect(result.current.shareError).toBeNull();
  });
});
