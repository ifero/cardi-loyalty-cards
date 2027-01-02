const mockFrom = jest.fn();

jest.mock('./client', () => ({
  getSupabaseClient: () => ({
    from: mockFrom
  })
}));

import { CloudCardRow } from '@/core/sync';

import { upsertCards, fetchCards, fetchCardsSince, deleteCardFromCloud } from './cards';

const makeCloudRow = (id: string): CloudCardRow => ({
  id,
  user_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  name: 'Store',
  barcode: '123',
  barcode_format: 'EAN13',
  brand_id: null,
  color: 'blue',
  is_favorite: false,
  last_used_at: null,
  usage_count: 0,
  created_at: '2026-03-21T10:30:00.123Z',
  updated_at: '2026-03-21T10:30:00.123Z'
});

describe('upsertCards', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calls Supabase upsert on loyalty_cards with onConflict id', async () => {
    const upsert = jest.fn().mockResolvedValue({ error: null });
    mockFrom.mockReturnValue({ upsert });

    const rows = [makeCloudRow('11111111-1111-4111-8111-111111111111')];
    const result = await upsertCards(rows);

    expect(mockFrom).toHaveBeenCalledWith('loyalty_cards');
    expect(upsert).toHaveBeenCalledWith(rows, { onConflict: 'id' });
    expect(result).toEqual({ error: null });
  });

  it('returns normalized error message when Supabase fails', async () => {
    const upsert = jest.fn().mockResolvedValue({ error: { message: 'boom' } });
    mockFrom.mockReturnValue({ upsert });

    const result = await upsertCards([makeCloudRow('11111111-1111-4111-8111-111111111111')]);

    expect(result).toEqual({ error: 'boom' });
  });

  it('returns validation error and skips upsert when row schema is invalid', async () => {
    const upsert = jest.fn().mockResolvedValue({ error: null });
    mockFrom.mockReturnValue({ upsert });

    const result = await upsertCards([makeCloudRow('invalid-id')]);

    expect(result).toEqual({ error: 'Validation failed for 1 card(s) before cloud upload.' });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('uploads the valid rows and still reports the one the schema refuses', async () => {
    const upsert = jest.fn().mockResolvedValue({ error: null });
    mockFrom.mockReturnValue({ upsert });
    const valid = makeCloudRow('11111111-1111-4111-8111-111111111111');
    const invalidRow = {
      ...makeCloudRow('22222222-2222-4222-8222-222222222222'),
      name: 'A'.repeat(51)
    };

    const result = await upsertCards([invalidRow, valid]);

    expect(upsert).toHaveBeenCalledWith([valid], { onConflict: 'id' });
    expect(result).toEqual({ error: 'Validation failed for 1 card(s) before cloud upload.' });
  });

  // Story 18.7 — an unknown barcode format is a valid row now: it uploads verbatim and is not
  // counted as a refused card.
  it('uploads a row whose barcode format the app does not know', async () => {
    const upsert = jest.fn().mockResolvedValue({ error: null });
    mockFrom.mockReturnValue({ upsert });
    const unknownFormat = {
      ...makeCloudRow('22222222-2222-4222-8222-222222222222'),
      barcode_format: 'PDF417'
    };

    const result = await upsertCards([unknownFormat]);

    expect(upsert).toHaveBeenCalledWith([unknownFormat], { onConflict: 'id' });
    expect(result).toEqual({ error: null });
  });
});

describe('fetchCards', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calls Supabase select with user_id filter', async () => {
    const eq = jest.fn().mockResolvedValue({
      data: [makeCloudRow('11111111-1111-4111-8111-111111111111')],
      error: null
    });
    const select = jest.fn().mockReturnValue({ eq });
    mockFrom.mockReturnValue({ select });

    const result = await fetchCards('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

    expect(mockFrom).toHaveBeenCalledWith('loyalty_cards');
    expect(select).toHaveBeenCalledWith('*');
    expect(eq).toHaveBeenCalledWith('user_id', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    expect(result.data).toHaveLength(1);
    expect(result.error).toBeNull();
  });

  it('returns empty array when no cards exist', async () => {
    const eq = jest.fn().mockResolvedValue({ data: [], error: null });
    const select = jest.fn().mockReturnValue({ eq });
    mockFrom.mockReturnValue({ select });

    const result = await fetchCards('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

    expect(result.data).toEqual([]);
    expect(result.error).toBeNull();
  });

  it('returns empty array when data is null', async () => {
    const eq = jest.fn().mockResolvedValue({ data: null, error: null });
    const select = jest.fn().mockReturnValue({ eq });
    mockFrom.mockReturnValue({ select });

    const result = await fetchCards('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

    expect(result.data).toEqual([]);
    expect(result.error).toBeNull();
  });

  it('returns normalized error message when Supabase fails', async () => {
    const eq = jest.fn().mockResolvedValue({ data: null, error: { message: 'DB down' } });
    const select = jest.fn().mockReturnValue({ eq });
    mockFrom.mockReturnValue({ select });

    const result = await fetchCards('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

    expect(result.data).toEqual([]);
    expect(result.error).toBe('DB down');
  });
});

describe('deleteCardFromCloud', () => {
  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const cardId = '11111111-1111-4111-8111-111111111111';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calls Supabase delete with correct id + user_id', async () => {
    const eqUserId = jest.fn().mockResolvedValue({ error: null });
    const eqId = jest.fn().mockReturnValue({ eq: eqUserId });
    const deleteFn = jest.fn().mockReturnValue({ eq: eqId });
    mockFrom.mockReturnValue({ delete: deleteFn });

    const result = await deleteCardFromCloud(cardId, userId);

    expect(mockFrom).toHaveBeenCalledWith('loyalty_cards');
    expect(deleteFn).toHaveBeenCalled();
    expect(eqId).toHaveBeenCalledWith('id', cardId);
    expect(eqUserId).toHaveBeenCalledWith('user_id', userId);
    expect(result).toEqual({ error: null });
  });

  it('returns normalized error message when Supabase delete fails', async () => {
    const eqUserId = jest.fn().mockResolvedValue({ error: { message: 'RLS denied' } });
    const eqId = jest.fn().mockReturnValue({ eq: eqUserId });
    const deleteFn = jest.fn().mockReturnValue({ eq: eqId });
    mockFrom.mockReturnValue({ delete: deleteFn });

    const result = await deleteCardFromCloud(cardId, userId);

    expect(result).toEqual({ error: 'RLS denied' });
  });

  it('returns null error when no Supabase error is present', async () => {
    const eqUserId = jest.fn().mockResolvedValue({ error: null });
    const eqId = jest.fn().mockReturnValue({ eq: eqUserId });
    const deleteFn = jest.fn().mockReturnValue({ eq: eqId });
    mockFrom.mockReturnValue({ delete: deleteFn });

    const result = await deleteCardFromCloud(cardId, userId);

    expect(result.error).toBeNull();
  });
});

// ─── fetchCardsSince (Story 7.4 — delta download) ─────────────

describe('fetchCardsSince', () => {
  const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('applies gt(updated_at, since) filter when since is provided', async () => {
    const gt = jest.fn().mockResolvedValue({
      data: [makeCloudRow('11111111-1111-4111-8111-111111111111')],
      error: null
    });
    const eq = jest.fn().mockReturnValue({ gt });
    const select = jest.fn().mockReturnValue({ eq });
    mockFrom.mockReturnValue({ select });

    const result = await fetchCardsSince(userId, '2026-03-20T00:00:00.000Z');

    expect(mockFrom).toHaveBeenCalledWith('loyalty_cards');
    expect(select).toHaveBeenCalledWith('*');
    expect(eq).toHaveBeenCalledWith('user_id', userId);
    expect(gt).toHaveBeenCalledWith('updated_at', '2026-03-20T00:00:00.000Z');
    expect(result.data).toHaveLength(1);
    expect(result.error).toBeNull();
  });

  it('returns empty array when no cards changed since timestamp', async () => {
    const gt = jest.fn().mockResolvedValue({ data: [], error: null });
    const eq = jest.fn().mockReturnValue({ gt });
    const select = jest.fn().mockReturnValue({ eq });
    mockFrom.mockReturnValue({ select });

    const result = await fetchCardsSince(userId, '2026-03-25T00:00:00.000Z');

    expect(result.data).toEqual([]);
    expect(result.error).toBeNull();
  });

  it('returns error when Supabase fails', async () => {
    const gt = jest.fn().mockResolvedValue({ data: null, error: { message: 'timeout' } });
    const eq = jest.fn().mockReturnValue({ gt });
    const select = jest.fn().mockReturnValue({ eq });
    mockFrom.mockReturnValue({ select });

    const result = await fetchCardsSince(userId, '2026-03-20T00:00:00.000Z');

    expect(result.data).toEqual([]);
    expect(result.error).toBe('timeout');
  });

  it('falls back to full fetch when since is null', async () => {
    const eq = jest.fn().mockResolvedValue({
      data: [makeCloudRow('11111111-1111-4111-8111-111111111111')],
      error: null
    });
    const select = jest.fn().mockReturnValue({ eq });
    mockFrom.mockReturnValue({ select });

    const result = await fetchCardsSince(userId, null);

    // Should use fetchCards path (no gt filter)
    expect(select).toHaveBeenCalledWith('*');
    expect(eq).toHaveBeenCalledWith('user_id', userId);
    expect(result.data).toHaveLength(1);
    expect(result.error).toBeNull();
  });

  it('returns empty array when data is null', async () => {
    const gt = jest.fn().mockResolvedValue({ data: null, error: null });
    const eq = jest.fn().mockReturnValue({ gt });
    const select = jest.fn().mockReturnValue({ eq });
    mockFrom.mockReturnValue({ select });

    const result = await fetchCardsSince(userId, '2026-03-20T00:00:00.000Z');

    expect(result.data).toEqual([]);
    expect(result.error).toBeNull();
  });
});
