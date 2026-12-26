---
title: 'Migrate @sentry/react-native v7 → v8'
type: 'chore'
created: '2026-12-26'
status: 'ready-for-dev'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/project-context.md'
  - '{project-root}/docs/cicd.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The app pins `@sentry/react-native ~7.11.0` (`package.json:72`). 7.x is abandoned (2026-02-12), needs Metro internals at top level (fixed in 8.8.0), and lacks RN 0.88.2 support; crash reporting and symbol upload must keep working.

**Approach:** Move to `~8.28.1`, SDK 58's bundled pin (floor 8.15.1 kept), with no `expo.install.exclude`; confirm `metro.config.js` unchanged, re-prove CI symbol upload, record the `Sentry.wrap` decision.

## Boundaries & Constraints

**Decisions:**

- Pin `~8.28.1` (SDK 58's pin; npm 8.41.0 unused; floor 8.15.1 met). No `expo.install.exclude`: `bundledNativeModules.json` pins `~8.28.1`, `package.json:167-173` keeps only `react-native-screens`, and `npx expo install --check` settles it; if resolution falls outside the range, fix the pin.
- Gate `Sentry.wrap` to release: `app/_layout.tsx:616` becomes `export default __DEV__ ? RootLayout : Sentry.wrap(RootLayout)` with a #6514 comment (Fast Refresh remount, RN 0.85+/React 19.2); `initSentry()` already sets `enabled: !__DEV__` (`core/observability/sentry.ts:271`).
- Keep `SENTRY_DISABLE_AUTO_UPLOAD` in release workflows: it keys off `SENTRY_AUTH_TOKEN` at build time, unlike static `disableAutoUpload`.

**Always:**

- Leave `metro.config.js` untouched (record the byte-comparison); record native wiring and the symbolicated event id.

**Never:**

- Edit `metro.config.js` (`getSentryExpoConfig` is unchanged).
- Add a Sentry `expo.install.exclude`, pin below 8.15.1, move to 9.x, or change PII scrubbing/privacy disclosures.
- Commit, push, or change `docs/sprint-artifacts/sprint-status.yaml` or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario               | Input / State                | Expected Output / Behavior                                                                                 | Error Handling                                          |
| ---------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| SDK 58 tree            | `~8.28.1`; `metro.config.js` | `expo install --check` aligned, no exclude; config loads with SVG transformer                              | Mismatch → fix pin; load error fails gate               |
| Release build          | Token absent / present       | Android applies `sentry.gradle.kts`, iOS phase present; absent skips upload, token uploads                 | Missing token never fails; upload failure fails the job |
| Dev / release / Sentry | Dev save; release with token | Dev unwrapped, state survives; release wraps; thrown JS error symbolicated in `andrea-pacino/react-native` | Unsymbolicated event fails the AC                       |

</frozen-after-approval>

## Code Map

- `package.json:72` (`~7.11.0` → `~8.28.1`) and `:167-173` (`expo.install.exclude`, leave `react-native-screens`); `metro.config.js:3-5` -- `getSentryExpoConfig(__dirname)`, confirmation only.
- `app/_layout.tsx:5,63,616` -- import, `initSentry()`, `Sentry.wrap`; `core/observability/sentry.ts:265-282` -- `enabled: !__DEV__` (`:271`); `app.json:187-194` -- plugin options.
- `.github/workflows/beta-releases.yml:93-101`, `ios-release.yml:136-149`, `store-upload.yml:105-113`, `nightly-builds.yml:252-260` -- `SENTRY_DISABLE_AUTO_UPLOAD`; `docs/cicd.md:372-416`.

## Tasks & Acceptance

**Execution:**

- [ ] `package.json:72` -- `~8.28.1` + `yarn.lock`; `npx expo install --check`.
- [ ] `metro.config.js` -- byte-compare v7/v8 `getSentryExpoConfig`; confirm no edit.
- [ ] `app/_layout.tsx:616` -- gate `Sentry.wrap` on `!__DEV__`, comment #6514.
- [ ] Release workflows -- keep env guard; verify `sentry.gradle.kts` and iOS phase.
- [ ] Staging/release build with token -- symbolicated test-crash event; update `docs/cicd.md:372-416` if changed.

**Acceptance Criteria:**

- Given the SDK 58 tree, when `npx expo install --check` runs, then `~8.28.1` is aligned and no exclude exists.
- Given `metro.config.js` unchanged, when loaded and bundled, then `getSentryExpoConfig` behaves as v7.
- Given a release build, when it runs with or without `SENTRY_AUTH_TOKEN`, then upload is skipped without a token and runs with one (Android applies `sentry.gradle.kts`).
- Given a release/staging build with a token, when a JS error is thrown, then it is symbolicated in `andrea-pacino/react-native`.
- Given dev mode, when a file is saved, then Fast Refresh keeps state; release still wraps with `Sentry.wrap` (#6514 recorded).

## Implementation Notes

- v8.28.1: `metro.js` re-exports `dist/js/tools/metroconfig`; ships `sentry.gradle` and `.kts`; `withSentryAndroid.js` migrates the reference and accepts `disableAutoUpload`; kts expects `sentry-android-core 8.57.0`. SDK 58 pin: `expo@58.1.5/bundledNativeModules.json`; #6514 open.

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**

- `yarn typecheck && yarn lint && yarn format:check && yarn test` -- expected: exit 0, all suites pass
- `npx expo install --check` -- expected: no Sentry version mismatch
- `npx expo prebuild --clean --platform android` -- expected: exit 0; build applies `sentry.gradle.kts`
- Release/staging build with `SENTRY_AUTH_TOKEN` -- expected: symbolicated event in `andrea-pacino/react-native`
