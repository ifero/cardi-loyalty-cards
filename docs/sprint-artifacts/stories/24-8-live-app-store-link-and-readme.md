---
title: 'Live App Store link and README refresh'
type: 'feature'
created: '2026-12-23'
status: 'in-review'
baseline_commit: '049396ca16fdcd5767afd730ba10792834d8935d'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/sprint-artifacts/stories/24-6-store-listings-and-screenshots.md'
  - '{project-root}/docs/assets/screenshots/README.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Cardì is published on the App Store, but the landing page's App Store badge still has `href="#"` and answers a click with a "coming soon" alert. Story 24.6 left it that way on purpose, "until the app record exists". The README has the same gap: it carries no store link and no picture of the app, and it still lists Wear OS as planned although Epic 10 shipped the app.

**Approach:** Point the badge at the live listing, with a storefront-neutral URL so that Apple picks the visitor's own storefront. Put both store badges and the existing site screenshots at the top of the README, add two short sections for someone who wants to use the app, not build it, and correct the Wear OS status.

## Boundaries & Constraints

**Decisions (ifero, 2026-12-22 and 2026-12-23):**

1. **The listing is `id6759060240`.** ifero supplied the Italian URL (`https://apps.apple.com/it/app/card%C3%AC-carte-fedelt%C3%A0/id6759060240`).
2. **The link is storefront-neutral:** `https://apps.apple.com/app/id6759060240`, with no country and no name segment.
3. **The README also gets the App Store badge and more detail about the app.**

**Always:**

- The same URL on the landing page and in the README.
- The badge's accessible label says "Download on the App Store" / "Scarica su App Store".
- README images reuse `docs/assets/badges/` and `docs/assets/screenshots/`. No new asset.
- Every README claim is checked against the repository (brand count, Wear OS status, languages, iPhone only).

**Never:**

- Remove the "coming soon" alert path from `docs/index.html`. It still serves any badge at `href="#"`, and `test/landing-store-badges.test.ts` covers it.
- Change the Google Play link.
- Change app code.

## I/O & Edge-Case Matrix

| Scenario                | Input / State                       | Expected Output / Behavior                           | Error Handling |
| ----------------------- | ----------------------------------- | ---------------------------------------------------- | -------------- |
| App Store badge clicked | Landing page, either language       | Navigates to the listing; no alert                   | N/A            |
| Visitor outside Italy   | Storefront-neutral URL              | Apple resolves the visitor's own storefront          | N/A            |
| A badge at `href="#"`   | Not the case today for either store | Click is prevented and the "coming soon" alert shows | N/A            |
| README on github.com    | Relative image paths under `docs/`  | Badges and screenshots render, badges are links      | N/A            |

</frozen-after-approval>

## Code Map

- `docs/index.html:84-93` -- the App Store badge: `href` and the two `data-store-label-*` attributes.
- `docs/index.html:426-435` -- `storeMessages`, the "coming soon" texts. Left in place.
- `test/store-listing.test.ts:135-137` -- pins the badge `href`.
- `test/landing-store-badges.test.ts` -- clicks both badges in jsdom. Unchanged; it now takes the "live link" branch for both stores.
- `README.md` -- the header block, the new "Get the App" and "How It Works" sections, the Key Features list, the Platforms table, the watch tech table and the project tree.

## Tasks & Acceptance

**Execution:**

- [x] Link the App Store badge and replace its "coming soon" label. Rationale: decision 1.
- [x] Make the link storefront-neutral on the site and in the README, and pin it exactly in the test. Rationale: decision 2.
- [x] Add the store badges, three screenshots, "Get the App" and "How It Works" to the README. Rationale: decision 3.
- [x] Correct the README's Wear OS status and add `watch-android/` to the project tree. Rationale: the README contradicted the tracker (Epic 10 is `done`).

**Acceptance Criteria:**

- AC1: Given the landing page, when the App Store badge is read, then its `href` is exactly `https://apps.apple.com/app/id6759060240`.
- AC2: Given the landing page in either language, when the badge's `aria-label` is read, then it is the download label, not "coming soon".
- AC3: Given the badge, when it is clicked, then the click is not prevented and no alert is shown.
- AC4: Given the README, when it is opened, then the App Store and Google Play badges appear above the fold and link to the listings, the App Store one with the AC1 URL.
- AC5: Given the README, when it is read, then it shows the app (three screenshots), says how to get it and how it is used, and does not list Wear OS as planned.

## Implementation Notes

- The spec was written after the first two commits, at ifero's request, because the PR conventions check requires a story for a `feat` change. The Intent above records what ifero asked for in the session; it was not refined through `bmad-build`.
- The test first accepted an optional country and name segment. With decision 2 it asserts the exact URL.
- README facts and where they were checked:
  - 73 brands: `catalogue/italy.json`.
  - Wear OS: `watch-android/` and its README; `epic-10: done` and `23-3` in `sprint-status.yaml`, which also record that no physical Wear OS watch was available.
  - iPhone only: `expo.ios.supportsTablet` is `false`, pinned by `test/store-listing.test.ts`.
  - Room on Wear OS: `watch-android/gradle/libs.versions.toml`.
- Not done: the README's "Apple Watch Sync" section still describes watchOS only.

## Spec Change Log

- 2026-12-23: decision 2 added by ifero after the PR was opened (the Italian storefront URL replaced by the neutral one).

## Review Triage Log

No `bmad-build` review pass was run on this change.

## Verification

**Commands:**

- `yarn jest test/store-listing.test.ts test/landing-store-badges.test.ts` -- expected: all pass
- `yarn check:story-catalogue-sync` -- expected: epics and tracker agree

**Manual checks (if no CLI):**

- Open `https://apps.apple.com/app/id6759060240` and confirm it lands on Cardì. Not done from the build session: its network does not reach `apps.apple.com`.
- View the README on github.com and confirm the badges and screenshots render.
