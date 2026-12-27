---
title: 'Migrate @sentry/react-native v7 → v8'
type: 'chore'
created: '2026-12-26'
status: 'in-review'
baseline_commit: 'd21efcdd283cee427d95f30d7052bb8f6dfdfb73'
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

- [x] `package.json:72` -- `~8.28.1` + `yarn.lock`; `npx expo install --check`.
- [x] `metro.config.js` -- byte-compare v7/v8 `getSentryExpoConfig`; confirm no edit. (Not byte-identical in 8.28.1 — additive changes, call compatible; see notes.)
- [x] `app/_layout.tsx:616` -- gate `Sentry.wrap` on `!__DEV__`, comment #6514.
- [x] Release workflows -- keep env guard; verify `sentry.gradle.kts` and iOS phase.
- [ ] Staging/release build with token -- symbolicated test-crash event; update `docs/cicd.md:372-416` if changed. (needs CI/Mac; `docs/cicd.md` updated for `sentry.gradle.kts`)

**Acceptance Criteria:**

- Given the SDK 58 tree, when `npx expo install --check` runs, then `~8.28.1` is aligned and no exclude exists.
- Given `metro.config.js` unchanged, when loaded and bundled, then `getSentryExpoConfig` behaves as v7.
- Given a release build, when it runs with or without `SENTRY_AUTH_TOKEN`, then upload is skipped without a token and runs with one (Android applies `sentry.gradle.kts`).
- Given a release/staging build with a token, when a JS error is thrown, then it is symbolicated in `andrea-pacino/react-native`.
- Given dev mode, when a file is saved, then Fast Refresh keeps state; release still wraps with `Sentry.wrap` (#6514 recorded).

## Implementation Notes

### What changed

- `package.json` + `yarn.lock` — `@sentry/react-native` `~7.11.0` → `~8.28.1` (8.28.1 installed). No `expo.install.exclude` entry added; `npx expo install --check` → `Dependencies are up to date`.
- `app/_layout.tsx` — `export default __DEV__ ? RootLayout : Sentry.wrap(RootLayout);` with a #6514 comment (Fast Refresh remount on RN 0.85+/React 19.2); `initSentry()` already sets `enabled: !__DEV__` (`core/observability/sentry.ts:271`).
- `docs/cicd.md` — the Android `adhoc` row now names the plugin's `sentry.gradle.kts` (v8 ships the Kotlin DSL; `withSentryAndroid` writes the `apply from` for it).
- `metro.config.js` — untouched.

### metro.config.js comparison (corrects the refinement note)

The spec's Implementation Notes say v7/v8 `getSentryExpoConfig` is byte-identical. That held for 8.20.0; against the installed 8.28.1 the tarballs differ (`dist/js/tools/metroconfig.js` and `.d.ts`): 8.28.1 adds `checkSentryExpoNativeProject(projectRoot)`, `withSentryFeedbackResolver`, `withSentryExcludeServerOnlyResolver`, `optionsFile`, `autoWrapExpoRouterErrorBoundary`, and extra `annotateReactComponents` options — all additive and defaulted. `getSentryExpoConfig(projectRoot, options)` keeps its signature and the default call behaves as before, so `metro.config.js` needs no change (verified: `require('@sentry/react-native/metro')` re-exports `dist/js/tools/metroconfig`, which exports `getSentryExpoConfig`).

### Native wiring verified by prebuild (Linux host)

- `CI=1 npx expo prebuild --clean --platform android --no-install` → exit 0; `android/app/build.gradle:84` applies `sentry.gradle.kts`; `node_modules/@sentry/react-native/sentry.gradle.kts:61` honours `SENTRY_DISABLE_AUTO_UPLOAD` (`!= "true"`), so the release workflows' env guard still works.
- `CI=1 npx expo prebuild --clean --platform ios --no-install` → exit 0; the bundle phase runs `scripts/sentry-xcode.sh` from the package.
- Release workflows keep `SENTRY_DISABLE_AUTO_UPLOAD` (set from `SENTRY_AUTH_TOKEN` presence) — unchanged.

### Evidence

- `yarn typecheck`, `yarn lint`, `yarn format:check` → exit 0; `npx jest core/observability test/root-layout` → 7 suites / 81 tests; full `yarn test` → 4996 tests passed.

### Review loops

- **Code review loop — round 1 (2026-12-27): `VERDICT: APPROVED`** — pin matches `bundledNativeModules.json`, no exclude, `metro.config.js` untouched, `__DEV__` gate + #6514 comment in place, native wiring (`sentry.gradle.kts`, `sentry-xcode.sh`, env guard) verified, `docs/cicd.md` accurate. Code review loop converged; QA review loop round 1 launched.
- **QA review loop — round 1 (2026-12-27): `VERDICT: APPROVED`** — every I/O-matrix row and AC mapped to its evidence (expo install --check, prebuild-applied `sentry.gradle.kts`/`sentry-xcode.sh`, env-guard checks, jest subsets, full suite); symbolicated-event and Fast Refresh checks remain pending CI/Mac/device as recorded. Both loops converged.

### Pending

- Staging/release build with `SENTRY_AUTH_TOKEN` and a symbolicated test-crash event in `andrea-pacino/react-native`: needs CI/Mac; not runnable on this Linux host.
- Dev Fast Refresh state survival (#6514) is a device/Metro check: pending a Mac/device.

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**

- `yarn typecheck && yarn lint && yarn format:check && yarn test` -- expected: exit 0, all suites pass
- `npx expo install --check` -- expected: no Sentry version mismatch
- `npx expo prebuild --clean --platform android` -- expected: exit 0; build applies `sentry.gradle.kts`
- Release/staging build with `SENTRY_AUTH_TOKEN` -- expected: symbolicated event in `andrea-pacino/react-native`
