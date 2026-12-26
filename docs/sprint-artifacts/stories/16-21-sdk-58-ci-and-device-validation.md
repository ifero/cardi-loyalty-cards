---
title: 'SDK 58 CI and on-device release validation'
type: 'chore'
created: '2026-12-26'
status: 'ready-for-dev'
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

- [ ] `ci-quality-gates.yml:59-61`, `watchos-tests.yml:146-148`, `chromatic.yml:93-95` -- `sdk55` → `sdk58`.
- [ ] `scripts/ensure-expo-sqlite-vendor-files.mjs` -- confirm expo-sqlite ~58.0.20 layout in a clean install; update if moved.
- [ ] `app.json:181-182` -- `compileSdkVersion` 37, `targetSdkVersion` 36.
- [ ] `fastlane/Fastfile` -- `yarn test:fastlane`, prebuild, `bundle exec fastlane ios adhoc`; three identities signed.
- [ ] Real iOS release build (Hermes v1 + 16-16 polyfill) -- exercise `Intl.RelativeTimeFormat`/`PluralRules`, record output; document `useHermesV1: false` in `docs/cicd.md`.
- [ ] Android release build + RC pass -- record `dumpsys meminfo` PSS/delta; check watch + complication, scanner, offline cold start, sync, OTA, Sentry symbolication, edge-to-edge.

**Acceptance Criteria:**

- Given the SDK 58 tree, when CI runs, then all three workflows carry `sdk58` and no `sdk55`.
- Given a clean install with expo-sqlite ~58.0.20, when postinstall runs, then it exits 0 and vendored files exist.
- Given a Fastlane AdHoc/App Store build, when signing runs, then match and signing resolve for app, `.watch`, `.watch.widget`.
- Given a real iOS Hermes v1 release build, when `Intl` is exercised, then `RelativeTimeFormat`/`PluralRules` return `5 minuti fa` without crashing.
- Given a release Android build, when memory is measured, then PSS and delta are recorded in Implementation Notes.
- Given the final tree, when the RC pass runs, then every item passes or is recorded not-checked.

## Implementation Notes

- expo-sqlite 58.0.20 layout matches; the script exits 0 early if dirs vanish (`:16-17`), so assert files. RN 0.88.2 min iOS 15.1; Xcode 26.4+; Node 24.x meets 24.3.

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**

- `yarn typecheck && yarn lint && yarn format:check && yarn test` -- expected: exit 0, all suites pass
- `yarn check:native-patches && yarn test:fastlane` -- expected: exit 0
- `npx expo install --check` -- expected: no SDK 58 mismatches
- `npx expo prebuild --clean --platform ios && bundle exec fastlane ios adhoc` -- expected: exit 0, three identities signed
- On-device: Hermes v1 Intl output, `dumpsys meminfo`, RC checklist -- expected: recorded
