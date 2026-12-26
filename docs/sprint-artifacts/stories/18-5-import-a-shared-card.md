---
title: 'Import a shared card'
type: 'feature'
created: '2026-12-26'
status: 'draft'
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

**Problem:** A tapped share link must open the recipient's app on a pre-filled add-card screen so they only confirm. No import route exists, and the epic's `myloyaltycards://` URL is not the scheme `app.json` registers (see Open Questions).

**Approach:** Add a thin `app/card/import.tsx` route re-exporting a screen in `features/add-card`, and `app/+native-intent.tsx` (`redirectSystemPath`) so both card URLs reach `/card/import?token=<token>` on cold start and warm launch. The preview decodes with `core/sharing` and shows name, brand logo, colour, barcode value and rendered barcode; "Add to my cards" saves through `useAddCard`; a duplicate barcode prompts; each decode failure has its own message.

## Boundaries & Constraints

**Decisions:**

- Registered scheme is `cardi` (`app.json:8`); accept `cardi://card/import#<token>` and `https://cardiapp.eu/card/#<token>` (HTTPS inert until 18.10 verifies the domain).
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

## Open Questions

- **Import URL scheme** — the epic's 18.5 AC names `myloyaltycards://card/import#<token>` and says it works today, but `app.json:8` registers only `cardi` (Story 21.1 renamed it), so the epic's URL opens nothing: options: `cardi://card/import#<token>` (works today; matches the registered scheme; differs from the epic's literal URL) / register `myloyaltycards` as a second scheme in `app.json` (matches the epic's literal URL; needs a native rebuild and leaves an unused scheme).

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

- [ ] `app/card/import.tsx`, `app/+native-intent.tsx`, `features/add-card/utils/share-intent.ts` (new) -- rewrite both URL forms to `/card/import?token=…`, pass other URLs through, re-export thinly. Rationale: cold-start and warm routing in one place.
- [ ] `features/add-card/screens/CardImportScreen.tsx`, `features/add-card/hooks/useImportCard.ts` (new), `features/add-card/index.ts` -- decode, preview, duplicate prompt, save via `useAddCard`, error messages, cancel with no writes. Rationale: the import flow.
- [ ] `app/_layout.tsx` -- register `card/import`. Rationale: route presentation.
- [ ] `shared/i18n/locales/en.ts`, `shared/i18n/locales/it.ts` -- preview, actions, duplicate prompt, error and accessibility strings. Rationale: bilingual UI.
- [ ] Tests -- `features/add-card/utils/share-intent.test.ts`, `hooks/useImportCard.test.ts`, `screens/CardImportScreen.test.tsx` (new), plus a route test in `test/` for `@/app/+native-intent`: both URL forms, every decode-failure branch, duplicate cancel/confirm, unknown brand.

**Acceptance Criteria:**

- Given `cardi://card/import#<token>` (cold or warm) or `https://cardiapp.eu/card/#<token>` delivered to the app, when opened, then the import preview shows for that token.
- Given a valid token, when the preview loads, then name, brand or virtual logo, colour, barcode value and rendered barcode show before anything is saved.
- Given an existing card with the same barcode, when "Add to my cards" is tapped, then the conflict prompt appears and the duplicate is created only on explicit confirmation.
- Given a malformed, checksum-mismatched, unsupported-version or incomplete token, when the preview opens, then the matching message shows and nothing crashes.
- Given "Add to my cards" from a valid preview, then `useAddCard` creates the card with a fresh UUID and current timestamps; cancelling creates nothing.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**

- `yarn typecheck` -- expected: exit 0
- `yarn lint` -- expected: exit 0
- `yarn format:check` -- expected: exit 0
- `yarn test` -- expected: all suites pass
- `npx jest --testPathPattern='features/add-card|core/sharing' --no-coverage` -- expected: all pass

**Manual checks (if no CLI):**

- On a real device (not a simulator), cold-start and warm-launch `cardi://card/import#<token>` and `https://cardiapp.eu/card/#<token>`: the preview opens. Check the duplicate prompt and cancel.
