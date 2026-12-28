import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Share } from 'react-native';

import type { LoyaltyCard } from '@/core/schemas';
import { buildShareUrl, encodeShareToken } from '@/core/sharing';
import { logger } from '@/core/utils/logger';

/**
 * Share a card as its public link (Story 18.4, design 18.3 §2.1–2.2): encode the card with the
 * 18.2 codec, build `https://cardiapp.eu/card/#<token>` and hand the OS share sheet the URL alone
 * — iOS reads `url`, Android reads `message` only. A rejected share is logged and surfaces as
 * `cards.share.failedMessage`; dismissing the sheet is not an error.
 */
export const useShareCard = () => {
  const { t } = useTranslation();
  const [shareError, setShareError] = useState<string | null>(null);

  const shareCard = useCallback(
    async (card: LoyaltyCard) => {
      setShareError(null);
      const token = encodeShareToken({
        v: 1,
        n: card.name,
        b: card.barcode,
        f: card.barcodeFormat,
        i: card.brandId,
        c: card.color
      });
      const url = buildShareUrl(token);

      try {
        await Share.share(Platform.OS === 'ios' ? { url } : { message: url });
      } catch (error) {
        logger.error('[useShareCard] Share failed:', error);
        setShareError(t('cards.share.failedMessage'));
      }
    },
    [t]
  );

  return { shareCard, shareError };
};
