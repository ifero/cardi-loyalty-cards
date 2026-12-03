import fs from 'node:fs';
import path from 'node:path';

import { IDENTITY_COLORS } from '@/shared/theme/tokens.generated';

import {
  describeOnMac,
  runSwiftProgram,
  swiftDeclaration,
  withoutComments
} from './swift-source-helpers';

const repoRoot = path.resolve(__dirname, '../../..');
const complicationPath = path.join(repoRoot, 'targets', 'watch', 'ComplicationProvider.swift');
const watchConfigPath = path.join(repoRoot, 'targets', 'watch', 'expo-target.config.js');
const watchWidgetConfigPath = path.join(
  repoRoot,
  'targets',
  'watch-widget',
  'expo-target.config.js'
);
const widgetDir = path.join(repoRoot, 'targets', 'watch-widget');
const watchWidgetSwiftPath = path.join(widgetDir, 'WatchComplicationWidget.swift');
const assetsDir = path.join(widgetDir, 'Assets.xcassets');
const watchWidgetEnLprojPath = path.join(widgetDir, 'en.lproj', 'Localizable.strings');
const watchWidgetItLprojPath = path.join(widgetDir, 'it.lproj', 'Localizable.strings');
const watchInfoPath = path.join(repoRoot, 'targets', 'watch', 'Info.plist');
const watchSessionPath = path.join(repoRoot, 'targets', 'watch', 'WatchSessionManager.swift');
const cardListViewPath = path.join(repoRoot, 'targets', 'watch', 'CardListView.swift');
const barcodePagerPath = path.join(repoRoot, 'targets', 'watch', 'BarcodePagerView.swift');
const watchEnLprojPath = path.join(repoRoot, 'targets', 'watch', 'en.lproj', 'Localizable.strings');
const watchItLprojPath = path.join(repoRoot, 'targets', 'watch', 'it.lproj', 'Localizable.strings');
const watchAppPath = path.join(repoRoot, 'targets', 'watch', 'MyLoyaltyCardsWatchApp.swift');
const contentViewPath = path.join(repoRoot, 'targets', 'watch', 'ContentView.swift');

const widgetLabel = 'WatchComplicationWidget.swift';

/**
 * The widget's source with its comments removed. Its comments explain what it replaced, so an
 * absence assertion has to read code only. A `//` straight after a `:` is kept, so the
 * `cardi://watch` URL is not cut short.
 */
const widgetCode = () =>
  fs
    .readFileSync(watchWidgetSwiftPath, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('watch complication contract', () => {
  it('keeps watch app URL scheme registration and disables legacy ClockKit registration', () => {
    const infoPlist = fs.readFileSync(watchInfoPath, 'utf8');

    expect(infoPlist).toContain('<key>CFBundleURLTypes</key>');
    expect(infoPlist).toContain('<string>cardi</string>');
    expect(infoPlist).not.toContain('<key>CLKComplicationPrincipalClass</key>');
    expect(infoPlist).not.toContain('<key>CLKComplicationSupportedFamilies</key>');
  });

  it('uses WidgetKit timeline reload and removes deprecated ClockKit provider usage', () => {
    const source = fs.readFileSync(complicationPath, 'utf8');

    expect(source).toContain('import WidgetKit');
    expect(source).not.toContain('import ClockKit');
    expect(source).toContain('enum ComplicationReloader');
    expect(source).toContain('static let widgetKind = "MyLoyaltyCardsWatchComplication"');
    expect(source).toContain('WidgetCenter.shared.reloadTimelines(ofKind: widgetKind)');
    expect(source).not.toContain('CLKComplicationServer.sharedInstance()');
    expect(source).not.toContain('CLKComplicationDataSource');
  });

  it('keeps shared complication state keys and persistence helpers for widget data', () => {
    const source = fs.readFileSync(complicationPath, 'utf8');

    expect(source).toContain('enum ComplicationSharedState');
    expect(source).toContain('static let topCardNameKey');
    expect(source).toContain('static let topCardIdKey = "watch.complication.topCardId"');
    expect(source).toContain('static let hasCardsKey');
    expect(source).toContain('static let cardsKey');
    expect(source).toContain('static func persistTopCardName');
    expect(source).toContain('static func persistTopCardId');
    expect(source).toContain('static func persistCards');
  });

  it('publishes the top card’s id beside its name at both call sites (decision 3)', () => {
    // Both sites write the cards snapshot first (the reader shows a name, and attaches an id, only
    // when that snapshot holds the card), then take ONE card from `sortedForDisplay` and write its
    // name and its id, so the id the widget opens is the id of the card it names; the one reload
    // follows the writes.
    for (const [file, cards] of [
      [cardListViewPath, 'decoded'],
      [watchSessionPath, 'cards']
    ] as const) {
      const source = fs.readFileSync(file, 'utf8');

      expect(source).toMatch(
        new RegExp(
          `ComplicationSharedState\\.persistCards\\(${cards}\\)\\s+` +
            `let topCard = WatchCard\\.sortedForDisplay\\(${cards}\\)\\.first\\s+` +
            'ComplicationSharedState\\.persistTopCardName\\(topCard\\?\\.name\\)\\s+' +
            'ComplicationSharedState\\.persistTopCardId\\(topCard\\?\\.id\\)\\s+' +
            'ComplicationReloader\\.reloadAllActiveComplications\\(\\)'
        )
      );
      expect(source.split('ComplicationSharedState.persistCards(').length - 1).toBe(1);
      expect(source.split('ComplicationSharedState.persistTopCardId(').length - 1).toBe(1);
      // The name-only write it replaces.
      expect(source).not.toContain('let topCardName = WatchCard.sortedForDisplay(');
    }
  });

  it('reloads active complications after sync and migration updates', () => {
    const source = fs.readFileSync(complicationPath, 'utf8');
    const session = fs.readFileSync(watchSessionPath, 'utf8');
    const cardList = fs.readFileSync(cardListViewPath, 'utf8');

    expect(source).toContain('WidgetCenter.shared.reloadTimelines(ofKind: widgetKind)');
    expect(session).toContain('ComplicationReloader.reloadAllActiveComplications()');
    expect(cardList).toContain('ComplicationReloader.reloadAllActiveComplications()');
  });

  it('treats empty phone snapshots as valid so stale cards are removed', () => {
    const session = fs.readFileSync(watchSessionPath, 'utf8');

    expect(session).toContain('if array.isEmpty {');
    expect(session).toContain('return []');
  });

  it('keeps complication tap launch flow anchored to card list root', () => {
    const watchApp = fs.readFileSync(watchAppPath, 'utf8');
    const contentView = fs.readFileSync(contentViewPath, 'utf8');

    expect(watchApp).toContain('WindowGroup {');
    expect(watchApp).toContain('ContentView()');
    expect(contentView).toContain('CardListView()');
  });

  it('keeps watch target config aligned with WidgetKit usage', () => {
    const config = fs.readFileSync(watchConfigPath, 'utf8');

    expect(config).toContain("type: 'watch'");
    expect(config).not.toContain("'ClockKit'");
    expect(config).toContain("'WidgetKit'");
    expect(config).toContain('com.apple.security.application-groups');
    expect(config).toContain('group.com.iferoporefi.myloyaltycards.watch-complication');
  });

  it('declares the widget as a static, non-configurable complication in all four families', () => {
    const config = fs.readFileSync(watchWidgetConfigPath, 'utf8');
    const source = fs.readFileSync(watchWidgetSwiftPath, 'utf8');

    expect(config).toContain("type: 'watch-widget'");
    expect(config).toContain('group.com.iferoporefi.myloyaltycards.watch-complication');
    expect(source).toContain('@main');
    expect(source).toContain('WidgetBundle');
    expect(source).toContain('StaticConfiguration(');
    // All four, corner included: cardi-watch-grammar.md §10 designs every family declared here.
    expect(swiftDeclaration(source, '.supportedFamilies([', widgetLabel)).toBe(
      '.supportedFamilies([\n' +
        '      .accessoryCircular,\n' +
        '      .accessoryRectangular,\n' +
        '      .accessoryInline,\n' +
        '      .accessoryCorner,\n' +
        '    ]'
    );
    // Non-configurable by design: the card it names is the watch app's `sortedForDisplay` top card.
    expect(source).not.toContain('AppIntentConfiguration');
    expect(source).not.toContain('selectedCard');
    expect(source).not.toContain('import ClockKit');
  });

  it('opens the named card from every family that names it, and the card list from circular or with none (decision 3)', () => {
    const code = widgetCode();
    const entry = swiftDeclaration(
      code,
      'struct WatchComplicationEntry: TimelineEntry {',
      widgetLabel
    );

    // Once, on the entry view's body, so no family can set its own or point anywhere else.
    expect(code.split('.widgetURL(').length - 1).toBe(1);
    expect(swiftDeclaration(code, 'var body: some View {', widgetLabel)).toContain(
      '.widgetURL(namesCard ? entry.tapURL : WatchComplicationEntry.cardListURL)'
    );
    // Corner, rectangular and inline show the card's name; circular draws only the mark, so it
    // names no card and opens the list.
    expect(swiftDeclaration(code, 'private var namesCard: Bool {', widgetLabel)).toMatch(
      /switch family \{\s+case \.accessoryInline, \.accessoryRectangular, \.accessoryCorner:\s+return true\s+default:\s+return false\s+\}/
    );
    // The card's barcode route when the entry carries an id, built with `URLComponents` so the id
    // is percent-encoded; the card list otherwise. The harness below parses it with the app's own
    // `WatchComplicationDeepLink`.
    expect(swiftDeclaration(entry, 'var tapURL: URL? {', widgetLabel)).toMatch(
      /guard let topCardId else \{\s+return Self\.cardListURL\s+\}\s+var card = URLComponents\(\)\s+card\.scheme = "cardi"\s+card\.host = "watch-card"\s+card\.queryItems = \[URLQueryItem\(name: "id", value: topCardId\)\]\s+return card\.url \?\? Self\.cardListURL\s+\}$/
    );
    expect(entry).toContain('static let cardListURL = URL(string: "cardi://watch")');
    // The fixed URL it replaces, which sent every family to the card list.
    expect(code).not.toContain('.widgetURL(URL(string:');
  });

  it('routes both complication links through one routing state (Story 24.3)', () => {
    // A link to a card the list does not hold only waits for that id, and the list stays on
    // screen; `cardi://watch` pops to the list. The decisions are `WatchDeepLinkRouting`'s, run by
    // the harness below; these pins hold the SwiftUI wiring that feeds it.
    const cardList = withoutComments(fs.readFileSync(cardListViewPath, 'utf8'));
    const pager = withoutComments(fs.readFileSync(barcodePagerPath, 'utf8'));
    const declaration = (signature: string) =>
      swiftDeclaration(cardList, signature, 'CardListView.swift').replace(/\s+/g, ' ').trim();

    // Any link closes the sort sheet before its route applies.
    expect(declaration('.onOpenURL {')).toBe(
      '.onOpenURL { url in guard let link = WatchComplicationDeepLink.link(from: url) else { ' +
        'return } showSortSheet = false deepLinkRouting.open(link, heldCardIds: ' +
        'displayCards.map(\\.id)) applyDeepLinkRouting() }'
    );
    expect(declaration('.onChange(of: displayCards.map(\\.id)) {')).toBe(
      '.onChange(of: displayCards.map(\\.id)) { _, heldCardIds in ' +
        'let before = deepLinkRouting deepLinkRouting.cardsChanged(heldCardIds: heldCardIds) ' +
        'if deepLinkRouting != before { applyDeepLinkRouting() } }'
    );
    // The three navigations of the user's own: the path changed by the user, the sort sheet
    // opened, a page turned in the pager.
    expect(declaration('.onChange(of: navigationPath) {')).toBe(
      '.onChange(of: navigationPath) { _, path in ' +
        'deepLinkRouting.pathChanged(to: path.last?.cardId) }'
    );
    expect(declaration('.onChange(of: showSortSheet) {')).toBe(
      '.onChange(of: showSortSheet) { _, isShown in if isShown { ' +
        'deepLinkRouting.userNavigatedOffPath() } }'
    );
    expect(cardList).toContain('onPage: { deepLinkRouting.userNavigatedOffPath() }');
    expect(pager).toContain(
      'init(openedCardId: String, liveCards: [WatchCard], onPage: @escaping () -> Void = {}) {'
    );
    expect(pager).toContain('self.onPage = onPage');
    expect(pager.split('onPage()').length - 1).toBe(1);

    // The path follows the routing state, and is assigned nowhere else: the router writes it only
    // when it differs, so its own write returns to `pathChanged` as an echo.
    expect(declaration('private func applyDeepLinkRouting() {')).toBe(
      'private func applyDeepLinkRouting() { let path = deepLinkRouting.pathCardId.map { ' +
        '[WatchCardRoute(cardId: $0)] } ?? [] if navigationPath != path { navigationPath = path } }'
    );
    expect([...cardList.matchAll(/\bnavigationPath\s*=(?!=)/g)]).toHaveLength(1);

    // The old route's leftovers are gone.
    expect(cardList).not.toContain('pendingDeepLinkCardId');
    expect(cardList).not.toContain('openCardRouteIfAvailable');
    expect(cardList).not.toContain('cardId(from:');
  });

  it('reads the App Group snapshot under the writer’s own suite and keys', () => {
    // The widget cannot import the watch app's `ComplicationSharedState`, so it states the same
    // literals; a drift on either side would leave the complication on its fallback forever.
    const writer = swiftDeclaration(
      fs.readFileSync(complicationPath, 'utf8'),
      'enum ComplicationSharedState {',
      'ComplicationProvider.swift'
    );
    const reader = swiftDeclaration(widgetCode(), 'enum ComplicationSnapshot {', widgetLabel);

    for (const name of ['suiteName', 'topCardNameKey', 'topCardIdKey', 'hasCardsKey', 'cardsKey']) {
      const literal = new RegExp(`static let ${name} = "([^"]+)"`);
      const written = writer.match(literal)?.[1];

      expect(written).toBeDefined();
      expect(reader.match(literal)?.[1]).toBe(written);
    }

    expect(reader).toContain('UserDefaults(suiteName: suiteName)');
    expect(reader).toContain('defaults.bool(forKey: hasCardsKey)');
    expect(reader).toContain('defaults.string(forKey: topCardNameKey)');
    expect(reader).toContain('defaults.string(forKey: topCardIdKey)');
    expect(reader).toContain('defaults.data(forKey: cardsKey)');
  });

  it('reads the snapshot on every timeline request and reloads only when the watch app asks', () => {
    const code = widgetCode();
    const provider = swiftDeclaration(
      code,
      'struct WatchComplicationTimelineProvider: TimelineProvider {',
      widgetLabel
    );
    const reloader = fs.readFileSync(complicationPath, 'utf8');

    expect(provider).toMatch(
      /let topCard = ComplicationSnapshot\.topCard\(\)\s+return WatchComplicationEntry\(date: Date\(\), topCardName: topCard\?\.name, topCardId: topCard\?\.id\)/
    );
    expect(provider).toContain('completion(currentEntry())');
    expect(provider).toContain('Timeline(entries: [currentEntry()], policy: .never)');
    // The watch app's reload names this kind; a renamed kind would reload nothing.
    expect(code).toContain('let kind: String = "MyLoyaltyCardsWatchComplication"');
    expect(reloader).toContain('static let widgetKind = "MyLoyaltyCardsWatchComplication"');
  });

  it('draws the generated mark under the 76 px budget, and no stand-in glyph', () => {
    const code = widgetCode();
    const helper = fs.readFileSync(path.join(widgetDir, 'ComplicationImage.swift'), 'utf8');

    expect(code).toContain('let mark: Image? = ComplicationImage.make("OpenAppIcon")');
    expect(code).toContain('let glyph: Image? = ComplicationImage.make("OpenAppIconGlyph")');
    // Neither call widens the budget: both take `ComplicationImage`'s 38 pt x 2 defaults.
    expect(code.match(/ComplicationImage\.make\([^)]*\)/g)).toEqual([
      'ComplicationImage.make("OpenAppIcon")',
      'ComplicationImage.make("OpenAppIconGlyph")'
    ]);
    // The empty, name-colliding AppIcon imageset must not be referenced.
    expect(code).not.toContain('Image("AppIcon")');
    // Bitmaps are downsampled (full-size art fails WidgetKit archiving → grey).
    expect(helper).toContain('CGImageSourceCreateThumbnailAtIndex');
    for (const set of ['OpenAppIcon', 'OpenAppIconGlyph']) {
      expect(fs.existsSync(path.join(assetsDir, `${set}.imageset`, 'Contents.json'))).toBe(true);
    }
    expect(fs.existsSync(path.join(assetsDir, 'AppIcon.imageset'))).toBe(false);
    // The pre-Cardì fallback: a card symbol in the old blue, shown when the asset failed to load.
    // A missing mark now falls back to text, and the artwork is no longer forced to full colour.
    expect(code).not.toContain('creditcard.fill');
    expect(code).not.toContain('Image(systemName');
    expect(code).not.toContain('1A73E8');
    expect(code).not.toContain('.renderingMode(.original)');
  });

  it('states the 76 px budget once in the downsampler', () => {
    const helper = fs.readFileSync(path.join(widgetDir, 'ComplicationImage.swift'), 'utf8');

    expect(helper).toContain('The budget is 76 px: `maxPoint` 38 × `scale` 2.');
    // The comment it replaces gave the corner ceiling two ways that do not reconcile at x2.
    expect(helper).not.toContain('81.6');
    expect(helper).not.toContain('46pt');
  });

  it('paints in the grammar’s ink, beam and cream, and no system fill stands in for ink', () => {
    const code = widgetCode();

    // Read from the tokens rather than retyped, so a token change turns this red until the widget
    // follows it.
    expect(
      swiftDeclaration(code, 'enum ComplicationColor {', widgetLabel).match(/static let .+/g)
    ).toEqual([
      `static let ink = Color(hex: "${IDENTITY_COLORS.ink}")`,
      `static let beam = Color(hex: "${IDENTITY_COLORS.beam}")`,
      `static let cream = Color(hex: "${IDENTITY_COLORS.cream}")`
    ]);
    expect(code).toContain('.containerBackground(ComplicationColor.ink, for: .widget)');
    expect(code).not.toContain('.fill.tertiary');
    expect(code).not.toContain('AccessoryWidgetBackground');
    expect(code).not.toMatch(/Color\.(blue|red|green|orange|yellow|white|gray|black)\b/);
    // Every colour the families draw is one of the three.
    expect([...code.matchAll(/\.foregroundStyle\(([^)]+)\)/g)].map((match) => match[1])).toEqual([
      'ComplicationColor.beam',
      'ComplicationColor.cream',
      'ComplicationColor.cream',
      'ComplicationColor.cream',
      'ComplicationColor.cream'
    ]);
  });

  it('routes each family to its §10 design', () => {
    const content = swiftDeclaration(widgetCode(), 'private var content: some View {', widgetLabel);

    expect(content).toMatch(
      /case \.accessoryInline:\s+inline\s+case \.accessoryRectangular:\s+rectangular\s+case \.accessoryCorner:\s+corner\s+default:\s+disc\s+\}/
    );
  });

  it('draws circular and every disc as the mark clipped round, falling back to text', () => {
    const disc = swiftDeclaration(widgetCode(), 'private var disc: some View {', widgetLabel);

    // The app name stands IN PLACE of the mark when the asset fails to load, never beside it.
    expect(disc).toMatch(
      /if let mark \{\s+markArtwork\(mark\)\s+\.clipShape\(Circle\(\)\)\s+\} else \{\s+Text\(verbatim: WatchWidgetL10n\.string\("watch\.widget\.complication\.app_name"\)\)/
    );
  });

  it('puts the card’s name on the corner arc in cream, and only the mark with no card', () => {
    const corner = swiftDeclaration(widgetCode(), 'private var corner: some View {', widgetLabel);

    expect(corner).toMatch(
      /if let name = entry\.topCardName \{\s+disc\s+\.widgetLabel \{\s+Text\(verbatim: name\)\s+\.foregroundStyle\(ComplicationColor\.cream\)\s+\}\s+\} else \{\s+disc\s+\}/
    );
  });

  it('gives the rectangular family the mark and two lines, never a third (decision 2)', () => {
    const rectangular = swiftDeclaration(
      widgetCode(),
      'private var rectangular: some View {',
      widgetLabel
    );
    const branches = rectangular.match(
      /if let name = entry\.topCardName \{([\s\S]*)\} else \{([\s\S]*)\}\s+Spacer\(minLength: 0\)/
    );
    const card = branches?.[1] ?? '';

    expect(branches).not.toBeNull();
    // The disc is drawn before the branch, so it shows with a card and without one; with no mark it
    // is dropped and the text stands alone.
    expect(rectangular).toMatch(
      /if mark != nil \{\s+disc\s+\.frame\(width: 30, height: 30\)\s+\}\s+if let name/
    );
    // Line 1, the app name: beam, 10 pt, 600, uppercase, tracked 0.06 em (0.6 pt at 10 pt).
    // Each line is held to one line, so a long name truncates rather than wrapping into a third.
    expect(card).toMatch(
      /Text\(verbatim: WatchWidgetL10n\.string\("watch\.widget\.complication\.app_name"\)\)\s+\.font\(\.system\(size: 10, weight: \.semibold\)\)\s+\.tracking\(0\.6\)\s+\.textCase\(\.uppercase\)\s+\.foregroundStyle\(ComplicationColor\.beam\)\s+\.widgetAccentable\(\)\s+\.lineLimit\(1\)/
    );
    // Line 2, the card's name in cream.
    expect(card).toMatch(
      /Text\(verbatim: name\)\s+\.font\(\.system\(size: 15, weight: \.semibold\)\)\s+\.foregroundStyle\(ComplicationColor\.cream\)\s+\.lineLimit\(1\)/
    );
    expect(card.split('Text(').length - 1).toBe(2);
    // The shipped open-app row it replaces: a 24 pt rounded icon beside "Open app" in caption.
    expect(widgetCode()).not.toContain('.frame(width: 24, height: 24)');
    expect(widgetCode()).not.toContain('RoundedRectangle(cornerRadius: 5');
  });

  it('gives the rectangular family the disc and "Open app" on one line with no card', () => {
    const rectangular = swiftDeclaration(
      widgetCode(),
      'private var rectangular: some View {',
      widgetLabel
    );
    const noCard = rectangular.match(/\} else \{([\s\S]*)\}\s+Spacer\(minLength: 0\)/)?.[1] ?? '';

    // Today's open-app title alone, in the card name's place and style. ifero declined
    // "CARDÌ" over "Open app" (2026-10-29): the app name labels a card's name, and there is none.
    expect(noCard).toMatch(
      /^\s*Text\(verbatim: WatchWidgetL10n\.string\("watch\.widget\.complication\.entry\.open_app\.title"\)\)\s+\.font\(\.system\(size: 15, weight: \.semibold\)\)\s+\.foregroundStyle\(ComplicationColor\.cream\)\s+\.lineLimit\(1\)\s*$/
    );
    expect(noCard).not.toContain('app_name');
  });

  it('gives the inline family the glyph and the card’s name, or "Open Cardì"', () => {
    const inline = swiftDeclaration(widgetCode(), 'private var inline: some View {', widgetLabel);

    expect(inline).toContain(
      'let text = entry.topCardName ?? WatchWidgetL10n.string("watch.widget.complication.inline.open")'
    );
    // The glyph beside the text, and the text alone when the glyph fails to load.
    expect(inline).toMatch(
      /if let glyph \{\s+HStack\(spacing: 4\) \{\s+glyph\s+\.resizable\(\)\s+\.scaledToFit\(\)\s+Text\(verbatim: text\)\s+\}\s+\} else \{\s+Text\(verbatim: text\)\s+\}/
    );
    expect(inline).not.toContain('mark');
  });

  it('tints the mark by its shape, and the beam label with the face’s accent', () => {
    const artwork = swiftDeclaration(
      widgetCode(),
      'private func markArtwork(_ image: Image) -> some View {',
      widgetLabel
    );

    // Luminance becomes the tint's alpha, so the ink field falls away and the stem and card stay.
    // On watchOS 10 the other branch joins the accent group instead (unverified on a device).
    expect(artwork).toMatch(
      /if #available\(watchOS 11\.0, \*\) \{\s+image\s+\.resizable\(\)\s+\.widgetAccentedRenderingMode\(\.accentedDesaturated\)\s+\.scaledToFit\(\)\s+\} else \{\s+image\s+\.resizable\(\)\s+\.scaledToFit\(\)\s+\.widgetAccentable\(\)\s+\}/
    );
    expect(widgetCode().split('.widgetAccentable()').length - 1).toBe(2);
  });

  it('carries no store and no card number to the face (decision 2)', () => {
    const code = widgetCode();
    const reader = swiftDeclaration(code, 'enum ComplicationSnapshot {', widgetLabel);

    // The two fields decoded from the writer's snapshot are the card's id, which only the tap's
    // URL carries (decision 3), and its name.
    expect(reader).toMatch(
      /private struct CardSnapshot: Decodable \{\s+let id: String\s+let name: String\s+\}/
    );
    expect(reader).not.toContain('struct CardName');
    for (const field of ['brandId', 'colorHex', 'barcode', 'store']) {
      expect(code).not.toContain(field);
    }
  });

  it('localizes the complication text in English and Italian, and keeps the unused keys', () => {
    const source = fs.readFileSync(watchWidgetSwiftPath, 'utf8');
    const en = fs.readFileSync(watchWidgetEnLprojPath, 'utf8');
    const it = fs.readFileSync(watchWidgetItLprojPath, 'utf8');

    for (const key of [
      'watch.widget.complication.inline.open',
      'watch.widget.complication.entry.open_app.title',
      'watch.widget.complication.entry.open_app.subtitle',
      'watch.widget.complication.app_name'
    ]) {
      expect(source).toContain(`WatchWidgetL10n.string("${key}")`);
      expect(en).toContain(`"${key}" =`);
      expect(it).toContain(`"${key}" =`);
    }

    expect(en).toContain('"watch.widget.complication.app_name" = "Cardì";');
    expect(it).toContain('"watch.widget.complication.app_name" = "Cardì";');
    // Twelve keys shipped before Story 23.4 and stay; it added one, and Story 16-65 the spoken name.
    expect(en.match(/^"watch\.widget\.complication\.[^"]+" = /gm)).toHaveLength(14);
    expect(it.match(/^"watch\.widget\.complication\.[^"]+" = /gm)).toHaveLength(14);
  });

  it('gives every family one spoken name: the card where the face names it, "Open Cardì" otherwise (Story 16-65)', () => {
    const code = widgetCode();
    const body = swiftDeclaration(code, 'var body: some View {', widgetLabel);
    const spokenName = swiftDeclaration(code, 'private var spokenName: String {', widgetLabel);
    const en = fs.readFileSync(watchWidgetEnLprojPath, 'utf8');
    const it = fs.readFileSync(watchWidgetItLprojPath, 'utf8');

    // Once, on the entry view's body, so every family is one element and none reads as an
    // unlabelled image.
    expect(body).toMatch(
      /content\s+\.accessibilityElement\(children: \.ignore\)\s+\.accessibilityLabel\(Text\(verbatim: spokenName\)\)/
    );
    expect(code.split('.accessibilityLabel(').length - 1).toBe(1);
    // Gated on `namesCard`, so circular says "Open Cardì" even when there is a card.
    expect(spokenName).toMatch(
      /if namesCard, let name = entry\.topCardName \{\s+return WatchWidgetL10n\.format\("watch\.widget\.complication\.accessibility\.card_format", name\)\s+\}\s+return WatchWidgetL10n\.string\("watch\.widget\.complication\.inline\.open"\)/
    );
    // In the widget's own bundle, which is the only one it can read.
    expect(en).toContain(
      '"watch.widget.complication.accessibility.card_format" = "Loyalty card: %@";'
    );
    expect(it).toContain(
      '"watch.widget.complication.accessibility.card_format" = "Carta fedeltà: %@";'
    );
    expect(en).toContain('"watch.widget.complication.inline.open" = "Open Cardì";');
    expect(it).toContain('"watch.widget.complication.inline.open" = "Apri Cardì";');
  });

  it('keeps no complication accessibility string in the watch app bundle, which the widget cannot read', () => {
    for (const strings of [watchEnLprojPath, watchItLprojPath]) {
      expect(fs.readFileSync(strings, 'utf8')).not.toContain(
        'watch.complication.accessibility.card_format'
      );
    }
  });

  it('keeps the widget asset catalog well-formed (valid colorset Contents.json)', () => {
    for (const set of ['$widgetBackground.colorset', 'AccentColor.colorset']) {
      const contents = path.join(assetsDir, set, 'Contents.json');
      expect(fs.existsSync(contents)).toBe(true);
      expect(() => JSON.parse(fs.readFileSync(contents, 'utf8'))).not.toThrow();
    }
  });

  it('localizes watch app deep-link unavailable text in English and Italian', () => {
    // The line is drawn by the barcode route's host, the pager, since Story 23.2: it moved there
    // from the list's destination, where Story 23.2's first pass had already taken it from white at
    // 70 % on black to cream at 60 % on ground.
    const pager = fs.readFileSync(barcodePagerPath, 'utf8');
    const en = fs.readFileSync(watchEnLprojPath, 'utf8');
    const it = fs.readFileSync(watchItLprojPath, 'utf8');

    expect(pager).toContain('WatchL10n.string("watch.cards.unavailable")');
    expect(en).toContain('"watch.cards.unavailable" = "Card unavailable";');
    expect(it).toContain('"watch.cards.unavailable" = "Carta non disponibile";');
  });
});

/**
 * The snapshot round trip, run: the watch app's real writer writes, the widget's real reader reads,
 * and the watch app's real parser reads the URL the widget's tap would open.
 *
 * The declarations are lifted verbatim and run as one program over an in-memory stand-in for
 * their `UserDefaults` suite, so nothing is written to the machine's preferences: cfprefsd writes
 * a real suite's file back lazily, after any cleanup a test can do. The keys, the JSON snapshot and
 * the trimming all pass through untouched; only the store is swapped. `WatchCard` is stubbed with
 * the four fields `persistCards` maps, which is all of it the writer reads. The widget's own
 * provider builds each entry, and `WatchComplicationDeepLink` from `CardListView.swift` parses its
 * `tapURL`, so the id the face would open is the one the app's route receives. A failure here means
 * a sync can leave the face naming a card that is gone, or no card at all when there is one, or a
 * tap opening a card other than the one named.
 */
describeOnMac('the snapshot reader against the real writer', () => {
  /** Swap one call for the stand-in, and fail loudly if the call is not there to swap. */
  const swap = (declaration: string, call: string, replacement: string, label: string) => {
    if (!declaration.includes(call)) {
      throw new Error(`${label} no longer contains \`${call}\`; update the harness`);
    }
    return declaration.replaceAll(call, replacement);
  };

  const run = () => {
    const writerSource = fs.readFileSync(complicationPath, 'utf8');
    const widgetSource = fs.readFileSync(watchWidgetSwiftPath, 'utf8');
    const writer = swap(
      swiftDeclaration(
        writerSource,
        'enum ComplicationSharedState {',
        'ComplicationProvider.swift'
      ),
      'UserDefaults(suiteName: suiteName) ?? .standard',
      'MemoryDefaults.shared',
      'ComplicationProvider.swift'
    );
    const reader = swap(
      swiftDeclaration(widgetSource, 'enum ComplicationSnapshot {', widgetLabel),
      'let defaults = UserDefaults(suiteName: suiteName),',
      'let defaults = Optional(MemoryDefaults.shared),',
      widgetLabel
    );

    const program = [
      'import Foundation',
      'import WidgetKit',
      'final class MemoryDefaults {',
      '  static let shared = MemoryDefaults()',
      '  private var store: [String: Any] = [:]',
      '  func set(_ value: Any?, forKey key: String) { store[key] = value }',
      '  func removeObject(forKey key: String) { store[key] = nil }',
      '  func bool(forKey key: String) -> Bool { store[key] as? Bool ?? false }',
      '  func string(forKey key: String) -> String? { store[key] as? String }',
      '  func data(forKey key: String) -> Data? { store[key] as? Data }',
      '}',
      'struct WatchCard { let id: String; let name: String; let brandId: String?; let colorHex: String? }',
      swiftDeclaration(
        writerSource,
        'struct ComplicationCardSnapshot: Codable, Sendable {',
        'ComplicationProvider.swift'
      ),
      writer,
      reader,
      swiftDeclaration(widgetSource, 'struct WatchComplicationEntry: TimelineEntry {', widgetLabel),
      swiftDeclaration(
        widgetSource,
        'struct WatchComplicationTimelineProvider: TimelineProvider {',
        widgetLabel
      ),
      swiftDeclaration(
        fs.readFileSync(cardListViewPath, 'utf8'),
        'private enum WatchComplicationDeepLink {',
        'CardListView.swift'
      ),
      // `currentEntry()` is private to the provider; an extension in the same file may call it.
      'extension WatchComplicationTimelineProvider { func entry() -> WatchComplicationEntry { currentEntry() } }',
      'func card(_ id: String, _ name: String) -> WatchCard { WatchCard(id: id, name: name, brandId: nil, colorHex: nil) }',
      // As both call sites write: the cards, then the top card's name and its id.
      'func sync(_ cards: [WatchCard], name: String?, id: String?) {',
      '  ComplicationSharedState.persistCards(cards)',
      '  ComplicationSharedState.persistTopCardName(name)',
      '  ComplicationSharedState.persistTopCardId(id)',
      '}',
      'func read(_ label: String) {',
      '  let entry = WatchComplicationTimelineProvider().entry()',
      '  let stored = MemoryDefaults.shared.string(forKey: ComplicationSharedState.topCardIdKey)',
      '  let opened: String',
      '  switch entry.tapURL.flatMap(WatchComplicationDeepLink.link(from:)) {',
      '  case .card(let id)?: opened = id',
      '  case .cardList?: opened = "<list>"',
      '  case nil: opened = "<no route>"',
      '  }',
      '  print([label, entry.topCardName ?? "<none>", stored ?? "<unset>",',
      '         entry.tapURL?.absoluteString ?? "<nil>", opened].joined(separator: "|"))',
      '}',
      'read("fresh")',
      'sync([card("e1", "Esselunga"), card("c1", "Coop")], name: "Esselunga", id: "e1")',
      'read("synced")',
      'sync([card("c1", "Coop"), card("l1", "Lidl")], name: "Lidl", id: "l1")',
      'read("resynced")',
      'sync([card("c1", "Coop")], name: "  Coop  ", id: "  c1  ")',
      'read("trimmed")',
      'sync([card("c1", "Coop"), card("c2", "Coop")], name: "Coop", id: "c2")',
      'read("same-name")',
      'sync([card("c1", "Coop")], name: "Esselunga", id: "e1")',
      'read("not-in-snapshot")',
      'sync([card("e1", "Esselunga"), card("c1", "Coop")], name: "Coop", id: "e1")',
      'read("id-of-another-card")',
      'sync([card("c1", "Coop")], name: "Coop", id: nil)',
      'read("no-id-written")',
      'sync([card("a b&c=d", "Coop")], name: "Coop", id: "a b&c=d")',
      'read("encoded")',
      'sync([], name: nil, id: nil)',
      'read("emptied")',
      ''
    ].join('\n');

    return runSwiftProgram({
      program,
      input: '',
      label: `${widgetLabel} + ComplicationProvider.swift + CardListView.swift`,
      hint:
        'The widget reads what the watch app writes after every sync, and the app opens what the ' +
        'widget links to; a failure means the face can name the wrong card, a card that is gone, ' +
        'or none when there is one, or a tap can open a card other than the one named.'
    });
  };

  /** One row per read: label, name shown, id stored, the tap's URL, and the id the app opens. */
  let rows: string[][] = [];

  beforeAll(() => {
    rows = run()
      .trim()
      .split('\n')
      .map((line) => line.split('|'));
  });

  it('names the top card the last sync wrote, and nothing when there is none', () => {
    expect(rows.map(([label, name]) => `${label}=${name}`)).toEqual([
      'fresh=<none>',
      'synced=Esselunga',
      'resynced=Lidl',
      'trimmed=Coop',
      'same-name=Coop',
      'not-in-snapshot=<none>',
      'id-of-another-card=Coop',
      'no-id-written=Coop',
      'encoded=Coop',
      'emptied=<none>'
    ]);
  });

  it('opens the named card by its id, through the app’s own parser, and the list otherwise (decision 3)', () => {
    expect(rows.map(([label, , stored, url, opened]) => [label, stored, url, opened])).toEqual([
      ['fresh', '<unset>', 'cardi://watch', '<list>'],
      ['synced', 'e1', 'cardi://watch-card?id=e1', 'e1'],
      ['resynced', 'l1', 'cardi://watch-card?id=l1', 'l1'],
      // The writer trims the id as it trims the name.
      ['trimmed', 'c1', 'cardi://watch-card?id=c1', 'c1'],
      // Two cards share the name: the id, not the name, picks the one the sync put on top.
      ['same-name', 'c2', 'cardi://watch-card?id=c2', 'c2'],
      // No name on the face, so no card to open.
      ['not-in-snapshot', 'e1', 'cardi://watch', '<list>'],
      // The stored id belongs to a card other than the one named: the tap opens the list.
      ['id-of-another-card', 'e1', 'cardi://watch', '<list>'],
      // An App Group written before the id was published: the name shows, the tap opens the list.
      ['no-id-written', '<unset>', 'cardi://watch', '<list>'],
      // The id is percent-encoded into the URL and decoded back whole by the app.
      ['encoded', 'a b&c=d', 'cardi://watch-card?id=a%20b%26c%3Dd', 'a b&c=d'],
      ['emptied', '<unset>', 'cardi://watch', '<list>']
    ]);
  });
});

/**
 * The deep-link routing, run (Story 24.3): `WatchComplicationDeepLink` and `WatchDeepLinkRouting`
 * lifted verbatim from `CardListView.swift` and driven through every row of the story's I/O
 * matrix, plus a parked link dropped by the sort sheet opening and by a page turned.
 *
 * The harness mirrors the view's wiring, which the source pins above hold: `openURL` closes the
 * sort sheet for any link that parses and then calls `open`, `sync` is the cards update, `navigate`
 * is a path change (an echo of the router's own write included), and `openSheet` / `turnPage` are
 * the user's navigations that leave the path alone. A failure here means a complication tap can
 * bring back a barcode instead of the list, or a late card can open over a screen the user chose.
 */
describeOnMac('the deep-link routing state', () => {
  const run = () => {
    const cardList = fs.readFileSync(cardListViewPath, 'utf8');
    const program = [
      'import Foundation',
      swiftDeclaration(cardList, 'private enum WatchComplicationDeepLink {', 'CardListView.swift'),
      swiftDeclaration(
        cardList,
        'private struct WatchDeepLinkRouting: Equatable {',
        'CardListView.swift'
      ),
      'fileprivate var state = WatchDeepLinkRouting()',
      'fileprivate var held: [String] = []',
      'fileprivate var sheetOpen = false',
      'func given(path: String?, parked: String? = nil, held cards: [String], sheet: Bool = false) {',
      '  state = WatchDeepLinkRouting(pathCardId: path, parkedCardId: parked, deepLinkGeneration: 0)',
      '  held = cards',
      '  sheetOpen = sheet',
      '}',
      'func openURL(_ string: String) {',
      '  guard let url = URL(string: string), let link = WatchComplicationDeepLink.link(from: url) else { return }',
      '  sheetOpen = false',
      '  state.open(link, heldCardIds: held)',
      '}',
      'func sync(_ cards: [String]) { held = cards; state.cardsChanged(heldCardIds: cards) }',
      'func navigate(to cardId: String?) { state.pathChanged(to: cardId) }',
      'func openSheet() { sheetOpen = true; state.userNavigatedOffPath() }',
      'func turnPage() { state.userNavigatedOffPath() }',
      'func row(_ label: String) {',
      '  print([label, state.pathCardId ?? "<list>", state.parkedCardId ?? "<none>",',
      '         String(state.deepLinkGeneration), sheetOpen ? "sheet" : "-"].joined(separator: "|"))',
      '}',
      // The I/O matrix.
      'given(path: "A", parked: "Z", held: ["A"]); openURL("cardi://watch"); row("list-on-barcode")',
      'given(path: nil, parked: "Z", held: ["A"]); openURL("cardi://watch"); row("list-on-list")',
      'given(path: nil, held: ["A"]); openURL("cardi://watch-card?id=A"); row("card-held")',
      'given(path: "A", held: ["A"]); openURL("cardi://watch-card?id=Z"); row("card-missing")',
      'given(path: nil, held: ["A"]); openURL("cardi://watch-card?id=Z"); sync(["A", "Z"]); row("late-card")',
      'given(path: nil, held: ["A", "B"]); openURL("cardi://watch-card?id=Z"); navigate(to: "B"); sync(["A", "B", "Z"]); row("user-opens-row")',
      'given(path: "A", held: ["A"]); openURL("cardi://watch-card?id=Z"); navigate(to: nil); sync(["A", "Z"]); row("user-pops")',
      'given(path: nil, held: ["A"], sheet: true); openURL("cardi://watch-card?id=A"); row("card-over-sheet")',
      'given(path: "A", held: ["A"], sheet: true); openURL("cardi://watch"); row("list-over-sheet")',
      'given(path: nil, held: ["A"], sheet: true); openURL("cardi://watch-card?id=Z"); row("missing-over-sheet")',
      // The user's navigations that leave the path alone.
      'given(path: nil, held: ["A"]); openURL("cardi://watch-card?id=Z"); openSheet(); sync(["A", "Z"]); row("sheet-opened")',
      'given(path: "A", held: ["A", "B"]); openURL("cardi://watch-card?id=Z"); turnPage(); sync(["A", "B", "Z"]); row("page-turned")',
      // The router's own write coming back is not the user's navigation.
      'given(path: nil, held: ["A"]); openURL("cardi://watch-card?id=A"); navigate(to: "A"); openURL("cardi://watch-card?id=Z"); navigate(to: "A"); row("echo")',
      // A link to the card already open still opens a fresh pager.
      'given(path: "A", held: ["A", "B"]); openURL("cardi://watch-card?id=A"); row("same-card")',
      // The next deep link replaces a parked one.
      'given(path: nil, held: ["A"]); openURL("cardi://watch-card?id=Z"); openURL("cardi://watch-card?id=Y"); row("reparked")',
      'given(path: nil, held: ["A"]); openURL("cardi://watch-card?id=Z"); openURL("cardi://watch-card?id=A"); sync(["A", "Z"]); row("superseded")',
      // Case-insensitive scheme and host; the id trimmed.
      'given(path: "A", held: ["A"]); openURL("CARDI://WATCH"); row("list-uppercase")',
      'given(path: nil, held: ["A"]); openURL("Cardi://Watch-Card?id=%20A%20"); row("card-mixed-case")',
      // Unknown URLs change nothing, the sheet included.
      'for url in ["cardi://other", "https://example.com/watch-card?id=A", "cardi://watch-card",',
      '            "cardi://watch-card?id=", "cardi://watch-card?id=%20%20", "cardi:watch", "mailto:watch"] {',
      '  given(path: "A", parked: "Z", held: ["A"], sheet: true)',
      '  let before = state',
      '  openURL(url)',
      '  print(["unknown", url, state == before && sheetOpen ? "unchanged" : "changed"].joined(separator: "|"))',
      '}',
      ''
    ].join('\n');

    return runSwiftProgram({
      program,
      input: '',
      label: 'CardListView.swift',
      hint:
        'The routing decides where a complication tap lands; a failure means a tap can bring back ' +
        'a barcode instead of the list, or a late card can open over a screen the user chose.'
    });
  };

  let rows: string[] = [];

  beforeAll(() => {
    rows = run().trim().split('\n');
  });

  it('lands every I/O matrix row, and drops a parked link on every navigation by the user', () => {
    // label | path ("<list>" is the list) | parked id | generation | sort sheet
    expect(rows.filter((row) => !row.startsWith('unknown|'))).toEqual([
      'list-on-barcode|<list>|<none>|0|-',
      'list-on-list|<list>|<none>|0|-',
      'card-held|A|<none>|1|-',
      'card-missing|A|Z|0|-',
      'late-card|Z|<none>|1|-',
      'user-opens-row|B|<none>|0|-',
      'user-pops|<list>|<none>|0|-',
      'card-over-sheet|A|<none>|1|-',
      'list-over-sheet|<list>|<none>|0|-',
      'missing-over-sheet|<list>|Z|0|-',
      'sheet-opened|<list>|<none>|0|sheet',
      'page-turned|A|<none>|0|-',
      'echo|A|Z|1|-',
      'same-card|A|<none>|1|-',
      'reparked|<list>|Y|0|-',
      'superseded|A|<none>|1|-',
      'list-uppercase|<list>|<none>|0|-',
      'card-mixed-case|A|<none>|1|-'
    ]);
  });

  it('ignores every URL that is not one of the two routes', () => {
    expect(rows.filter((row) => row.startsWith('unknown|'))).toEqual([
      'unknown|cardi://other|unchanged',
      'unknown|https://example.com/watch-card?id=A|unchanged',
      'unknown|cardi://watch-card|unchanged',
      'unknown|cardi://watch-card?id=|unchanged',
      'unknown|cardi://watch-card?id=%20%20|unchanged',
      'unknown|cardi:watch|unchanged',
      'unknown|mailto:watch|unchanged'
    ]);
  });
});
