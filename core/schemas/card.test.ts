/**
 * Card schema tests — Story 18.7: a stored card tolerates a barcode format the app does not know.
 */

import {
  barcodeFormatSchema,
  isKnownBarcodeFormat,
  KNOWN_BARCODE_FORMATS,
  loyaltyCardSchema
} from './card';

const baseCard = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Store',
  barcode: '1234567890',
  barcodeFormat: 'EAN13',
  brandId: null,
  color: 'blue',
  isFavorite: false,
  lastUsedAt: null,
  usageCount: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z'
};

describe('barcodeFormatSchema (the known formats)', () => {
  it('stays the six-format enum the picker and the Wear catalogue generator read', () => {
    expect(barcodeFormatSchema.options).toEqual([
      'CODE128',
      'EAN13',
      'EAN8',
      'QR',
      'CODE39',
      'UPCA'
    ]);
  });

  it('rejects a format outside the six', () => {
    expect(barcodeFormatSchema.safeParse('PDF417').success).toBe(false);
  });
});

describe('KNOWN_BARCODE_FORMATS / isKnownBarcodeFormat', () => {
  it('exposes the six formats, derived from the enum', () => {
    expect(KNOWN_BARCODE_FORMATS).toEqual(barcodeFormatSchema.options);
    expect(KNOWN_BARCODE_FORMATS).toHaveLength(6);
  });

  it('recognises every known format', () => {
    for (const format of KNOWN_BARCODE_FORMATS) {
      expect(isKnownBarcodeFormat(format)).toBe(true);
    }
  });

  it('does not recognise an unknown format, nor a different casing', () => {
    expect(isKnownBarcodeFormat('PDF417')).toBe(false);
    expect(isKnownBarcodeFormat('qr')).toBe(false);
    expect(isKnownBarcodeFormat('')).toBe(false);
  });
});

describe('loyaltyCardSchema.barcodeFormat', () => {
  it('accepts an unknown format verbatim, without rewriting it', () => {
    for (const format of ['PDF417', 'MAXICODE', ' pdf417 ']) {
      const parsed = loyaltyCardSchema.safeParse({ ...baseCard, barcodeFormat: format });

      expect(parsed.success).toBe(true);
      expect(parsed.success && parsed.data.barcodeFormat).toBe(format);
    }
  });

  it('still accepts the six known formats unchanged', () => {
    for (const format of KNOWN_BARCODE_FORMATS) {
      const parsed = loyaltyCardSchema.safeParse({ ...baseCard, barcodeFormat: format });

      expect(parsed.success).toBe(true);
      expect(parsed.success && parsed.data.barcodeFormat).toBe(format);
    }
  });

  it('rejects an empty format', () => {
    expect(loyaltyCardSchema.safeParse({ ...baseCard, barcodeFormat: '' }).success).toBe(false);
  });
});
