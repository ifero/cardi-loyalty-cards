/**
 * CardImportScreen (Story 18.5, design 18.3 §2.4–2.8): the preview, the duplicate prompt, the four
 * decode-failure pages and the save-failure banners. Rendered through the real StoryDecorator and
 * the real BottomSheet; only expo-router, the database, `useAddCard` and the barcode renderer (which
 * needs native modules) are mocked.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import React from 'react';
import { Dimensions } from 'react-native';

import { crc32Hex, encodeShareToken, type SharePayloadV1 } from '@/core/sharing';

import { Surface } from '@/shared/components/ui';

import { StoryDecorator } from '@/.storybook/StoryDecorator';

import CardImportScreen from './CardImportScreen';

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
let mockToken: string | undefined;

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ token: mockToken }),
  useRouter: () => ({
    back: mockBack,
    replace: mockReplace,
    canGoBack: () => mockCanGoBack
  })
}));

const mockGetAllCards = jest.fn();
jest.mock('@/core/database', () => ({
  getAllCards: () => mockGetAllCards()
}));

let mockAddCardState: { addCard: jest.Mock; isLoading: boolean; error: string | null } = {
  addCard: jest.fn(),
  isLoading: false,
  error: null
};
jest.mock('@/features/cards/hooks/useAddCard', () => ({
  useAddCard: () => mockAddCardState
}));

const mockBarcodeRenderer = jest.fn();
jest.mock('@/features/cards/components/BarcodeRenderer', () => ({
  BarcodeRenderer: (props: Record<string, unknown>) => {
    mockBarcodeRenderer(props);
    return null;
  }
}));

jest.mock('@/core/utils/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() }
}));

const payload = (overrides: Partial<SharePayloadV1> = {}): SharePayloadV1 => ({
  v: 1,
  n: 'Conad',
  b: '1234567890123',
  f: 'EAN13',
  i: 'esselunga',
  c: 'red',
  ...overrides
});

/** A token for an arbitrary JSON body (the encoder always writes `v: 1`). */
const tokenFromJson = (json: string): string => {
  const encoded = Buffer.from(json, 'utf8').toString('base64url');
  return `${encoded}.${crc32Hex(encoded)}`;
};

const renderWithToken = (token: string | undefined) => {
  mockToken = token;
  render(
    <StoryDecorator>
      <CardImportScreen />
    </StoryDecorator>
  );
};

/** React Native's Jest mock reports a font scale of 2, so tests that care set their own. */
let dimensionsSpy: jest.SpyInstance | undefined;
const setFontScale = (fontScale: number) => {
  dimensionsSpy?.mockRestore();
  dimensionsSpy = jest
    .spyOn(Dimensions, 'get')
    .mockReturnValue({ width: 393, height: 852, scale: 3, fontScale });
};

describe('CardImportScreen', () => {
  afterEach(() => {
    dimensionsSpy?.mockRestore();
    dimensionsSpy = undefined;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockCanGoBack = true;
    mockGetAllCards.mockResolvedValue([]);
    mockAddCardState = { addCard: jest.fn(), isLoading: false, error: null };
  });

  describe('the preview', () => {
    it('shows a branded card: name, barcode value and rendered barcode, no colour-name line', () => {
      renderWithToken(encodeShareToken(payload()));

      expect(screen.getByTestId('card-import-name').props.children).toBe('Conad');
      expect(screen.getByTestId('card-import-name').props.accessibilityRole).toBe('header');
      expect(screen.UNSAFE_getByType(Surface).props.testID).toBe('card-import-preview');
      expect(screen.getByTestId('card-import-barcode-value').props.children).toBe('1234567890123');
      expect(screen.getByTestId('card-import-brand')).toBeTruthy();
      expect(screen.queryByTestId('card-import-fallback')).toBeNull();
      expect(screen.queryByTestId('card-import-color')).toBeNull();
      expect(mockBarcodeRenderer).toHaveBeenCalledWith(
        expect.objectContaining({ value: '1234567890123', format: 'EAN13' })
      );
      expect(screen.getByTestId('card-import-add')).toBeTruthy();
      expect(screen.getByTestId('card-import-cancel')).toBeTruthy();
      expect(mockAddCardState.addCard).not.toHaveBeenCalled();
    });

    it('shows a custom card with the first-letter fallback and the colour name', () => {
      renderWithToken(encodeShareToken(payload({ i: null, n: 'Bar Sport', c: 'green' })));

      expect(screen.getByTestId('card-import-name').props.children).toBe('Bar Sport');
      expect(
        screen.getByTestId('card-import-fallback', { includeHiddenElements: true })
      ).toBeTruthy();
      expect(screen.queryByTestId('card-import-brand')).toBeNull();
      expect(screen.getByTestId('card-import-color').props.children).toBe('Green');
    });

    it('shows an unknown brand with the fallback, its colour name and no logo', () => {
      renderWithToken(encodeShareToken(payload({ i: 'future-brand', c: 'green' })));

      expect(
        screen.getByTestId('card-import-fallback', { includeHiddenElements: true })
      ).toBeTruthy();
      expect(screen.queryByTestId('card-import-brand')).toBeNull();
      expect(screen.getByTestId('card-import-color').props.children).toBe('Green');
    });

    it('shows the first letter of the name in the fallback, upper-cased', () => {
      renderWithToken(encodeShareToken(payload({ i: null, n: 'bar sport' })));

      const fallback = screen.getByTestId('card-import-fallback', { includeHiddenElements: true });
      const letter = within(fallback).getByText('B', { includeHiddenElements: true });
      expect(letter).toBeTruthy();
      // Monogram glyphs never scale with Dynamic Type (MONOGRAM_TEXT_PROPS).
      expect(letter.props.allowFontScaling).toBe(false);
    });

    it('hides the colour-name line when the colour key is unknown or null', () => {
      renderWithToken(encodeShareToken(payload({ i: null, c: 'purple' })));

      expect(
        screen.getByTestId('card-import-fallback', { includeHiddenElements: true })
      ).toBeTruthy();
      expect(screen.queryByTestId('card-import-color')).toBeNull();
    });

    it('shows the unknown-format state for a format the app does not know: no bars, number and hint', () => {
      renderWithToken(encodeShareToken(payload({ f: 'PDF417', b: '1234' })));

      expect(mockBarcodeRenderer).not.toHaveBeenCalled();
      expect(screen.getByTestId('card-import-barcode-value').props.children).toBe('1234');
      expect(screen.getByText('Update the app to display this code')).toBeTruthy();
    });
  });

  describe('decode failures (design §2.8)', () => {
    const cases: [string, string, string, string][] = [
      [
        'malformed-base64',
        'not-a-token',
        'This link looks damaged',
        'The link is incomplete or was cut off. Ask the sender to share it again.'
      ],
      [
        'checksum-mismatch',
        `${encodeShareToken(payload()).slice(0, -1)}x`,
        'This link looks damaged',
        "The link's contents don't match. It may have been broken when copied or forwarded."
      ],
      [
        'unsupported-version',
        tokenFromJson(JSON.stringify({ v: 2, n: 'a', b: 'b', f: 'EAN13', i: null, c: null })),
        'Update the app to open this link',
        'This card was shared from a newer version of Cardì.'
      ],
      [
        'missing-field',
        encodeShareToken({ ...payload(), b: undefined } as unknown as SharePayloadV1),
        'This link looks damaged',
        'Part of the card is missing from the link. Ask the sender to share it again.'
      ]
    ];

    it.each(cases)('shows the %s page', (_reason, token, title, body) => {
      renderWithToken(token);

      expect(screen.getByTestId('card-import-error-title').props.children).toBe(title);
      expect(screen.getByTestId('card-import-error-body').props.children).toBe(body);
      expect(screen.queryByTestId('card-import-add')).toBeNull();
    });

    it('treats a missing token as malformed input', () => {
      renderWithToken(undefined);
      expect(screen.getByTestId('card-import-error-title').props.children).toBe(
        'This link looks damaged'
      );
    });

    it('"Go back" goes back, and nothing was saved', () => {
      renderWithToken('not-a-token');
      fireEvent.press(screen.getByTestId('card-import-error-back'));
      expect(mockBack).toHaveBeenCalledTimes(1);
      expect(mockAddCardState.addCard).not.toHaveBeenCalled();
    });
  });

  describe('saving', () => {
    it('saves a branded card with its format, colour and brandId', async () => {
      renderWithToken(encodeShareToken(payload()));

      fireEvent.press(screen.getByTestId('card-import-add'));

      await waitFor(() =>
        expect(mockAddCardState.addCard).toHaveBeenCalledWith({
          name: 'Conad',
          barcode: '1234567890123',
          barcodeFormat: 'EAN13',
          color: 'red',
          brandId: 'esselunga'
        })
      );
      expect(screen.queryByTestId('card-import-duplicate-sheet')).toBeNull();
    });

    it('saves a custom card with brandId undefined and the resolved colour key', async () => {
      renderWithToken(encodeShareToken(payload({ i: null, n: 'Bar Sport', c: 'green' })));

      fireEvent.press(screen.getByTestId('card-import-add'));

      await waitFor(() =>
        expect(mockAddCardState.addCard).toHaveBeenCalledWith({
          name: 'Bar Sport',
          barcode: '1234567890123',
          barcodeFormat: 'EAN13',
          color: 'green',
          brandId: undefined
        })
      );
    });

    it('keeps an unknown brandId verbatim and the default colour for an unknown key', async () => {
      renderWithToken(encodeShareToken(payload({ i: 'future-brand', c: 'purple' })));

      fireEvent.press(screen.getByTestId('card-import-add'));

      await waitFor(() =>
        expect(mockAddCardState.addCard).toHaveBeenCalledWith(
          expect.objectContaining({ brandId: 'future-brand', color: 'grey' })
        )
      );
    });

    it('saves an unknown barcode format verbatim (Story 18.7)', async () => {
      renderWithToken(encodeShareToken(payload({ f: 'PDF417' })));

      fireEvent.press(screen.getByTestId('card-import-add'));

      await waitFor(() =>
        expect(mockAddCardState.addCard).toHaveBeenCalledWith(
          expect.objectContaining({ barcodeFormat: 'PDF417' })
        )
      );
    });

    it('prompts when a card with the same barcode already exists, and saves only on "Add anyway"', async () => {
      mockGetAllCards.mockResolvedValue([{ barcode: '1234567890123' }]);
      renderWithToken(encodeShareToken(payload()));

      fireEvent.press(screen.getByTestId('card-import-add'));

      expect(await screen.findByText('You already have this card')).toBeTruthy();
      expect(screen.getByText('A card with this number is already in your wallet.')).toBeTruthy();
      expect(mockAddCardState.addCard).not.toHaveBeenCalled();

      fireEvent.press(screen.getByTestId('card-import-add-anyway'));

      await waitFor(() => expect(mockAddCardState.addCard).toHaveBeenCalledTimes(1));
    });

    it('saves nothing when the duplicate prompt is cancelled', async () => {
      mockGetAllCards.mockResolvedValue([{ barcode: '1234567890123' }]);
      renderWithToken(encodeShareToken(payload()));

      fireEvent.press(screen.getByTestId('card-import-add'));
      expect(await screen.findByText('You already have this card')).toBeTruthy();

      fireEvent.press(screen.getByTestId('card-import-duplicate-cancel'));

      expect(mockAddCardState.addCard).not.toHaveBeenCalled();
    });

    it('drops the duplicate prompt when a newer link replaces the shown token', async () => {
      mockGetAllCards.mockResolvedValue([{ barcode: '1234567890123' }]);
      renderWithToken(encodeShareToken(payload()));
      fireEvent.press(screen.getByTestId('card-import-add'));
      expect(await screen.findByText('You already have this card')).toBeTruthy();

      mockToken = encodeShareToken(payload({ n: 'Bar Sport', b: '4006381333931' }));
      screen.rerender(
        <StoryDecorator>
          <CardImportScreen />
        </StoryDecorator>
      );

      expect(screen.getByTestId('card-import-name')).toHaveTextContent('Bar Sport');
      expect(screen.queryByText('You already have this card')).toBeNull();
    });

    it('shows the save-failure banner on the preview', () => {
      mockAddCardState = { addCard: jest.fn(), isLoading: false, error: 'Failed to add card' };
      renderWithToken(encodeShareToken(payload()));

      const banner = screen.getByTestId('card-import-save-error');
      expect(within(banner).getByText('Failed to add card')).toBeTruthy();
      expect(screen.queryByTestId('card-import-sheet-error')).toBeNull();
    });

    it('keeps the sheet open and shows the banner inside it when "Add anyway" fails', async () => {
      mockGetAllCards.mockResolvedValue([{ barcode: '1234567890123' }]);
      renderWithToken(encodeShareToken(payload()));
      fireEvent.press(screen.getByTestId('card-import-add'));
      expect(await screen.findByText('You already have this card')).toBeTruthy();

      mockAddCardState = { addCard: jest.fn(), isLoading: false, error: 'Failed to add card' };
      screen.rerender(
        <StoryDecorator>
          <CardImportScreen />
        </StoryDecorator>
      );

      expect(screen.getByTestId('card-import-sheet-error')).toBeTruthy();
      expect(screen.queryByTestId('card-import-save-error')).toBeNull();
    });

    it('shows the failure banner instead of saving when the duplicate check itself fails', async () => {
      mockGetAllCards.mockRejectedValue(new Error('db down'));
      renderWithToken(encodeShareToken(payload()));

      fireEvent.press(screen.getByTestId('card-import-add'));

      const banner = await screen.findByTestId('card-import-save-error');
      expect(within(banner).getByText('Failed to add card')).toBeTruthy();
      expect(mockAddCardState.addCard).not.toHaveBeenCalled();
    });

    it('ignores a second tap while the duplicate check is still in flight', async () => {
      let resolveCards: (cards: unknown[]) => void = () => {};
      mockGetAllCards.mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveCards = resolve;
          })
      );
      renderWithToken(encodeShareToken(payload()));

      fireEvent.press(screen.getByTestId('card-import-add'));
      fireEvent.press(screen.getByTestId('card-import-add'));
      resolveCards([]);

      await waitFor(() => expect(mockAddCardState.addCard).toHaveBeenCalledTimes(1));
    });

    it('leaves the sheet Cancel live while "Add anyway" is saving', async () => {
      mockGetAllCards.mockResolvedValue([{ barcode: '1234567890123' }]);
      renderWithToken(encodeShareToken(payload()));
      fireEvent.press(screen.getByTestId('card-import-add'));
      expect(await screen.findByText('You already have this card')).toBeTruthy();

      mockAddCardState = { addCard: jest.fn(), isLoading: true, error: null };
      screen.rerender(
        <StoryDecorator>
          <CardImportScreen />
        </StoryDecorator>
      );

      const cancelButton = screen.getByTestId('card-import-duplicate-cancel');
      expect(cancelButton.props.accessibilityState?.disabled).not.toBe(true);
    });
  });

  describe('cancel', () => {
    it.each([1, 1.49])(
      'sits under the primary in the footer at a font scale of %d',
      (fontScale) => {
        setFontScale(fontScale);
        renderWithToken(encodeShareToken(payload()));

        expect(
          within(screen.getByTestId('card-import-footer')).getByTestId('card-import-cancel')
        ).toBeTruthy();
        expect(
          within(screen.getByTestId('card-import-scroll')).queryByTestId('card-import-cancel')
        ).toBeNull();
      }
    );

    it.each([1.5, 2])('closes the body from a font scale of %d', (fontScale) => {
      setFontScale(fontScale);
      renderWithToken(encodeShareToken(payload()));

      expect(
        within(screen.getByTestId('card-import-scroll')).getByTestId('card-import-cancel')
      ).toBeTruthy();
      expect(
        within(screen.getByTestId('card-import-footer')).queryByTestId('card-import-cancel')
      ).toBeNull();
    });

    it('goes back when there is history', () => {
      renderWithToken(encodeShareToken(payload()));
      fireEvent.press(screen.getByTestId('card-import-cancel'));
      expect(mockBack).toHaveBeenCalledTimes(1);
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it('replaces to home on a cold start', () => {
      mockCanGoBack = false;
      renderWithToken(encodeShareToken(payload()));
      fireEvent.press(screen.getByTestId('card-import-cancel'));
      expect(mockReplace).toHaveBeenCalledWith('/');
      expect(mockBack).not.toHaveBeenCalled();
    });
  });
});
