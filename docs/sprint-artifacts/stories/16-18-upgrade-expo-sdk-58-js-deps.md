---
title: 'Upgrade to Expo SDK 58 — JS dependencies and Jest preset'
type: 'chore'
created: '2026-12-26'
status: 'in-review'
baseline_commit: '1ec9e3417db4e4cbf3741bba395a9c4331caea9a'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/project-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The app is on Expo SDK 55 (`expo ^55.0.19`, `react-native 0.83.6`, `react 19.2.0`) while the current stable is SDK 58 (released 2026-10-15: React Native 0.88.2, React 19.3, iOS 27 scene lifecycle). The thread was scoped in July 2026 for SDK 57 and retargeted to SDK 58 at the Sprint 24 planning; SDK 59 is beta until early 2027. The JS half has to land first and on its own, so the native work (16.19, 16.20, 16.21) starts from a green JavaScript baseline instead of debugging both halves at once.

**Approach:** Move every dependency to SDK 58's own pins with `npx expo install expo@latest --fix`, then set by hand what that tool does not own: the Reanimated/worklets pair, the Jest preset, `StyleSheet.absoluteFill`, `newArchEnabled`, the explicit `@expo/vector-icons` dependency and the dropped `react-native-screens` exclusion. Record the test count before and after.

## Boundaries & Constraints

**Decisions:**

- **Target SDK 58** (Sprint 24 planning, 2026-12-26), not 57 and not 59.
- **Reanimated 4.7.1 + worklets 0.13.3, verified as a pair on 2026-12-26** against the published packages: `react-native-reanimated@4.7.1` declares `react-native: "0.86 - 0.88"` and `react-native-worklets: "0.13.x"`, and its `scripts/validate-react-native-version.js` accepts RN 0.88.x via `compatibility.json` (`fabric.4.7.x` lists 0.86, 0.87, 0.88). `react-native-worklets@0.13.3` declares `react-native: "0.86 - 0.88"` and its own compatibility file lists 0.86/0.87/0.88. The same check rejects the current pair: 4.2.1 + 0.7.4 do not support RN 0.88 and fail the build (Reanimated's podspec raises; worklets' Gradle check fails in preBuild).
- **`@expo/vector-icons` becomes an explicit dependency** (`^15.0.2`): `expo` no longer depends on it and 11 files import it. Migrating those imports is out of scope.
- **`expo.install.exclude` for `react-native-screens` is dropped:** Expo's SDK 58 pin is `~4.31.0`, above the 4.25.0 fix for the DecorView crash that 24.4 kept off-pin. `react-native-screens` follows Expo's pin again.
- **The Jest preset moves to `@react-native/jest-preset`** (RN 0.85+ moved it out of `react-native/jest-preset`), pinned to `0.88.2` to match the React Native version.

**Always:**

- The pins come from `expo@58.1.5`'s bundled native modules: `expo ^58.1.5`, `react`/`react-dom` 19.3.0, `react-native` 0.88.2, `expo-*` at `~58.x`, `react-native-gesture-handler ~3.3.0`, `react-native-safe-area-context ~5.11.1`, `@react-native-community/netinfo 12.0.1`, `@shopify/flash-list ~2.3.2`, `react-native-svg 15.16.0`, `lottie-react-native ~7.5.0`, `jest-expo ~58.0.18`, `react-native-web ~0.21.4`, `@types/react` at the range React Native 0.88 declares (`^19.1.1`).
- **Unchanged on purpose:** `@react-native-async-storage/async-storage` 2.2.0 (not 3.x), `@react-native-picker/picker` 2.11.4 (Expo's pin), `react-native-edge-to-edge ^1.8.1` (a `react-native-unistyles@3` peer), `react-native-unistyles ^3`.
- `StyleSheet.absoluteFillObject` → `StyleSheet.absoluteFill` at every site (today `features/cards/components/CardDetailHeader.tsx:243,247`, `features/add-card/components/ScannerOverlay.tsx:840`, and the expectation in `features/cards/components/BarcodeFlash.test.tsx:972`); `absoluteFillObject` was removed in RN 0.85.
- `newArchEnabled` is removed from `app.json` (now the default).
- Re-audit `transformIgnorePatterns` in `jest.config.js`: it lists neither `react-native-reanimated` nor `react-native-worklets` today.
- All gates green from a checkout with its own `node_modules`; the test count is recorded before and after (236 suites / 4992 tests on 2026-12-26).

**Never:**

- Migrate `@expo/vector-icons` imports to `@react-native-vector-icons/*`.
- Touch the native blockers (16.19) or Sentry (16.20): separate stories.
- Commit, push, or change `docs/sprint-artifacts/sprint-status.yaml` or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario                             | Input / State                                        | Expected Output / Behavior                               | Error Handling                                                     |
| ------------------------------------ | ---------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------ |
| Reanimated pin check                 | RN 0.88.2 + `react-native-reanimated@4.7.1`          | `validate-react-native-version.js 0.88.2` exits 0        | Exit 1 names the incompatibility; move to the 0.13.x worklets pair |
| Worklets pin check                   | RN 0.88.2 + `react-native-worklets@0.13.3`           | its validation script exits 0                            | Same message; do not widen the range by hand                       |
| Skewed pair                          | reanimated 4.7.1 with worklets 0.7.4 (or 4.2.1 kept) | Build fails (podspec raise; GradleException in preBuild) | Install the pair together                                          |
| `expo install --fix` regresses a pin | any package drifted off Expo's pin                   | `npx expo-doctor` reports the mismatch                   | Re-pin from bundledNativeModules; record any deliberate deviation  |
| Old `absoluteFillObject` left        | one reference remains                                | `yarn typecheck` fails                                   | Replace with `absoluteFill`                                        |
| Old Jest preset                      | `preset: 'react-native'` on RN 0.88                  | Jest cannot find the preset                              | Use `@react-native/jest-preset` 0.88.2                             |

</frozen-after-approval>

## Code Map

- `package.json` -- the pins; `expo.install.exclude` holds `["react-native-screens"]` today; `react-native-reanimated 4.2.1`, `react-native-worklets 0.7.4`, `react-native-screens ~4.25.2`, `jest-expo ~55.0.16`.
- `jest.config.js:8` -- `preset: 'react-native'`; `:9-11` `transformIgnorePatterns` (no reanimated/worklets entry today); `:51-57` `transform`.
- `babel.config.js:16` and `babel.config.test.js:9` -- `react-native-reanimated/plugin` stays last; in 4.7.1 it re-exports `react-native-worklets/plugin`, so the config is unchanged.
- `app.json` -- `newArchEnabled: true` (top-level); the `expo-build-properties` plugin (ios `deploymentTarget 18.0`, android `compileSdkVersion 36`/`targetSdkVersion 36`).
- `features/cards/components/CardDetailHeader.tsx:243,247`, `features/add-card/components/ScannerOverlay.tsx:840`, `features/cards/components/BarcodeFlash.test.tsx:972` -- the `absoluteFillObject` sites.
- `app/_layout.tsx` -- imports `@expo/vector-icons` at the top (representative of the 11 importers).

## Tasks & Acceptance

**Execution:**

- [x] `package.json` -- apply `npx expo install expo@latest --fix` and then the hand pins above (reanimated 4.7.1, worklets 0.13.3, screens ~4.31.0, gesture-handler ~3.3.0, safe-area-context ~5.11.1, netinfo 12.0.1, flash-list ~2.3.2, svg 15.16.0, lottie ~7.5.0, jest-expo ~58.0.18, react/react-dom 19.3.0, react-native 0.88.2, @expo/vector-icons ^15.0.2, devDependency `@react-native/jest-preset 0.88.2`); drop `expo.install.exclude`.
- [x] `jest.config.js` -- `preset: '@react-native/jest-preset'`; add `react-native-reanimated` and `react-native-worklets` to `transformIgnorePatterns` if the suite needs it -- rationale: the preset move and the transform audit are in the acceptance criteria.
- [x] `app.json` -- remove `newArchEnabled` -- it is the default.
- [x] `features/cards/components/CardDetailHeader.tsx`, `features/add-card/components/ScannerOverlay.tsx`, `features/cards/components/BarcodeFlash.test.tsx` -- `absoluteFillObject` to `absoluteFill`.
- [x] `yarn.lock` -- refresh -- lockfile must match the pins.
- [x] run `npx expo-doctor` and record its output (the `expo.install.exclude` removal and `@expo/vector-icons` should clear).

**Acceptance Criteria:**

- Given the pinned `package.json`, when `yarn install` runs on a fresh checkout, then the Reanimated and worklets validation scripts both exit 0 against React Native 0.88.2.
- Given the upgraded dependencies, when `yarn typecheck`, `yarn lint`, `yarn format:check`, `yarn test` and `yarn test:coverage` run, then all pass and the test count is recorded against the 236 suites / 4992 tests baseline.
- Given the new preset, when `yarn test` runs, then Jest starts on `@react-native/jest-preset` 0.88.2.
- Given `app.json`, when `npx expo config --type public` runs, then `newArchEnabled` is absent and the build properties plugin is still present.
- Given `npx expo-doctor`, when it checks the project, then no pin mismatch is reported.

## Implementation Notes

- **Pins applied (all via yarn; `npx expo install expo@latest --fix` exits with `spawn yarnpkg ENOENT` in this environment, so the exact list `npx expo install --check` printed was installed by hand):** `expo ^58.1.5`, `react`/`react-dom` 19.3.0, `react-native` 0.88.2, `react-native-reanimated` 4.7.1, `react-native-worklets` 0.13.3, `react-native-screens ~4.31.0` (exclusion dropped), `react-native-gesture-handler ~3.3.0`, `react-native-safe-area-context ~5.11.1`, `@react-native-community/netinfo 12.0.1`, `@shopify/flash-list ~2.3.2`, `react-native-svg 15.16.0`, `lottie-react-native ~7.5.0`, `jest-expo ~58.0.18`, `@expo/vector-icons ^15.0.2`, all `expo-*` at their SDK 58 pins; devDeps `@react-native/jest-preset 0.88.2`, `jest ~30.5.2`, `typescript ~6.0.3`, `@types/jest 30.0.0`, `@types/react ~19.3.0`, `@babel/core ^7.29.7`, `react-test-renderer 19.3.0` (RNTL's peer check requires it to equal react). `expo.install.exclude` removed.
- **`app.json`:** `newArchEnabled` removed; `ios.minimumOsVersion` also removed (SDK 58's config schema no longer allows it; `expo-build-properties` already pins `ios.deploymentTarget 18.0`). `npx expo config --type public` shows `deploymentTarget: '18.0'` and no `newArchEnabled`.
- **Babel:** reanimated 4.7's plugin is `react-native-worklets/plugin` (the old path is a shim) — updated in `babel.config.js`, `babel.config.test.js` and `.storybook/main.ts`.
- **Jest:** preset `@react-native/jest-preset`; `testEnvironment: 'jsdom'` removed (the preset's `jest/setup.js` defines `window` on the global, which throws `Cannot redefine property: window` under jsdom — the preset's own `react-native-env` is used); `moduleNameMapper` gains `^react-native/unstable-internals-do-not-use$` because `expo-asset` imports that exports-only subpath and the preset's generic `^react-native($|/.*)` mapper rewrites it to a non-existent file.
- **`jest.setup.js`:** minimal `globalThis.expo` stub (`EventEmitter`, `NativeModule`, `SharedObject`, `SharedRef`, `modules.ExpoAsset.downloadAsync`) — SDK 58's `expo-modules-core` reads it at import time and the RN preset never installs it (the native runtime does); suites importing `expo-status-bar` hit `expo`'s `Expo.fx` → `expo-asset`.
- **TypeScript 6.0.3:** `tsconfig.json` gains `ignoreDeprecations: "6.0"` (the `baseUrl` deprecation is an error in TS 6) and `types: ["jest", "node"]` (TS 6 no longer auto-includes every `@types` package). Type fix-ups for RN 0.88's new ref types: `TextInput` → `TextInputInstance` (auth screens, `PasswordInput`, `TextField`, `SearchBar`, `CardSetupScreen`), `ScrollView` → `ScrollViewInstance` (`FormScreen`), `BackHandler` handlers now take a `HardwareBackPressEvent` (tests use a local `{ type, timeStamp }` type — the type is not exported from `react-native`), RNTL helper params `{ props: { style?: unknown } }`, `StyleSheet.flatten(... as never)` in tests, `css.d.ts` for the Storybook `*.css` import.
- **Test adaptations (behaviour-neutral):** `test/landing-store-badges.test.ts` builds its DOM with `jsdom`'s `JSDOM` instead of the jsdom test environment (same 3 assertions); `app.config.test.ts` expects `sanitizedName('Cardì') === 'Cardi'` (`@expo/config-plugins` 58 keeps the base letter — the old `Card` trap is gone upstream); the CardForm Story 22.6 test wraps each `fireEvent.changeText` in `await act(async () => …)` because React 19.3 defers react-hook-form's async resolver update outside `fireEvent`'s act.
- **expo-camera 58 reworded its Android mount-error message:** `Camera component could not be rendered` is gone; the new one is `Camera could not be started, it may be unavailable or in use by another app: <exception>`. Updated together (the `verify-native-strings` gate now passes with 4 strings): `classifyMountError` in `ScannerOverlay.tsx` (the `in-use` prefix, checked before the generic `Camera could not be started`), its test case, and `scripts/verify-native-strings.mjs`.
- **Storybook (Chromatic):** react-native-svg 15.16's web build imports `@react-native/assets-registry/registry`, a package React Native 0.88 no longer ships — `.storybook/main.ts` aliases it to `.storybook/mocks/assets-registry.ts` (`getAssetByID` → `undefined`, the unregistered-asset answer); `yarn build-storybook` passes locally.
- **watchOS tests workflow:** Jest 30 removed `--testPathPattern` for `--testPathPatterns` — `.github/workflows/watchos-tests.yml` updated (the watch tests themselves are macOS-only; locally the `generate-catalogue` suite needs `xcrun swift`).
- **Test count:** on the parent commit `1ec9e34` (after Story 16.16) the suite is already **238 suites / 4996 tests**; this story adds no test files and leaves the count unchanged (the frozen spec's 236 / 4992 baseline predates 16.16). All green (`yarn test`, 147s); `yarn test:coverage` thresholds hold (97.57 % stmts / 93.06 % branches / 93.49 % funcs / 97.91 % lines); `yarn typecheck`, `yarn lint`, `yarn format:check` exit 0; reanimated and worklets validation scripts against RN 0.88.2 exit 0.
- **`transformIgnorePatterns` audit (spec task):** audited and left unchanged — `react-native-reanimated` and `react-native-worklets` are both `jest.mock()`ed in `jest.setup.js` (~lines 357 and 598), so no untransformed import of either reaches Jest; add them only if a real (unmocked) import is introduced.
- **`npx expo-doctor`:** 17/20 — the dependency-pin check reports one deliberate deviation: `@sentry/react-native` stays at `~7.11.0` because the frozen Never list keeps Sentry to 16.20 (it had been bumped to `~8.28.1` with the SDK 58 pin list and was reverted at code review). Flagged to ifero: the "no pin mismatch" AC cannot hold until 16.20 lands, unless the deviation is instead silenced with `expo.install.exclude` or 16.20 goes first. The other two warnings (`chromatic`/`storybook` script names collide with `node_modules/.bin`, and React Native Directory metadata for `react-native-edge-to-edge`, `wear-data-layer`, `react-native-image-code-scanner`) are pre-existing (also reported against `main` on SDK 55).
- **Review loops (bmad-build custom):** device check skipped — no app surface runs on this Linux host (native builds verified in CI). **Code review loop — round 1 (2026-12-27): `VERDICT: CHANGES_REQUESTED`**, 4 findings, all fixed: (1) `@sentry/react-native` reverted `~8.28.1` → `~7.11.0` (frozen Never: Sentry belongs to 16.20) — deviation recorded above; (2) `jsdom ^26.1.0` and `@types/jsdom ^21.1.7` added to devDependencies (the landing-badge suite imports `jsdom` directly and was relying on hoisting); (3) the test-count bullet reworded (238 / 4996 unchanged vs parent `1ec9e34`); (4) the `transformIgnorePatterns` audit bullet added. After the fixes: `yarn typecheck` exit 0, `npx jest test/landing-store-badges.test.ts features/cards/components/CardTile.test.tsx` → 59 tests pass. Diff rewritten; round 2 launched.
- **Code review loop — round 2 (2026-12-27): `VERDICT: CHANGES_REQUESTED`**, 2 findings, both verified true and fixed: (1) `app.config.ts`'s `resolveAppName` docstring and one test title still described the SDK 55 `sanitizedName` trap as current — rewritten for SDK 58 (both forms fold to `Cardi`; the NFD form is kept for the pinned runtime shape); (2) stale "jsdom environment" wording in `jest.config.js` (lucide mapper), `jest.setup.js` (×2) and `CardDetails.brightness.test.tsx` — reworded to the React Native Jest environment. Diff rewritten; round 3 launched.
- **Code review loop — round 3 (2026-12-27): `VERDICT: CHANGES_REQUESTED`**, 1 finding, verified true and fixed: the docstring still quoted the SDK 55 `[\W_]+`-first pipeline as if it were current; it now quotes @expo/config-plugins 58.0.15's real pipeline (`/[^\p{L}\p{N}]+/gu`, `NFKD`, `/\p{M}+/gu`, slugify → toAsciiIdentifier) and says the Unicode-aware strip is why `ì` survives to the fold. Diff rewritten; round 4 launched.
- **Code review loop — round 4 (2026-12-27): `VERDICT: APPROVED`** — code review loop converged; QA review loop round 1 launched.
- **QA review loop — round 1 (2026-12-27): `VERDICT: APPROVED`** — every I/O-matrix row and AC mapped to its evidence (validators vs RN 0.88.2, jest suites, typecheck/lint/format, expo config/doctor output); the `@sentry/react-native` pin deviation is the recorded one (owned by 16.20, flagged to ifero); native builds stay pending on a Mac. Both loops converged.
- **Not run here:** native builds (Xcode/Android) — 16.19/16.20/16.21 own the native half.

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**

- `node node_modules/react-native-reanimated/scripts/validate-react-native-version.js 0.88.2` -- expected: exit 0
- `node node_modules/react-native-worklets/scripts/validate-react-native-version.js 0.88.2` -- expected: exit 0
- `npx expo-doctor` -- expected: no dependency mismatch
- `yarn typecheck` -- expected: exit 0
- `yarn lint` -- expected: exit 0
- `yarn format:check` -- expected: exit 0
- `yarn test` -- expected: all suites pass; count recorded
- `yarn test:coverage` -- expected: thresholds hold
