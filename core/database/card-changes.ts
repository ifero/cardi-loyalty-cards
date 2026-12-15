/**
 * Card change announcements
 * Story 16.67: signing in did not show the account's cards
 *
 * A sync writes downloaded cards after the wallet has already read the database, so the repository
 * announces the write here and every `useCards` reads again. Bulk upserts are announced: a sync's
 * download and a file import. Single local writes (add, edit, delete, favourite) are not, because
 * `CardList` re-reads on focus.
 */

import { logger } from '@/core/utils/logger';

type CardChangeListener = () => void;

const listeners = new Set<CardChangeListener>();

export const subscribeToCardChanges = (listener: CardChangeListener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const notifyCardsChanged = (): void => {
  for (const listener of listeners) {
    try {
      listener();
    } catch (error) {
      // One listener failing must not cost the others their refresh, nor fail the write that
      // has already committed.
      logger.error('[card-changes] listener threw', error);
    }
  }
};
