# UX Design — Story 18.3: Share, Import Preview & Public Share Page

**Author:** Sally (UX Designer)
**Date:** 2026-12-26
**Story:** 18.3 — UX Design — Share, Import Preview & Web Share Page
**Status:** In review — awaiting ifero's approval (blocks 18.4, 18.5, 18.8)

---

## 0. The five answers, up front

| Epic 18.3 question                                     | Answer                                                                                                                                                                               | Section |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| Where does the share action live on card detail?       | A new **Share** section directly under the card's _Number / Color / Added_ surface and above **Manage**, with two `ActionRow`s: **Share card** and **Copy link**                     | 2.1     |
| How is the bearer-link warning worded and placed?      | Always-visible footnote under the Share section (not only inside the share sheet): **"Anyone with the link can see and use this card number. Share it only with people you trust."** | 2.1, 5  |
| What does an unknown brand look like in the preview?   | Generic fallback: **initials monogram on the shared colour** (same shape as the custom-card virtual logo) plus the card name — never a brand logo                                    | 2.5     |
| What does an unknown barcode format look like?         | No bars: **a large selectable number** + hint **"Update the app to display this code"**                                                                                              | 2.6     |
| What does the web page show when the token is corrupt? | The same page shell with a friendly **error card**: title, one-sentence explanation, a link back to `cardiapp.eu` — never a blank page or console error                              | 2.8     |

---

## 1. Design intent

Cardì exists so a loyalty card is always in your pocket. Sharing is the moment a card stops being _mine_ and becomes _ours_: a family member at the same supermarket, a friend who forgot their card, a colleague at the canteen.

Three surfaces carry that moment, and each is **Operate** (a task to finish), not marketing:

1. **On my card (app, 18.4)** — "share this with someone". One section, two rows, one warning. No wizard.
2. **Receiving a card (app, 18.5)** — "someone sent me theirs; do I want it?". A preview that looks like a card, one button, and honest errors.
3. **Someone without the app (web, 18.8)** — "I just need the barcode at the till". The barcode is the hero, with a calm way into the app.

The design adds nothing new to the visual language: Ink & Beam tokens, `shared/components/ui/` controls, `docs/style.css` variables, the house copy voice (_plain words, sentence case, no exclamation marks except the existing clipboard check_).

---

## 2. Design decisions

### 2.1 Share entry point on card detail (18.4)

**Decision: a new `Share` section under the details surface, above `Manage`, with two plain `ActionRow`s, and a permanent footnote.**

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
│  │  ⧉  Copy link                     ›   │  │  ← ActionRow plain, new
│  └───────────────────────────────────────┘  │
│  Anyone with the link can see and use this  │  ← footnote, TYPOGRAPHY.captionMd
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
- **Why two rows, not a button.** The house pattern for secondary actions on detail screens is `Surface` + `ActionRow variant="plain"` (the Manage section). A filled primary button would compete with the barcode card, which is the screen's real primary action. Rows also inherit `ActionRow`'s large-text stacking and 44 pt targets for free.
- **Why the warning is permanent.** A warning shown only _after_ the user chooses "Share card" arrives too late — the sheet is already one tap from sending. A `captionMd` footnote under the rows is read every time the section is seen, costs one line, and is what makes the bearer nature of the link honest. It is **not** repeated in the share-sheet message (the recipient sees it on the web page, 2.7).

**Rejected alternatives:**

- _Header icon (next to the favourite star):_ icon-only, undiscoverable for a feature used rarely, and the header already has the star as its one control.
- _Inside Manage:_ sharing is not a management action and would sit beside the destructive Delete row.
- _A single "Share" primary button under the barcode:_ steals the barcode card's primacy and adds a filled button to a screen that deliberately has none.

**Row behaviour:**

| Row            | Tap                                                                                                               | Feedback                                                                                                                |
| -------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Share card** | `Share.share({ message: "{{name}} — Cardì", url: "https://cardiapp.eu/card/#<token>" })` — the native share sheet | The sheet is the feedback; nothing else changes on screen. Dismissing does nothing.                                     |
| **Copy link**  | `expo-clipboard.setStringAsync(url)`                                                                              | Existing toast `cards.details.copiedToClipboard` ("Copied to clipboard ✓" / "Copiato negli appunti ✓") + success haptic |

- The URL is built by `core/sharing` (18.2); it is the **Same URL** for both rows: `https://cardiapp.eu/card/#<token>`.
- Icons: `share-2` for Share card, `copy` for Copy link (lucide per-icon imports, 24 pt, 1.5 stroke, `theme.textSecondary` — as `ActionRow`'s chevron).
- Both rows are enabled for every card, including custom cards (`brandId: null`).

### 2.2 Share sheet message

**Decision: a one-line message naming the card and the app, and the URL as the `url` field.**

- `message`: EN `"{{name}} — Cardì"` · IT `"{{name}} — Cardì"` (the app name is the same in both languages; no sentence to translate).
- `url`: `https://cardiapp.eu/card/#<token>`.

No marketing sentence, no "sent with Cardì" footer, no bearer warning in the message — the message is written by the user's share sheet for someone they chose, and the web page carries the notice.

### 2.3 Copy link confirmation

Uses the existing toast component (`@/shared/toast`, `showToast`) and the existing string `cards.details.copiedToClipboard` — so the confirmation is identical to copying a card number and needs no new copy. A failed clipboard write shows the existing `copyFailedTitle` / `copyFailedMessage` alert (unchanged).

### 2.4 Import preview screen (`/card/import?token=…`, 18.5)

**Decision: a full screen with the app's standard header and a card-shaped preview; one primary action at the bottom.**

```
┌─────────────────────────────────────────────┐
│  ‹                    Import card            │  ← ScreenHeader (back = cancel)
│                                               │
│  ┌───────────────────────────────────────┐  │
│  │        [ logo ]  or  ( initials )     │  │  ← BrandLogo by brandId, or generic fallback
│  │                                       │  │
│  │        Conad Card                     │  │  ← TYPOGRAPHY.headlineSm
│  │        Green                          │  │  ← colour name (captionMd, textSecondary)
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
│                  Cancel                       │  ← text button
└─────────────────────────────────────────────┘
```

- **Header:** title `Import card`; left control is the standard back chevron, which is also **Cancel**.
- **Preview block:** a `Surface` mirroring card detail's top: logo or fallback, card name, colour name, then the barcode card (white in both schemes, bars black-on-white) with the barcode value in `monoCode` underneath. **Nothing is saved until "Add to my cards".**
- **Primary action:** `Add to my cards` in `PrimaryActionFooter` (full-width, bottom safe area). After a successful save → navigate to home (`/`) exactly as `useAddCard` already does.
- **Cancel:** returns to the previous screen (or home on a cold start) and writes nothing — no row, no dirty flag, no timestamp.
- **Strings** in `cards.import.*` (section 5).

### 2.5 Unknown brand in the preview

**Decision: generic monogram fallback — the card's initials on the shared colour — plus the card's name.**

`brandId: null` (custom card) and **any `brandId` the catalogue does not know** (`brand-unknown`) render the same way:

```
┌───────────────────────────┐
│                           │
│          ╭─────╮          │   circle filled with the card's shared colour
│          │  FC │          │   initials: first letters of up to two words,
│          ╰─────╯          │   upper-case (caption, display face)
│                           │
│        Future Card        │   name from the payload, verbatim
│        Teal               │   colour name, only when the colour key is known
└───────────────────────────┘
```

- This is the existing custom-card virtual logo (`VirtualLogo` / `BrandHero` fallback) applied to the import preview — **no new component**.
- The unknown `brandId` is **kept verbatim** on the saved card (18.6's contract); the preview simply has no logo to show.
- Initials come from the payload name (`Future Card` → `FC`); a payment card with one word → its first letter. Empty or emoji-only names → `?`.
- Never a woven brand logo, never a broken-image state.

### 2.6 Unknown barcode format in the preview

**Decision: no bars at all — a large, selectable number and a one-line hint.**

```
┌───────────────────────────────────────┐
│                                       │
│            PDF417 card                │  (bars are NOT drawn)
│                                       │
│            1234                       │  ← TYPOGRAPHY.monoCodeLg, selectable
│                                       │
│  Update the app to display this code  │  ← captionMd, textSecondary, centred
│                                       │
└───────────────────────────────────────┘
```

- Shown whenever `f` is a string the renderer does not know (the payload stays valid: `f` is never validated, 18.2).
- The **number is selectable** (`selectable` / long-press copy) so it can be typed at the till.
- The hint is the exact admin copy from the epic: **"Update the app to display this code"** / **"Aggiorna l'app per visualizzare questo codice"**.
- Saving is still allowed: 18.7 makes the app tolerate unknown formats.

### 2.7 Duplicate card prompt (18.5)

**Decision: a `BottomSheet` prompt; adding a duplicate only on the explicit confirm.**

```
┌──────────────────────────────────────────┐
│              ——  (drag handle)           │
│                                          │
│  You already have this card              │  ← TYPOGRAPHY.sheetTitle
│                                          │
│  A card with this number is already in   │  ← bodyMd, textSecondary
│  your wallet.                            │
│                                          │
│  ┌────────────────────────────────────┐  │
│  │          Add anyway                │  │  ← primary button
│  └────────────────────────────────────┘  │
│             Cancel                       │  ← text button
└──────────────────────────────────────────┘
```

- Trigger: `getAllCards()` already holds a card with the same `barcode` **value** (not name, not brand).
- Dismiss (handle, scrim, Cancel, back) → stay on the preview, nothing saved.
- **Add anyway** → `useAddCard` creates the second card (fresh UUID, current timestamps) and navigates home.

### 2.8 Decode failures (18.5 and the app side of 18.8)

**Decision: one full-screen error state, keyed by the 18.2 result — never a blank screen, never a crash, never a raw error.**

```
┌─────────────────────────────────────────────┐
│  ‹                                            │
│                                               │
│                    [ ⚠ ]                      │  ← alert-triangle 48 pt, textSecondary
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
| `unsupported-version`                  | Update the app to open this link / Aggiorna l'app per aprire questo link | This card was shared from a newer version of Cardì. / Questa tessera è stata condivisa da una versione più recente di Cardì.                                                     |
| `missing-field`                        | This link looks damaged / Questo link non è valido                       | Part of the card is missing from the link. Ask the sender to share it again. / Manca una parte della tessera nel link. Chiedi a chi te l'ha inviato di condividerlo di nuovo.    |

- **"Go back"** closes the route (`router.back()` or `/` when there is nothing to go back to).
- This is deliberately **not** an `Alert`: the user arrived here from a link, not from an action they took, and the state deserves a page with a title and an explanation.
- The same copy is used in the web error page (2.9), adapted to the page layout.

### 2.9 Public web share page (`https://cardiapp.eu/card/#<token>`, 18.8)

**Decision: a one-column card page on the site's own palette — the barcode is the hero, the way in to the app is one button, the notice is always in view.**

```
┌──────────────────────────────────────────────────────────┐
│  ◉ Cardì                                            EN IT │  ← site header, language toggle
│                                                          │
│              ┌────────────────────────────────┐          │
│              │   ╭────╮                       │          │  ← card surface (--color-surface,
│              │   │ FC │  Future Card          │          │     --radius-lg, --shadow-card)
│              │   ╰────╯  Teal                 │          │  ← monogram on shared colour
│              │                                │          │
│              │  ┌──────────────────────────┐  │          │
│              │  │  █▐█▌▐██▐█▌▐█  barcode    │  │          │  ← white panel in both themes
│              │  │                          │  │          │     (bars stay black on white)
│              │  └──────────────────────────┘  │          │
│              │        PDF417                  │          │  ← format name, muted
│              │        1234                    │          │  ← number, monospace, selectable
│              │                                │          │
│              │  ────────────────────────────  │          │
│              │  Anyone with this link can see │          │  ← bearer notice, muted
│              │  and use this card number.     │          │
│              └────────────────────────────────┘          │
│                                                          │
│              ┌────────────────────────────────┐          │
│              │       Open in Cardì            │          │  ← primary (--color-primary)
│              └────────────────────────────────┘          │
│                  [App Store]  [Google Play]              │  ← existing badges (docs/assets/badges)
│                                                          │
│        Cardì — your loyalty cards in one place            │  ← footer line, link to /
└──────────────────────────────────────────────────────────┘
```

- **Layout.** `--page-width` capped at a single `36rem` column; page background and site header/footer as `docs/index.html`. On a phone (`< 40rem`) the card is full-width with `--spacing-page` gutters.
- **Card.** `--color-surface`, `--radius-lg`, `--shadow-card`, `--color-border` hairline; name in the display face, stacked above the barcode on narrow screens. The shared colour tints the monogram circle only (never the barcode panel). **No brand logos on the web page** (18.8: shared colour + name only).
- **Barcode panel.** Fixed **white** `#ffffff` background with black bars in both themes — a barcode must stay scannable in dark mode. Unknown format → the large number + "Update the app to display this code" line instead of bars.
- **Bearer notice.** Inside the card, directly under the number, `--color-text-muted`, with a top `1px solid var(--color-border)` rule: **"Anyone with this link can see and use this card number."** — the destination's version of the app warning.
- **Open in Cardì.** Primary button, `--color-primary` fill, `--color-text-inverse` label, `--radius-md`, 44 pt tall: fires `cardi://card/import#<token>` (the only custom scheme; 21.1). If the app is not installed the browser does nothing visible — the store badges sit directly beneath for exactly that case.
- **Badges.** Existing `docs/assets/badges/` SVGs and the same labels as `docs/index.html`: "Download on the App Store" / "Scarica su App Store", "Get it on Google Play" / "Scarica su Google Play".
- **Language.** The landing page's mechanism verbatim: `data-active-language` on `<html>`, `data-language-button`, `localStorage['mlc-landing-language']`, `navigator.language`; toggle in the header.
- **Theme.** `prefers-color-scheme` variables from `docs/style.css`; the barcode panel is the one thing that does not follow the palette.
- **Corrupt / missing token (error page).** Same shell and card, switched to the error state:

```
┌──────────────────────────────────────────────────────────┐
│  ◉ Cardì                                            EN IT │
│              ┌────────────────────────────────┐          │
│              │            ⚠  (muted)          │          │
│              │      This link doesn't work    │          │
│              │  This link is incomplete,      │          │
│              │  damaged or from a newer       │          │
│              │  version of Cardì.             │          │
│              │  ┌──────────────────────────┐  │          │
│              │  │      Go to Cardì         │  │          │  ← link to /
│              │  └──────────────────────────┘  │          │
│              └────────────────────────────────┘          │
└──────────────────────────────────────────────────────────┘
```

- A missing/empty hash, malformed base64, checksum mismatch or missing field → the generic message; `unsupported-version` → a title that says to update the app (same two-tier mapping as 2.8). One `console`-free path: no page errors on any invalid token.
- The token is **never** sent anywhere, logged, or placed in a URL query; the page makes no network request for it.

---

## 3. Screen states (both app surfaces)

| Surface        | State             | What the user sees                                                         |
| -------------- | ----------------- | -------------------------------------------------------------------------- |
| Card detail    | default           | Share section with 2 rows + footnote (2.1)                                 |
| Card detail    | copied            | toast `Copied to clipboard ✓` / `Copiato negli appunti ✓`                  |
| Import preview | valid token       | preview card + `Add to my cards` + `Cancel` (2.4)                          |
| Import preview | duplicate barcode | BottomSheet prompt (2.7)                                                   |
| Import preview | unknown brand     | monogram fallback + name (2.5)                                             |
| Import preview | unknown format    | big selectable number + hint (2.6)                                         |
| Import preview | decode failure    | error page per 2.8                                                         |
| Import preview | saving            | button shows its busy state (existing `PrimaryActionFooter`/`Button` busy) |
| Web page       | valid token       | card + `Open in Cardì` + badges (2.9)                                      |
| Web page       | corrupt token     | error card (2.9)                                                           |
| Web page       | dark mode         | `style.css` dark block; white barcode panel                                |
| Web page       | EN / IT           | toggle + stored choice + `navigator.language`                              |

---

## 4. Tokens & components

**App (Unistyles):**

- Colours: `theme.background`, `theme.surface`, `theme.textPrimary`, `theme.textSecondary`, `theme.border`, `theme.primary`; card shared colour via the existing `CARD_COLORS` mapping (the five frozen keys — `cards.colors.*` labels).
- Typography: `TYPOGRAPHY.headlineSm` (preview card name, error title), `TYPOGRAPHY.bodyMd` / `bodyMdStrong`, `TYPOGRAPHY.captionMd` (footnote, hints), `TYPOGRAPHY.monoCode` (barcode value), `TYPOGRAPHY.monoCodeLg` (unknown-format number), `TYPOGRAPHY.sheetTitle` (duplicate sheet).
- Spacing: `SPACING.*`; touch targets `TOUCH_TARGET`.
- Components: `SectionHeader`, `Surface`, `ActionRow` (plain), `PrimaryActionFooter`, `Button` (secondary/text), `BottomSheet`, `ScreenHeader`, `BarcodeRenderer`, `BrandLogo` + the custom-card fallback (virtual logo), `showToast`; icons `share-2`, `copy`, `alert-triangle` (per-icon lucide imports).

**Web (`docs/style.css` variables — no new palette):**

- `--color-background`, `--color-background-subtle`, `--color-surface`, `--color-surface-elevated`, `--color-text`, `--color-text-muted`, `--color-text-subtle`, `--color-border`, `--color-border-strong`, `--color-primary`, `--color-primary-strong`, `--color-text-inverse`, `--color-shadow`, `--radius-lg`, `--radius-md`, `--radius-sm`, `--shadow-card`, `--shadow-floating`, `--spacing-page`.
- Fixed: `#ffffff` panel and `#000000` bars for the barcode (both themes); `ui-monospace, 'JetBrains Mono', monospace` for the number.
- The page reuses the landing page's header/footer classes and language script; `docs/card/` stays outside `.prettierignore` (authored prettier-clean) and is added to the deploy allow-list by 18.8.

---

## 5. Copy deck (EN / IT)

**App — `cards.share.*` (18.4):**

| Key             | EN                                                                                          | IT                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `sectionTitle`  | Share                                                                                       | Condividi                                                                                                        |
| `shareAction`   | Share card                                                                                  | Condividi tessera                                                                                                |
| `copyAction`    | Copy link                                                                                   | Copia link                                                                                                       |
| `bearerWarning` | Anyone with the link can see and use this card number. Share it only with people you trust. | Chiunque abbia il link può vedere e usare questo numero di tessera. Condividilo solo con persone di cui ti fidi. |
| `shareMessage`  | {{name}} — Cardì                                                                            | {{name}} — Cardì                                                                                                 |

(reuses `cards.details.copiedToClipboard`, `copyFailedTitle`, `copyFailedMessage`)

**App — `cards.import.*` (18.5):**

| Key                   | EN                                                                                 | IT                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `title`               | Import card                                                                        | Importa tessera                                                                                 |
| `addAction`           | Add to my cards                                                                    | Aggiungi alle mie tessere                                                                       |
| `cancelAction`        | Cancel                                                                             | Annulla                                                                                         |
| `duplicateTitle`      | You already have this card                                                         | Hai già questa tessera                                                                          |
| `duplicateBody`       | A card with this number is already in your wallet.                                 | Una tessera con questo numero è già nel tuo portafoglio.                                        |
| `duplicateConfirm`    | Add anyway                                                                         | Aggiungi comunque                                                                               |
| `unknownFormatHint`   | Update the app to display this code                                                | Aggiorna l'app per visualizzare questo codice                                                   |
| `errorTitleMalformed` | This link looks damaged                                                            | Questo link non è valido                                                                        |
| `errorBodyMalformed`  | The link is incomplete or was cut off. Ask the sender to share it again.           | Il link è incompleto o è stato troncato. Chiedi a chi te l'ha inviato di condividerlo di nuovo. |
| `errorBodyChecksum`   | The link's contents don't match. It may have been broken when copied or forwarded. | Il contenuto del link non corrisponde. Potrebbe essersi rovinato copiandolo o inoltrandolo.     |
| `errorTitleVersion`   | Update the app to open this link                                                   | Aggiorna l'app per aprire questo link                                                           |
| `errorBodyVersion`    | This card was shared from a newer version of Cardì.                                | Questa tessera è stata condivisa da una versione più recente di Cardì.                          |
| `errorBodyMissing`    | Part of the card is missing from the link. Ask the sender to share it again.       | Manca una parte della tessera nel link. Chiedi a chi te l'ha inviato di condividerlo di nuovo.  |
| `errorBack`           | Go back                                                                            | Torna indietro                                                                                  |

**Web page (18.8, its own EN/IT copy inside `docs/card/`):**

| String               | EN                                                                             | IT                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Title                | {{name}} — Cardì                                                               | {{name}} — Cardì                                                                                   |
| Bearer notice        | Anyone with this link can see and use this card number.                        | Chiunque abbia questo link può vedere e usare questo numero di tessera.                            |
| Open button          | Open in Cardì                                                                  | Apri in Cardì                                                                                      |
| Format label         | {{format}}                                                                     | {{format}}                                                                                         |
| Error title          | This link doesn't work                                                         | Questo link non funziona                                                                           |
| Error body (generic) | This link is incomplete or damaged. Ask the sender to share it again.          | Il link è incompleto o danneggiato. Chiedi a chi te l'ha inviato di condividerlo di nuovo.         |
| Error body (version) | This card was shared from a newer version of Cardì. Update the app to open it. | Questa tessera è stata condivisa da una versione più recente di Cardì. Aggiorna l'app per aprirla. |
| Error action         | Go to Cardì                                                                    | Vai a Cardì                                                                                        |
| Unknown format       | Update the app to display this code                                            | Aggiorna l'app per visualizzare questo codice                                                      |
| Footer               | Cardì — your loyalty cards in one place                                        | Cardì — le tue tessere fedeltà in un posto solo                                                    |

(Store badge labels are already on the landing page and stay as they are there.)

---

## 6. Accessibility

- **App:** both Share rows are `ActionRow` (44 pt target, label + chevron, VoiceOver reads "Share card, button"); the footnote is body text in the reading order right after the rows; the warning's `accessibilityLabel` is the same sentence. The barcode keeps its existing `BarcodeRenderer` accessibility label; the preview's card name is a `header` role. The unknown-format number is `selectable` and announced with the hint.
- **Web:** landmarks (`header`, `main`, `footer`), one `<h1>` (card name), the language toggle is a `<button>` with `aria-pressed`, the error card has `role="alert"`, the barcode `<img>` carries a text alternative with name and format, the number is `<code>` with `user-select: all`. Keyboard order: language toggle → Open in Cardì → store badges → footer link.
- **Contrast:** the barcode is black on white (21:1); the notice is `--color-text-muted` on `--color-surface` (≥ 4.5:1 in both palettes); never colour alone — the unknown states are words, not hues.
- **Text sizes:** everything reflows at large text; `ActionRow` already stacks its value under the label at accessibility sizes.

---

## 7. Handoff notes (for 18.4, 18.5, 18.8)

- 18.4 builds the Share section exactly as 2.1, with the copy keys in section 5 and the URL from `core/sharing` (18.2).
- 18.5 builds the preview screen, the duplicate sheet and the four error states per 2.4–2.8, and wires `cardi://card/import#<token>` **and** `https://cardiapp.eu/card/#<token>` to `/card/import?token=…`.
- 18.8 builds `docs/card/` per 2.9 from the same five answers; the web page never shows brand logos and never sends the token anywhere.
- No design decision in this document requires a new component; every one reuses `shared/components/ui/` or `docs/style.css`.
