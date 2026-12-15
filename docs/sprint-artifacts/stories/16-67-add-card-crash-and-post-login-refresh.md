---
baseline_commit: 'aeae3dd4e45136cbecd8bf4ce597ab34597befb7'
title: "Adding a card crashes the app, and signing in does not show the account's cards"
type: 'bugfix'
created: '2026-12-15'
status: 'in-review'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/project-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Two defects ifero hit on 2026-12-15 while recording the App Store review video.

1. Adding a card sometimes kills the app (Sentry `REACT-NATIVE-F`, issue 167645915, fatal, build 65): `[Reanimated] Invalid color value: "rgba(252, 204, 12, 6.062224722214182e-9)"`. The just-added ring fades its alpha towards 0, and a frame that lands in the last millisecond of the fade has an alpha below 1e-6, which JavaScript prints in exponent notation. Reanimated's colour parser rejects that and throws on the UI thread.
2. After signing in, the wallet does not show the account's cards until the app is restarted or the list is pulled to refresh. Sign-in navigates to Home, which reads the local database at once; the sync writes the downloaded cards about a second later (the Sentry breadcrumbs show that order), and nothing tells the list to read again.

**Approach:** The ring's colour is always written in a form the parser accepts, and an alpha too small to see counts as faded. The card repository announces when a sync has written cards, and every `useCards` reads again when it hears it.

**Decisions (ifero, 2026-12-15):** both defects are one story, 16-67.

## Boundaries & Constraints

**Always:**

- The ring looks as it does today: 3pt of beam, held 500 ms, fading over 1500 ms, then the resting outline, with `onHighlightEnd` called once.
- A refresh caused by a sync updates the list in place: no full-screen spinner and no lost scroll position (Story 9.3's rule in `useCards`).
- When several reads overlap, the list ends up showing the result of the read that started last.
- Each fix comes with a test that fails without it.

**Never:**

- Change the sync engines' order, throttle, retry or latch logic, or the sign-in navigation.
- Upgrade or patch `react-native-reanimated` or `react-native-worklets`.
- Add a state-management or data-fetching library.
- Commit, push, or change sprint-status.yaml or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario                    | Input / State                                                 | Expected Output / Behavior                                                         | Error Handling                               |
| --------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------- |
| Ring mid-fade               | alpha 0.5                                                     | 3pt border, `rgba(252, 204, 12, 0.5)`                                              | N/A                                          |
| Ring at the end of its fade | alpha 6.062224722214182e-9 (the crash value), or any < 0.0005 | the resting outline; no colour string is built                                     | N/A                                          |
| Any alpha in (0, 1]         | e.g. 1, 0.123456789, 0.0006                                   | the colour's alpha is a plain decimal of at most 3 places, never exponent notation | N/A                                          |
| Ring faded                  | alpha 0                                                       | the resting outline                                                                | N/A                                          |
| Sync writes cards           | `batchUpsertCards` commits one or more cards                  | every mounted `useCards` reads again and shows them, `isLoading` staying false     | A failed re-read sets `error`, as today      |
| Sync writes nothing         | `batchUpsertCards([])`                                        | no announcement, no re-read                                                        | N/A                                          |
| Write fails                 | the transaction throws                                        | no announcement                                                                    | The error propagates to the caller, as today |
| Overlapping reads           | an older read resolves after a newer one                      | the newer read's cards stay on screen                                              | N/A                                          |
| Hook unmounted              | cards are written after the screen is gone                    | no state update, the listener is removed                                           | N/A                                          |

</frozen-after-approval>

## Code Map

- `shared/components/ui/Tile.tsx:83-88` -- `getHighlightBorder` (a worklet) builds `rgba(${HIGHLIGHT_RGB}, ${opacity})` from the raw shared value. This is the crash site and the only place the app builds a colour string from an animated number. Keep the `'worklet'` directive and the signature.
- `shared/components/ui/Tile.test.tsx:373-390` -- the existing `getHighlightBorder` tests; extend them.
- `core/database/card-repository.ts:218-250` -- `batchUpsertCards`, the one function both sync engines persist downloaded cards through (`shared/hooks/useCloudSync.ts:199`, and `shared/hooks/useAutoSync.ts` via `processPendingSync`). It returns early on an empty list.
- `core/database/index.ts` -- the barrel `useCards` imports from; export the new subscription here.
- `features/cards/hooks/useCards.ts` -- local `useState` store, read on mount and by `refetch` only. Mounted twice on Home (`features/cards/screens/HomeScreen.tsx:27`, `features/cards/components/CardList.tsx:92`); both must refresh. `hasLoadedRef` already keeps later reads from showing the spinner.
- `features/cards/hooks/useCards.test.ts` -- mocks `@/core/database` with `getAllCards` only; the mock needs the new export.
- `shared/hooks/useCloudSync.ts:101-131` -- the pattern to copy for a module-level listener set (`subscribe` returning an unsubscribe).

## Tasks & Acceptance

**Execution:**

- [x] `shared/components/ui/Tile.tsx` -- in `getHighlightBorder`, round the alpha to 3 decimal places inside the worklet; when the rounded alpha is not above 0 return `resting`, otherwise build the colour from the rounded alpha -- a rounded alpha is never below 0.001, so it never prints in exponent notation.
- [x] `shared/components/ui/Tile.test.tsx` -- add the matrix's ring rows: the crash value returns `resting`; a sweep of alphas in (0, 1], including values just above and below 0.0005, yields either `resting` or a colour matching `/^rgba\(252, 204, 12, (1|0\.\d{1,3})\)$/`.
- [x] `core/database/card-changes.ts` (new) -- a module-level listener set with `subscribeToCardChanges(listener)` returning an unsubscribe, and `notifyCardsChanged()`; one listener throwing must not stop the others. Unit-test it in `card-changes.test.ts`.
- [x] `core/database/card-repository.ts` -- call `notifyCardsChanged()` in `batchUpsertCards` after the transaction has committed, not on the empty early return and not when the transaction throws; add tests for the three cases beside the existing repository tests.
- [x] `core/database/index.ts` -- export `subscribeToCardChanges`.
- [x] `features/cards/hooks/useCards.ts` -- subscribe in an effect and re-read on each announcement, unsubscribing on unmount; number the reads so only the latest started one may set state; convert the hook to a `const` arrow function while touching it (AGENTS.md).
- [x] `features/cards/hooks/useCards.test.ts` -- cover the matrix's sync rows: an announcement re-reads and shows the new cards with `isLoading` false throughout; an older read resolving late does not overwrite a newer one; no re-read after unmount.

**Acceptance Criteria:**

- Given a wallet of any size, when a card is added and its ring fades out, then the app does not crash and the tile ends on its resting outline.
- Given a signed-out app showing Home after a successful sign-in, when the sync finishes downloading the account's cards, then they appear in the wallet with no restart and no pull to refresh.
- Given cards arriving from a sync while the wallet is scrolled, when the list refreshes, then it keeps its scroll position and shows no full-screen spinner.

## Implementation Notes

- Implemented as specified: `getHighlightBorder` rounds the alpha to 3 places; `core/database/card-changes.ts` carries the announcement; `batchUpsertCards` announces after its transaction commits and before the wearable push; `useCards` subscribes and numbers its reads.
- A listener that throws is logged through `logger.error` (`no-console` forbids `console.error`) and does not fail the committed write.
- `batchUpsertCards` is also the write path of a file import (`core/settings/importCards.ts:201`), so an import is announced too. That is wanted: the imported cards show without waiting for focus.
- A read that has been overtaken no longer clears `isLoading`; the read that replaced it does.
- `docs/epics.md` AC1 and the tracker comment were written before the Sentry event was readable and named wallet size as the cause; both now record the frame-timing cause.

### Device check (2026-12-15)

- iPhone 17 Pro simulator, iOS 26.4, the installed debug build running this branch's JavaScript from Metro, guest mode, a wallet of 11 cards growing to 15.
- Four cards added through the catalogue and manual entry, three in the app's dark theme and one in light. No crash. With the wallet sorted by "recently added" the new tile showed the 3pt beam ring, faded, and ended on its resting outline, in both themes.
- Screenshots (outside the repository): `/private/tmp/claude-501/s/144146381443/scratchpad/16-67-device-check/` holds `dark-ring.png`, `dark-rest.png`, `light-ring.png` and `light-rest.png`.
- Unchecked: the crash itself cannot be forced, since it needs a frame inside the last millisecond of the fade; the fix rests on the Sentry message and the unit tests. The post-sign-in refresh was not exercised, because signing in needs a real account's password: ifero checks it on a device. Android was not run.
- The four test cards (Lidl, Coop, Carrefour, Conad) are still in the simulator's wallet, and its sort is now "recently added".

### Review loops (2026-12-15)

- Code review, round 1 (Sonnet reviewer, after the built-in review's patches and the device check): APPROVED, no comments.
- QA review, round 1 (Sonnet reviewer, every matrix row and acceptance criterion mapped to its evidence): APPROVED, no comments.

### Found, not fixed

- `features/cards/components/CardList.tsx:184` shows the full-screen error text whenever `useCards` reports an error, even when cards are loaded, so a failed re-read (on focus, as before, or now on a sync's announcement) replaces a populated wallet until the next successful read. The matrix keeps "as today" for a failed re-read; changing it is a separate decision.
- `features/cards/screens/HomeScreen.tsx:27` has its own `useCards` with no focus refetch, so the count behind the guest banner's `cards.length > 4` stays at its mount-time value after a local delete until a sync or import announces. Pre-existing.
- With `expo-env.d.ts` present (Metro writes it on `expo start`; it is git-ignored), `yarn typecheck` fails at `test/site-allow-list.test.ts:103` on the type of `NODE_ENV`. A clean checkout, as in CI, passes. Unrelated to this change.
- `docs/project-context.md:202-217` reproduces `useCards` as the canonical state pattern and still shows the `function` declaration without the subscription. It is an agent-context file, so it is not edited here.

## Spec Change Log

## Review Triage Log

Built-in review, pass 1 (2026-12-15):

| #   | Layer            | Finding                                                                                                   | Verdict | Evidence                                                                                                                                                  | Route                              |
| --- | ---------------- | --------------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| 1   | blind, edge      | A failed sync re-read replaces the populated wallet with the error text                                   | low     | True at `CardList.tsx:184`, but it is the existing behaviour for every focus refetch and the matrix row says "as today"; `getAllCards` reads local SQLite | defer (Found, not fixed)           |
| 2   | blind            | Every sync announces, even when no card changed, so both hooks re-read                                    | low     | True: `mergeCards` returns the whole wallet. Two local reads per sync; a fix adds a change-detection branch                                               | rejected                           |
| 3   | blind, edge, gap | `expect` inside the repository test's listener is swallowed by `notifyCardsChanged`                       | low     | True at `card-repository.test.ts:250`; ordering was still pinned by the assertion inside the transaction mock                                             | patch                              |
| 4   | blind            | The mid-announcement test does not test its title, and the Set copy calls a listener already unsubscribed | low     | True: the listener removed itself, and the test passed with or without the copy                                                                           | patch                              |
| 5   | blind, edge      | Comments say only sync writes are announced; a file import announces too                                  | low     | True: `core/settings/importCards.ts:201`                                                                                                                  | patch (comments)                   |
| 6   | blind, edge      | Home's own `useCards` stays stale after local writes; the header comment's rationale is false for it      | low     | True and pre-existing: `HomeScreen.tsx:27` never refetched on focus. The comment is corrected                                                             | patch (comment), defer (behaviour) |
| 7   | blind            | No test joins `batchUpsertCards`, the real announcer and `useCards`                                       | low     | The only untested seam is the barrel re-export, which the type-checker enforces                                                                           | rejected                           |
| 8   | blind            | The alpha sweep can pass vacuously and runs 100,000 steps                                                 | low     | True: every assertion sat inside `if (border !== resting)`                                                                                                | patch                              |
| 9   | blind            | `docs/epics.md` AC1 and the tracker comment record the disproved wallet-size cause                        | low     | True: both were written before the Sentry event was readable                                                                                              | patch                              |
| 10  | edge             | A newer read failing, then an older one resolving, discards the older read's valid cards                  | false   | The matrix row "Overlapping reads" asks for exactly this: the read that started last wins                                                                 | rejected                           |
| 11  | edge             | `refetch` called after unmount takes a new number and sets state                                          | low     | True, and React discards a state update on an unmounted component; no visible effect                                                                      | rejected                           |
| 12  | gap              | Nothing pins the announcement happening before the wearable push                                          | medium  | Filed with a demonstration: moving the call after the push passes all four tests, and would delay the wallet behind the watch push                        | patch                              |
| 13  | gap              | The "resolves after unmount" test cannot observe the unmount retirement                                   | low     | Filed as having no production effect: React discards the update either way                                                                                | rejected                           |
| 14  | conventions      | `docs/project-context.md:202-217` still shows the old `useCards`                                          | low     | True; it is an agent-context file                                                                                                                         | defer (Found, not fixed)           |

## Design Notes

The crash is a race against frame timing, not a function of wallet size: only a frame inside roughly the last millisecond of the 1500 ms fade produces an alpha below 1e-6, so about one add in sixteen at 60 fps. That is why it looked tied to "more than four or five cards": more adds, more chances.

The announcement lives in the repository rather than in `useCloudSync` because two sync engines write downloaded cards, and both go through `batchUpsertCards`. Local writes (add, edit, delete, favourite) are not announced: each already returns to a screen that re-reads on focus.

## Verification

**Commands:**

- `yarn typecheck` -- expected: no errors
- `yarn lint` -- expected: no errors
- `yarn format:check` -- expected: all files formatted
- `yarn test` -- expected: all suites pass, including the new cases

**Manual checks (if no CLI):**

- On a simulator: add a card to a wallet of five or more and watch the ring play and end on the resting outline, in light and dark.
- Signing in with a real account needs a password, so the post-sign-in refresh is checked by ifero on a device.
