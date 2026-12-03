---
baseline_commit: '9c22fcf064aaa23a4bbf73ea520f8b596d5dac6d'
title: 'Close the VoiceOver, Voice Control and Reduce Motion gaps that block the Accessibility Nutrition Labels'
type: 'bugfix'
created: '2026-12-02'
status: 'in-review'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/project-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** App Store Connect's Accessibility Nutrition Labels let an app claim a feature only when every common task works with it. The 2026-12-02 audit found small gaps that stand between Cardì and an honest claim:

- The watch complication's mark carries no spoken name.
- The "Send Reset Code" button's spoken name differs from its visible words, which breaks Voice Control's "Tap <name>".
- The onboarding highlights carousel has four problems. It claims an "adjustable" role it does not support, announces nothing when its page changes, has titles that are not headings, and still animates Next under Reduce Motion.
- `ModeOptionCard`'s spoken name reads a doubled full stop.
- The watch card list animates a sort change even under Reduce Motion.

**Approach:** Each gap gets the smallest fix with the platform's own accessibility API, plus a test that would fail without it. Nothing visible changes. Larger Text is Story 16-66.

**Decisions (ifero, 2026-12-02):**

- Larger Text was split out to 16-66.
- This story takes #281 items 3, 4, 5 and 9 from Story 16-54. 16-54 keeps the rest.

## Boundaries & Constraints

**Always:**

- The visual design is unchanged.
- Every new or changed string lands in `en` and `it` together: `shared/i18n/locales/{en,it}.ts` for the phone, and each target's `{en,it}.lproj/Localizable.strings` for the watch.
- Use the platform mechanisms:
  - Phone: `accessibilityRole`, `AccessibilityInfo.announceForAccessibility`, and `useReducedMotion` from `react-native-reanimated`, as `OnboardingAnimation.tsx:67` does.
  - Watch: `.accessibilityLabel`, `.accessibilityHidden`, and `@Environment(\.accessibilityReduceMotion)`, as `BarcodePagerView.swift:78` does.
- A spoken name begins with, or equals, the visible text (WCAG 2.5.3).

**Never:**

- Change layouts, colours, font sizes or the onboarding drawings.
- Touch 16-54's remaining items: the version bump, the sheet's Italian announcements, sheet focus restore, the welcome fade, stale comments and the mock.
- Do any Larger Text work.
- Commit, push, or change sprint-status.yaml or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario                               | Input / State                                                              | Expected Output / Behavior                                                                                                     | Error Handling                                          |
| -------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| Complication naming a card             | VoiceOver focuses the corner, rectangular or inline family with a top card | One element, read as "Loyalty card: <name>" ("Carta fedeltà: <name>")                                                          | N/A                                                     |
| Complication with no card, or circular | VoiceOver focuses it                                                       | Read as "Open Cardì" ("Apri Cardì"), never as an unlabelled image                                                              | N/A                                                     |
| Send Reset Code                        | VoiceOver or Voice Control on Forgot Password                              | The spoken name is the visible text, in both locales                                                                           | N/A                                                     |
| Carousel focused                       | VoiceOver reaches the highlights carousel                                  | No "adjustable" role or swipe hint is claimed                                                                                  | N/A                                                     |
| Carousel page change                   | Next is tapped, or a swipe settles on a new page                           | "<title>, page N of 3" is announced, once per change and never on mount                                                        | A swipe that settles on the same page announces nothing |
| Highlight title                        | The page is read top to bottom                                             | The title is announced as a heading                                                                                            | N/A                                                     |
| Reduce Motion, carousel                | Reduce Motion on, Next tapped                                              | The page changes without an animated scroll                                                                                    | N/A                                                     |
| Recommended mode card                  | The recommended card is focused                                            | Title, subtitle and "Recommended option" separated by exactly one full stop each, whatever the subtitle's trailing punctuation | N/A                                                     |
| Reduce Motion, watch sort              | Reduce Motion on, sort mode changed                                        | The list reorders without animation; it still animates with Reduce Motion off                                                  | N/A                                                     |

</frozen-after-approval>

## Code Map

- `targets/watch-widget/WatchComplicationWidget.swift`:
  - `WatchComplicationEntryView.body` (~:141) is the single place to give every family one combined spoken name.
  - `entry.topCardName` is nil when there is no card.
  - `namesCard` is false for circular, so circular never names a card even when one exists.
  - Strings are read through `WatchWidgetL10n.string(...)`. Reuse `watch.widget.complication.inline.open` for "Open Cardì".
- `targets/watch-widget/{en,it}.lproj/Localizable.strings`: add the new widget-bundle key `watch.widget.complication.accessibility.card_format`.
- `targets/watch/{en,it}.lproj/Localizable.strings:20/:18`: `watch.complication.accessibility.card_format` sits in the app bundle, which the widget cannot read. Nothing uses it, so delete it.
- `targets/watch/__tests__/watch-complication-contract.test.ts`: tests that read the Swift source through `withoutComments`. Extend it here.
- `targets/watch/CardListView.swift:644`: `.animation(.default, value: sortMode)`. The struct already has `@Environment` properties at ~:575.
- `targets/watch/__tests__/watch-layout-contract.test.ts`: the place for a Swift-source assertion on the sort animation gate.
- `features/auth/ForgotPasswordScreen.tsx:126-127`: `primaryAction.accessibilityLabel: t('auth.accessibility.sendResetCode')` overrides the visible `auth.forgotPassword.sendResetCode`. Drop the override.
- `shared/i18n/locales/en.ts:375` and `it.ts:380`: delete `auth.accessibility.sendResetCode` once it is unused.
- `features/onboarding/screens/FeatureHighlightsScreen.tsx`:
  - :113 is the animated `scrollToIndex`.
  - :156-159 is the container with the `adjustable` role and the swipe hint.
  - `currentIndex` comes from `useHighlightPagination`, and `slides[i].title` is each page's title.
  - `onScrollToIndexFailed` and `onMomentumScrollEnd` both call `goTo`.
- `onboarding.highlights.swipeAccessibilityHint` (en.ts:101 and it.ts:102) is used only at :159, so delete it. Add the `pageAnnouncement` key in en and it.
- `features/onboarding/components/HighlightSlide.tsx:44`: the title `Text` takes `accessibilityRole="header"`, as `WelcomeScreen.tsx:104` does.
- `features/onboarding/components/ModeOptionCard.tsx:78`: the label template. `recommendedAccessibilitySuffix` (en.ts:84 and it.ts:85) starts with `'. '`.
- Co-located tests to extend: `FeatureHighlightsScreen.test.tsx`, `HighlightSlide.test.tsx`, `ModeOptionCard.test.tsx` and `ForgotPasswordScreen.test.tsx`.
- `docs/sprint-artifacts/stories/16-54-triage-onboarding-followups.md` (the orchestrator edits it, not the implementer): remove the moved items and point to 16-65.

## Tasks & Acceptance

**Execution:**

- [x] `targets/watch-widget/WatchComplicationWidget.swift` and both widget `Localizable.strings`: give the entry view one spoken label per the matrix. Circular always says "Open Cardì". Remove the dead app-bundle key from `targets/watch/{en,it}.lproj`. Extend `watch-complication-contract.test.ts`.
- [x] `targets/watch/CardListView.swift`: gate the sort animation on `accessibilityReduceMotion`, and assert the gate in `watch-layout-contract.test.ts`.
- [x] `features/auth/ForgotPasswordScreen.tsx` and the locales: the spoken name equals the visible label. Delete the unused key and update `ForgotPasswordScreen.test.tsx`.
- [x] `features/onboarding/screens/FeatureHighlightsScreen.tsx` and the locales:
  - drop the role and the hint;
  - announce page changes per the matrix;
  - make Next skip the animated scroll under Reduce Motion;
  - add tests for each.
- [x] `features/onboarding/components/HighlightSlide.tsx`: add the header role and a test.
- [x] `features/onboarding/components/ModeOptionCard.tsx` and the locales: one full stop per separator. Add tests with and without a trailing full stop, in both locales.

**Acceptance Criteria:**

- Given the i18n parity checks, when they run, then the `en` and `it` key sets still match.
- Given `yarn test`, `yarn typecheck`, `yarn lint` and `yarn format:check`, when they run, then all pass.

## Implementation Notes

- **Spoken mode-card name.** `joinSpokenSentences` (exported from `ModeOptionCard.tsx`) trims each part, drops empty ones and adds a full stop only where a part does not already end a sentence. Both `recommendedAccessibilitySuffix` strings lost their leading `'. '` to match. The key name is unchanged.
- **Carousel announcement.** A ref holds the last page announced, so nothing is said on mount or when a swipe or a momentum end settles on the page already announced.
- **Complication.** The label sits on `WatchComplicationEntryView.body` with `.accessibilityElement(children: .ignore)`. The Italian string now carries the accent ("Carta fedeltà"). The deleted app-bundle copy read "fedelta".

### Found, not fixed

- **The watch's spoken-name and Reduce Motion logic is pinned only by Swift source-text contract tests.** `spokenName` in `WatchComplicationWidget.swift` and the sort-animation gate in `CardListView.swift` run under no test: the widget extension has no Swift test target, and `watch-ios/Tests` does not reach it. Settling it needs a widget test target, or a pure helper that `watch-ios/Tests` can run.
- **VoiceOver may cut off or double the page announcement on a device.** When Next turns into "Let's go!" on the last page, or after VoiceOver's own three-finger page scroll, the announcement may be interrupted or repeated. Only a VoiceOver run on a real iPhone can settle it. If it happens, `announceForAccessibilityWithOptions(msg, { queue: true })` is the candidate fix.

### Device check (2026-12-02)

- **Build.** Release build of this branch: `expo prebuild` and `pod install`, with `EXUpdatesEnabled` off so the embedded JS runs, then `xcodebuild` with `-configuration Release` for the simulator. The phone and watch apps both built.
- **iPhone 17 Pro Max simulator (iOS 26.4), English, fresh install each run:**
  - Welcome → mode selection → highlights → Next, in dark with Reduce Motion off. With Reduce Motion off, Next slides and the drawing plays.
  - The same path in light with Reduce Motion on. Next changes page with no slide, and the drawing rests: the screen had settled 0.8 s after the tap.
  - Sign In → Forgot Password, in light and dark.
  - Every screen looks the same as before. Screenshots are in the session's `tool-results` folder, outside the repository.
- **Apple Watch Ultra 3 simulator:** the Release watch app installs and launches on the empty card list, which is unchanged.
- **Unchecked on the simulator:**
  - VoiceOver output: the page announcements, the heading role, the complication label. The simulator has no VoiceOver.
  - Voice Control "Tap Send Reset Code".
  - The watch sort animation with and without Reduce Motion, which needs synced cards.
  - The complication on a face.

  Each is pinned by its Jest or Swift-source contract test, and each needs ifero's pass on a device.

### Review loops

- Code review, round 1 (Sonnet): `VERDICT: APPROVED`.
- QA review, round 1 (Sonnet), every matrix row and acceptance criterion mapped to evidence: `VERDICT: APPROVED`.

### Goes to the human

- **The frozen block contradicts itself on the complication** (Review Triage row 5).
  - The matrix prescribes "Loyalty card: <name>" and "Open Cardì", but the Always rule says a spoken name begins with its visible text.
  - The rectangular no-card face shows "Open app", and the named faces show only `<name>`.
  - watchOS has no Voice Control, so nothing breaks today. Whether to keep the matrix wording or align it with the faces is ifero's call.

## Spec Change Log

## Review Triage Log

| #   | Layer            | Finding                                                                                                                                                                                             | Verdict                      | Route / evidence                                                                                                                                                                                                                                 |
| --- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | edge-case, blind | Reanimated's `useReducedMotion` reads the setting once at launch, so toggling Reduce Motion mid-session does not change Next                                                                        | low                          | Rejected. Confirmed in `node_modules/react-native-reanimated/src/hook/useReducedMotion.ts`, but the highlights run on first launch and the frozen Always prescribes this hook. A live listener adds complexity for a toggle made mid-onboarding. |
| 2   | edge-case, blind | The page announcement may be interrupted by the "Let's go!" relabel or by VoiceOver's own page scroll                                                                                               | maybe-false (medium if true) | Deferred: only a VoiceOver run on a device settles it. Recorded under Found, not fixed.                                                                                                                                                          |
| 3   | edge-case        | `layoutMeasurement.width` 0 in `onMomentumScrollEnd` gives NaN and "page NaN"                                                                                                                       | false                        | A momentum end follows a real scroll of a laid-out list, so width is never 0 there. The `goTo` path is also pre-existing.                                                                                                                        |
| 4   | edge-case        | A stale momentum end after a quick second Next reverts the index and announces again                                                                                                                | maybe-false (low if true)    | Rejected: the race is in pre-existing pagination code and would at worst repeat one announcement.                                                                                                                                                |
| 5   | edge-case, blind | The complication's spoken name ("Loyalty card: <name>", "Open Cardì" on the empty rectangular face that shows "Open app") does not start with its visible words, against the frozen WCAG 2.5.3 rule | low                          | Rejected for code, but sent to ifero: the frozen matrix prescribes exactly these strings, so the frozen block contradicts itself. watchOS has no Voice Control, which is what 2.5.3 protects.                                                    |
| 6   | edge-case, blind | `joinSpokenSentences` appends a stop after a closing quote or bracket                                                                                                                               | low                          | Patch: the end test now accepts closing quotes and brackets after the mark, with tests. Colons and commas stay out: no subtitle ends with them.                                                                                                  |
| 7   | blind            | 16-54's Problem and Approach still describe the moved items, and the renegotiation was logged only in Implementation Notes                                                                          | low                          | Patched in 16-54 (count, approach and a Spec Change Log entry).                                                                                                                                                                                  |
| 8   | blind            | 16-65's manual checks drop the VoiceOver and Voice Control passes                                                                                                                                   | false                        | Rejected: the fix would edit this build's spec. The DEVICE CHECK names VoiceOver and Voice Control as unchecked on the simulator.                                                                                                                |
| 9   | blind            | Sign In, Create Account and Verify Email still override `primaryAction.accessibilityLabel`                                                                                                          | false                        | Today each override equals its visible label in en and it, so no spoken name differs.                                                                                                                                                            |
| 10  | blind            | The review diff leaves out the spec and tracker                                                                                                                                                     | false                        | Excluded by design: the edge-case layer reads the spec as `claims_file`.                                                                                                                                                                         |
| 11  | blind            | The complication has no hint saying where a tap goes                                                                                                                                                | low                          | Rejected: VoiceOver reads the complication as one element, and a hint adds surface for no named harm.                                                                                                                                            |
| 12  | blind            | No test covers Next followed by a momentum end on the same page                                                                                                                                     | low                          | Patch: test added.                                                                                                                                                                                                                               |
| 13  | verification-gap | The watch spoken-name and sort gate are pinned only by source text                                                                                                                                  | defer (as filed)             | Recorded under Found, not fixed and in deferred-work.                                                                                                                                                                                            |
| 14  | conventions      | No violations                                                                                                                                                                                       | —                            | —                                                                                                                                                                                                                                                |

## Verification

**Commands:**

- `yarn typecheck`: expect no errors.
- `yarn lint`: expect no errors.
- `yarn format:check`: expect clean.
- `yarn test`: expect every suite to pass.

**Manual checks:**

- iPhone simulator, en and it, light and dark: Forgot Password and the highlights look unchanged.
  - With Accessibility Inspector, check the highlights' heading and the Send Reset Code name.
  - With Reduce Motion on, Next changes page without sliding.
- Watch simulator: the card list and the complication families look unchanged.
  - With Accessibility Inspector, the complication reads its label.
  - VoiceOver on real hardware is unchecked unless a device is available.
