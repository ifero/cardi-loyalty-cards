/**
 * useCards Hook Tests
 * Story 2.1: Display Card List - AC3, AC5
 */

import { renderHook, act, waitFor } from '@testing-library/react-native';

import * as cardRepository from '@/core/database';
import { LoyaltyCard } from '@/core/schemas';

import { useCards } from './useCards';

// Mock card repository
jest.mock('@/core/database', () => ({
  getAllCards: jest.fn(),
  subscribeToCardChanges: jest.fn()
}));

// Stands in for the repository's announcement that a sync has written cards.
const cardChangeListeners = new Set<() => void>();
const announceCardsChanged = () => {
  for (const listener of [...cardChangeListeners]) {
    listener();
  }
};

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('useCards', () => {
  const mockCards: LoyaltyCard[] = [
    {
      id: '1',
      name: 'Apple Store',
      barcode: '1234567890',
      barcodeFormat: 'CODE128',
      brandId: null,
      color: 'blue',
      isFavorite: false,
      lastUsedAt: null,
      usageCount: 0,
      createdAt: '2026-01-07T10:00:00Z',
      updatedAt: '2026-01-07T10:00:00Z'
    },
    {
      id: '2',
      name: 'Best Buy',
      barcode: '0987654321',
      barcodeFormat: 'EAN13',
      brandId: null,
      color: 'red',
      isFavorite: false,
      lastUsedAt: null,
      usageCount: 0,
      createdAt: '2026-01-08T10:00:00Z',
      updatedAt: '2026-01-08T10:00:00Z'
    }
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    cardChangeListeners.clear();
    (cardRepository.subscribeToCardChanges as jest.Mock).mockImplementation(
      (listener: () => void) => {
        cardChangeListeners.add(listener);
        return () => {
          cardChangeListeners.delete(listener);
        };
      }
    );
  });

  describe('Initial State', () => {
    it('returns initial state with loading true and empty cards', () => {
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue([]);

      const { result } = renderHook(() => useCards());

      expect(result.current.isLoading).toBe(true);
      expect(result.current.cards).toEqual([]);
      expect(result.current.error).toBeNull();
      expect(typeof result.current.refetch).toBe('function');
    });
  });

  describe('Fetching Cards - AC3', () => {
    it('fetches cards successfully and orders alphabetically', async () => {
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue(mockCards);

      const { result } = renderHook(() => useCards());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(cardRepository.getAllCards).toHaveBeenCalledTimes(1);
      expect(result.current.cards).toHaveLength(2);
      expect(result.current.cards[0]!.name).toBe('Apple Store');
      expect(result.current.cards[1]!.name).toBe('Best Buy');
      expect(result.current.error).toBeNull();
    });

    it('handles empty card list', async () => {
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue([]);

      const { result } = renderHook(() => useCards());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.cards).toEqual([]);
      expect(result.current.error).toBeNull();
    });

    it('sets loading to false after fetch completes', async () => {
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue(mockCards);

      const { result } = renderHook(() => useCards());

      // Initially loading
      expect(result.current.isLoading).toBe(true);

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });
    });
  });

  describe('Error Handling', () => {
    it('handles fetch errors gracefully', async () => {
      const errorMessage = 'Database error';
      (cardRepository.getAllCards as jest.Mock).mockRejectedValue(new Error(errorMessage));

      const { result } = renderHook(() => useCards());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.error).toBe(errorMessage);
      expect(result.current.cards).toEqual([]);
    });

    it('handles non-Error rejections', async () => {
      (cardRepository.getAllCards as jest.Mock).mockRejectedValue('String error');

      const { result } = renderHook(() => useCards());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.error).toBe('Failed to load cards');
      expect(result.current.cards).toEqual([]);
    });
  });

  describe('Refetch Functionality', () => {
    it('refetches cards when refetch is called', async () => {
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue(mockCards);

      const { result } = renderHook(() => useCards());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Clear previous calls
      jest.clearAllMocks();
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue([mockCards[0]]);

      await act(async () => {
        await result.current.refetch();
      });

      expect(cardRepository.getAllCards).toHaveBeenCalledTimes(1);
      expect(result.current.cards).toEqual([mockCards[0]]);
    });

    it('keeps isLoading false during a refetch so the list is not unmounted (Story 9.3, AC6)', async () => {
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue(mockCards);

      const { result } = renderHook(() => useCards());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Mock delayed response for the refetch
      let resolvePromise: (value: LoyaltyCard[]) => void;
      const delayedPromise = new Promise<LoyaltyCard[]>((resolve) => {
        resolvePromise = resolve;
      });
      (cardRepository.getAllCards as jest.Mock).mockReturnValue(delayedPromise);

      act(() => {
        result.current.refetch();
      });

      // After the initial load, a focus refetch must NOT flip isLoading back to
      // true — otherwise CardList swaps the FlashList for a spinner, remounts it,
      // and the scroll position resets to the top. Data updates in place instead.
      expect(result.current.isLoading).toBe(false);

      await act(async () => {
        resolvePromise!(mockCards);
        await delayedPromise;
      });

      expect(result.current.isLoading).toBe(false);
    });

    it('clears error on successful refetch', async () => {
      // First call fails
      (cardRepository.getAllCards as jest.Mock).mockRejectedValue(new Error('Initial error'));

      const { result } = renderHook(() => useCards());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.error).toBe('Initial error');

      // Refetch succeeds
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue(mockCards);

      await act(async () => {
        await result.current.refetch();
      });

      expect(result.current.error).toBeNull();
      expect(result.current.cards).toEqual(mockCards);
    });
  });

  // Story 16.67: sign-in lands on Home, which reads the database at once; the sync writes the
  // account's cards about a second later, and the repository announces it.
  describe('Cards written by a sync (Story 16.67)', () => {
    it('reads again when cards are announced and shows them, isLoading staying false', async () => {
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue([]);
      const loadingStates: boolean[] = [];
      const { result } = renderHook(() => {
        const value = useCards();
        loadingStates.push(value.isLoading);
        return value;
      });
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });
      expect(result.current.cards).toEqual([]);
      const rendersBeforeSync = loadingStates.length;

      const syncRead = deferred<LoyaltyCard[]>();
      (cardRepository.getAllCards as jest.Mock).mockReturnValue(syncRead.promise);
      act(() => {
        announceCardsChanged();
      });

      expect(cardRepository.getAllCards).toHaveBeenCalledTimes(2);
      expect(result.current.isLoading).toBe(false);

      await act(async () => {
        syncRead.resolve(mockCards);
        await syncRead.promise;
      });

      expect(result.current.cards).toEqual(mockCards);
      expect(result.current.error).toBeNull();
      expect(loadingStates.slice(rendersBeforeSync)).not.toContain(true);
    });

    it('refreshes every mounted useCards, as Home mounts two', async () => {
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue([]);
      const screen = renderHook(() => useCards());
      const list = renderHook(() => useCards());
      await waitFor(() => {
        expect(screen.result.current.isLoading).toBe(false);
        expect(list.result.current.isLoading).toBe(false);
      });

      (cardRepository.getAllCards as jest.Mock).mockResolvedValue(mockCards);
      await act(async () => {
        announceCardsChanged();
      });

      expect(screen.result.current.cards).toEqual(mockCards);
      expect(list.result.current.cards).toEqual(mockCards);
    });

    it('sets error when the re-read fails, keeping the cards it had', async () => {
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue(mockCards);
      const { result } = renderHook(() => useCards());
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      (cardRepository.getAllCards as jest.Mock).mockRejectedValue(new Error('Database error'));
      await act(async () => {
        announceCardsChanged();
      });

      expect(result.current.error).toBe('Database error');
      expect(result.current.cards).toEqual(mockCards);
      expect(result.current.isLoading).toBe(false);
    });

    it('keeps the newer read on screen when an older read resolves after it', async () => {
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue([]);
      const { result } = renderHook(() => useCards());
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      const olderRead = deferred<LoyaltyCard[]>();
      const newerRead = deferred<LoyaltyCard[]>();
      (cardRepository.getAllCards as jest.Mock)
        .mockReturnValueOnce(olderRead.promise)
        .mockReturnValueOnce(newerRead.promise);

      // A focus refetch that read before the sync committed, then the sync's own re-read.
      act(() => {
        result.current.refetch();
      });
      act(() => {
        announceCardsChanged();
      });

      await act(async () => {
        newerRead.resolve(mockCards);
        await newerRead.promise;
      });
      expect(result.current.cards).toEqual(mockCards);

      await act(async () => {
        olderRead.resolve([]);
        await olderRead.promise;
      });

      expect(result.current.cards).toEqual(mockCards);
      expect(result.current.isLoading).toBe(false);
    });

    it('does not let an older read that fails late put an error over a newer read', async () => {
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue([]);
      const { result } = renderHook(() => useCards());
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      const olderRead = deferred<LoyaltyCard[]>();
      (cardRepository.getAllCards as jest.Mock)
        .mockReturnValueOnce(olderRead.promise)
        .mockResolvedValueOnce(mockCards);

      act(() => {
        result.current.refetch();
      });
      await act(async () => {
        announceCardsChanged();
      });
      await act(async () => {
        olderRead.reject(new Error('stale failure'));
        await olderRead.promise.catch(() => {});
      });

      expect(result.current.cards).toEqual(mockCards);
      expect(result.current.error).toBeNull();
    });

    it('finishes loading when the first read is overtaken by a sync re-read', async () => {
      const firstRead = deferred<LoyaltyCard[]>();
      (cardRepository.getAllCards as jest.Mock)
        .mockReturnValueOnce(firstRead.promise)
        .mockResolvedValueOnce(mockCards);
      const { result } = renderHook(() => useCards());
      expect(result.current.isLoading).toBe(true);

      await act(async () => {
        announceCardsChanged();
      });

      expect(result.current.isLoading).toBe(false);
      expect(result.current.cards).toEqual(mockCards);

      await act(async () => {
        firstRead.resolve([]);
        await firstRead.promise;
      });

      expect(result.current.cards).toEqual(mockCards);
    });

    it('removes its listener on unmount, so cards written later cause no re-read', async () => {
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue([]);
      const { result, unmount } = renderHook(() => useCards());
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });
      expect(cardChangeListeners.size).toBe(1);

      unmount();
      expect(cardChangeListeners.size).toBe(0);
      announceCardsChanged();

      expect(cardRepository.getAllCards).toHaveBeenCalledTimes(1);
    });

    it('does not update state when a read in flight resolves after unmount', async () => {
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue([]);
      const { result, unmount } = renderHook(() => useCards());
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      const lateRead = deferred<LoyaltyCard[]>();
      (cardRepository.getAllCards as jest.Mock).mockReturnValue(lateRead.promise);
      act(() => {
        announceCardsChanged();
      });
      unmount();

      await act(async () => {
        lateRead.resolve(mockCards);
        await lateRead.promise;
      });

      expect(result.current.cards).toEqual([]);
    });
  });

  describe('Offline Access - AC5', () => {
    it('works with local database (no network required)', async () => {
      (cardRepository.getAllCards as jest.Mock).mockResolvedValue(mockCards);

      const { result } = renderHook(() => useCards());

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Should work without network - uses local database
      expect(result.current.cards).toEqual(mockCards);
      expect(result.current.error).toBeNull();
    });
  });
});
