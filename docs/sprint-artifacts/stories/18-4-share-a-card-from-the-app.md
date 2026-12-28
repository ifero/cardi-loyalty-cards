---
title: 'Share a card from the app'
type: 'feature'
created: '2026-12-26'
status: 'in-review'
baseline_commit: '559ecb9f73a7a5c66853d56de8627c881ac34a6a'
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

**Problem:** Card detail has no way to hand a card to another person; the only options are scanning the physical card or typing its number. Story 14.2's custom-scheme link was absorbed into Epic 18 because it does nothing when the app is absent.

**Approach:** Add a "Share card" action to the card detail screen, following the approved Story 18.3 design. It encodes the card with Story 18.2's `core/sharing` codec into `https://cardiapp.eu/card/#<token>` and opens the native share sheet with React Native's `Share.share({ message, url })`. A "Copy link" action copies the same URL through `expo-clipboard` and confirms with a toast. A plain-language bearer-link warning accompanies the action. The flow is identical in local and cloud mode, with no auth check; custom cards (`brandId: null`) carry name and colour.

## Boundaries & Constraints

**Decisions:**

- The URL is fixed: `https://cardiapp.eu/card/#<token>`. The token stays in the fragment and never reaches a server.
- `Share.share({ message, url })` is used, with the URL also in `message` because Android's share sheet reads `message` only.
- `expo-sharing` is not used: it shares files and is the wrong API here. `expo-clipboard` is already a dependency.

**Always:**

- Follow the approved Story 18.3 design for placement, wording and the bearer-link warning.
- Build the token from the card through Story 18.2's encoder; every payload v1 field is present (`null`, never omitted).
- Work identically in local mode and cloud mode with no auth check.
- Custom cards share correctly: `brandId` is `null`, with `name` and `color` in the payload so the recipient sees a sensible virtual logo.
- Add every new string to both `shared/i18n/locales/en.ts` and `shared/i18n/locales/it.ts`.

**Never:**

- Use `expo-sharing` for the link.
- Gate sharing on authentication or cloud mode.
- Add a new dependency.
- Commit, push, or change `docs/sprint-artifacts/sprint-status.yaml` or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario                   | Input / State                             | Expected Output / Behavior                                                                              | Error Handling                                       |
| -------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Share a branded card       | Card with brandId, barcode format, colour | Share sheet opens; `Share.share` gets the URL and a message containing it; token decodes to v/n/b/f/i/c | Sheet dismissed: no state change, no error           |
| Share a custom card        | `brandId: null`, name and colour          | Same URL; token carries `i: null`, `n`, `c`; virtual logo derivable                                     | N/A                                                  |
| Copy link                  | Any card                                  | Clipboard holds the exact URL; toast confirmation; no share sheet                                       | Clipboard failure: logged, failure message, no crash |
| Share sheet rejects        | `Share.share` rejects                     | No crash                                                                                                | Logged; user-facing failure message                  |
| Local or cloud, signed out | Same card                                 | Identical behaviour                                                                                     | N/A                                                  |
| 50-character name          | Maximum-length name                       | URL builds and shares; codec round-trips                                                                | N/A                                                  |

</frozen-after-approval>

## Code Map

- `core/sharing/` -- Story 18.2 codec (`encodeShareToken`, `decodeShareToken`, typed result). Add `core/sharing/share-url.ts` with `SHARE_BASE_URL = 'https://cardiapp.eu/card/'` and `buildShareUrl(token)` (pure, no React).
- `features/cards/components/CardDetails.tsx:436-462` -- the Manage section's `Surface` and `ActionRow`s (Edit, Delete); add the share entry point where the 18.3 design places it. `:239-247` is the existing clipboard-copy + Alert error pattern.
- `features/cards/screens/CardDetailScreen.tsx:154-162` -- existing `showToast` confirmation; `:313-325` passes handlers to `CardDetails`.
- `features/cards/hooks/useShareCard.ts` (new) -- build URL, `Share.share`, `Clipboard.setStringAsync` + toast, error handling.
- `shared/toast.ts:7` -- `showToast`.
- `shared/i18n/locales/en.ts:659`, `shared/i18n/locales/it.ts:655` -- `cards.details`; add the share keys to both.
- `core/schemas/card.ts:16` -- known `BarcodeFormat` values; `:54` -- `CARD_COLOR_KEYS`.
- `features/cards/components/CardDetails.test.tsx:623` -- existing clipboard mock pattern; `features/cards/screens/CardDetailScreen.test.tsx:273` -- toast pattern.
- `package.json` -- `expo-clipboard` and `expo-sharing` are dependencies.

## Tasks & Acceptance

**Execution:**

- [x] `core/sharing/share-url.ts` (new) -- `SHARE_BASE_URL` and `buildShareUrl(token)`, with `core/sharing/share-url.test.ts`. Rationale: one place owns the URL.
- [x] `features/cards/hooks/useShareCard.ts` (new) -- encode the card to a token, build the URL, `share()`; log failures. Rationale: testable logic outside the screen.
- [x] `features/cards/components/CardDetails.tsx` -- add the "Share card" row and the bearer-link warning per the 18.3 design. Rationale: the user-facing entry point.
- [x] `shared/i18n/locales/en.ts`, `shared/i18n/locales/it.ts` -- share section, row, bearer warning and failure strings (`cards.share.*`). Rationale: bilingual UI.
- [x] `features/cards/hooks/useShareCard.test.ts` (new), `features/cards/components/CardDetails.test.tsx` -- URL construction, share-sheet invocation (iOS/Android shapes), branded and brand-less cards, failure banner + scroll. Rationale: AC coverage.

**Acceptance Criteria:**

- Given a branded card on card detail, when "Share card" is tapped, then `Share.share` is called with `url` = `https://cardiapp.eu/card/#<token>` and a message containing it.
- Given the same card, when "Copy link" is tapped, then `Clipboard.setStringAsync` receives the same URL and a toast is shown.
- Given a custom card with `brandId: null`, when shared, then the token carries `i: null`, `name` and `color`, and sharing succeeds.
- Given local or cloud mode with no auth, when either action is used, then behaviour is identical.
- Given a rejected share or clipboard write, when it fails, then the failure is reported without crashing.

## Implementation Notes

### The approved 18.3 design supersedes two spec lines

ifero approved the design on 2026-12-27 with one instruction: a single Share action sharing the URL alone. Implemented per `docs/ux-designs/18-3-share-import-web-page.md` §2.1–2.3 and §5:

- **One action, no Copy link row, no toast** (design §2.1/§2.3; spec's Intent/Decisions/Tasks mentioned a Copy link action + `expo-clipboard` + toast). The OS share sheet's own copy item is the copy path.
- **The URL alone**: iOS `Share.share({ url })`, Android `Share.share({ message: url })` (design §2.2) — not `{ message, url }` with a prefix/message on both.

### What changed

- `core/sharing/share-url.ts` (new) + exported from `core/sharing/index.ts` — `SHARE_BASE_URL = 'https://cardiapp.eu/card/'`, `buildShareUrl(token)` = base + `#` + token; tests in `share-url.test.ts`.
- `features/cards/hooks/useShareCard.ts` (new) — `shareCard(card)` encodes `{v:1, n, b, f, i: brandId, c: color}` via `encodeShareToken`, builds the URL, calls `Share.share` by platform, logs a rejection with `logger.error` and exposes `shareError = t('cards.share.failedMessage')`. Dismissal is not an error.
- `features/cards/components/CardDetails.tsx` — new **Share** section between the details card and Manage (design §2.1): `SectionHeader`, one `ActionRow variant="plain"` with the `share-2` 24 pt / 1.5 stroke `textSecondary` prefix, and a permanent `bodyMd` `textSecondary` bearer footnote. On `shareError`, `RequestErrorBanner` renders inside the section above the header and the scroll view scrolls the section into view (`stack` + section `onLayout` y, minus `SPACING.md`); the banner announces itself.
- `shared/i18n/locales/en.ts`, `it.ts` — `cards.share.{sectionTitle, shareAction, bearerWarning, failedMessage}` with the design §5 wording verbatim.
- Tests: `useShareCard.test.ts` (iOS `{url}` / Android `{message}` shapes, every v1 field, custom card `i: null` + name + colour, 50-char name, rejection message, dismissal); `CardDetails.test.tsx` new SHARE block (row + icon + footnote, order between details and Manage, `Share.share` URL alone, failure banner + scroll target 384 = 300+100−16).

### Test adjustments forced by the new section

- `CardDetails.test.tsx` MANAGE block: `rows()` now scopes to the manage section (a third `ActionRow` — Share — exists elsewhere; the unscoped list diffed cyclic props and crashed Jest).
- `CardDetails.test.tsx` "adds nothing the frames ban": `share` and `card number` patterns dropped — the approved 18.4 section intentionally carries both ("Share card", "...this card number...").

### Evidence

- `npx jest core/sharing features/cards/hooks/useShareCard.test.ts features/cards/components/CardDetails.test.tsx features/cards/screens/CardDetailScreen.test.tsx --no-coverage` → 6 suites / 130 tests passed.
- `yarn typecheck`, `yarn lint`, `yarn format:check` → exit 0.
- Full `yarn test` → 240 suites / 5020 tests passed (QA re-run on the final tree).

### Review loops

- **Code review loop — round 1 (2026-12-28): `VERDICT: CHANGES_REQUESTED`**, 4 findings, all verified true and fixed: (1) the failure-scroll offset subtracted only `SPACING.md` — the transparent header covered the banner; it now subtracts `headerHeight` too (+ dependency, test with `headerHeight: 64` → target 320); (2) the `CardDetails` and `CardDetailScreen` module docblocks now list the Share section between details and Manage; (3) `useShareCard` imports `buildShareUrl` and `encodeShareToken` from the `@/core/sharing` barrel in one line; (4) the SHARE tests are split into a branded-card test (decodes `i: 'esselunga'`) and a custom-card test (decodes `i: null`, name, colour) — the old title over-claimed component-level coverage. Diff rewritten; round 2 launched.
- **Code review loop — round 2 (2026-12-28): `VERDICT: CHANGES_REQUESTED`**, 2 findings (one root), both verified true and fixed: the SHARE placement test compared direct children, so `card-details-info-section` (a Surface nested inside the details View) indexed as −1 and the assertion was vacuous; the frames-stack test now lists `card-details-share-section` between `card-details-info-section` and `card-details-manage-section` (real ordering, via `hostTestIDs(screen.toJSON())`), the duplicate placement test is dropped, and the stack docblock names SHARE (Story 18.4). Diff rewritten; round 3 launched.
- **Code review loop — round 3 (2026-12-28): `VERDICT: APPROVED`** — code review loop converged; QA review loop round 1 launched.
- **QA review loop — round 1 (2026-12-28): `VERDICT: APPROVED`** — every I/O-matrix row and AC mapped to named passing tests (URL shapes per platform, v1 fields decoded, custom card `i: null`, 50-char name, rejection banner + scroll below the header, stack order via host testIDs) or to inspection where the approved 18.3 design supersedes the spec (no Copy link, no auth gate); targeted 6 suites / 130 tests, full 240 suites / 5020 tests, typecheck/lint/format exit 0. Real-device share sheet recorded as not-checked. Both loops converged.

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**

- `yarn typecheck` -- expected: exit 0
- `yarn lint` -- expected: exit 0
- `yarn format:check` -- expected: exit 0
- `yarn test` -- expected: all suites pass
- `npx jest --testPathPattern='core/sharing|features/cards' --no-coverage` -- expected: all pass

**Manual checks (if no CLI):**

- On a real device, share a branded card and a custom card: the share sheet opens with the URL alone (no message, no prefix); dismissing changes nothing. A rejected share shows the banner above the Share section.
