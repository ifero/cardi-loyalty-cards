/**
 * Card import screen (Story 18.5, design 18.3 §2.4–2.8): the preview for a shared card, the
 * duplicate prompt, the four decode-failure states and the save-failure banner. Reached from
 * `cardi://card/import#<token>` and `https://cardiapp.eu/card/#<token>` via `+native-intent`.
 */

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import React, { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { getAllCards } from '@/core/database';
import type { BarcodeFormat } from '@/core/schemas';
import type { ShareDecodeFailureReason } from '@/core/sharing';
import { logger } from '@/core/utils/logger';

import {
  BottomSheet,
  Button,
  PrimaryActionFooter,
  RequestErrorBanner,
  Surface
} from '@/shared/components/ui';
import { useTheme } from '@/shared/theme';
import {
  CARD_COLORS,
  BARCODE_FLASH,
  DEFAULT_CARD_COLOR_HEX,
  NEUTRAL_COLORS,
  toRgbChannels
} from '@/shared/theme/colors';
import { getContrastForeground } from '@/shared/theme/luminance';
import { LAYOUT, SPACING, TOUCH_TARGET } from '@/shared/theme/spacing';
import { LIGHT_THEME_COLORS } from '@/shared/theme/tokens.generated';
import { MONOGRAM_TEXT_PROPS, monogram, TYPOGRAPHY } from '@/shared/theme/typography';

import { BarcodeRenderer } from '@/features/cards/components/BarcodeRenderer';
import { BrandLogo } from '@/features/cards/components/BrandLogo';
import type { AddCardInput } from '@/features/cards/hooks/useAddCard';
import { useBrandLogo } from '@/features/cards/hooks/useBrandLogo';
import { getBrandLogo } from '@/features/cards/utils/brandLogos';

import { useImportCard, type ImportedCard } from '../hooks/useImportCard';

const LINEAR_WIDTH = 280;
const LINEAR_HEIGHT = 100;
const QR_SIZE = 180;
/** As `BrandHero`: an 80 px circle / logo slot with a 28 px bold letter (design §2.5). */
const LOGO_SIZE = 80;
const AVATAR_SIZE = 80;
/** A dark field's avatar: a 16 % white wash (BrandHero's AVATAR_WASH, design §2.5). */
const AVATAR_WASH = `rgba(${toRgbChannels(NEUTRAL_COLORS.white)}, 0.16)`;
const PRESSED_SCALE = 0.98;
/**
 * From this font scale up the Cancel way-out closes the body instead of sitting in the footer
 * (design system § _The primary-action footer_, decision 3 — as `FormScreen`).
 */
const FOOTER_LINK_IN_BODY_MIN_FONT_SCALE = 1.5;

const ERROR_COPY: Record<ShareDecodeFailureReason, { title: string; body: string }> = {
  'malformed-base64': { title: 'errorTitleMalformed', body: 'errorBodyMalformed' },
  'checksum-mismatch': { title: 'errorTitleMalformed', body: 'errorBodyChecksum' },
  'unsupported-version': { title: 'errorTitleVersion', body: 'errorBodyVersion' },
  'missing-field': { title: 'errorTitleMalformed', body: 'errorBodyMissing' }
};

/** The card `useAddCard` saves: 18.2 fields only — no sender ids, dates or usage data. */
const toAddCardInput = (card: ImportedCard): AddCardInput => ({
  name: card.name,
  barcode: card.barcode,
  // The payload's format is kept verbatim like brandId (18.6); 18.7 relaxes the schema.
  barcodeFormat: (card.knownFormat ?? card.format) as BarcodeFormat,
  color: card.color,
  brandId: card.brandId ?? undefined
});

const CardImport = ({ token }: { token: string | undefined }) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const router = useRouter();

  const { result, card, addCard, isSaving, saveError } = useImportCard(token);
  const brand = useBrandLogo(card?.brandId ?? null);
  const { fontScale } = useWindowDimensions();
  const [sheetVisible, setSheetVisible] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  /** The duplicate check before a save: the busy state covers it too (double-submit guard). */
  const [isChecking, setIsChecking] = useState(false);
  const submitInFlight = useRef(false);
  /** Tap feedback for the footer's link row, as the system's text rows take it. */
  const [isCancelPressed, setIsCancelPressed] = useState(false);

  const cancel = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }, [router]);

  const closeSheet = useCallback(() => {
    if (!isSaving) setSheetVisible(false);
  }, [isSaving]);

  const handleAdd = useCallback(async () => {
    if (!card || submitInFlight.current) return;
    submitInFlight.current = true;
    setIsChecking(true);
    setCheckError(null);
    try {
      const cards = await getAllCards();
      if (cards.some((existing) => existing.barcode === card.barcode)) {
        setSheetVisible(true);
        return;
      }
    } catch (error) {
      logger.error('[CardImportScreen] Duplicate check failed:', error);
      setCheckError(t('cards.add.failedMessage'));
      return;
    } finally {
      submitInFlight.current = false;
      setIsChecking(false);
    }
    void addCard(toAddCardInput(card));
  }, [addCard, card, t]);

  const handleAddAnyway = useCallback(() => {
    if (!card) return;
    void addCard(toAddCardInput(card));
  }, [addCard, card]);

  if (!result.ok) {
    const copy = ERROR_COPY[result.reason];
    return (
      <View style={[styles.screen, { backgroundColor: theme.background }]} testID="card-import">
        {/* The error state is a page of its own, not the preview's titled screen (design §2.8). */}
        <Stack.Screen options={{ title: '' }} />
        <View
          style={styles.errorState}
          testID="card-import-error"
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          <TriangleAlert size={48} strokeWidth={1.5} color={theme.textSecondary} />
          <Text
            accessibilityRole="header"
            style={[styles.errorTitle, { color: theme.textPrimary }]}
            testID="card-import-error-title"
          >
            {t(`addCard.import.${copy.title}`)}
          </Text>
          <Text
            style={[styles.errorBody, { color: theme.textSecondary }]}
            testID="card-import-error-body"
          >
            {t(`addCard.import.${copy.body}`)}
          </Text>
          <View style={styles.errorAction}>
            <Button
              variant="secondary"
              size="large"
              onPress={cancel}
              testID="card-import-error-back"
            >
              {t('addCard.import.errorBack')}
            </Button>
          </View>
        </View>
      </View>
    );
  }

  const importCard = card as ImportedCard;
  const fieldColor = brand
    ? (brand.color ?? DEFAULT_CARD_COLOR_HEX)
    : (CARD_COLORS[importCard.color] ?? DEFAULT_CARD_COLOR_HEX);
  const foreground = getContrastForeground(fieldColor);
  const isDarkField = foreground === NEUTRAL_COLORS.white;
  const firstLetter = importCard.name.trim().charAt(0).toUpperCase() || 'C';
  const logo = brand ? getBrandLogo(brand.logo) : undefined;
  const showColorName = !brand && importCard.colorKnown;
  const isQr = importCard.knownFormat === 'QR';
  const previewBanner = checkError ?? (sheetVisible ? null : saveError);
  const sheetBanner = sheetVisible ? saveError : null;
  const isCancelInBody = fontScale >= FOOTER_LINK_IN_BODY_MIN_FONT_SCALE;

  /** The way out: under the primary in the footer, or closing the body from a font scale of 1.5. */
  const cancelRow = (
    <Pressable
      onPress={cancel}
      onPressIn={() => setIsCancelPressed(true)}
      onPressOut={() => setIsCancelPressed(false)}
      style={[styles.cancelRow, isCancelPressed ? styles.pressed : null]}
      accessibilityRole="button"
      accessibilityLabel={t('addCard.import.cancelAction')}
      testID="card-import-cancel"
    >
      <Text style={[styles.cancelText, { color: theme.link }]}>
        {t('addCard.import.cancelAction')}
      </Text>
    </Pressable>
  );

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]} testID="card-import">
      <ScrollView
        contentContainerStyle={styles.content}
        testID="card-import-scroll"
        showsVerticalScrollIndicator={false}
      >
        {previewBanner ? (
          <View style={styles.banner}>
            <RequestErrorBanner message={previewBanner} testID="card-import-save-error" />
          </View>
        ) : null}

        <Surface testID="card-import-preview">
          <View style={[styles.band, { backgroundColor: fieldColor }]} testID="card-import-band">
            {brand ? (
              <View
                accessible
                accessibilityRole="image"
                accessibilityLabel={brand.name}
                style={styles.logoSlot}
                testID="card-import-brand"
              >
                {logo ? (
                  <BrandLogo
                    source={logo}
                    width={LOGO_SIZE}
                    height={LOGO_SIZE}
                    color={foreground}
                  />
                ) : (
                  <Text
                    {...MONOGRAM_TEXT_PROPS}
                    style={[styles.brandAbbreviation, { color: foreground }]}
                  >
                    {brand.name.substring(0, 2).toUpperCase()}
                  </Text>
                )}
              </View>
            ) : (
              <View
                testID="card-import-fallback"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={[
                  styles.avatar,
                  isDarkField
                    ? { backgroundColor: AVATAR_WASH }
                    : { borderWidth: 1, borderColor: foreground }
                ]}
              >
                <Text {...MONOGRAM_TEXT_PROPS} style={[styles.avatarText, { color: foreground }]}>
                  {firstLetter}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.previewBody}>
            <View style={styles.headings}>
              <Text
                accessibilityRole="header"
                style={[styles.name, { color: theme.textPrimary }]}
                testID="card-import-name"
              >
                {importCard.name}
              </Text>
              {showColorName ? (
                <Text
                  style={[styles.colorName, { color: theme.textSecondary }]}
                  testID="card-import-color"
                >
                  {t(`cards.colors.${importCard.color}`)}
                </Text>
              ) : null}
            </View>

            <View
              style={[styles.barcodeCard, { borderColor: theme.border }]}
              testID="card-import-barcode-card"
            >
              {importCard.knownFormat ? (
                <BarcodeRenderer
                  value={importCard.barcode}
                  format={importCard.knownFormat}
                  width={isQr ? QR_SIZE : LINEAR_WIDTH}
                  height={isQr ? QR_SIZE : LINEAR_HEIGHT}
                />
              ) : null}
              <Text
                selectable
                style={[styles.barcodeValue, { color: LIGHT_THEME_COLORS.textPrimary }]}
                testID="card-import-barcode-value"
              >
                {importCard.barcode}
              </Text>
              {importCard.knownFormat ? null : (
                <Text
                  style={[styles.unknownFormatHint, { color: LIGHT_THEME_COLORS.textSecondary }]}
                  testID="card-import-unknown-format-hint"
                >
                  {t('addCard.import.unknownFormatHint')}
                </Text>
              )}
            </View>
          </View>
        </Surface>

        {isCancelInBody ? <View style={styles.bodyCancel}>{cancelRow}</View> : null}
      </ScrollView>

      <PrimaryActionFooter testID="card-import-footer">
        <Button
          variant="primary"
          size="large"
          onPress={() => void handleAdd()}
          loading={(isSaving || isChecking) && !sheetVisible}
          testID="card-import-add"
        >
          {t('addCard.import.addAction')}
        </Button>
        {isCancelInBody ? null : cancelRow}
      </PrimaryActionFooter>

      <BottomSheet
        visible={sheetVisible}
        onClose={closeSheet}
        title={t('addCard.import.duplicateTitle')}
        description={t('addCard.import.duplicateBody')}
        testID="card-import-duplicate-sheet"
        actions={
          <>
            <Button
              variant="primary"
              size="large"
              onPress={handleAddAnyway}
              loading={isSaving}
              testID="card-import-add-anyway"
            >
              {t('addCard.import.duplicateConfirm')}
            </Button>
            <Button
              variant="secondary"
              size="large"
              onPress={closeSheet}
              testID="card-import-duplicate-cancel"
            >
              {t('addCard.import.cancelAction')}
            </Button>
          </>
        }
      >
        {sheetBanner ? (
          <RequestErrorBanner message={sheetBanner} testID="card-import-sheet-error" />
        ) : null}
      </BottomSheet>
    </View>
  );
};

/**
 * Keyed by token: a link opened while this screen is showing only changes the route's params, so
 * without the key the previous card's duplicate prompt and error banner would cover the new card.
 */
const CardImportScreen = () => {
  const params = useLocalSearchParams<{ token?: string | string[] }>();
  const token = Array.isArray(params.token) ? params.token[0] : params.token;

  return <CardImport key={token} token={token} />;
};

const styles = StyleSheet.create({
  screen: {
    flex: 1
  },
  content: {
    paddingHorizontal: LAYOUT.screenHorizontalMargin,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xl
  },
  banner: {
    marginBottom: SPACING.sm
  },
  band: {
    height: 140,
    alignItems: 'center',
    justifyContent: 'center'
  },
  previewBody: {
    padding: SPACING.md,
    gap: SPACING.md
  },
  logoSlot: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    alignItems: 'center',
    justifyContent: 'center'
  },
  brandAbbreviation: {
    ...monogram(28),
    letterSpacing: 1
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center'
  },
  avatarText: {
    ...monogram(28)
  },
  headings: {
    alignItems: 'center',
    gap: SPACING.xs
  },
  name: {
    ...TYPOGRAPHY.headlineSm,
    textAlign: 'center'
  },
  colorName: {
    ...TYPOGRAPHY.captionMd,
    textAlign: 'center'
  },
  barcodeCard: {
    backgroundColor: BARCODE_FLASH.background,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    gap: SPACING.sm
  },
  bodyCancel: {
    marginTop: SPACING.lg,
    alignItems: 'center'
  },
  barcodeValue: {
    ...TYPOGRAPHY.monoCode,
    textAlign: 'center'
  },
  unknownFormatHint: {
    ...TYPOGRAPHY.bodyMd,
    textAlign: 'center',
    paddingHorizontal: SPACING.md
  },
  cancelRow: {
    minHeight: TOUCH_TARGET.min,
    alignItems: 'center',
    justifyContent: 'center'
  },
  cancelText: {
    ...TYPOGRAPHY.bodyMdStrong
  },
  pressed: {
    transform: [{ scale: PRESSED_SCALE }]
  },
  errorState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: LAYOUT.screenHorizontalMargin,
    gap: SPACING.md
  },
  errorTitle: {
    ...TYPOGRAPHY.headlineSm,
    textAlign: 'center'
  },
  errorBody: {
    ...TYPOGRAPHY.bodyMd,
    textAlign: 'center'
  },
  errorAction: {
    marginTop: SPACING.md,
    alignSelf: 'stretch'
  }
});

export default CardImportScreen;
