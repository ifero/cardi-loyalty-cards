# UX Design — Story 18.3: Share, Import Preview & Public Share Page

**Author:** Sally (UX Designer)
**Date:** 2026-12-26
**Story:** 18.3 — UX Design — Share, Import Preview & Web Share Page
**Status:** In review — awaiting ifero's approval (blocks 18.4, 18.5, 18.8)

---

## 0. The five answers, up front

| Epic 18.3 question                                     | Answer                                                                                                                                                                                       | Section  |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Where does the share action live on card detail?       | A new **Share** section directly under the card's _Number / Color / Added_ surface and above **Manage**, with one `ActionRow`: **Share card** — the share sheet carries the URL alone        | 2.1, 2.2 |
| How is the bearer-link warning worded and placed?      | Always-visible footnote under the Share section (not only inside the share sheet): **"Anyone with the link can see and use this card number. Share it only with people you trust."**         | 2.1, 5   |
| What does an unknown brand look like in the preview?   | The live custom-card fallback: the **shared-colour field with a wash/ring circle and the name's first letter** (as `CardTile` / `BrandHero` draw it) plus the card name — never a brand logo | 2.5      |
| What does an unknown barcode format look like?         | No bars: **a large selectable number** + hint **"Update the app to display this code"**                                                                                                      | 2.6      |
| What does the web page show when the token is corrupt? | The same page shell with a friendly **error card**: title, one-sentence explanation, a link back to `cardiapp.eu` — never a blank page or console error                                      | 2.9      |

---

## 1. Design intent

Cardì exists so a loyalty card is always in your pocket. Sharing is the moment a card stops being _mine_ and becomes _ours_: a family member at the same supermarket, a friend who forgot their card, a colleague at the canteen.

Three surfaces carry that moment, and each is **Operate** (a task to finish), not marketing:

1. **On my card (app, 18.4)** — "share this with someone". One section, one row, one warning. No wizard.
2. **Receiving a card (app, 18.5)** — "someone sent me theirs; do I want it?". A preview that looks like a card, one button, and honest errors.
3. **Someone without the app (web, 18.8)** — "I just need the barcode at the till". The barcode is the hero, with a calm way into the app.

The design adds nothing new to the visual language: Ink & Beam tokens, `shared/components/ui/` controls, `docs/style.css` variables, the house copy voice (_plain words, sentence case, no exclamation marks except the existing clipboard check_).

---

## 2. Design decisions

### 2.1 Share entry point on card detail (18.4)

**Decision: a new `Share` section under the details surface, above `Manage`, with one plain `ActionRow` — Share card — and a permanent footnote. Sharing sends the URL alone: no message text, no prefix.**

```
┌─────────────────────────────────────────────┐
│  [BrandHero]                          ★      │  ← unchanged header
│  Conad Card                                  │
│  ┌───────────────────────────────────────┐  │
│  │            █▐█▌▐██▐█▌▐█  barcode       │  │  ← unchanged barcode card
│  │            Tap to enlarge             │  │
│  └───────────────────────────────────────┘  │
│                                               │
│  ── Number / Color / Added (Surface) ────────│  ← unchanged
│                                               │
│  Share                                       │  ← SectionHeader (new)
│  ┌───────────────────────────────────────┐  │
│  │  ⤴  Share card                    ›   │  │  ← ActionRow plain, new
│  └───────────────────────────────────────┘  │
│  Anyone with the link can see and use this  │  ← footnote, TYPOGRAPHY.bodyMd
│  card number. Share it only with people you  │     theme.textSecondary
│  trust.                                      │
│                                               │
│  Manage                                      │  ← unchanged
│  ┌───────────────────────────────────────┐  │
│  │  Edit card                            │  │
│  │  Delete card                          │  │
│  └───────────────────────────────────────┘  │
└─────────────────────────────────────────────┘
```

- **Why here.** Reading order on card detail is: _what card is it → its number → what can I do with it → manage it_. Sharing is something you do **with** the card, like copying the number; it is not management. It sits where the thumb arrives after the barcode, and it is visible without scrolling past _Delete card_.
- **Why one row, not two actions.** A single Share action opens the OS share sheet, which already offers copy (iOS "Copy" and Android "Copy to clipboard" live in every share sheet): a second in-app "Copy link" row would duplicate that and split one job across two controls. The house pattern for secondary actions on detail screens is `Surface` + `ActionRow variant="plain"` (the Manage section). A filled primary button would compete with the barcode card, which is the screen's real primary action. Rows also inherit `ActionRow`'s large-text stacking and 48 pt targets (`TOUCH_TARGET.min`) for free.
- **Why the warning is permanent.** A warning shown only _after_ the user chooses "Share card" arrives too late — the sheet is already one tap from sending. A `bodyMd` footnote (15 px, the design system's minimum body size — not the 13 px chrome tier) under the row is read every time the section is seen, costs one line, and is what makes the bearer nature of the link honest. It is **not** part of the shared text (the recipient sees it on the web page, 2.9).

**Rejected alternatives:**

- _Header icon (next to the favourite star):_ icon-only, undiscoverable for a feature used rarely, and the header already has the star as its one control.
- _Inside Manage:_ sharing is not a management action and would sit beside the destructive Delete row.
- _A single "Share" primary button under the barcode:_ steals the barcode card's primacy and adds a filled button to a screen that deliberately has none.
- _A second "Copy link" row:_ duplicates the share sheet's own copy item (removed at review, 2026-12-27).

**Row behaviour:**

| Row            | Tap                                                                       | Feedback                                                                            |
| -------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| **Share card** | `Share.share(...)` — the native share sheet, carrying the URL alone (2.2) | The sheet is the feedback; nothing else changes on screen. Dismissing does nothing. |

- The URL is built by `core/sharing` (18.2): `https://cardiapp.eu/card/#<token>`.
- Icon: `share-2` (lucide per-icon import, 24 pt, 1.5 stroke, `theme.textSecondary` — as `ActionRow`'s chevron).
- The row is enabled for every card with a number, including custom cards (`brandId: null`). A card saved without a number has nothing to share: the whole section is hidden.
- **Share failure:** if `Share.share` rejects, the existing `RequestErrorBanner` pattern shows `cards.share.failedMessage` **above the Share section** — brought into view, since the section sits inside the detail scroll view, and announced to assistive tech — with no toast; nothing else changes.

### 2.2 What is shared: the URL alone

**Decision: the share sheet receives only `https://cardiapp.eu/card/#<token>` — no message text, no prefix, no title, no "sent with Cardì".**

- iOS: `Share.share({ url })` — the `url` field is the whole payload.
- Android: `Share.share({ message: url })` — RN's Android share carries `message` only, and that message is the same URL string, nothing else.
- The bearer warning is not part of the shared text: the recipient reads it on the web page (2.9).

### 2.3 Copying

There is no separate Copy link action (removed at review, 2026-12-27): the share sheet's own copy item is the copy path and puts the same URL on the clipboard.

### 2.4 Import preview screen (`/card/import?token=…`, 18.5)

**Decision: a full screen with the app's standard header and a card-shaped preview; one primary action at the bottom.**

```
┌─────────────────────────────────────────────┐
│  ‹                    Import card            │  ← ScreenHeader (back = cancel)
│                                               │
│  ┌───────────────────────────────────────┐  │
│  │        [ logo ]  or  ( 1st letter )   │  │  ← colour-field band: BrandLogo by brandId, or the wash/ring fallback (first letter)
│  │                                       │  │
│  │        Bar Sport                      │  │  ← TYPOGRAPHY.headlineSm (custom card, brandId null)
│  │        Green                          │  │  ← colour name (captionMd), only when brandId is null or unknown
│  │                                       │  │
│  │  ┌─────────────────────────────────┐  │  │
│  │  │        █▐█▌▐██▐█▌▐█  barcode     │  │  │  ← BarcodeRenderer on white card
│  │  │        1234567890123            │  │  │  ← TYPOGRAPHY.monoCode, selectable
│  │  └─────────────────────────────────┘  │  │
│  └───────────────────────────────────────┘  │
│                                               │
│                                               │
│  ┌───────────────────────────────────────┐  │
│  │          Add to my cards              │  │  ← PrimaryActionFooter (primary)
│  └───────────────────────────────────────┘  │
│                  Cancel                       │  ← link row (footerLink way out), 8 pt under the primary
└─────────────────────────────────────────────┘
```

- **Header:** title `Import card`; left control is the standard back chevron, which is also **Cancel**.
- **Preview block:** mirrors card detail's top — a **colour-field header band** (the brand's colour when the brand is known, the card's shared colour for custom/unknown brands, exactly as `BrandHero` draws it) carrying the logo or the wash/ring circle fallback; beneath it, on the `Surface`, the card name, the colour-name line (`cards.colors.*`, only when `brandId` is null or unknown — a known brand's colour is its own), then the barcode card (white in both schemes, bars black-on-white) with the barcode value in `monoCode` underneath. **Nothing is saved until "Add to my cards".**
- **Primary action:** `Add to my cards` in `PrimaryActionFooter` (full-width, bottom safe area). After a successful save → navigate to home (`/`) exactly as `useAddCard` already does.
- **Save failure:** `useAddCard` shows no toast on failure and returns `error` (`cards.add.failedMessage`), relying on the caller's banner (as `CardSetupScreen` does today). On error the preview stays, the button leaves its busy state, and the existing `RequestErrorBanner` with `cards.add.failedMessage` is shown at the top of the preview. No toast, no new key.
- **Cancel:** a solo centred link row 8 pt under the primary, inside `PrimaryActionFooter`, patterned on `AuthLink` (a plain centred link row, not a filled button; at font scale ≥ 1.5 it closes the body instead, per the design system). `AuthLink` lives in `features/auth/components/AuthLink.tsx`, which the `add-card` feature may not import — 18.5 either moves it to `shared/components/ui/` or styles the row locally. Returns to the previous screen (or home on a cold start) and writes nothing — no row, no dirty flag, no timestamp.
- **Strings** in `addCard.import.*` (section 5; the `addCard` namespace, as 18.5's Code Map directs).

### 2.5 Unknown brand in the preview

**Decision: the live custom-card fallback — the card's shared-colour field with a wash/ring circle and the name's first letter — plus the card's name.**

`brandId: null` (custom card) and **any `brandId` the catalogue does not know** (`future-brand`) render the same way:

```
┌───────────────────────────┐
│                           │
│          ╭─────╮          │   field filled with the card's shared colour; a wash/ring
│          │  F  │          │   circle holds the first letter of the name, upper-case,
│          ╰─────╯          │   in getContrastForeground(colour)
│                           │
│        Future Card        │   name from the payload, verbatim
│        Green              │   colour name (cards.colors.*), only when the key is known
└───────────────────────────┘
```

- This is the fallback the app already draws: a **wash/ring circle over the shared-colour field** — `CardTile`'s `avatarCircle` is a white wash at 0.28 alpha (`rgba(255,255,255,0.28)`) on the tile, `BrandHero`'s `firstLetter` is a white wash at 0.16 alpha (`AVATAR_WASH`) on a dark field or a 1 px ring in the contrast foreground on a light one — with the name's first letter in `getContrastForeground(colour)`. **Not** `VirtualLogo` (unused by any screen, square, three initials): **no new component**.
- The unknown `brandId` is **kept verbatim** on the saved card (18.6's contract); the preview simply has no logo to show.
- **Known brand, missing logo asset:** the brand's two-letter abbreviation on the brand's field (the existing `BrandHero` / `CardTile` fallback), and no colour-name line (the colour is the brand's).
- Letter: the first character of the payload name, upper-cased; `'C'` when the name is empty (the existing fallback in `BrandHero`).
- The colour: `CARD_COLORS[key]` when the key is one of the frozen five; `c: null` or an unknown key → `DEFAULT_CARD_COLOR` (`grey` → `#0C84CC`), and the colour-name line is hidden (table in section 5).
- The circle and letter match `BrandHero`'s fallback: an 80 px circle with a 28 px bold letter — large text, so the 3:1 large-text threshold applies. The azure default accent (`grey` `#0C84CC`) is an **open AA contrast issue in the design system** (`docs/design/cardi/cardi-design-system.md`, ⛔ OPEN — RAISED 2026-09-17): `getContrastForeground` picks white at 4.05:1 (ink 4.34:1), below the 4.5:1 normal-text bar. Here the 28 px bold monogram is large text, where 4.05:1 clears the 3:1 large-text floor — the same treatment as on card detail today.
- Never a woven brand logo, never a broken-image state.

### 2.6 Unknown barcode format in the preview

**Decision: no bars at all — a large, selectable number and a one-line hint.**

```
┌───────────────────────────────────────┐
│                                       │
│            MAXICODE card              │  (bars are NOT drawn)
│                                       │
│            1234                       │  ← TYPOGRAPHY.monoCode, selectable, centred
│                                       │
│  Update the app to display this code  │  ← bodyMd, textSecondary, centred
│                                       │
└───────────────────────────────────────┘
```

- Shown whenever `f` is a string the renderer does not know (the payload stays valid: `f` is never validated, 18.2). The example `MAXICODE` is a symbology outside the app's six (`CODE128`, `EAN13`, `EAN8`, `QR`, `CODE39`, `UPCA`); the fixture's `PDF417` is another such value.
- The **number is selectable** (`selectable` / long-press copy) so it can be typed at the till.
- The hint is the exact admin copy from the epic: **"Update the app to display this code"** / **"Aggiorna l'app per visualizzare questo codice"**.
- Saving is still allowed: 18.7 makes the app tolerate unknown formats.

### 2.7 Duplicate card prompt (18.5)

**Decision: a `BottomSheet` prompt; adding a duplicate only on the explicit confirm.**

```
┌──────────────────────────────────────────┐
│              ——  (grabber — decoration)  │
│                                          │
│  You already have this card              │  ← TYPOGRAPHY.sheetTitle
│                                          │
│  A card with this number is already in   │  ← bodyMd, textSecondary
│  your wallet.                            │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │          Add anyway                │  │  ← primary button
│  └────────────────────────────────────┘  │
│  ┌────────────────────────────────────┐  │
│  │             Cancel                 │  │  ← secondary button (variant="secondary", size="large", 52 px)
│  └────────────────────────────────────┘  │
└──────────────────────────────────────────┘
```

- **Trigger and order:** pressing **Add to my cards** runs the duplicate check first — `getAllCards()` already holds a card with the same `barcode` **value** (not name, not brand) → the sheet opens instead of saving; no duplicate → the card is saved and the screen navigates home. Nothing is prompted on mount.
- Dismiss (scrim, Cancel, back, accessibility escape — the grabber is decoration, not draggable) → stay on the preview, nothing saved.
- **Add anyway** → `useAddCard` creates the second card (fresh UUID, current timestamps) and navigates home.
- **Add anyway — busy and failure:** the sheet stays open with the primary button in its busy state. On `useAddCard` error the sheet stays open and shows the `RequestErrorBanner` with `cards.add.failedMessage` **inside the sheet** (the design system's confirm-sheet rule — the preview's own save-failed banner is behind the sheet and never carries this error); on success it closes and the screen navigates home.

### 2.8 Decode failures (18.5 and the app side of 18.8)

**Decision: one full-screen error state, keyed by the 18.2 result — never a blank screen, never a crash, never a raw error.**

```
┌─────────────────────────────────────────────┐
│  ‹                                            │
│                                               │
│                    [ ⚠ ]                      │  ← triangle-alert 48 pt, textSecondary
│                                               │
│            This link looks damaged            │  ← headlineSm, centred
│                                               │
│    The link is incomplete or was cut off.     │  ← bodyMd, textSecondary, centred
│    Ask the sender to share it again.          │
│                                               │
│               [ Go back ]                     │  ← secondary button, centred
└─────────────────────────────────────────────┘
```

| 18.2 reason                            | Title (EN / IT)                                                          | Body (EN / IT)                                                                                                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `malformed-base64` (or no/empty token) | This link looks damaged / Questo link non è valido                       | The link is incomplete or was cut off. Ask the sender to share it again. / Il link è incompleto o è stato troncato. Chiedi a chi te l'ha inviato di condividerlo di nuovo.       |
| `checksum-mismatch`                    | This link looks damaged / Questo link non è valido                       | The link's contents don't match. It may have been broken when copied or forwarded. / Il contenuto del link non corrisponde. Potrebbe essersi rovinato copiandolo o inoltrandolo. |
| `unsupported-version`                  | Update the app to open this link / Aggiorna l'app per aprire questo link | This card was shared from a newer version of Cardì. / Questa carta è stata condivisa da una versione più recente di Cardì.                                                       |
| `missing-field`                        | This link looks damaged / Questo link non è valido                       | Part of the card is missing from the link. Ask the sender to share it again. / Manca una parte della carta nel link. Chiedi a chi te l'ha inviato di condividerlo di nuovo.      |

- **"Go back"** closes the route (`router.back()` or `/` when there is nothing to go back to).
- This is deliberately **not** an `Alert`: the user arrived here from a link, not from an action they took, and the state deserves a page with a title and an explanation.
- The web error page (2.9) applies the same two-tier mapping with its own shorter wording; the web copy deck in section 5 is authoritative for the page.

### 2.9 Public web share page (`https://cardiapp.eu/card/#<token>`, 18.8)

**Decision: a one-column card page on the site's own palette — the barcode is the hero, the way in to the app is one button, the notice is always in view.**

```
┌──────────────────────────────────────────────────────────┐
│  ◉ Cardì                                            EN IT │  ← site header, language toggle
│                                                          │
│              ┌────────────────────────────────┐          │
│              │   ╭────╮                       │          │  ← card surface (--color-surface,
│              │   │ F  │  Future Card          │          │     --radius-lg, --shadow-card)
│              │   ╰────╯  Green                │          │  ← first-letter fallback on shared colour
│              │                                │          │
│              │  ┌──────────────────────────┐  │          │
│              │  │  █▐█▌▐██▐█▌▐█  barcode    │  │          │  ← white panel in both themes
│              │  │                          │  │          │     (bars stay black on white)
│              │  └──────────────────────────┘  │          │
│              │        EAN-13                  │          │  ← format label (one of the six, §5), muted
│              │        1234567890123           │          │  ← number, monospace, selectable
│              │                                │          │
│              │  ────────────────────────────  │          │
│              │  Anyone with this link can see │          │  ← bearer notice, muted
│              │  and use this card number.     │          │
│              └────────────────────────────────┘          │
│                                                          │
│              ┌────────────────────────────────┐          │
│              │       Open in Cardì            │          │  ← primary (--color-primary-strong)
│              └────────────────────────────────┘          │
│                  [App Store]  [Google Play]              │  ← existing badges (docs/assets/badges)
│                                                          │
│        Cardì — your loyalty cards in one place            │  ← footer line, link to /
└──────────────────────────────────────────────────────────┘
```

- **Layout.** `--page-width` capped at a single `36rem` column; page background and site-header classes as `docs/index.html`; the footer reuses its classes with the single-line footer below (not the landing page's GitHub/licence/Privacy footer). On a phone (`< 40rem`) the card is full-width with `--spacing-page` gutters.
- **Card.** `--color-surface`, `--radius-lg`, `--shadow-card`, `--color-border` hairline; name in the site's heading stack (system fonts — `docs/style.css` has one `font-family` and no `@font-face`, so the app's display face is not available on the web), stacked above the barcode on narrow screens. The shared colour tints the monogram circle only (never the barcode panel). **No brand logos on the web page** (18.8: shared colour + name only).
- **Barcode panel.** Fixed **white** `#ffffff` background with black bars in both themes — a barcode must stay scannable in dark mode. Unknown format → the whole barcode block (white panel, format label and number line) is replaced by the single large selectable number plus the "Update the app to display this code" line — nothing is drawn twice.
- **Bearer notice.** Inside the card, directly under the number, `--color-text-muted`, with a top `1px solid var(--color-border)` rule: **"Anyone with this link can see and use this card number."** — the destination's version of the app warning.
- **Open in Cardì.** Primary button, **`--color-primary-strong` fill** (light `#1967d2` 5.37:1, dark `#1a73e8` 4.51:1 with the white `--color-text-inverse` label — ≥ 4.5:1 in both; `--color-primary` is `#4da3ff` in dark and white on it is only 2.63:1), `--radius-md`, 44 pt tall: fires `cardi://card/import#<token>` (the only custom scheme; 21.1). If the app is not installed the browser may show its own alert (iOS Safari's invalid-address dialog) or do nothing visible — the store badges sit directly beneath as the fallback for that case.
- **Badges.** Existing `docs/assets/badges/` SVGs with the landing page's own labels (unchanged): "Download on the App Store" / "Scarica su App Store", "Get it on Google Play" / "Disponibile su Google Play".
- **Language.** The landing page's mechanism verbatim: `data-active-language` on `<html>`, `data-language-button`, `localStorage['mlc-landing-language']`, `navigator.language`; toggle in the header.
- **Theme.** `prefers-color-scheme` variables from `docs/style.css`; the barcode panel is the one thing that does not follow the palette.
- **Corrupt / missing token (error page).** Same shell and card, switched to the error state:

```
┌──────────────────────────────────────────────────────────┐
│  ◉ Cardì                                            EN IT │
│              ┌────────────────────────────────┐          │
│              │            ⚠  (muted)          │          │
│              │      This link doesn't work    │          │
│              │  This link is incomplete or    │          │
│              │  damaged. Ask the sender to    │          │
│              │  share it again.               │          │
│              │  ┌──────────────────────────┐  │          │
│              │  │      Go to Cardì         │  │          │  ← link to /
│              │  └──────────────────────────┘  │          │
│              └────────────────────────────────┘          │
└──────────────────────────────────────────────────────────┘
```

- A missing/empty hash, malformed base64, checksum mismatch or missing field → the generic title + body; `unsupported-version` → its own title ("Update the app to open this link") + version body (same two-tier mapping as 2.8; the exact strings are the web copy deck in section 5). One `console`-free path: no page errors on any invalid token.
- The token is **never** sent anywhere, logged, or placed in a URL query; the page makes no network request for it.

---

## 3. Screen states (app and web)

| Surface        | State                    | What the user sees                                                                                                                         |
| -------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Card detail    | default                  | Share section with one row + footnote (2.1)                                                                                                |
| Card detail    | share failed             | `RequestErrorBanner` with `cards.share.failedMessage` above the Share section, brought into view and announced; nothing else changes (2.1) |
| Import preview | valid token              | preview card + `Add to my cards` + `Cancel` (2.4)                                                                                          |
| Import preview | duplicate barcode        | BottomSheet prompt (2.7)                                                                                                                   |
| Import preview | unknown brand            | first-letter fallback + name (2.5)                                                                                                         |
| Import preview | unknown format           | big selectable number + hint (2.6)                                                                                                         |
| Import preview | decode failure           | error page per 2.8                                                                                                                         |
| Import preview | saving                   | button shows its busy state (existing `PrimaryActionFooter`/`Button` busy)                                                                 |
| Import preview | save failed              | stays on the preview; `RequestErrorBanner` with `cards.add.failedMessage` at the top; button leaves busy (2.4)                             |
| Import preview | duplicate confirm saving | sheet stays open; Add anyway in its busy state (2.7)                                                                                       |
| Import preview | duplicate confirm failed | sheet stays open; `RequestErrorBanner` with `cards.add.failedMessage` inside the sheet (2.7)                                               |
| Web page       | valid token              | card + `Open in Cardì` + badges (2.9)                                                                                                      |
| Web page       | unknown format           | whole barcode block replaced by the large selectable number + hint (2.9)                                                                   |
| Web page       | unknown brand            | first-letter monogram on the shared colour + name (2.5, 2.9)                                                                               |
| Web page       | corrupt token            | error card (2.9)                                                                                                                           |
| Web page       | dark mode                | `style.css` dark block; white barcode panel                                                                                                |
| Web page       | EN / IT                  | toggle + stored choice + `navigator.language`                                                                                              |

---

## 4. Tokens & components

**App (Unistyles):**

- Colours: `theme.background`, `theme.surface`, `theme.textPrimary`, `theme.textSecondary`, `theme.border`, `theme.primary`; card shared colour via the existing `CARD_COLORS` mapping (the five frozen keys — `cards.colors.*` labels).
- Typography: `TYPOGRAPHY.headlineSm` (preview card name, error title), `TYPOGRAPHY.bodyMd` (footnote, hints, body copy — 15 px, the minimum body size), `TYPOGRAPHY.captionMd` (small meta only, e.g. the colour name — never a sentence), `TYPOGRAPHY.monoCode` (barcode value and the unknown-format number, centred), `TYPOGRAPHY.sheetTitle` (duplicate sheet). Not `monoCodeLg` (the 8-digit verification-code token, +8 px tracking).
- Spacing: `SPACING.*`; touch targets `TOUCH_TARGET.min = 48`.
- Components: `SectionHeader`, `Surface`, `ActionRow` (plain), `PrimaryActionFooter`, `Button` (variants `primary` / `secondary` / `tertiary` / `destructive`; no `text` variant), `BottomSheet`, `ScreenHeader`, `BarcodeRenderer`, `BrandLogo` + the custom-card fallback (`CardTile` `avatarCircle` / `BrandHero` `firstLetter`); icons `share-2`, `triangle-alert` (per-icon lucide imports).

**Web (`docs/style.css` variables — no new palette):**

- `--color-background`, `--color-background-subtle`, `--color-surface`, `--color-surface-elevated`, `--color-text`, `--color-text-muted`, `--color-text-subtle`, `--color-border`, `--color-border-strong`, `--color-primary`, `--color-primary-strong`, `--color-text-inverse`, `--color-shadow`, `--radius-lg`, `--radius-md`, `--radius-sm`, `--shadow-card`, `--shadow-floating`, `--spacing-page`.
- Fixed: `#ffffff` panel and `#000000` bars for the barcode (both themes); `ui-monospace, 'JetBrains Mono', monospace` for the number.
- The page reuses the landing page's header/footer classes and language script; `docs/card/` stays outside `.prettierignore` (authored prettier-clean) and is added to the deploy allow-list by 18.8.

---

## 5. Copy deck (EN / IT)

**App — `cards.share.*` (18.4):**

| Key             | EN                                                                                          | IT                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `sectionTitle`  | Share                                                                                       | Condividi                                                                                                      |
| `shareAction`   | Share card                                                                                  | Condividi carta                                                                                                |
| `bearerWarning` | Anyone with the link can see and use this card number. Share it only with people you trust. | Chiunque abbia il link può vedere e usare questo numero di carta. Condividilo solo con persone di cui ti fidi. |
| `failedMessage` | Couldn't share the link. Try again.                                                         | Non è stato possibile condividere il link. Riprova.                                                            |

**App — `addCard.import.*` (18.5):**

| Key                   | EN                                                                                 | IT                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `title`               | Import card                                                                        | Importa carta                                                                                   |
| `addAction`           | Add to my cards                                                                    | Aggiungi alle mie carte                                                                         |
| `cancelAction`        | Cancel                                                                             | Annulla                                                                                         |
| `duplicateTitle`      | You already have this card                                                         | Hai già questa carta                                                                            |
| `duplicateBody`       | A card with this number is already in your wallet.                                 | Una carta con questo numero è già nel tuo portafoglio.                                          |
| `duplicateConfirm`    | Add anyway                                                                         | Aggiungi comunque                                                                               |
| `unknownFormatHint`   | Update the app to display this code                                                | Aggiorna l'app per visualizzare questo codice                                                   |
| `errorTitleMalformed` | This link looks damaged                                                            | Questo link non è valido                                                                        |
| `errorBodyMalformed`  | The link is incomplete or was cut off. Ask the sender to share it again.           | Il link è incompleto o è stato troncato. Chiedi a chi te l'ha inviato di condividerlo di nuovo. |
| `errorBodyChecksum`   | The link's contents don't match. It may have been broken when copied or forwarded. | Il contenuto del link non corrisponde. Potrebbe essersi rovinato copiandolo o inoltrandolo.     |
| `errorTitleVersion`   | Update the app to open this link                                                   | Aggiorna l'app per aprire questo link                                                           |
| `errorBodyVersion`    | This card was shared from a newer version of Cardì.                                | Questa carta è stata condivisa da una versione più recente di Cardì.                            |
| `errorBodyMissing`    | Part of the card is missing from the link. Ask the sender to share it again.       | Manca una parte della carta nel link. Chiedi a chi te l'ha inviato di condividerlo di nuovo.    |
| `errorBack`           | Go back                                                                            | Torna indietro                                                                                  |

**App + web — the five shared colours (`CARD_COLORS`, frozen keys; `cards.colors.*` labels):**

| Key      | Hex       | EN label  | IT label  |
| -------- | --------- | --------- | --------- |
| `blue`   | `#0C3C84` | Deep blue | Blu scuro |
| `red`    | `#E42424` | Red       | Rosso     |
| `green`  | `#0C843C` | Green     | Verde     |
| `orange` | `#FCCC0C` | Yellow    | Giallo    |
| `grey`   | `#0C84CC` | Azure     | Azzurro   |

- Two keys are deliberately misnamed (`orange` is the beam yellow, `grey` is the azure) — the labels describe the swatch.
- `c: null` or a key outside the five → `DEFAULT_CARD_COLOR` (`grey` → `#0C84CC`), and the colour-name line is hidden. The fallback monogram's letter is drawn in `getContrastForeground(colour)`.

**Web page (18.8, its own EN/IT copy inside `docs/card/`):**

| String                | EN                                                                                                                                                                            | IT                                                                                                                                                                   |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title                 | {{name}} — Cardì                                                                                                                                                              | {{name}} — Cardì                                                                                                                                                     |
| Bearer notice         | Anyone with this link can see and use this card number.                                                                                                                       | Chiunque abbia questo link può vedere e usare questo numero di carta.                                                                                                |
| Open button           | Open in Cardì                                                                                                                                                                 | Apri in Cardì                                                                                                                                                        |
| Format label          | one of the six `cards.form.barcodeFormat.*` labels (`Code 128 (Universal)`, `EAN-13 (Retail)`, `EAN-8 (Compact)`, `QR Code`, `Code 39 (Industrial)`, `UPC-A (North America)`) | the same six in Italian (`Code 128 (universale)`, `EAN-13 (vendita al dettaglio)`, `EAN-8 (compatto)`, `Codice QR`, `Code 39 (industriale)`, `UPC-A (Nord America)`) |
| Error title           | This link doesn't work                                                                                                                                                        | Questo link non funziona                                                                                                                                             |
| Error title (version) | Update the app to open this link                                                                                                                                              | Aggiorna l'app per aprire questo link                                                                                                                                |
| Error body (generic)  | This link is incomplete or damaged. Ask the sender to share it again.                                                                                                         | Il link è incompleto o danneggiato. Chiedi a chi te l'ha inviato di condividerlo di nuovo.                                                                           |
| Error body (version)  | This card was shared from a newer version of Cardì. Update the app to open it.                                                                                                | Questa carta è stata condivisa da una versione più recente di Cardì. Aggiorna l'app per aprirla.                                                                     |
| Error action          | Go to Cardì                                                                                                                                                                   | Vai a Cardì                                                                                                                                                          |
| Unknown format        | Update the app to display this code                                                                                                                                           | Aggiorna l'app per visualizzare questo codice                                                                                                                        |
| Footer                | Cardì — your loyalty cards in one place                                                                                                                                       | Cardì — le tue carte fedeltà in un posto solo                                                                                                                        |
| Barcode alt text      | {{format}} barcode for {{name}}                                                                                                                                               | Codice a barre {{format}} per {{name}}                                                                                                                               |

(Store badge labels are already on the landing page and stay as they are there.)

---

## 6. Accessibility

- **App:** the Share row is an `ActionRow` (48 pt target, `TOUCH_TARGET.min`, label + chevron, VoiceOver reads "Share card, button"); the footnote is `bodyMd` in the reading order right after it; the warning's `accessibilityLabel` is the same sentence. The barcode keeps its existing `BarcodeRenderer` accessibility label; the preview's card name is a `header` role. The unknown-format number is `selectable` and announced with the hint.
- **Web:** landmarks (`header`, `main`, `footer`); the card name is the page's **only `<h1>`** — the brand lockup in the header is a non-heading link/paragraph (as `docs/index.html` has `<h1 class="site-title">Cardì</h1>`, copying its shell verbatim would give two `<h1>`s); the language toggle is a `<button>` with `aria-pressed`; the error card has `role="alert"`; the barcode `<img>` carries the deck's Barcode alt text (format + name); the number is `<code>` with `user-select: all`. Keyboard order: language toggle → Open in Cardì → store badges → footer link.
- **Contrast:** the barcode is black on white (21:1); the "Open in Cardì" label is white on `--color-primary-strong` (5.37:1 light on `#1967d2` / 4.51:1 dark on `#1a73e8` — ≥ 4.5:1 in both; white on dark `--color-primary` `#4da3ff` is 2.63:1 and is not used); the notice is `--color-text-muted` on `--color-surface` (≥ 4.5:1 in both palettes); the fallback monogram's letter is large text (28 px bold, as `BrandHero`) in `getContrastForeground(colour)` — the azure default (`grey` `#0C84CC`) reaches 4.05:1 white / 4.34:1 ink, an open AA issue in the design system (⛔ OPEN), and as large text clears the 3:1 large-text floor; never colour alone — the unknown states are words, not hues.
- **Text sizes:** everything reflows at large text; `ActionRow` already stacks its value under the label at accessibility sizes.

---

## 7. Handoff notes (for 18.4, 18.5, 18.8)

- 18.4 builds the Share section exactly as 2.1–2.2 (one Share row, the URL alone), with the copy keys in section 5 and the URL from `core/sharing` (18.2).
- 18.5 builds the preview screen, the duplicate sheet and the four error states per 2.4–2.8, and wires `cardi://card/import#<token>` **and** `https://cardiapp.eu/card/#<token>` to `/card/import?token=…`.
- 18.8 builds `docs/card/` per 2.9 from the same five answers; the web page never shows brand logos and never sends the token anywhere.
- No design decision in this document requires a new component; every one reuses `shared/components/ui/`, `features/cards` (allowed by the `add-card → cards` boundary exception: `BrandLogo`, `BarcodeRenderer`, `CardTile`, `BrandHero`) or `docs/style.css`.
