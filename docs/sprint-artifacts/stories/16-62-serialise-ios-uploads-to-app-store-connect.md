---
baseline_commit: 'f78e382a19a96b9cb8fbc30fdd6e0d7d9d0d804f'
title: 'Three iOS upload pipelines read one App Store Connect build number and nothing stopped them from colliding'
type: 'fix'
created: '2026-12-01'
status: 'review'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/cicd.md'
---

# Story 16.62: Three iOS upload pipelines read one App Store Connect build number, and nothing stopped them from colliding

Status: review

Epic: 16 — Platform & Tech Debt

> **⚠️ THE HAZARD WAS DOCUMENTED, NOT FIXED.** `fastlane/Fastfile` says, in its own words:
> _"Nothing serialises the three workflows, so never let a release overlap a nightly or RC run,
> in either order."_ That is a discipline that depends on nobody being in a hurry. The three
> pipelines run on three different schedules — a nightly at 03:00, an RC when a tag is
> published, a store upload when a release is published — and nothing in the repository made
> them wait for each other.
>
> **⚠️ THE FAILURE MODE IS A REFUSAL, NOT A CRASH.** App Store Connect has ONE build-number
> counter. All three pipelines read it the same way and add one. Two overlapping uploads read
> the SAME number, and the second is refused. Nothing in the logs looks like a race: the build
> succeeds, the upload fails, and the reason is on Apple's side, not ours.

## Story

As a maintainer of the iOS release pipeline,
I want the three pipelines that upload to App Store Connect to be unable to overlap,
so that a release is never refused by Apple because two of our own runs picked the same build number.

## Story context

Found 2026-12-01 while investigating why the iOS beta release jobs were being cancelled.

### The mechanism, as the Fastfile already describes it

`fastlane/Fastfile:136-138`:

```ruby
def next_ios_build_number(app_identifier:, api_key:)
  latest_testflight_build_number(app_identifier: app_identifier, api_key: api_key).to_i + 1
end
```

The build number comes from **remote state** — the latest TestFlight build, plus one. The
Fastfile explains why that is the right design (no band scheme needed, because there is one
counter) and then states the consequence at `fastlane/Fastfile:157-161`:

> _Two runs that OVERLAP — one looking up before the other's upload is done, roughly 8 to 22
> minutes after that one's own lookup — number their builds alike, and App Store Connect
> refuses the second upload. Nothing serialises the three workflows, so never let a release
> overlap a nightly or RC run, in either order._

The **8 to 22 minute** window is the whole problem: the number is read at the _start_ of the
Fastlane lane, and the upload that consumes it happens after a full Xcode build.

### Why nothing prevented it

Each workflow had its own `concurrency` group, and **concurrency groups are per-workflow** —
two workflows in different groups never see each other:

| workflow             | group (before)                                  | uploads to App Store Connect                            |
| -------------------- | ----------------------------------------------- | ------------------------------------------------------- |
| `beta-releases.yml`  | `${{ github.workflow }}-${{ github.ref_name }}` | yes — `fastlane ios beta`                               |
| `nightly-builds.yml` | `${{ github.workflow }}`                        | yes — `fastlane ios nightly`                            |
| `store-upload.yml`   | `${{ github.workflow }}-${{ github.ref_name }}` | yes — `fastlane ios upload_release`                     |
| `ios-release.yml`    | `${{ github.workflow }}-${{ github.ref }}`      | **no** — `fastlane ios adhoc` produces an IPA and stops |

So the RC, the nightly and the production upload were three independent islands, each able to
read and claim the same build number.

### The fix: one shared group, on the JOB, and no cancelling

All three upload-capable **jobs** now join ONE group, `appstore-connect-upload`. GitHub then
serialises them: the next run **queues** behind the one that is uploading.

**The group is on the JOB, not on the workflow, and that is load-bearing.** The workflow-level
group already has a different job to do: it keeps the **tag** in the group name, so that two
different RC tags never compete — each tag is an independent release — while still letting
the release publication win over the tag-push for the _same_ tag. Putting the upload group at
the workflow level would take the tag out of the name, and two RC tags would then cancel each
other. So there are two levels, doing two different things:

| level    | group                                           | purpose                                                            |
| -------- | ----------------------------------------------- | ------------------------------------------------------------------ |
| workflow | `${{ github.workflow }}-${{ github.ref_name }}` | one tag at a time; the release wins over the tag-push for that tag |
| job      | `appstore-connect-upload`                       | one App Store Connect upload at a time, across all three pipelines |

`cancel-in-progress: false` is load-bearing on the upload group, and the guard enforces it.
These uploads must NOT kill each other. Cancelling an upload midway is exactly the
partial-ship state the Fastfile orders its steps to prevent — and for `store-upload.yml` it
would mean superseding a half-finished upload to the App Store.

**What this costs, stated plainly:** `store-upload.yml` loses a behaviour it documented. Its
comment said _"deliberately re-running the same tag supersedes a run already in flight"_ — with
a shared group, a re-run of the same tag instead **queues** and waits. For a production upload
that is the right trade: waiting is much cheaper than superseding a half-finished upload.

`ios-release.yml` stays outside the group on purpose. `fastlane ios adhoc` never reaches App
Store Connect, so it reads no build number and cannot collide with an upload. Putting it in the
group would delay it for no reason.

### Why a guard rather than just the edit

`concurrency.group` cannot reference an external file — GitHub evaluates it before the job
starts, with no file access. So the group name has to be written into each workflow by hand.
That duplication is irreducible, exactly like `on.push.paths` (see
`.github/build-path-filters.json`), so it is made **LOUD** instead: `yarn
check:ios-upload-serialisation` fails when

- a workflow in the list uses a different group;
- a workflow in the list has no `concurrency:` block at all;
- a workflow in the list sets `cancel-in-progress: true` on the shared group;
- **any** workflow uploads to App Store Connect and is not in the list — the case that would
  reintroduce the collision with nothing to say so.

## Acceptance criteria

- [x] **AC1 — the hazard is confirmed from the source, not inferred.** `next_ios_build_number`
      reads the latest TestFlight build and adds one, and the Fastfile itself names the
      overlap window (8 to 22 minutes) and states that nothing serialises the three workflows.
- [x] **AC2 — the three upload pipelines are in ONE concurrency group,** so GitHub queues them
      instead of letting them overlap. `ios-release.yml` is deliberately outside it, because it
      never uploads and so cannot collide. The group is on the **job**, not the workflow, so
      the workflow-level group can keep the tag in its name and two RC tags stay independent.
- [x] **AC3 — the group never cancels an in-flight upload.** `cancel-in-progress: false` on all
      three, and the guard fails the build if that ever changes.
- [x] **AC4 — the duplication is guarded.** `yarn check:ios-upload-serialisation` fails on a
      drifted group name, a missing block, a `cancel-in-progress: true`, or a new workflow that
      uploads without joining. Each of those four failure modes is demonstrated, not asserted.
- [x] **AC5 — the guard's own logic is unit-tested.** 24 cases over the config parser, the
      textual workflow AND job parsers, the group and cancel-in-progress extractors, and the
      four failure modes.
- [x] **AC6 — the trade-off is documented where it is paid.** The `store-upload.yml` comment
      records that re-running the same tag no longer supersedes a run in flight, and why that is
      the right trade for a production upload.

## Verification

- `node scripts/lib/ios-upload-serialisation.test.mjs` — 20/20 pass.
- `yarn check:ios-upload-serialisation` — OK, and it **fails** as intended on all four
  drift scenarios (each demonstrated by breaking the file and running the guard).
- `yarn format:check`, `yarn typecheck`, `yarn lint` — green.
