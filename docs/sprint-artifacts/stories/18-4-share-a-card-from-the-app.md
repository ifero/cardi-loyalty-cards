---
title: 'Share a card from the app'
type: 'feature'
created: '2026-12-26'
status: 'ready-for-dev'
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

- [ ] `core/sharing/share-url.ts` (new) -- `SHARE_BASE_URL` and `buildShareUrl(token)`, with `core/sharing/share-url.test.ts`. Rationale: one place owns the URL.
- [ ] `features/cards/hooks/useShareCard.ts` (new) -- encode the card to a token, build the URL, `share()` via `Share.share({ message, url })`, `copyLink()` via clipboard + toast; log failures. Rationale: testable logic outside the screen.
- [ ] `features/cards/components/CardDetails.tsx`, `features/cards/screens/CardDetailScreen.tsx` -- add the "Share card" and "Copy link" actions and the bearer-link warning per the 18.3 design. Rationale: the user-facing entry point.
- [ ] `shared/i18n/locales/en.ts`, `shared/i18n/locales/it.ts` -- share, copy-link, copied-toast, warning and failure strings. Rationale: bilingual UI.
- [ ] `features/cards/hooks/useShareCard.test.ts` (new), `features/cards/components/CardDetails.test.tsx`, `features/cards/screens/CardDetailScreen.test.tsx` -- URL construction, clipboard path, share-sheet invocation, branded and brand-less cards. Rationale: AC coverage.

**Acceptance Criteria:**

- Given a branded card on card detail, when "Share card" is tapped, then `Share.share` is called with `url` = `https://cardiapp.eu/card/#<token>` and a message containing it.
- Given the same card, when "Copy link" is tapped, then `Clipboard.setStringAsync` receives the same URL and a toast is shown.
- Given a custom card with `brandId: null`, when shared, then the token carries `i: null`, `name` and `color`, and sharing succeeds.
- Given local or cloud mode with no auth, when either action is used, then behaviour is identical.
- Given a rejected share or clipboard write, when it fails, then the failure is reported without crashing.

## Implementation Notes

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

- On a real device, share a branded card and a custom card: the share sheet opens with the URL. Copy link shows the toast and pastes the exact URL.
