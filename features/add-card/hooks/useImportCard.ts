import { useMemo } from 'react';

import {
  CARD_COLOR_KEYS,
  DEFAULT_CARD_COLOR,
  type BarcodeFormat,
  type CardColor
} from '@/core/schemas';
import { decodeShareToken, type ShareDecodeResult, type SharePayloadV1 } from '@/core/sharing';

import { useAddCard } from '@/features/cards/hooks/useAddCard';

/** The six formats the app knows (`core/schemas/card.ts`). */
export const KNOWN_BARCODE_FORMATS: readonly BarcodeFormat[] = [
  'CODE128',
  'EAN13',
  'EAN8',
  'QR',
  'CODE39',
  'UPCA'
];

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
export function resolveImportedCard(payload: SharePayloadV1): ImportedCard {
  const knownFormat = KNOWN_BARCODE_FORMATS.includes(payload.f as BarcodeFormat)
    ? (payload.f as BarcodeFormat)
    : null;
  const colorKnown =
    payload.c !== null && (CARD_COLOR_KEYS as readonly string[]).includes(payload.c);
  const color = colorKnown ? (payload.c as CardColor) : DEFAULT_CARD_COLOR;

  return {
    name: payload.n,
    barcode: payload.b,
    format: payload.f,
    knownFormat,
    brandId: payload.i,
    color,
    colorKnown
  };
}

/**
 * Story 18.5: decode the token the import route carries and expose `useAddCard` for saving.
 * Decoding is pure and never throws; a missing token is treated as malformed input.
 */
export function useImportCard(token: string | undefined) {
  const result = useMemo<ShareDecodeResult>(
    () => (token ? decodeShareToken(token) : { ok: false, reason: 'malformed-base64' }),
    [token]
  );
  const card = useMemo(() => (result.ok ? resolveImportedCard(result.payload) : null), [result]);
  const { addCard, isLoading, error } = useAddCard();

  return { result, card, addCard, isSaving: isLoading, saveError: error };
}
