---
title: 'Tolerate unknown barcode formats'
type: 'feature'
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

**Problem:** A link or newer app can carry a barcode format outside the six (`CODE128`, `EAN13`, `EAN8`, `QR`, `CODE39`, `UPCA`). `barcodeFormatSchema` (`core/schemas/card.ts:16`) is a strict `z.enum`; sync/cloud reject others; `BarcodeRenderer` indexes `Record<BarcodeFormat, string>` and renders blank.

**Approach:** Relax `loyaltyCardSchema.barcodeFormat` to a validated non-empty string kept verbatim; export `KNOWN_BARCODE_FORMATS` and `isKnownBarcodeFormat()`; retain `BarcodeFormat` union. Sweep sites, placeholder for unknown, `FormatPicker` known-only, no watch/DB code. **Architect sign-off required before implementation.**

## Boundaries & Constraints

**Decisions:**

- `KNOWN_BARCODE_FORMATS` is the six-string tuple; `BarcodeFormat` union. `loyaltyCardSchema.barcodeFormat = z.string().min(1)`, no transform; `isKnownBarcodeFormat` guards render sites. `FormatPicker`/catalogue `defaultFormat` stay known-only; read paths (`shared/supabase/schemas.ts:42`, sync, legacy import) accept it.
- Placeholder: large selectable barcode number + "Update the app to display this code"; EN `shared/i18n/locales/en.ts`, IT `it.ts`; per 18.3 design.

**Always:**

- Unknown format strings save, sync and decode verbatim; after an update adds the format, the card renders normally, no migration.
- `BarcodeRenderer` takes `format: string`, guards with `isKnownBarcodeFormat`, shows the placeholder for unknown, never passes undefined `bcid` to bwip-js, known unchanged.
- Code Map sites handled; tests cover unknown saved, placeholder, known formats, sync round-trip, watch payload; 80% gate; sign-off in Spec Change Log first. Watch unchanged: QR-only pre-render, nil/null format falls back.

**Never:**

- Change watch apps; add format choices to `FormatPicker`/`CardForm`; rewrite, trim or uppercase an unknown format; bypass guards with `as BarcodeFormat`; remove `BarcodeFormat`.
- Add a SQLite/Supabase migration (`barcode_format` already `TEXT`/`text`); implement before architect sign-off.
- Commit, push, or change `docs/sprint-artifacts/sprint-status.yaml` or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario       | Input / State                                       | Expected Output / Behavior                                                            | Error Handling  |
| -------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------- |
| Unknown save   | Card with `f: 'PDF417'`                             | Stored/synced/decoded verbatim; cloud accepts it                                      | No error        |
| Unknown render | `BarcodeRenderer` format `'PDF417'`                 | Selectable number + hint; no bwip call                                                | No throw/blank  |
| Known / picker | `EAN13`, `QR`; later update adds it; backup unknown | Render as today; stored card renders after update; picker known-only, backup verbatim | N/A             |
| Watch payload  | Unknown-format card pushed to wearable              | No QR image, watch degrades without crash                                             | No watch change |

</frozen-after-approval>

## Code Map

Components under `features/cards/components/`, hooks under `features/cards/hooks/`, locales under `shared/i18n/locales/`.

- `core/schemas/card.ts:16,106,139`, `core/schemas/index.ts:17,22` -- constant, guard, union; relax field.
- `BarcodeRenderer.tsx` -- string prop, guard, placeholder.
- `FormatPicker.tsx`, `CardForm.tsx`, `features/cards/screens/CardEditScreen.tsx`, `useEditCard.ts`, `useAddCard.ts`, `catalogue/types.ts` -- compile sweep, picker known-only.
- `core/sync/mappers.ts`, `core/database/card-repository.ts`, `shared/supabase/schemas.ts`, `shared/supabase/schemas.test.ts` (update rejection tests), `core/settings/importCards.ts` -- casts, cloud, legacy verbatim, tests.
- `core/watch-connectivity.ts`; read-only `targets/watch/BarcodeGenerator.swift`, `targets/watch/BarcodeFlashView.swift`, `watch-android/app/src/main/kotlin/com/iferoporefi/myloyaltycards/wear/barcode/BarcodeFormats.kt`.
- `BarcodeFlash.tsx`, `CardDetails.tsx` compare `'QR'` only; `en.ts`/`it.ts` add hint; no migration (`TEXT`/`text` already).

## Tasks & Acceptance

**Execution:**

- [ ] Sign-off -- dated note in Spec Change Log before code. Rationale: widest blast radius.
- [ ] `core/schemas/card.ts`, `core/schemas/index.ts` -- constant, guard, relax field; tests.
- [ ] `features/cards/components/BarcodeRenderer.tsx`, `shared/i18n/locales/en.ts`, `it.ts` -- string prop, guard, placeholder; tests. Rationale: no blank/throw.
- [ ] `features/cards/components/FormatPicker.tsx`, `CardForm.tsx`, `core/sync/mappers.ts`, `shared/supabase/schemas.ts`, `core/settings/importCards.ts` and remaining compile dependents in Code Map -- sweep, cloud schema, verbatim legacy, round-trip; no watch edits. Rationale: read tolerance, known-only writes.
- [ ] `yarn typecheck`, `yarn lint`, `yarn format:check`, `yarn test:coverage`.

**Acceptance Criteria:**

- Given `loyaltyCardSchema`, when parsing `barcodeFormat`, then a valid non-empty string is accepted, `KNOWN_BARCODE_FORMATS` is exported, `isKnownBarcodeFormat()` guards render sites, `BarcodeFormat` remains, and an imported unknown format is saved verbatim.
- Given `BarcodeRenderer` with an unknown format, when rendered, then it shows the number as large selectable text plus "Update the app to display this code" instead of throwing or blank; known formats unaffected; an update adding the format renders the existing card with no migration.
- Given the enumerated blast radius, when implemented, then each site is handled and `FormatPicker` is known-only.
- Given the watch path, when an unknown format is synced, then no QR image is sent, the watch degrades without crashing, and no watch change is needed.
- Given tests/gates, when run, then unknown save, placeholder, known formats, sync round-trip and watch payload pass; sign-off recorded first.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**

- `yarn typecheck` -- expected: exit 0
- `yarn lint` -- expected: exit 0
- `yarn format:check` -- expected: exit 0
- `yarn test` -- expected: all suites pass
- `yarn test:coverage` -- expected: 80% gate passes
- `npx jest features/cards/components/BarcodeRenderer.test.tsx core/sync/mappers.test.ts shared/supabase/schemas.test.ts core/watch-connectivity.test.ts core/settings/importCards.test.ts` -- expected: pass
