---
baseline_commit: '4bbfcbd1cd08640a3a80b08f6614744ee6cb8aac'
title: 'The onboarding follow-ups: a sheet that names itself wrong in Italian, a version that never moves with the native module, and two stale comments'
type: 'chore'
created: '2026-11-25'
status: 'backlog'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/project-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 22.10 (onboarding on the Cardì frames) left fourteen items behind. Eight were open at triage; four of them moved to Story 16-65, and the most serious is the release one: the story added `lottie-react-native`, a native module, while `app.json` pins `runtimeVersion.policy` to `appVersion` and `version` is `1.0.0`. Any OTA built from that commit would target 1.0.0 binaries that do not have the native module -- so **no OTA may be published from `main` until the version moves**. That is a standing hazard, not a cosmetic mismatch.

The rest are accessibility and documentation defects in the shared primitives the onboarding screens use: the shared sheet's Italian announcements produce "Lingua aperto", and two comments cite a component that no longer exists. (The carousel's announcement, role and reduce-motion items and `ModeOptionCard`'s doubled full stop -- #281 items 3, 4, 5 and 9 -- moved to Story 16-65 on 2026-12-02, ifero's decision.)

**Approach:** The release hazard first, because it blocks a whole channel. Then the remaining accessibility items: the sheet's Italian announcements and its focus restore. The documentation items last.

**Decisions (pending ifero's approval):**

- **`expo.version` moves before any OTA is published from `main`.** The version bump is a release decision with a tag implication, so it is paired with the release story rather than done silently.
- **The shared sheet's announcements are reworded**, so the Italian reads correctly with any sheet's name.

## Boundaries & Constraints

**Always:** The onboarding screens' visual design is unchanged -- the frames are the reference. Every string moves to `en.ts` and `it.ts` together. The accessibility fixes use the platform's own mechanisms (`accessibilityLiveRegion` / `AccessibilityInfo.announce` / `accessibilityRole`).

**Never:** Change `app.json`'s `runtimeVersion.policy` -- the policy is a release decision, and only the version moves. Publish an OTA, a tag or a release from this story. Change the onboarding drawings or the Lottie files. Touch the watch. Commit, push, or change sprint-status.yaml or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario                        | Input / State                                                                   | Expected Output / Behavior                             | Error Handling                                         |
| ------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------ |
| An OTA is published from `main` | `app.json` still says `version: 1.0.0` with `runtimeVersion.policy: appVersion` | The publish is blocked, or the version has moved first | The hazard is recorded in the story and in the tracker |
| Sheet opened in Italian         | A sheet with a noun label is opened                                             | The announcement reads correctly, e.g. "Lingua aperta" | N/A                                                    |
| Comments                        | The source is read                                                              | No comment cites a component that does not exist       | N/A                                                    |

</frozen-after-approval>

## Code Map

- `app.json:5` -- `"version": "1.0.0"`; `:213-215` -- `"runtimeVersion": { "policy": "appVersion" }`; `:216-218` -- the `updates.url`. `package.json:94` -- `"lottie-react-native": "~7.3.4"`, the native module Story 22.10 added.
- `shared/i18n/locales/it.ts:284-285` -- `expandedAccessibilityValue: 'aperto', collapsedAccessibilityValue: 'chiuso'`; `:297-298` -- `openedAnnouncement: '{{label}} aperto', closedAnnouncement: '{{label}} chiuso'`. Applied to a label that is already a noun, the result is "Lingua aperto".
- `shared/components/ui/BottomSheet.tsx` -- the shared sheet; `grep -n "AccessibilityFocus\|focus"` returns nothing, so the sheet moves no screen-reader focus when it closes.
- `app/_layout.tsx:165-170` -- the welcome screen's `animation: 'fade'`; `:115` -- `router.replace('/welcome');` -- the gate that shows Home's header and spinner through the fade.
- `docs/design/cardi/lottie/README.md:49` -- _"`lottie-react-native` is not installed yet."_, while `package.json:94` lists it.
- `shared/components/launch/AppLaunchScreen.tsx:144` -- \*"Both props, per FannedCardIllustration. _/"_; `shared/components/launch/AppLaunchScreen.test.tsx:192` -- the same. `grep -rn "FannedCardIllustration" shared/` finds only these two comments.
- `features/cards/screens/HomeScreen.test.tsx:124-126` -- `jest.mock('@/features/onboarding', () => ({ OnboardingOverlay: () => null }));`, while `features/onboarding/index.ts` exports `WelcomeScreen`, `ModeSelectionScreen`, `FeatureHighlightsScreen`, `ModeOptionCard`, `HighlightSlide`, `PaginationDots`, `useModeSelection`, `useHighlightPagination`, `TOTAL_HIGHLIGHT_SLIDES` -- and no `OnboardingOverlay`.
- `docs/design/cardi/frames/cardi-auth-frames.html:349-381` -- the hand-built mark in the auth frames; `docs/design/cardi/stitch-prompts-auth.txt:45` -- the stock glyphs (see also `16-50`, which records the same as the auth design sources).
- Do not change: the onboarding drawings, the Lottie files in `assets/animations/onboarding/`, `app.json`'s `runtimeVersion.policy`.

## Tasks & Acceptance

**Execution:**

- [ ] `app.json` -- the version moves off `1.0.0` **before any OTA is published from `main`**, so the runtimeVersion the OTA targets is one that has the `lottie-react-native` native module. The tag implication is recorded, and the release story (24.7) is told.
- [ ] `shared/i18n/locales/it.ts:297-298` (and the English pair) -- the sheet announcements read correctly with any sheet's name; the announcement for a noun label is not a bare "aperto".
- [ ] `shared/components/ui/BottomSheet.tsx` -- screen-reader focus returns to the trigger when the sheet closes, for every sheet.
- [ ] `app/_layout.tsx` -- the welcome transition does not show Home's header and spinner through the fade (the root gate's animation, or the header's visibility while the gate is up).
- [ ] `docs/design/cardi/lottie/README.md:49` -- the README says the module is installed, with the dev-build requirement it carries.
- [ ] `shared/components/launch/AppLaunchScreen.tsx:144`, `AppLaunchScreen.test.tsx:192` -- the two comments stop citing `FannedCardIllustration`.
- [ ] `features/cards/screens/HomeScreen.test.tsx:124-126` -- the mock matches the real `features/onboarding` exports.
- [ ] `yarn lint`, `yarn typecheck`, `yarn test` -- green.

**Acceptance Criteria:**

- Given `app.json`, when it is read, then the version is one that an OTA can safely target -- no OTA built from the current commit targets a 1.0.0 binary.
- Given a sheet with a noun label opened in Italian, when it is announced, then the announcement is correct Italian.
- Given any sheet closes, when the screen reader's focus is restored, then it lands on the control that opened it.
- Given `grep` for `FannedCardIllustration` and `OnboardingOverlay`, when it runs, then neither names anything that does not exist.

## Design Notes

The release hazard is the one item here that is not cosmetic, and it is easy to miss because the failure is silent: an OTA that targets a binary without the native module renders a missing view, and how badly depends on the build. The version bump is small, but the decision it implies -- which release carries the onboarding animations -- is not, so it is paired with the release story rather than done in passing.

The sheet's announcements are reworded so they fit the label they are attached to.

The shared sheet is the widest-reaching of these, because every sheet in the app uses it. Fixing the focus restore there fixes it everywhere.

## Implementation Notes

- **Moved to Story 16-65 (2026-12-02, ifero):** #281 items 3 (carousel announcement and its "adjustable" role), 4 (`ModeOptionCard`'s doubled full stop), 5 (highlight titles as headings) and 9 (Reduce Motion on Next), with their matrix rows, tasks and acceptance criteria. See `docs/sprint-artifacts/stories/16-65-a11y-voiceover-voice-control-gaps.md`.
- Source issue: #281 (all items). The story records its own list under **Implementation Notes -> Found, not
  fixed** in `docs/sprint-artifacts/stories/22-10-onboarding.md`.
- Item 6 (the sheet's Italian announcements) and item 7 (the largest-text-size items) overlap with
  `16-50-triage-design-system-followups.md`; the shared primitive changes live here, and the design-system
  document changes live there.
- The onboarding Lottie files are in `assets/animations/onboarding/` (nine files, added in `f888a3c chore(design):
add onboarding Lottie animations and their generator (#278)`), and `assets/animations/` is in
  `.prettierignore`.
- `docs/design/cardi/lottie/README.md` documents the generator's constraints (one shape layer per file, no
  masks, mattes, expressions, images or text) -- the "not installed" sentence at `:49` is the only stale part.
- The onboarding Design canvas item (the mark at the old 34-in-100 size) is an **external Figma asset** and
  cannot be verified or changed from this repository. It is recorded here as a known split between the
  repository's Lottie and the design canvas, and it needs ifero's hand.
- The `OnboardingOverlay` mock is harmless at runtime (the module is mocked, so the missing export never
  matters), but it misleads: a reader sees an export that does not exist and assumes one should.
- `app/_layout.tsx`'s welcome fade and the root gate are the "Home's header and spinner show through
  Welcome's fade-in for about 0.4 s" item. The fix is in the transition, not in the header.

## Spec Change Log

- **2026-12-02 — scope renegotiated by ifero.** #281 items 3, 4, 5 and 9 (the carousel's announcement and "adjustable" role, `ModeOptionCard`'s doubled full stop, the highlight titles as headings, Reduce Motion on Next) moved to Story 16-65, which needed them to claim the Accessibility Nutrition Labels. Their matrix rows, tasks, acceptance criteria, Code Map entries and manual check were removed from this spec, and the Problem and Approach reworded to match. KEEP: everything else in the frozen block is unchanged.

## Review Triage Log

## Verification

**Commands:**

- `yarn typecheck` -- expected: no errors
- `yarn lint` -- expected: no errors
- `yarn format:check` -- expected: clean
- `yarn test` -- expected: all suites pass

**Manual checks (if no CLI):**

- On an iOS simulator with VoiceOver: open a sheet and confirm the focus returns to the control that opened it.
- In Italian: open the language sheet and confirm the announcement reads correctly.
