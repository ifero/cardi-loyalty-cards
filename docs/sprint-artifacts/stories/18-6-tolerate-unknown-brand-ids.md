---
title: 'Tolerate unknown brand IDs'
type: 'bugfix'
created: '2026-12-26'
status: 'ready-for-dev'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/project-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A card imported with a `brandId` absent from the catalogue must save that ID verbatim, show the generic fallback, and gain the real logo when a catalogue update adds the brand. Most works: `brand_id` is unconstrained `TEXT` in SQLite (`core/database/migrations.ts:49`) and Supabase (`supabase/migrations/001_initial_schema.sql:21`); sync passes it (`core/sync/mappers.ts:31,51`); `useBrandLogo` re-resolves (`features/cards/hooks/useBrandLogo.ts:16-21`); `CardTile`/`BrandHero` fall back to initials + shared colour. Bug: `features/add-card/screens/CardSetupScreen.tsx:163,183` saves `name: brand?.name ?? ''` and `brandId: brand?.id`, giving an unresolved catalogue brand an empty name and dropped ID.

**Approach:** Fix `CardSetupScreen` so the shared name is the fallback and the brand ID persists in catalogue mode (still `null` for custom cards). Leave storage, sync and watches untouched. Tests cover the bug fix, fallback, auto-upgrade, cloud round-trip and watch payload.

## Boundaries & Constraints

**Decisions:**

- **No schema migration.** `brand_id` is already unconstrained `TEXT`/`text`; if implementation appears to need one, stop and re-scope. Unknown IDs stored verbatim, never nulled/placeholdered.
- Generic fallback is existing initials/abbreviation + shared colour; barcode screen shows no brand logo and does not depend on brand resolution. Auto-upgrade comes from catalogue OTA replacing bundled JSON and `useBrandLogo` re-resolving; card row not rewritten.

**Always:**

- Unknown `brandId` preserved verbatim in SQLite and the cloud row, rendering generic fallback wherever a logo appears (card list tile, card detail); barcode screen tolerates it.
- `CardSetupScreen` catalogue mode uses shared name fallback and persists `params.brandId`; custom mode keeps `brandId: null`. Cloud sync round-trips unknown ID unchanged; watch payload carries it verbatim and the watch degrades to a generic tile; no watch change.
- Coverage gate green.

**Never:**

- Add or alter any SQLite/Supabase schema or migration; null or rewrite an unknown `brandId`; keep the empty-name fallback; change watch apps.
- Commit, push, or change `docs/sprint-artifacts/sprint-status.yaml` or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario       | Input / State                                         | Expected Output / Behavior                                        | Error Handling |
| -------------- | ----------------------------------------------------- | ----------------------------------------------------------------- | -------------- |
| Unknown saved  | Catalogue mode, `brandId:'future-brand'`, shared name | Stored with `brand_id:'future-brand'` and shared name             | N/A            |
| Unknown render | Card with unknown `brandId`                           | Generic fallback on tile/detail; barcode screen no error          | No crash       |
| Auto-upgrade   | Stored unknown `brandId`; catalogue later gains it    | Real logo renders after update, no migration/user action          | N/A            |
| Cloud / watch  | Upload/download and watch push with unknown ID        | `brand_id`/payload identical; watch shows generic tile, no change | N/A            |

</frozen-after-approval>

## Code Map

- `features/add-card/screens/CardSetupScreen.tsx:51-59,107-127,163,180-184,195-202` -- `SetupParams`, brand resolver, name, `addCard({ ..., brandId: brand?.id })`, inline scan — bug fix site.
- `features/cards/hooks/useBrandLogo.ts:16-21` -- bundled catalogue lookup per render; unknown → `undefined`.
- `features/cards/components/` `CardTile.tsx`, `CardDetails.tsx`, `BrandHero.tsx`, `VirtualLogo.tsx` -- tile/detail fallbacks; `BarcodeFlash.tsx` shows no brand logo.
- `core/database/migrations.ts:49`, `supabase/migrations/001_initial_schema.sql:21`, `core/database/card-repository.ts`, `core/sync/mappers.ts:31,51`, `shared/supabase/schemas.ts` -- unconstrained `brand_id`, passthrough.
- `core/watch-connectivity.ts` payload verbatim; read-only `targets/watch/CardListView.swift` unknown brand → initials.
- Tests: `features/add-card/screens/CardSetupScreen.test.tsx`, `features/cards/hooks/useBrandLogo.test.ts`, `core/sync/mappers.test.ts`, `core/watch-connectivity.test.ts`.

## Tasks & Acceptance

**Execution:**

- [ ] `features/add-card/screens/CardSetupScreen.tsx` -- catalogue mode: shared name fallback, `brandId` from `params.brandId`; custom `null`; test in `CardSetupScreen.test.tsx` for unknown ID verbatim and custom null. Rationale: fixes empty-name/dropped-ID bug.
- [ ] `features/cards/` tests (`CardTile`, `BrandHero`/`CardDetailScreen`) -- unknown-brand fallback; regression that saved unknown `brandId` renders real logo once catalogue gains the brand, no migration/user action. Rationale: proves auto-upgrade.
- [ ] `core/sync/mappers.test.ts` -- cloud round-trip preserves unknown `brandId`; `core/watch-connectivity.test.ts` -- payload verbatim, no watch edit.
- [ ] `yarn typecheck`, `yarn lint`, `yarn format:check`, `yarn test` -- gates.

**Acceptance Criteria:**

- Given a card imported with a `brandId` absent from the catalogue, when saved, then the real brand ID is stored verbatim in SQLite and the cloud row, never nulled/replaced; when shown on card list tile, card detail and barcode screen, then the generic fallback (initials + shared colour) renders with no error.
- Given `CardSetupScreen` catalogue mode with unresolved brand ID and shared name, when Done is pressed, then the card saves with the shared name fallback and persisted brand ID; custom mode still saves `brandId: null`.
- Given a card saved with an unknown `brandId`, when the catalogue later gains that brand, then the real logo renders with no migration and no user action.
- Given cloud sync and watch sync, when an unknown brand ID round-trips, then it is unchanged; the watch degrades to a generic tile and needs no watch change.
- Given gates/tests, when run, then they pass with no schema migration.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**

- `yarn typecheck` -- expected: exit 0
- `yarn lint` -- expected: exit 0
- `yarn format:check` -- expected: exit 0
- `yarn test` -- expected: all suites pass
- `npx jest features/add-card/screens/CardSetupScreen.test.tsx features/cards/hooks/useBrandLogo.test.ts core/sync/mappers.test.ts core/watch-connectivity.test.ts` -- expected: pass
