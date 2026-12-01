---
baseline_commit: '717a8bae23476f4347d580c5ed79dfdd34a3384a'
title: 'The Android AdHoc build inherits the runner image JDK, so a runner-image bump broke every native Android build'
type: 'fix'
created: '2026-11-30'
status: 'review'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/cicd.md'
---

# Story 16.61: The Android AdHoc build inherits the runner image's JDK, so a runner-image bump broke every native Android build

Status: review

Epic: 16 — Platform & Tech Debt

> **⚠️ THE FAILURE NAMES NOTHING.** Gradle reports
> `Execution failed for task ':react-native-nitro-modules:configureCMakeRelWithDebInfo[arm64-v8a]'`
> and then prints exactly one line of explanation:
> `WARNING: A restricted method in java.lang.System has been called`. There is no CMake error, no
> NDK error, no "unsupported Java version", no mention of the JDK anywhere in the log. The step
> that fails is the _first_ CMake configure — before a single source file is compiled — so the
> build looks like a native-toolchain problem. It is not.
>
> **⚠️ THE TRIGGER IS OUTSIDE THE REPOSITORY.** No dependency, no Gradle file, no workflow, no
> source file changed between the last green run and the first red one. The GitHub-hosted
> `ubuntu-latest` image changed under the repo, and with it the _default_ JVM.
>
> **⚠️ THIS IS NOT THE CATALOGUE PR's FAULT.** The first red run is `da43fab` (14 Nov), eight days
> before the catalogue landed. The failure is byte-identical on both. Reading it as "the 16 brands
> broke the Android build" sends the fix in exactly the wrong direction.

## Story

As a maintainer of the Android release pipeline,
I want the AdHoc build to use the JDK the rest of the Android pipeline is validated against,
so that a runner-image bump cannot silently turn every native Android build red with an error
that names neither the cause nor the fix.

## Story context

Found 2026-11-30, when the `Android AdHoc Build` workflow went red on `main` after the catalogue
merge and the failure was traced back further than the merge.

### The evidence: the only variable that changed is the JVM

The `Android AdHoc Build` workflow, `android-release.yml`, is byte-identical across the last
green run and all three red ones. `git diff 87b0808..da43fab -- .github/workflows/android-release.yml`
is empty. The Gradle wrapper, the Gradle version, the NDK and CMake are identical too:

| run              | commit    | kernel             | image          | **JVM**            | outcome  |
| ---------------- | --------- | ------------------ | -------------- | ------------------ | -------- |
| `87b0808` 9 Nov  | `87b0808` | `7.0.0-1017-azure` | `ubuntu-24.04` | `Temurin 17.0.21`  | **pass** |
| `da43fab` 14 Nov | `da43fab` | `7.0.0-1019-azure` | `ubuntu-26.04` | `Temurin 25.0.5`   | **fail** |
| `8c9d90b` 25 Nov | `8c9d90b` | `7.0.0-1020-azure` | `ubuntu-26.04` | `Temurin 25.0.5`   | **fail** |
| `717a8ba` 30 Nov | `717a8ba` | `7.0.0-1020-azure` | `ubuntu-26.04` | `Temurin 25.0.5.1` | **fail** |

Everything else is held constant, verified from the run logs themselves:

- Gradle: `gradle-9.0.0-bin.zip` in all four runs.
- NDK: `27.1.12297006` (and `27.0.12077973`) in all four runs.
- CMake: `3.22.1` in all four runs.
- Failing tasks, identical in all three failures:
  `:react-native-nitro-modules:configureCMakeRelWithDebInfo[arm64-v8a]` and
  `:react-native-worklets:configureCMakeRelWithDebInfo[arm64-v8a]`.

### The controls: the same image, the same commit, a different JDK

Two controls, both on `ubuntu-26.04`, both green, both with JDK 17 pinned:

**(a) The same commit.** `wear-os-build.yml` runs on the same `ubuntu-latest` image and, on the
**same commit** `717a8ba`, it passes:

- `CI — Wear OS build` on `717a8ba` → **success**, image `ubuntu-26.04`, `java-version: 17`.
- `Android AdHoc Build` on `717a8ba` → **failure**, image `ubuntu-26.04`, **no JDK pin**.

The image is the same. The commit is the same. The JDK is the only difference, and it is the
difference between green and red.

**(b) The same phone APK, on the same image, six days before the fix.** The Nightly's Android
job builds the _same_ phone artifact through the _same_ nine native modules — and it pins
JDK 17. Nightly run `45806499154` (26 Nov, job `139887169606`):

- image `ubuntu-26.04`, `java-version: 17`
- `BUILD SUCCESSFUL` in the log
- **the same nine modules** reached the CMake configure step — `app`, `expo-modules-core`,
  `expo-updates`, `react-native-gesture-handler`, `react-native-nitro-modules`,
  `react-native-reanimated`, `react-native-screens`, `react-native-unistyles`,
  `react-native-worklets` — including the two that were failing
- **0** `configureCMakeRelWithDebInfo` failures, **0** "restricted method" warnings

So on the very image that was failing, the same native graph compiled cleanly with JDK 17 and
failed with JDK 25.

### Why the workflow was exposed

`android-release.yml` is the **only** Android workflow in the repository that does not pin the
JDK:

| workflow                      | JDK                           |
| ----------------------------- | ----------------------------- |
| `android-release.yml`         | **none — inherits the image** |
| `beta-releases.yml`           | `temurin` `17`                |
| `nightly-builds.yml`          | `temurin` `17`                |
| `phone-wear-module-tests.yml` | `temurin` `17`                |
| `store-upload.yml`            | `temurin` `17`                |
| `wear-os-build.yml`           | `temurin` `17`                |

Every sibling already pins JDK 17, each with a comment saying why ("AGP 9.3 requires JDK 17 as a
minimum… Pin it rather than inheriting the runner image's default"). That quote names
`watch-android`'s plugin version — the phone app runs AGP 8.12.0 — but the requirement is the same
one, JDK 17. This one job was simply missed, so it took whatever the image shipped — silently, and
without a warning.

### What upstream says

Gradle 9.0.0's own compatibility matrix, for the exact Gradle version this project uses:

> A JVM version between 17 and 24 is required to execute Gradle. **JVM 25 and later versions are
> not yet supported.**

and the Java-compatibility table lists Java 25 as `N/A` for both "Support for toolchains" and
"Support for running Gradle".
— [Gradle 9.0.0 Compatibility Matrix](https://docs.gradle.org/9.0.0/userguide/compatibility.html)

JDK 25 is the first release that warns on `System.load` of native libraries
([JEP 472: Restricted method warnings for native library access](https://openjdk.org/jeps/472)),
which is where the log's otherwise-meaningless `A restricted method in java.lang.System has been
called` line comes from: it is a _symptom_ of the unsupported JDK, not the cause. Gradle 9.0.0's
`native-platform` jar carries no `Enable-Native-Access` manifest attribute, so the warning is
emitted on the native-library load Gradle performs.

Android Gradle Plugin has the same floor. The phone app runs AGP **8.12.0** (React Native 0.83's
template, `node_modules/react-native/gradle/libs.versions.toml`), whose compatibility table lists
**JDK 17 as both the minimum and the default**:
— [AGP 8.12.0 release notes](https://developer.android.com/build/releases/agp-8-12-0-release-notes)

### What actually fails, and why it looks like a CMake failure

**The build never reaches CMake.** The task named `configureCMakeRelWithDebInfo` is really "run
Prefab, then configure CMake": AGP's `GeneratePrefabPackagesKt` forks a **separate JVM** to run
the Prefab CLI, and that CLI's bundled JNA calls `System.load`. Under JDK 25 that call is a
restricted method ([JEP 472](https://openjdk.org/jeps/472)), so the forked JVM writes four
warning lines to **stderr** — and AGP's stderr parser matches every stderr line against a
catch-all `".*" -> ErrorMatchBehavior(Unrecognized)`, which calls `error(...)` and throws.

So the four warning lines become the exception, and the **first** of them is the message:

```
WARNING: A restricted method in java.lang.System has been called
```

That is why there is no CMake error, no NDK error, and nothing that names the JDK. The `find_package(fbjni)`
lines in the two modules' `CMakeLists.txt` are a red herring: they never execute.

This is Google's own tracked bug — [issue 469503601, "Prefab invocation fails when using JDK
25"](https://issuetracker.google.com/issues/469503601) — with the identical stack trace and the
identical task name. The fix adds `--enable-native-access=ALL-UNNAMED` to the Prefab
subprocess (AGP `// b/469503601`); it is present in AGP **≥ 9.1.0** and **absent in 8.12.0**, the
phone app's plugin version.

### Why the phone build is the one that breaks

`react-native-nitro-modules` and `react-native-worklets` are two of the modules with
`prefab true` and an `externalNativeBuild`; the Prefab step runs for each, so each one fails.
The Wear OS project (`watch-android/`) is a separate Gradle project without those modules, which
is why the Wear job stays green on the same broken image.

## Acceptance criteria

- [x] **AC1 — The failing job is identified precisely.** The red workflow is `Android AdHoc Build`
      (`.github/workflows/android-release.yml`), and the failing step is `Run Fastlane (Android
AdHoc)`.
- [x] **AC2 — The root cause is established with a controlled comparison, not a correlation.**
      Two controls, both on `ubuntu-26.04`: the `CI — Wear OS build` run of the same commit
      `717a8ba` pins JDK 17 and passes while the AdHoc run of that commit inherits JDK 25 and
      fails; and the Nightly's Android job (run `45806499154`, 26 Nov) builds the _same_ phone
      APK through the _same_ nine native modules on the same image with JDK 17 and succeeds with
      zero CMake failures and zero "restricted method" warnings. The workflow file, Gradle
      version, NDK and CMake are unchanged across the last green run and all three red ones.
- [x] **AC3 — The JDK is pinned to 17** in `android-release.yml`, with
      `actions/setup-java@v5`, `distribution: temurin`, `java-version: '17'`, matching the five
      sibling Android workflows exactly.
- [x] **AC4 — The pin carries the reason**, so the next person who deletes it can see why it was
      there — the same convention the sibling workflows follow.
- [x] **AC5 — The build is verified green** on the runner image that was failing, with the
      workflow's own step list reading `success` end to end.
- [x] **AC6 — The CI documentation stays true.** `docs/cicd.md` records the JDK the AdHoc job
      runs on, next to the toolchain it already lists for the job.

## The fix

Add the JDK pin to `android-release.yml`, immediately after the Node setup and before
`yarn install`, so the pinned JDK is on `PATH` for every later step — the prebuild, the Gradle
provisioning and the Fastlane build alike:

```yaml
- name: Set up JDK 17
  uses: actions/setup-java@v5
  with:
    distribution: temurin
    java-version: '17'
```

### What this deliberately does not do

- **It does not raise the JDK.** Moving to 21 or 24 would be a separate change with its own
  validation: AGP 8.12 (the phone app's plugin) lists JDK 17 as its minimum and its default, the
  bundled NDK is validated against JDK 17, the app compiles to Java 17 bytecode
  (`sourceCompatibility`/`targetCompatibility` = `JavaVersion.VERSION_17` in the React Native Gradle
  plugin), and the phone build's native half has to keep working for the RC, the nightly and the
  store upload too. Pinning 17 restores the state every sibling workflow is already validated in.
- **It does not pin `runs-on`.** `ubuntu-latest` is the correct choice for a workflow that should
  track the image; pinning the image would hide the next image bump rather than survive it. The
  JDK pin is the narrow fix: it pins the one thing the image changed and the build depends on.
- **It does not touch the app's source, the catalogue or the native projects.** Nothing in the
  repository is wrong; the environment was.

## Verification

**The failing workflow, re-run on the same image that was failing — green.**

`Android AdHoc Build` dispatch run `46456289157`, on commit `8b42399`, image `ubuntu-26.04`:

|                                                                       | before (`717a8ba`, on `main`) | after (`8b42399`, this branch)             |
| --------------------------------------------------------------------- | ----------------------------- | ------------------------------------------ |
| image                                                                 | `ubuntu-26.04`                | `ubuntu-26.04`                             |
| JVM                                                                   | `Temurin 25.0.5.1`            | **`Temurin 17.0.21.1`**                    |
| `:react-native-nitro-modules:configureCMakeRelWithDebInfo[arm64-v8a]` | **FAILED**                    | **success**                                |
| `:react-native-worklets:configureCMakeRelWithDebInfo[arm64-v8a]`      | **FAILED**                    | **success**                                |
| `Run Fastlane (Android AdHoc)`                                        | failure                       | **success**                                |
| "A restricted method in java.lang.System has been called"             | 12 occurrences                | **0**                                      |
| APK artifact                                                          | none                          | `Cardi-android-adhoc-46456289157`, 71.8 MB |

Nine modules reached the CMake configure step and every one succeeded — `app`,
`expo-modules-core`, `expo-updates`, `react-native-gesture-handler`,
`react-native-nitro-modules`, `react-native-reanimated`, `react-native-screens`,
`react-native-unistyles`, `react-native-worklets` — including the two that had been failing, and
`BUILD SUCCESSFUL` is in the log.

The repo gates, all green:

- `yarn format:check`, `yarn typecheck`, `yarn lint` — green (no source change).
- `yarn check:story-catalogue-sync` — `232 catalogue section(s) ↔ 232 tracker key(s)`.
- The pre-push hook — typecheck, tokens, icons, frames, Wear catalogue, build-path filters, lint,
  native patches, native strings, format, tests: all passed.
- PR #319's own CI: `Quality gates (lint, typecheck, test, coverage)`,
  `Quality gates (fastlane release helpers)` and `check` — 3/3 pass.
