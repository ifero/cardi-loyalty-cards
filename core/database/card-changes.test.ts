import { logger } from '@/core/utils/logger';

import { notifyCardsChanged, subscribeToCardChanges } from './card-changes';

jest.mock('@/core/utils/logger', () => ({ logger: { error: jest.fn() } }));

describe('card-changes', () => {
  it('tells every subscribed listener', () => {
    const first = jest.fn();
    const second = jest.fn();
    const unsubscribeFirst = subscribeToCardChanges(first);
    const unsubscribeSecond = subscribeToCardChanges(second);

    notifyCardsChanged();

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
    unsubscribeFirst();
    unsubscribeSecond();
  });

  it('stops telling a listener once it has unsubscribed', () => {
    const listener = jest.fn();
    const unsubscribe = subscribeToCardChanges(listener);

    unsubscribe();
    notifyCardsChanged();

    expect(listener).not.toHaveBeenCalled();
  });

  it('still tells the other listeners when one throws', () => {
    const failure = new Error('listener failed');
    const throwing = jest.fn(() => {
      throw failure;
    });
    const after = jest.fn();
    const unsubscribeThrowing = subscribeToCardChanges(throwing);
    const unsubscribeAfter = subscribeToCardChanges(after);

    expect(() => notifyCardsChanged()).not.toThrow();

    expect(throwing).toHaveBeenCalledTimes(1);
    expect(after).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith('[card-changes] listener threw', failure);
    unsubscribeThrowing();
    unsubscribeAfter();
  });

  it('does not tell a listener that an earlier listener unsubscribed mid-announcement', () => {
    const second = jest.fn();
    let unsubscribeSecond: () => void = () => {};
    const first = jest.fn(() => unsubscribeSecond());
    const unsubscribeFirst = subscribeToCardChanges(first);
    unsubscribeSecond = subscribeToCardChanges(second);

    notifyCardsChanged();

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
    unsubscribeFirst();
  });
});
