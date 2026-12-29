---
title: 'Import a shared card'
type: 'feature'
created: '2026-12-26'
status: 'in-review'
baseline_commit: '6522b95a3a904b078ed8cbd4f51c4aadde9b5336'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/project-context.md'
  - '{project-root}/docs/design/cardi/cardi-design-system.md'
  - '{project-root}/docs/adr-2026-11-04-share-page-hosting.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A tapped share link must open the recipient's app on a pre-filled add-card screen so they only confirm. No import route exists, and the epic's `myloyaltycards://` URL is not the scheme `app.json` registers (`cardi`, renamed in 21.1; the scheme is settled below).

**Approach:** Add a thin `app/card/import.tsx` route re-exporting a screen in `features/add-card`, and `app/+native-intent.tsx` (`redirectSystemPath`) so both card URLs reach `/card/import?token=<token>` on cold start and warm launch. The preview decodes with `core/sharing` and shows name, brand logo, colour, barcode value and rendered barcode; "Add to my cards" saves through `useAddCard`; a duplicate barcode prompts; each decode failure has its own message.

## Boundaries & Constraints

**Decisions:**

- Registered scheme is `cardi` (`app.json:8`); accept `cardi://card/import#<token>` and `https://cardiapp.eu/card/#<token>` (HTTPS inert until 18.10 verifies the domain).
- **`cardi://card/import#<token>` is the only custom-scheme URL** (ifero, 2026-12-26): the epic's `myloyaltycards://card/import#<token>` is stale from before 21.1 renamed the scheme, and `myloyaltycards` is NOT registered as a second scheme.
- `app/+native-intent.tsx` exports `redirectSystemPath` delegating to a pure feature helper; the token becomes the route's `token` query param. The route stays a thin re-export.
- Duplicate means an existing card with the same `barcode` value (`getAllCards`); saved only on explicit confirmation.
- `useAddCard` always generates a fresh UUID and current `createdAt`/`updatedAt`; payload v1 carries no sender IDs or dates.

**Always:**

- Preview before saving shows name, brand logo resolved by `brandId` (virtual-logo fallback for null or unknown), colour, barcode value and rendered barcode, per the approved 18.3 design.
- Each decode failure (malformed base64, checksum mismatch, unsupported version, missing required field) shows a specific message matching 18.2's result type.
- Preserve an unknown `brandId` verbatim; an unknown barcode format never crashes and shows the 18.3 unknown-format state (saving tolerance is 18.7's contract).
- Cancel leaves no partial state: no database write, no dirty mark.
- Works in local and cloud mode with no auth check; every new string is in both `shared/i18n/locales/en.ts` and `it.ts`.

**Never:**

- Copy sender IDs, timestamps or usage data.
- Save a duplicate without explicit confirmation.
- Crash or blank-screen on a malformed, truncated or missing token.
- Put logic in `app/` route files; add an auth check.
- Commit, push, or change `docs/sprint-artifacts/sprint-status.yaml` or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario                  | Input / State                                                           | Expected Output / Behavior                                                             | Error Handling                               |
| ------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------- |
| Cold start or warm launch | `cardi://card/import#<token>` (fresh launch or app running elsewhere)   | Preview opens for the token; a newer warm link replaces the shown token                | N/A                                          |
| HTTPS share URL delivered | `https://cardiapp.eu/card/#<token>`                                     | Same preview as the custom scheme (live after 18.10)                                   | N/A                                          |
| Branded card              | Valid token with `brandId` in the catalogue                             | Logo by `brandId`, name, colour, barcode value and rendered barcode                    | N/A                                          |
| Custom or unknown brand   | `i: null` or unknown `brandId`                                          | Virtual logo with name and colour; `brandId` preserved verbatim                        | N/A                                          |
| Duplicate barcode         | A card with the same `barcode` exists                                   | Prompt "You already have this card"; Cancel writes nothing, Confirm saves once         | N/A                                          |
| Invalid token             | Malformed base64, checksum mismatch, unsupported version, missing field | Specific user-facing message; no crash, no save                                        | Message per 18.2 result type                 |
| Cancel or save            | Back; or "Add to my cards"                                              | Cancel: no write, no dirty mark. Add: `useAddCard` creates the card and navigates home | Save failure shows the existing error banner |

</frozen-after-approval>

## Code Map

- `app/card/import.tsx` (new) -- thin re-export of `CardImportScreen` (same pattern as `app/card/[id].tsx`).
- `app/+native-intent.tsx` (new) -- thin `redirectSystemPath` export delegating to `features/add-card/utils/share-intent.ts`; expo-router calls it for the initial URL and every later URL.
- `app/_layout.tsx:219-234` -- `card/[id]` and `card/[id]/edit` `Stack.Screen` entries; add `card/import` (header per the 18.3 design).
- `core/sharing/` -- 18.2 `decodeShareToken` and typed result; `core/sharing/share-url.ts` (18.4) -- extend with pure parsing of both URL forms to a token.
- `features/add-card/screens/CardImportScreen.tsx`, `hooks/useImportCard.ts`, `utils/share-intent.ts` (new), `features/add-card/index.ts` -- screen, decode/duplicate/add logic, intent helper, export.
- `core/database/card-repository.ts:73` -- `getAllCards` for the duplicate check.
- `features/cards/hooks/useAddCard.ts:26-34,51-108` -- `AddCardInput`, `uuidv4`, timestamps, `insertCard`, `markDirty`, `router.replace('/')`.
- `features/cards/hooks/useBrandLogo.ts:17`, `features/cards/components/BrandLogo.tsx:13`, `VirtualLogo.tsx:42`, `BarcodeRenderer.tsx:94` -- preview rendering.
- `shared/i18n/locales/en.ts:502`, `shared/i18n/locales/it.ts:505` -- `addCard` namespace; add keys to both.

## Tasks & Acceptance

**Execution:**

- [x] `app/card/import.tsx`, `app/+native-intent.tsx`, `features/add-card/utils/share-intent.ts` (new) -- rewrite both URL forms to `/card/import?token=…`, pass other URLs through, re-export thinly. Rationale: cold-start and warm routing in one place.
- [x] `features/add-card/screens/CardImportScreen.tsx`, `features/add-card/hooks/useImportCard.ts` (new), `features/add-card/index.ts` -- decode, preview, duplicate prompt, save via `useAddCard`, error messages, cancel with no writes. Rationale: the import flow.
- [x] `app/_layout.tsx` -- register `card/import`. Rationale: route presentation.
- [x] `shared/i18n/locales/en.ts`, `shared/i18n/locales/it.ts` -- preview, actions, duplicate prompt, error and accessibility strings (`addCard.import.*`). Rationale: bilingual UI.
- [x] Tests -- `features/add-card/utils/share-intent.test.ts`, `hooks/useImportCard.test.ts`, `screens/CardImportScreen.test.tsx` (new), plus `test/share-intent-route.test.ts` for `@/app/+native-intent`: both URL forms, every decode-failure branch, duplicate cancel/confirm, unknown brand. Rationale: AC coverage.

**Acceptance Criteria:**

- Given `cardi://card/import#<token>` (cold or warm) or `https://cardiapp.eu/card/#<token>` delivered to the app, when opened, then the import preview shows for that token.
- Given a valid token, when the preview loads, then name, brand or virtual logo, colour, barcode value and rendered barcode show before anything is saved.
- Given an existing card with the same barcode, when "Add to my cards" is tapped, then the conflict prompt appears and the duplicate is created only on explicit confirmation.
- Given a malformed, checksum-mismatched, unsupported-version or incomplete token, when the preview opens, then the matching message shows and nothing crashes.
- Given "Add to my cards" from a valid preview, then `useAddCard` creates the card with a fresh UUID and current timestamps; cancelling creates nothing.

## Implementation Notes

### What changed

- `core/sharing/share-url.ts` — new `IMPORT_SCHEME_URL = 'cardi://card/import'` and pure `tokenFromShareLink(url)` (accepts `https://cardiapp.eu/card/#<token>` and `cardi://card/import#<token>` with or without trailing slash, plus the router path form `/card/import#<token>`); exported from the `core/sharing` barrel; tests in `share-url.test.ts`.
- `features/add-card/utils/share-intent.ts` (new) — `IMPORT_ROUTE = '/card/import'` and `redirectSystemPath({ path })`: a share link becomes `/card/import?token=<encodeURIComponent(token)>`, anything else passes through. `app/+native-intent.tsx` is a one-line re-export; `test/share-intent-route.test.ts` exercises the route.
- `app/card/import.tsx` (new) — thin re-export of `CardImportScreen`; `app/_layout.tsx` registers `card/import` with the `addCard.import.title` header.
- `features/add-card/hooks/useImportCard.ts` (new) — `decodeShareToken(token)` (a missing token → `malformed-base64`), `resolveImportedCard(payload)` (known format vs unknown → `knownFormat: null`; `c` frozen key vs null/unknown → `DEFAULT_CARD_COLOR` + `colorKnown`; `brandId` verbatim), and `useAddCard` passthrough (`isSaving`, `saveError`).
- `features/add-card/screens/CardImportScreen.tsx` (new) — per the approved 18.3 design §2.4–2.8: colour-field band with `BrandLogo` or the wash/ring first-letter fallback (and the two-letter abbreviation for a known brand without a logo asset), name, colour-name line only when `brandId` is null/unknown and the colour key is known, white barcode card (`BarcodeRenderer` + selectable `monoCode` value; unknown format → no bars, number + `unknownFormatHint`), `PrimaryActionFooter` with the primary **Add to my cards** and the centred Cancel link row (styled locally on the `AuthLink` pattern — `AuthLink` stays in `features/auth`), `BottomSheet` duplicate prompt (Add anyway + secondary Cancel, primary busy while saving), `RequestErrorBanner` on the preview / inside the sheet, and the §2.8 full-screen decode-error page with `Go back` (no header title).
- `shared/i18n/locales/en.ts`, `it.ts` — all 14 `addCard.import.*` keys with the design §5 wording verbatim.
- `features/add-card/index.ts` — exports `CardImportScreen`, `useImportCard`, `redirectSystemPath`, `IMPORT_ROUTE`.

### Behaviour details

- **Duplicate check runs on Add press** (`getAllCards()`, same `barcode` value): duplicate → sheet opens, nothing saved; no duplicate → `useAddCard`. A failing `getAllCards` shows the banner (`cards.add.failedMessage`) and does not save.
- **Saving**: `useAddCard({ name, barcode, barcodeFormat: knownFormat ?? format, color, brandId: brandId ?? undefined })` — fresh UUID/timestamps by the hook; `brandId` kept verbatim (18.6); format kept verbatim for the unknown case (18.7 relaxes the schema), `color` is the resolved frozen key.
- **Add anyway**: `addCard` while the sheet stays open; an error shows inside the sheet (`cards.add.failedMessage`), success navigates home as `useAddCard` already does.
- **Cancel** (footer link row, header back): `router.back()` or `router.replace('/')` when there is no history; writes nothing.

### Evidence

- `npx jest test/root-layout.welcome-gate.test.tsx test/share-intent-route.test.ts features/add-card core/sharing --no-coverage` → 22 suites / 555 tests passed (code review r3); `npx jest features/add-card test/root-layout test/share-intent-route.test.ts --no-coverage` → 23 suites / 579 tests passed (after round 1 fixes); `npx jest features/add-card/hooks/useImportCard.test.ts features/add-card/utils/share-intent.test.ts features/add-card/screens/CardImportScreen.test.tsx test/share-intent-route.test.ts core/sharing --no-coverage` → 7 suites / 59 tests passed at round 1.
- `yarn typecheck`, `yarn lint`, `yarn format:check` → exit 0.
- Full `yarn test` → 244 suites / 5071 tests passed (after review round 2 fixes).

## Spec Change Log

## Review Triage Log

### Code review loop — round 1 (2026-12-28): `VERDICT: CHANGES_REQUESTED` (8 findings)

1. **Double-submit during the duplicate check** (`CardImportScreen.tsx`) — fixed: `isChecking` + `submitInFlight` ref guard in `handleAdd`; Add's `loading` is `(isSaving || isChecking) && !sheetVisible`; test "ignores a second tap while the duplicate check is still in flight".
2. **Sheet Cancel drawn greyed/locked while saving** (`CardImportScreen.tsx`) — fixed: removed `disabled={isSaving}` from both sheet buttons (the busy primary ignores presses by itself; `closeSheet` still refuses while saving); test "leaves the sheet Cancel live while \"Add anyway\" is saving".
3. **Preview name missing `header` role** (`CardImportScreen.tsx`) — fixed: `accessibilityRole="header"` on the name Text; asserted in the branded-preview test.
4. **Monogram Texts missing `MONOGRAM_TEXT_PROPS`** (`CardImportScreen.tsx`) — fixed: spread on both Texts (`allowFontScaling: false`); asserted in the fallback test.
5. **Cancel link row stays in the footer at large font scales** (`CardImportScreen.tsx`) — fixed: `useWindowDimensions().fontScale`, `FOOTER_LINK_IN_BODY_MIN_FONT_SCALE = 1.5` as `FormScreen`; the row closes the ScrollView from 1.5 up; tests at 1 / 1.49 (footer) and 1.5 / 2 (body).
6. **64 px logo/avatar and literal wash** (`CardImportScreen.tsx`) — fixed: `LOGO_SIZE = AVATAR_SIZE = 80` as `BrandHero`; `AVATAR_WASH` built via `toRgbChannels(NEUTRAL_COLORS.white)`.
7. **Preview not card-shaped (band and content on the page ground)** (`CardImportScreen.tsx`) — fixed: band + headings + barcode card wrapped in `Surface` (`card-import-preview`), band radius comes from the surface, `previewBody` pads; asserted with `UNSAFE_getByType(Surface)`.
8. **Link-opened first launch bounced to `/welcome`** (`app/_layout.tsx`) — fixed: the onboarding gate skips when `usePathname?.()?.startsWith('/card/import')` (optional call keeps the layout tests' partial `expo-router` mocks working); test "does NOT bounce a signed-out first-launch user off /card/import (Story 18.5)" in `test/root-layout.welcome-gate.test.tsx`.

### Code review loop — round 2 (2026-12-28): `VERDICT: CHANGES_REQUESTED` (2 findings)

1. **Pathname guard is stale on an Android cold start** (`app/_layout.tsx`) — fixed: the onboarding gate now also checks the launch URL via `Linking.getInitialURL()` and `tokenFromShareLink` (a share-link launch never goes to `/welcome`), cancelling the pending redirect when the pathname changes; test "does NOT bounce an Android cold start launched from a share link" for both link forms in `test/root-layout.welcome-gate.test.tsx` (the test spies on `Linking.getInitialURL`; the RN API is used instead of `expo-linking` because the layout tests do not stub expo-modules-core's `EventEmitter`).
2. **Literal `'#ffffff'` on the white barcode card** (`CardImportScreen.tsx`) — fixed: `backgroundColor: BARCODE_FLASH.background` from `@/shared/theme/colors`, as `CardDetails`.

### Code review loop — round 3 (2026-12-28): `VERDICT: APPROVED`

Both round 2 fixes verified (launch-URL welcome gate with both link forms, `BARCODE_FLASH.background`); all round 1 fixes intact; no new gaps against design 18.3 §2.4–2.8/§5. Code review loop converged; QA review loop round 1 launched.

### QA review loop — round 1 (2026-12-28): `VERDICT: APPROVED`

Every I/O-matrix row (both link forms via `app/+native-intent`, branded/custom/unknown preview, duplicate prompt, four decode-failure pages, cancel/save) and AC1–AC5 mapped to named passing tests or inspection; `useAddCard.test.ts` pins the fresh UUID/timestamps; targeted 8 suites / 72 tests + `useAddCard` 17 tests; typecheck/lint/format exit 0. Real-device cold/warm link checks recorded as not-checked (device-only). Both loops converged.

## Verification

**Commands:**

- `yarn typecheck` -- expected: exit 0
- `yarn lint` -- expected: exit 0
- `yarn format:check` -- expected: exit 0
- `yarn test` -- expected: all suites pass
- `npx jest --testPathPattern='features/add-card|core/sharing' --no-coverage` -- expected: all pass

**Manual checks (if no CLI):**

- On a real device (not a simulator), cold-start and warm-launch `cardi://card/import#<token>` and `https://cardiapp.eu/card/#<token>`: the preview opens. Check the duplicate prompt and cancel.
