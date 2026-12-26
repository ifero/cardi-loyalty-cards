---
title: 'Adopt the FormatJS Intl polyfill and enforce it via lint'
type: 'chore'
created: '2026-12-26'
status: 'draft'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/project-context.md'
  - '{project-root}/docs/sprint-artifacts/stories/16-15-fix-relative-time-hermes-intl-crash.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Hermes on iOS ships a partial `Intl`; 16.15 shipped a green Node/Jest build that crashed fatally on `Intl.RelativeTimeFormat`. SDK 58 makes Hermes v1 the default engine (16.18-16.21), so the safety net lands first.

**Approach:** Add the four FormatJS packages, load them in dependency order with `/polyfill-force` from one module imported first in `app/_layout.tsx`, ban other `Intl.*` APIs in lint, add runtime/lint-guard tests, verify Italian output on real iOS Hermes and record bundle-size delta. Leave `relative-time.ts` untouched.

## Boundaries & Constraints

**Decisions:**

- npm versions 2026-12-26: `@formatjs/intl-getcanonicallocales@4.0.2`, `intl-locale@5.6.1`, `intl-pluralrules@8.0.0`, `intl-relativetimeformat@13.0.7` (each exposes `./polyfill-force.js`; last two `./locale-data/*`). Entry: `app/_layout.tsx` (`package.json:4` main `expo-router/entry`; no `index.js`).

**Always:**

- `/polyfill-force` imports in order: `getcanonicallocales`, `locale`, `pluralrules` + `locale-data/en` + `locale-data/it`, `relativetimeformat` + `locale-data/en` + `locale-data/it`; no world dataset/other locales. Polyfill import is line 1 of `app/_layout.tsx`, before `@/shared/i18n` (`:3`); guard test asserts `Intl.RelativeTimeFormat`/`Intl.PluralRules` defined and correct Italian output for `-5, 'minute'`.
- `no-restricted-properties` fails `Intl` APIs outside the polyfill set (`ListFormat`, `DisplayNames`, `Segmenter`, `DurationFormat`, `NumberFormat`, `DateTimeFormat`, `Collator`, ...) pointing here; prove fail-then-pass.
- Existing `relative-time` EN/IT tests stay green; no copy change; grep audit clean.

**Never:**

- Edit `core/utils/relative-time.ts` or user strings without an approved Open Question; add more polyfills/locales; bump Expo/React Native/React pins (16.18 owns SDK 58 deps).
- Commit, push, or change `docs/sprint-artifacts/sprint-status.yaml` or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario       | Input / State                           | Expected Output / Behavior                         | Error Handling |
| -------------- | --------------------------------------- | -------------------------------------------------- | -------------- |
| Polyfill first | Real iOS Hermes boot; entry import runs | Italian `RelativeTimeFormat(-5, 'minute')` correct | No `TypeError` |
| Import removed | Guard test without polyfill import      | CI fails: APIs undefined / Italian assertion fails | Test failure   |
| Banned API     | Line uses `new Intl.ListFormat()`       | `yarn lint` fails with story-pointing message      | Lint error     |

</frozen-after-approval>

## Open Questions

- MIGRATE_RELATIVE_TIME — options: KEEP_16_15 (no copy change; forward-only polyfill; epic default) / MIGRATE (`relative-time.ts` uses `Intl.RelativeTimeFormat`; EN copy changes e.g. `5 min ago` → `5 minutes ago`, `Just now`/`Never` need special-casing; explicit UX-copy sign-off required).

## Code Map

- `app/_layout.tsx:1-3` -- root entry; add polyfill import line 1. `shared/i18n/index.ts:13,68` -- i18next init, loads after.
- `shared/i18n/intl-polyfill.ts` (new) -- `/polyfill-force` chain + `en`/`it` data; `shared/i18n/intl-polyfill.test.ts` guard.
- `core/utils/relative-time.ts:1-41` -- untouched; `core/utils/relative-time.test.ts` green.
- `eslint.config.mjs:156-164` -- add rule; `test/typography-lint-guard.test.ts:1-13` ESLint-subprocess precedent; `jest.config.js:54-70` coverage.

## Tasks & Acceptance

**Execution:**

- [ ] `package.json`, `yarn.lock` -- add the four `@formatjs` packages.
- [ ] `shared/i18n/intl-polyfill.ts`, `shared/i18n/intl-polyfill.test.ts` -- ordered imports/data; guard asserts APIs and Italian output.
- [ ] `app/_layout.tsx` -- import polyfill first. Rationale: before any `Intl` consumer.
- [ ] `eslint.config.mjs`, `test/intl-polyfill-lint-guard.test.ts` -- ban other `Intl.*`; subprocess proves fail/pass.
- [ ] Real iOS Hermes build -- verify Italian output, record bundle-size delta/method. Rationale: Jest-on-Node cannot prove Hermes.
- [ ] `grep -rn 'Intl\.' app core shared features` plus `yarn lint`, `yarn typecheck`, `yarn format:check`, `yarn test:coverage`.

**Acceptance Criteria:**

- Given a real iOS Hermes build, when `new Intl.RelativeTimeFormat('it', { numeric: 'always' }).format(-5, 'minute')` runs, then it returns the correct Italian string and the bundle-size delta is recorded.
- Given a file using a not-yet-polyfilled `Intl.*` API, when `yarn lint` runs, then it fails pointing to this story; removing the line passes.
- Given the polyfill entry import is removed, when the guard test runs, then CI fails because the APIs are undefined.
- Given existing `relative-time` EN/IT tests, when `yarn test` runs, then they stay green with no copy change unless the Open Question is approved.
- Given all gates, when run, then they pass and the grep audit finds no unguarded `Intl` consumer.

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
- `npx jest shared/i18n/intl-polyfill.test.ts test/intl-polyfill-lint-guard.test.ts` -- expected: pass

**Manual checks (if no CLI):**

- Real iOS Hermes build: Italian output and bundle-size delta recorded.
