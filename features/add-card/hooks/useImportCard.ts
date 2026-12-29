import { useMemo } from 'react';

import {
  barcodeFormatSchema,
  CARD_COLOR_KEYS,
  DEFAULT_CARD_COLOR,
  type BarcodeFormat,
  type CardColor
} from '@/core/schemas';
import { decodeShareToken, type ShareDecodeResult, type SharePayloadV1 } from '@/core/sharing';

import { useAddCard } from '@/features/cards/hooks/useAddCard';

/**
 * The name `loyaltyCardSchema` accepts: 50 characters at most. A link is untrusted input, and a
 * longer name would save locally but be refused by every cloud upload and backup import. The
 * replace drops the first half of an emoji the cut split in two.
 */
const toCardName = (name: string): string =>
  name
    .trim()
    .slice(0, 50)
    .replace(/[\uD800-\uDBFF]$/, '');

export interface ImportedCard {
  name: string;
  barcode: string;
  /** The payload's format, verbatim — a string the app may not know (18.7's contract). */
  format: string;
  /** `null` for a format the app does not know: the 18.3 unknown-format state. */
  knownFormat: BarcodeFormat | null;
  brandId: string | null;
  /** The key the preview and the saved card use: `c` when a frozen key, else the default. */
  color: CardColor;
  /** Whether `c` was one of the frozen keys (drives the colour-name line). */
  colorKnown: boolean;
}

/** Resolve a v1 payload into what the preview shows and what `useAddCard` saves (design §2.4–2.6). */
export const resolveImportedCard = (payload: SharePayloadV1): ImportedCard => {
  const knownFormat = barcodeFormatSchema.safeParse(payload.f).data ?? null;
  const colorKnown =
    payload.c !== null && (CARD_COLOR_KEYS as readonly string[]).includes(payload.c);
  const color = colorKnown ? (payload.c as CardColor) : DEFAULT_CARD_COLOR;

  return {
    name: toCardName(payload.n),
    // Trimmed as `useAddCard` stores it, so the duplicate check compares like with like.
    barcode: payload.b.trim(),
    format: payload.f,
    knownFormat,
    brandId: payload.i,
    color,
    colorKnown
  };
};

/**
 * Story 18.5: decode the token the import route carries and expose `useAddCard` for saving.
 * Decoding is pure and never throws; a missing token is treated as malformed input.
 */
export const useImportCard = (token: string | undefined) => {
  const result = useMemo<ShareDecodeResult>(
    () => (token ? decodeShareToken(token) : { ok: false, reason: 'malformed-base64' }),
    [token]
  );
  const card = useMemo(() => (result.ok ? resolveImportedCard(result.payload) : null), [result]);
  const { addCard, isLoading, error } = useAddCard();

  return { result, card, addCard, isSaving: isLoading, saveError: error };
};
