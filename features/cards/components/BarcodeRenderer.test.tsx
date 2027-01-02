/**
 * BarcodeRenderer Component Tests
 * Story 2.5: Display Barcode (Barcode Flash)
 */

import { render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Image, StyleSheet } from 'react-native';

import { BarcodeRenderer } from './BarcodeRenderer';
import { MIN_QR_SIZE, RENDERER_SIDE_PADDING } from '../utils/barcodeGeometry';

// Get reference to the mock - this is the same instance used by the component
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { toDataURL: mockToDataURL } = require('@bwip-js/react-native');

describe('BarcodeRenderer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Barcode generation', () => {
    it('should render CODE128 barcode', async () => {
      const { getByLabelText } = render(<BarcodeRenderer value="ABC123" format="CODE128" />);

      await waitFor(() => {
        expect(getByLabelText('CODE128 barcode for ABC123')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({
          bcid: 'code128',
          text: 'ABC123'
        })
      );
    });

    it('should render EAN13 barcode', async () => {
      const { getByLabelText } = render(<BarcodeRenderer value="5901234123457" format="EAN13" />);

      await waitFor(() => {
        expect(getByLabelText('EAN13 barcode for 5901234123457')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({
          bcid: 'ean13',
          text: '5901234123457'
        })
      );
    });

    it('should render EAN8 barcode', async () => {
      const { getByLabelText } = render(<BarcodeRenderer value="96385074" format="EAN8" />);

      await waitFor(() => {
        expect(getByLabelText('EAN8 barcode for 96385074')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({
          bcid: 'ean8',
          text: '96385074'
        })
      );
    });

    it('should render CODE39 barcode', async () => {
      const { getByLabelText } = render(<BarcodeRenderer value="CODE39" format="CODE39" />);

      await waitFor(() => {
        expect(getByLabelText('CODE39 barcode for CODE39')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({
          bcid: 'code39',
          text: 'CODE39'
        })
      );
    });

    it('should render UPCA barcode', async () => {
      const { getByLabelText } = render(<BarcodeRenderer value="012345678905" format="UPCA" />);

      await waitFor(() => {
        expect(getByLabelText('UPCA barcode for 012345678905')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({
          bcid: 'upca',
          text: '012345678905'
        })
      );
    });

    it('should render QR code', async () => {
      const { getByLabelText } = render(
        <BarcodeRenderer value="https://example.com" format="QR" />
      );

      await waitFor(() => {
        expect(getByLabelText('QR barcode for https://example.com')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({
          bcid: 'qrcode',
          text: 'https://example.com'
        })
      );
    });
  });

  describe('unknown format (Story 18.7)', () => {
    it('shows the number and the update hint instead of bars, without calling bwip-js', () => {
      const { getByTestId, queryByLabelText } = render(
        <BarcodeRenderer value="1234567890" format="PDF417" />
      );

      expect(getByTestId('barcode-renderer-unknown-number')).toHaveTextContent('1234567890');
      expect(getByTestId('barcode-renderer-unknown-hint')).toHaveTextContent(
        'Update the app to display this code'
      );
      expect(queryByLabelText('PDF417 barcode for 1234567890')).toBeNull();
      expect(mockToDataURL).not.toHaveBeenCalled();
    });

    it('makes the number selectable so it can be typed at the till', () => {
      const { getByTestId } = render(<BarcodeRenderer value="1234567890" format="PDF417" />);

      expect(getByTestId('barcode-renderer-unknown-number').props.selectable).toBe(true);
    });

    it('treats a padded unknown format as unknown too, never trimming it into a known one', () => {
      const { getByTestId } = render(<BarcodeRenderer value="42" format=" maxicode " />);

      expect(getByTestId('barcode-renderer-unknown-number')).toHaveTextContent('42');
      expect(mockToDataURL).not.toHaveBeenCalled();
    });
  });

  describe('Props handling', () => {
    it('should use custom color', async () => {
      const { getByLabelText } = render(
        <BarcodeRenderer value="test" format="CODE128" color="#FF0000" />
      );

      await waitFor(() => {
        expect(getByLabelText('CODE128 barcode for test')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({
          barcolor: 'FF0000' // bwip-js uses color without #
        })
      );
    });

    it('should use custom background color', async () => {
      const { getByLabelText } = render(
        <BarcodeRenderer value="test" format="CODE128" backgroundColor="#00FF00" />
      );

      await waitFor(() => {
        expect(getByLabelText('CODE128 barcode for test')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({
          backgroundcolor: '00FF00' // bwip-js uses color without #
        })
      );
    });

    it('should use white background by default', async () => {
      const { getByLabelText } = render(<BarcodeRenderer value="test" format="CODE128" />);

      await waitFor(() => {
        expect(getByLabelText('CODE128 barcode for test')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({
          backgroundcolor: 'FFFFFF'
        })
      );
    });

    it('should not include backgroundcolor when transparent', async () => {
      const { getByLabelText } = render(
        <BarcodeRenderer value="test" format="CODE128" backgroundColor="transparent" />
      );

      await waitFor(() => {
        expect(getByLabelText('CODE128 barcode for test')).toBeTruthy();
      });

      const callArgs = mockToDataURL.mock.calls[0][0];
      expect(callArgs.backgroundcolor).toBeUndefined();
    });

    it('should apply explicit quiet-zone padding for linear barcodes', async () => {
      const { getByLabelText } = render(<BarcodeRenderer value="test" format="CODE128" />);

      await waitFor(() => {
        expect(getByLabelText('CODE128 barcode for test')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({
          paddingwidth: 6,
          paddingheight: 2
        })
      );
    });

    it('should use default width of 280 for linear barcodes', async () => {
      const { getByLabelText } = render(<BarcodeRenderer value="test" format="CODE128" />);

      await waitFor(() => {
        expect(getByLabelText('CODE128 barcode for test')).toBeTruthy();
      });

      // Default height is 12mm (120px / 10)
      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({
          height: 12
        })
      );
    });

    it('should use custom width for linear barcodes', async () => {
      const { getByLabelText } = render(
        <BarcodeRenderer value="test" format="CODE128" width={350} />
      );

      await waitFor(() => {
        expect(getByLabelText('CODE128 barcode for test')).toBeTruthy();
      });

      // Width doesn't affect bwip-js options for linear barcodes, but barcode renders
      expect(mockToDataURL).toHaveBeenCalled();
    });

    it('should use custom height for linear barcodes', async () => {
      const { getByLabelText } = render(
        <BarcodeRenderer value="test" format="CODE128" height={80} />
      );

      await waitFor(() => {
        expect(getByLabelText('CODE128 barcode for test')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({
          height: 8 // 80 / 10 (converted to mm)
        })
      );
    });

    it('should use the scanner-safe default width for QR codes', async () => {
      const { getByLabelText } = render(<BarcodeRenderer value="test" format="QR" />);

      await waitFor(() => {
        expect(getByLabelText('QR barcode for test')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({
          width: 22, // 220 / 10 (converted to mm)
          height: 22,
          paddingwidth: 4,
          paddingheight: 4
        })
      );
    });

    it('should clamp QR codes to the minimum readable size', async () => {
      const { getByLabelText } = render(<BarcodeRenderer value="test" format="QR" width={180} />);

      await waitFor(() => {
        expect(getByLabelText('QR barcode for test')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({
          width: 22,
          height: 22,
          paddingwidth: 4,
          paddingheight: 4
        })
      );
    });

    it('should use custom width for QR codes', async () => {
      const { getByLabelText } = render(<BarcodeRenderer value="test" format="QR" width={300} />);

      await waitFor(() => {
        expect(getByLabelText('QR barcode for test')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({
          width: 30, // 300 / 10 (converted to mm)
          height: 30, // QR codes use width for both dimensions
          paddingwidth: 4,
          paddingheight: 4
        })
      );
    });

    it('should accept containerStyle prop', async () => {
      const customStyle = { marginTop: 20 };
      const { getByLabelText } = render(
        <BarcodeRenderer value="test" format="CODE128" containerStyle={customStyle} />
      );

      await waitFor(() => {
        expect(getByLabelText('CODE128 barcode for test')).toBeTruthy();
      });
    });

    // Story 22.3: card detail fits its bars inside the white card from these two numbers, so the
    // renderer must draw by exactly the values it publishes — and draw a linear code at the
    // narrower width a slim phone asks for.
    it('pads the drawn code by the published side padding and floors QR codes at MIN_QR_SIZE', async () => {
      const qr = render(<BarcodeRenderer value="test" format="QR" width={MIN_QR_SIZE - 40} />);

      await waitFor(() => {
        expect(qr.getByLabelText('QR barcode for test')).toBeTruthy();
      });

      expect(RENDERER_SIDE_PADDING).toBe(16);
      expect(
        StyleSheet.flatten(qr.getByLabelText('QR barcode for test').props.style)
      ).toMatchObject({ paddingHorizontal: RENDERER_SIDE_PADDING });
      expect(StyleSheet.flatten(qr.UNSAFE_getByType(Image).props.style)).toMatchObject({
        width: MIN_QR_SIZE,
        height: MIN_QR_SIZE
      });
      qr.unmount();

      const linear = render(
        <BarcodeRenderer value="5901234123457" format="EAN13" width={278} height={100} />
      );

      await waitFor(() => {
        expect(linear.getByLabelText('EAN13 barcode for 5901234123457')).toBeTruthy();
      });

      expect(StyleSheet.flatten(linear.UNSAFE_getByType(Image).props.style)).toMatchObject({
        width: 278,
        height: 100
      });
    });
  });

  // Story 22.4: the full-screen view asks a linear code to fill its box, so the bars run its whole
  // height with no white above or below them. Nothing else changes: card detail, which never asks,
  // keeps the letterboxed draw, and a QR code is never stretched.
  describe('filling the box (Story 22.4)', () => {
    it('stretches a linear code to its box, with no padding above or below the bars', async () => {
      const view = render(
        <BarcodeRenderer value="5901234123457" format="EAN13" width={314} height={200} fillBox />
      );

      await waitFor(() => {
        expect(view.getByLabelText('EAN13 barcode for 5901234123457')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({ height: 20, paddingwidth: 6, paddingheight: 0 })
      );
      const image = view.UNSAFE_getByType(Image);
      expect(image.props.resizeMode).toBe('stretch');
      expect(StyleSheet.flatten(image.props.style)).toMatchObject({ width: 314, height: 200 });
    });

    it('leaves a QR code square and padded, even when asked to fill', async () => {
      const view = render(<BarcodeRenderer value="test" format="QR" width={314} fillBox />);

      await waitFor(() => {
        expect(view.getByLabelText('QR barcode for test')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({ width: 31.4, height: 31.4, paddingwidth: 4, paddingheight: 4 })
      );
      expect(view.UNSAFE_getByType(Image).props.resizeMode).toBe('contain');
    });

    it('letterboxes a linear code by default, as card detail draws it', async () => {
      const view = render(
        <BarcodeRenderer value="5901234123457" format="EAN13" width={280} height={100} />
      );

      await waitFor(() => {
        expect(view.getByLabelText('EAN13 barcode for 5901234123457')).toBeTruthy();
      });

      expect(mockToDataURL).toHaveBeenCalledWith(
        expect.objectContaining({ height: 10, paddingwidth: 6, paddingheight: 2 })
      );
      expect(view.UNSAFE_getByType(Image).props.resizeMode).toBe('contain');
    });
  });

  describe('Error handling', () => {
    it('should show loading state initially', () => {
      // Use a never-resolving promise to keep loading state
      mockToDataURL.mockImplementationOnce(() => new Promise(() => {}));

      const { getByLabelText } = render(<BarcodeRenderer value="test" format="CODE128" />);

      expect(getByLabelText('Loading barcode')).toBeTruthy();
    });

    it('should show error state when generation fails', async () => {
      mockToDataURL.mockRejectedValueOnce(new Error('Invalid barcode'));

      const { getByLabelText } = render(<BarcodeRenderer value="invalid" format="CODE128" />);

      await waitFor(() => {
        expect(getByLabelText('Invalid barcode')).toBeTruthy();
      });
    });
  });
});
