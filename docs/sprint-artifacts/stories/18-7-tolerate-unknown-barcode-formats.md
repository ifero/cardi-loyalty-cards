---
title: 'Tolerate unknown barcode formats'
type: 'feature'
created: '2026-12-26'
status: 'in-review'
baseline_commit: '39ef87e09029fe4162179dd13b11ea55ba586b84'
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

- `core/schemas/card.ts:16,106,139`, `core/schemas/index.ts:17,22` -- `barcodeFormatSchema` STAYS the literal six-member `z.enum(['CODE128', …])` at line 16: the Wear generator's regex (`scripts/generate-wear-catalogue.mjs:204`), `FormatPicker`'s `.options`, `catalogue/types.ts:24` `defaultFormat`, `useImportCard.ts:41` `knownFormat` and `importCards.ts:78` legacy canonicalisation all depend on it. Export `KNOWN_BARCODE_FORMATS` derived from `barcodeFormatSchema.options`, `isKnownBarcodeFormat(value)` guard, keep the `BarcodeFormat` union; relax ONLY `loyaltyCardSchema.barcodeFormat` to `z.string().min(1)` (no transform, no trim); re-export both new names from `core/schemas/index.ts`.
- `BarcodeRenderer.tsx` -- `format: string` prop; guard with `isKnownBarcodeFormat` before building any bwip-js options / calling `toDataURL` (never an undefined `bcid`); unknown renders the 18.3 §2.6 placeholder: the number as large selectable centred text (`TYPOGRAPHY.monoCode`) + one-line hint, no bars; known formats unchanged. `BarcodeFlash.tsx:248` and `CardDetails.tsx:248,387` compare `'QR'` only and pass the string through.
- `en.ts`/`it.ts` under `cards.barcodeRenderer`: add `unknownFormatHint` -- EN `Update the app to display this code`, IT `Aggiorna l'app per visualizzare questo codice` (same text as `addCard.import.unknownFormatHint`; a `cards` key because the renderer is in the cards feature).
- Write boundary: UI entry points stay known-only -- `FormatPicker.tsx` (`.options`), `CardSetupScreen.tsx:132`, scanners (`useBarcodeScanner.ts`, `useImageScan.ts`), `catalogue/types.ts:24`. Persistence / import / edit / cloud write paths accept any validated non-empty string: `useAddCard.ts:29` `AddCardInput.barcodeFormat: string`, `useEditCard.ts:28` `EditCardInput.barcodeFormat: string`, `CardImportScreen.tsx:73` saves `card.format` verbatim (no `as BarcodeFormat`; `knownFormat` stays the preview choice only, lines 183/286/301); `useImportCard.ts` keeps its contract (`format: string`, `knownFormat` preview guard).
- `CardForm.tsx:38,93-104,226` -- the form schema's `barcodeFormat` is `z.string().min(1)` (not `barcodeFormatSchema`), so editing a card stored with `PDF417` saves; the format label is guarded by `isKnownBarcodeFormat` (unknown: the raw format string, never blank); the auto-detect effect and `defaultValues.barcodeFormat` behave as today (edit passes the saved format, so auto-detect is skipped).
- Read/sync paths, casts removed: `core/sync/mappers.ts:50` `barcodeFormat: row.barcode_format` (no `as BarcodeFormat`); `core/database/card-repository.ts:58` `row.barcode_format` verbatim (no cast); `shared/supabase/schemas.ts:42` `cloudBarcodeFormatSchema = z.string().min(1)` (no longer the enum: `upsertCards` filters rows through `cloudLoyaltyCardSchema`); `core/settings/importCards.ts:71-80` legacy keeps known canonicalisation (trim+uppercase, `QR_CODE` → `QR`, known enum) and returns an UNKNOWN format verbatim from the record (blank → null).
- Tests: new `core/schemas/card.test.ts` (unknown accepted verbatim, empty rejected, enum intact, `KNOWN_BARCODE_FORMATS`/`isKnownBarcodeFormat`); `features/cards/components/BarcodeRenderer.test.tsx` (known unchanged; unknown placeholder, no `toDataURL`); `core/sync/mappers.test.ts:148-151` flip `'INVALID'` to a verbatim round-trip; `shared/supabase/schemas.test.ts:112-114,208-211` flip the enum-rejection cases (accept `'PDF417'`, empty still rejected); `core/settings/importCards.test.ts` legacy unknown verbatim; `core/watch-connectivity.test.ts` unknown-format payload carries the string verbatim and no QR image.
- Read-only watch sources (unchanged, no watch edits): `targets/watch/BarcodeGenerator.swift`, `targets/watch/BarcodeFlashView.swift`, `watch-android/app/src/main/kotlin/com/iferoporefi/myloyaltycards/wear/barcode/BarcodeFormats.kt`, `core/watch-connectivity.ts:173,275` (QR pre-render only).
- No migration: `barcode_format` is `TEXT NOT NULL` (`core/database/migrations.ts:48`) and `text` in Supabase (`supabase/migrations/001_initial_schema.sql:20`), no CHECK.

## Tasks & Acceptance

**Execution:**

- [x] Sign-off -- dated note in Spec Change Log before code. Rationale: widest blast radius.
- [x] `core/schemas/card.ts`, `core/schemas/index.ts` -- literal six-member enum kept, `KNOWN_BARCODE_FORMATS` from `.options`, `isKnownBarcodeFormat()` guard, relax only the field; tests.
- [x] `features/cards/components/BarcodeRenderer.tsx`, `shared/i18n/locales/en.ts`, `it.ts` -- string prop, guard before bwip-js, placeholder (monoCode number + hint); tests. Rationale: no blank/throw.
- [x] `features/cards/components/FormatPicker.tsx`, `CardForm.tsx`, `core/sync/mappers.ts`, `core/database/card-repository.ts`, `shared/supabase/schemas.ts`, `core/settings/importCards.ts`, `features/cards/hooks/useAddCard.ts`, `useEditCard.ts`, `features/add-card/screens/CardImportScreen.tsx`, `features/add-card/hooks/useImportCard.ts` and remaining compile dependents in Code Map -- sweep, cloud schema, verbatim legacy, round-trip; no watch edits. Rationale: persistence/import/edit/cloud accept any validated non-empty format; UI pickers stay known-only.
- [x] `yarn typecheck`, `yarn lint`, `yarn format:check`, `yarn test:coverage`, `yarn wear:catalogue:check`.

**Acceptance Criteria:**

- Given `loyaltyCardSchema`, when parsing `barcodeFormat`, then a valid non-empty string is accepted, `KNOWN_BARCODE_FORMATS` is exported, `isKnownBarcodeFormat()` guards render sites, `BarcodeFormat` remains, and an imported unknown format is saved verbatim.
- Given `BarcodeRenderer` with an unknown format, when rendered, then it shows the number as large selectable text plus "Update the app to display this code" instead of throwing or blank; known formats unaffected; an update adding the format renders the existing card with no migration.
- Given the enumerated blast radius, when implemented, then each site is handled and `FormatPicker` is known-only.
- Given the watch path, when an unknown format is synced, then no QR image is sent, the watch degrades without crashing, and no watch change is needed.
- Given tests/gates, when run, then unknown save, placeholder, known formats, sync round-trip and watch payload pass; sign-off recorded first.

## Implementation Notes

- **Branch / base:** `feature/18-7-tolerate-unknown-barcode-formats`, baseline `39ef87e09029fe4162179dd13b11ea55ba586b84` (origin/main after #385).
- **Code:**
  - `core/schemas/card.ts` — `barcodeFormatSchema` left as the literal six-member `z.enum([...])`; `KNOWN_BARCODE_FORMATS = barcodeFormatSchema.options`; `isKnownBarcodeFormat(value)` guard; `loyaltyCardSchema.barcodeFormat = z.string().min(1)` (no transform). Re-exported from `core/schemas/index.ts`.
  - `features/cards/components/BarcodeRenderer.tsx` — `format: string`; `isKnownBarcodeFormat` guard before any bwip-js call (`bwipOptions` is `null` for an unknown format and `toDataURL` is never invoked); the unknown format renders the 18.3 §2.6 placeholder: the number as `TYPOGRAPHY.monoCode`, `selectable`, centred, plus `cards.barcodeRenderer.unknownFormatHint`, on the light-scheme ink/secondary (the barcode surface is white in both schemes, as `CardDetails` does); known formats unchanged.
  - `shared/i18n/locales/en.ts` / `it.ts` — `cards.barcodeRenderer.unknownFormatHint` (EN `Update the app to display this code`, IT `Aggiorna l'app per visualizzare questo codice`).
  - Sweep: `useAddCard.ts` `AddCardInput.barcodeFormat: string`; `useEditCard.ts` `EditCardInput.barcodeFormat: string`; `CardImportScreen.tsx:73` saves `card.format` verbatim (cast removed); `core/sync/mappers.ts` and `core/database/card-repository.ts` drop the `as BarcodeFormat` cast; `shared/supabase/schemas.ts` `cloudBarcodeFormatSchema = z.string().min(1)`; `core/settings/importCards.ts` legacy keeps canonicalisation for known formats and returns an unknown one verbatim (blank → null); `CardForm.tsx` form schema `z.string().min(1)` and `isKnownBarcodeFormat` label guard (raw string for unknown).
  - `shared/supabase/cards.ts` — doc comment updated: the 18.5 "unknown format makes a row refused" example is no longer true after 18.7; the filter now names genuinely invalid rows.
  - No watch edits, no migration; `FormatPicker`, `CardSetupScreen`, scanners and `catalogue/types.ts` unchanged (known-only).
- **Tests added/updated:** new `core/schemas/card.test.ts` (enum intact, `KNOWN_BARCODE_FORMATS`/`isKnownBarcodeFormat`, unknown verbatim, empty rejected); `BarcodeRenderer.test.tsx` (+3: placeholder, selectable, padded unknown); `CardForm.test.tsx` (+2: unknown label, edit saves); `CardImportScreen.test.tsx` (+1: saves verbatim); `importCards.test.ts` (+1: legacy unknown verbatim, known canonicalised); `watch-connectivity.test.ts` (+1: payload verbatim, no QR image); `mappers.test.ts` (flipped `'INVALID'` → `'PDF417'` round-trip, + empty rejected); `schemas.test.ts` (flipped enum rejection → accept `'PDF417'`, empty rejected); `cards.test.ts` (refused row is now an over-long name; +1 unknown-format row uploads).
- **Evidence (final tree):** `yarn typecheck` exit 0; `yarn lint` exit 0; `yarn format:check` exit 0; `yarn wear:catalogue:check` exit 0; `yarn test:coverage` — 249 suites / 5180 tests passed, 80% gate passes (origin/main baseline: 248 suites / 5161 tests ⇒ +19 tests, +1 suite). Targeted gate: `npx jest …BarcodeRenderer… mappers… schemas… watch-connectivity… importCards…` 8 suites / 239 tests passed; `shared/supabase/cards.test.ts` 17 passed.
- **Code review loop:** round 1 (fresh context-free reviewer, diff `18-7-r1.diff`) — **VERDICT: APPROVED**, zero findings, nothing after the verdict line.
- **QA review loop:** round 1 (fresh context-free reviewer, diff `18-7-qa1.diff`) — evidence map for every AC and I/O-matrix row (tests named per criterion, targeted run of the 10 touched/related suites: 263 tests passed), then **VERDICT: APPROVED**, nothing after the verdict line. Watch-side degradation stays the architect-verified, device-unchecked item.
- **Device check:** this host is Linux with no iOS simulator, Android emulator or Wear device, so the DEVICE CHECK could not run — the placeholder on a real device is unchecked (pending Mac/device). Its behaviour is pinned by `BarcodeRenderer.test.tsx`, `CardForm.test.tsx` and `CardImportScreen.test.tsx`.
- **Found, not fixed:**
  - `features/add-card/screens/CardSetupScreen.tsx:132` still narrows route params with `(params.barcodeFormat as BarcodeFormat) ?? 'CODE128'` — a pre-existing cast in a known-only UI entry point; a follow-up could validate with `barcodeFormatSchema` instead.
  - `BarcodeFlash` draws the placeholder inside its code box and its existing number row below it, so an unknown-format card shows the number twice on that screen; the story's scope is the renderer, the flash layout is left as it is.
  - `features/cards/hooks/useAddCard.brand.test.ts` keeps `as BarcodeFormat` casts on literals that no longer need them (test-only).

## Spec Change Log

- **2027-01-02 -- Architect review, round 1 (`bmad-agent-architect`, Winston): CHANGES_REQUESTED; sign-off withheld.** Verified against `origin/main` 39ef87e: `barcode_format` is unconstrained `TEXT`/`text` (no migration); watchOS `BarcodeGenerator.format(from:)` returns nil → placeholder, Wear `BarcodeFormats.toZxing` returns null → `UnsupportedFormat`, `core/watch-connectivity.ts:173,275` pre-renders QR only (no watch change); `core/sharing` carries `f: string` and both decoders are forward-tolerant. Five changes were asked before sign-off, all applied to the Code Map, Execution and Verification (the frozen block is untouched — the intent did not change): (1) add `CardImportScreen.tsx:73`, `useImportCard.ts` and `core/sync/mappers.test.ts:148-151` to the Code Map; (2) state the write boundary explicitly (UI pickers known-only; persistence/import/edit/cloud accept any non-empty validated string) and relax `AddCardInput`/`EditCardInput` to `string`; (3) specify `CardForm`'s form schema (`z.string().min(1)`) and label guard; (4) state that `barcodeFormatSchema` stays the literal six-member `z.enum([...])` (the Wear catalogue generator's regex and four consumers depend on it), with `KNOWN_BARCODE_FORMATS` derived from `.options`, and add `yarn wear:catalogue:check` to Verification; (5) reuse the copy of `addCard.import.unknownFormatHint` or add `cards.barcodeRenderer.unknownFormatHint` with identical EN/IT text (chosen: the latter). Also covered by the amended Code Map: no `as BarcodeFormat` at the renderer, `CardImportScreen.tsx:73`, `mappers.ts:50` or `card-repository.ts:58`; the `BarcodeRenderer` placeholder calls `isKnownBarcodeFormat` before any `toDataURL` (never an undefined `bcid`); legacy import keeps known canonicalisation and returns an unknown format verbatim.

- **2027-01-02 -- ARCHITECT SIGN-OFF (Winston, System Architect):** Verified against `origin/main` 39ef87e in the 18-7 worktree. Round 1's five findings are resolved in the amended Code Map, Execution and Verification (frozen block untouched; intent unchanged). Decisive architectural decisions the implementer must respect: `barcodeFormatSchema` stays the literal six-member `z.enum([...])`; `KNOWN_BARCODE_FORMATS` is derived from `.options`; relax ONLY `loyaltyCardSchema.barcodeFormat` to `z.string().min(1)`; `isKnownBarcodeFormat` guards the renderer before any `toDataURL`; no `as BarcodeFormat` in the swept paths; UI pickers stay known-only while persistence, import, edit and cloud accept any validated non-empty string; `CardForm`'s schema is `z.string().min(1)` with an `isKnownBarcodeFormat` label guard; legacy import keeps known canonicalisation and returns an unknown format verbatim; no watch edits and no migration; `yarn wear:catalogue:check` is in Verification. Implementation may proceed.

## Review Triage Log

## Verification

**Commands:**

- `yarn typecheck` -- expected: exit 0
- `yarn lint` -- expected: exit 0
- `yarn format:check` -- expected: exit 0
- `yarn test` -- expected: all suites pass
- `yarn test:coverage` -- expected: 80% gate passes
- `yarn wear:catalogue:check` -- expected: exit 0
- `npx jest features/cards/components/BarcodeRenderer.test.tsx core/sync/mappers.test.ts shared/supabase/schemas.test.ts core/watch-connectivity.test.ts core/settings/importCards.test.ts` -- expected: pass
