---
title: 'SDK 58 CI and on-device release validation'
type: 'chore'
created: '2026-12-26'
status: 'in-review'
baseline_commit: 'c7a27788c35ee04c6fe3fdf34aba4dfcad8303f9'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/project-context.md'
  - '{project-root}/docs/cicd.md'
  - '{project-root}/docs/sprint-artifacts/stories/16-15-fix-relative-time-hermes-intl-crash.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The SDK 58 thread needs whole-thread gates: cache salts still say `sdk55`; expo-sqlite postinstall must resolve against ~58.0.20; Fastlane three-identity signing runs on apple-targets v5's generation; Hermes v1 is default after a fatal Intl crash (16.15); and its Android memory regression with Reanimated must be measured.

**Approach:** Move `sdk55` → `sdk58` in every caching workflow; re-verify the postinstall, Fastlane build, Hermes v1 Intl on real iOS and Android memory; run one on-device RC pass on the final tree.

## Boundaries & Constraints

**Decisions:**

- Salt workflows move together: `ci-quality-gates.yml`, `watchos-tests.yml`, `chromatic.yml` (chromatic was missed in July).
- `useHermesV1: false` is the documented rollback lever, unused here; it also needs hermes-compiler 0.15.0 via `resolutions` and `buildReactNativeFromSource: true` (`pluginConfig.js:614-631`).
- `app.json:181-182` pins compile/target 36; RN 0.88.2 wants `compileSdk = 37`, `targetSdk = 36`: set compile 37, keep target 36.

**Always:**

- Final tree only (after 16-16, 16-18, 16-19, 16-20, 18-10); record raw evidence; mark unavailable checks not-checked.

**Never:**

- Add or change the Intl polyfill (16-16), or waive a gate without evidence.
- Re-enable `node_modules` caching or use a salt other than `sdk58`.
- Change release lanes/tracks or privacy/Sentry configuration.
- Commit, push, or change `docs/sprint-artifacts/sprint-status.yaml` or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario                | Input / State                           | Expected Output / Behavior                                                                         | Error Handling                              |
| ----------------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| expo-sqlite postinstall | Clean install, ~58.0.20                 | `vendor/sqlite3/` files present; `ios/sqlite3.c` and `.h` restored                                 | Absent dirs exit 0 (`:16-17`); assert files |
| Fastlane identities     | AdHoc/App Store build                   | match + signing for app, `.watch`, `.watch.widget`; `CODE_SIGN_ENTITLEMENTS` under `ios/.targets/` | Missing profile → `UI.user_error!`          |
| Hermes v1 Intl          | Real iOS release build + 16-16 polyfill | `RelativeTimeFormat`/`PluralRules` work; `it` `format(-5, 'minute')` = `5 minuti fa`               | Missing API or crash fails                  |

</frozen-after-approval>

## Code Map

- `.github/workflows/ci-quality-gates.yml:59-61`, `watchos-tests.yml:146-148`, `chromatic.yml:93-95` -- `sdk55` keys; `watchos-tests.yml:172-175` -- prebuild + watch build.
- `scripts/ensure-expo-sqlite-vendor-files.mjs:11-28` -- copies to `ios/` (`package.json:9,47,60`); `fastlane/Fastfile:3-8,32-54` -- three ids, `apply_distribution_signing`; `fastlane/Appfile:1`.
- `app.json:174-185` -- build properties; `app.json:14` -- `minimumOsVersion: 18.0`; `app/_layout.tsx:1-6` -- 16-16 polyfill entry; `docs/cicd.md:545-566`.

## Tasks & Acceptance

**Execution:**

- [x] `ci-quality-gates.yml:59-61`, `watchos-tests.yml:146-148`, `chromatic.yml:93-95` -- `sdk55` → `sdk58`.
- [x] `scripts/ensure-expo-sqlite-vendor-files.mjs` -- confirm expo-sqlite ~58.0.20 layout in a clean install; update if moved. (Layout matches; nothing moved.)
- [x] `app.json:181-182` -- `compileSdkVersion` 37, `targetSdkVersion` 36.
- [ ] `fastlane/Fastfile` -- `yarn test:fastlane`, prebuild, `bundle exec fastlane ios adhoc`; three identities signed. (Ruby/bundler absent on this Linux host; CI's fastlane gate runs on the PR; `fastlane ios adhoc` needs a Mac.)
- [ ] Real iOS release build (Hermes v1 + 16-16 polyfill) -- exercise `Intl.RelativeTimeFormat`/`PluralRules`, record output; document `useHermesV1: false` in `docs/cicd.md`. (Docs done; the on-device run needs a Mac/device.)
- [ ] Android release build + RC pass -- record `dumpsys meminfo` PSS/delta; check watch + complication, scanner, offline cold start, sync, OTA, Sentry symbolication, edge-to-edge. (Needs devices; 18-10 skipped by ifero, so the final tree carries no universal links.)

**Acceptance Criteria:**

- Given the SDK 58 tree, when CI runs, then all three workflows carry `sdk58` and no `sdk55`.
- Given a clean install with expo-sqlite ~58.0.20, when postinstall runs, then it exits 0 and vendored files exist.
- Given a Fastlane AdHoc/App Store build, when signing runs, then match and signing resolve for app, `.watch`, `.watch.widget`.
- Given a real iOS Hermes v1 release build, when `Intl` is exercised, then `RelativeTimeFormat`/`PluralRules` return `5 minuti fa` without crashing.
- Given a release Android build, when memory is measured, then PSS and delta are recorded in Implementation Notes.
- Given the final tree, when the RC pass runs, then every item passes or is recorded not-checked.

## Implementation Notes

### What changed

- `.github/workflows/ci-quality-gates.yml`, `watchos-tests.yml`, `chromatic.yml` — yarn cache keys and restore-keys `yarn-sdk55-` → `yarn-sdk58-` (all three move together; no `sdk55` left in `.github/workflows/`).
- `app.json` — `android.buildProperties`: `compileSdkVersion` 36 → 37, `targetSdkVersion` stays 36. Verified after `expo prebuild --platform android`: `android/gradle.properties` carries `android.compileSdkVersion=37` / `android.targetSdkVersion=36`.
- `docs/cicd.md` — new **Hermes (JS engine)** section: SDK 58 defaults to Hermes v1, the 16-16 polyfill covers `Intl`, and the documented (unused) rollback lever: `expo-build-properties` `useHermesV1: false` on iOS and Android + `buildReactNativeFromSource: true` + `"resolutions": { "hermes-compiler": "0.15.0" }`, read at `expo-build-properties/build/pluginConfig.js:614-631` (which throws if either prerequisite is missing).
- `scripts/ensure-expo-sqlite-vendor-files.mjs` — unchanged: expo-sqlite 58.0.20 still ships `vendor/sqlite3/{sqlite3.c,sqlite3.h}` and `ios/`; after a clean `yarn install` both `node_modules/expo-sqlite/ios/sqlite3.c` and `sqlite3.h` exist.
- `test/store-platform-requirements.test.ts` — the Android SDK-level test now expects `compileSdkVersion: 37` with `targetSdkVersion: 36` (was 36/36); title updated accordingly.

### Evidence

- `npx expo install --check` → `Dependencies are up to date`.
- `yarn typecheck`, `yarn lint`, `yarn format:check` → exit 0.
- `yarn test` → 238 suites / 4996 tests passed.
- `CI=1 npx expo prebuild --clean --platform android --no-install` → exit 0, gradle properties as above.
- `yarn test:fastlane` → **not runnable on this host** (`bundle: not found`; no Ruby toolchain here); the CI quality-gates check runs the fastlane helpers on the PR.

### Review loops

- **Code review loop — round 1 (2026-12-27): `VERDICT: APPROVED`** — cache salts `sdk58` in all three workflows, `compileSdkVersion 37`/`targetSdkVersion 36` plus the updated pin test, the Hermes section checked against the installed `expo-build-properties` (`pluginConfig.js:614-632`), expo-sqlite layout confirmed, pending items recorded. Code review loop converged; QA review loop round 1 launched.
- **QA review loop — round 1 (2026-12-27): `VERDICT: APPROVED`** — every matrix row and AC mapped to evidence (no `sdk55` in workflows, the three cache keys use `yarn-sdk58-`, expo-sqlite postinstall script restores the two files and exits 0, the SDK-level pin test fails on reversion, `check:native-patches` and prettier clean); the Mac/device items and the 18-10 skip remain recorded pending. Both loops converged.

### Pending (needs a Mac / devices / CI)

- `fastlane ios adhoc` with three signed identities (`app`, `.watch`, `.watch.widget`, `CODE_SIGN_ENTITLEMENTS` under `ios/.targets/`) — Mac + match repo.
- Real iOS Hermes v1 release build: exercise `Intl.RelativeTimeFormat` / `PluralRules` (`it` `format(-5, 'minute')` → `5 minuti fa`).
- Android release build: `dumpsys meminfo` PSS/delta (Reanimated + Hermes v1), plus the on-device RC checklist (watch + complication, scanner, offline cold start, sync, OTA, Sentry symbolication, edge-to-edge).
- **18-10 skipped:** ifero said "Salta 18_10" (2026-12-27), so the final tree carries no universal-links/App-Links entitlement and no `.well-known/` files; the final-tree RC pass runs without them.

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**

- `yarn typecheck && yarn lint && yarn format:check && yarn test` -- expected: exit 0, all suites pass
- `yarn check:native-patches && yarn test:fastlane` -- expected: exit 0
- `npx expo install --check` -- expected: no SDK 58 mismatches
- `npx expo prebuild --clean --platform ios && bundle exec fastlane ios adhoc` -- expected: exit 0, three identities signed
- On-device: Hermes v1 Intl output, `dumpsys meminfo`, RC checklist -- expected: recorded
