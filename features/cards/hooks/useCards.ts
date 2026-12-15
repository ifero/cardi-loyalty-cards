/**
 * useCards Hook
 * Story 2.1: Display Card List
 *
 * Hook to fetch and manage loyalty cards from local database.
 * Orders cards by creation date (newest first) per AC3.
 */

import { useState, useEffect, useCallback, useRef } from 'react';

import { getAllCards, subscribeToCardChanges } from '@/core/database';
import { LoyaltyCard } from '@/core/schemas';

interface UseCardsResult {
  /** Array of loyalty cards ordered by createdAt DESC */
  cards: LoyaltyCard[];
  /** Loading state while fetching */
  isLoading: boolean;
  /** Error message if fetch failed */
  error: string | null;
  /** Refetch cards from database */
  refetch: () => Promise<void>;
}

/**
 * Hook to fetch and manage loyalty cards
 *
 * @returns Cards array, loading state, error, and refetch function
 *
 * @example
 * ```tsx
 * const { cards, isLoading, error, refetch } = useCards();
 * ```
 */
export const useCards = (): UseCardsResult => {
  const [cards, setCards] = useState<LoyaltyCard[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);
  // Reads are numbered as they start, and only the one that started last may set state: a focus
  // refetch and a sync's re-read can overlap, and an older read resolving late must not put its
  // stale cards back on screen. Unmounting takes a number too, which retires any read in flight.
  const latestReadRef = useRef(0);

  const fetchCards = useCallback(async () => {
    const readId = ++latestReadRef.current;
    const isLatestRead = () => readId === latestReadRef.current;
    try {
      // Only drive the full-screen loading state on the FIRST load. Subsequent
      // refetches (e.g. CardList's useFocusEffect on back-navigation) update the
      // data in place, so CardList keeps its FlashList mounted and preserves the
      // user's scroll position instead of remounting at the top. (Story 9.3, AC6)
      if (!hasLoadedRef.current) {
        setIsLoading(true);
      }
      setError(null);
      // getAllCards returns cards ordered by createdAt DESC (newest first) per AC3
      const fetchedCards = await getAllCards();
      if (isLatestRead()) {
        setCards(fetchedCards);
      }
    } catch (err) {
      if (isLatestRead()) {
        setError(err instanceof Error ? err.message : 'Failed to load cards');
      }
    } finally {
      // A superseded read leaves the loading state to the read that replaced it.
      if (isLatestRead()) {
        hasLoadedRef.current = true;
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchCards();
    // A sync writes the account's cards after this first read — about a second after sign-in lands
    // on Home — so read again whenever the repository announces it. (Story 16.67)
    const unsubscribe = subscribeToCardChanges(() => {
      fetchCards();
    });
    return () => {
      unsubscribe();
      latestReadRef.current += 1;
    };
  }, [fetchCards]);

  return {
    cards,
    isLoading,
    error,
    refetch: fetchCards
  };
};
