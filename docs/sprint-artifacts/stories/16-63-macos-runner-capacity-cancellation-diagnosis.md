---
baseline_commit: 'f78e382a19a96b9cb8fbc30fdd6e0d7d9d0d804f'
title: 'The iOS beta release jobs that were "cancelled" were never acquired: macOS runner capacity, not a bug'
type: 'docs'
created: '2026-12-01'
status: 'review'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/cicd.md'
---

# Story 16.63: The iOS beta release jobs that were "cancelled" were never acquired — macOS runner capacity, not a bug

Status: review

Epic: 16 — Platform & Tech Debt

> **⚠️ THE SYMPTOM LIES IN A SPECIFIC WAY.** A job that is `cancelled` with a 15-minute
> duration looks exactly like a job that was killed by a timeout. It is not. The job **never
> started** — it sat in the queue, was never handed a runner, and was then given up on. The
> 15 minutes is queue time, not work time.
>
> **⚠️ THE LOGS ARE GONE.** A cancelled job's step list comes back **empty** (`steps: 0`) from
> the API, and its log archive returns `BlobNotFound`. The cause was recoverable only from the
> **check-run annotations**, which survive cancellation. A diagnosis that reads only the logs
> cannot be made.

## Story

As a maintainer of the iOS release pipeline,
I want to know why the beta release iOS job was cancelled after exactly fifteen minutes,
so that the next person to see it does not go looking for a bug in the build.

## Story context

Found 2026-12-01, while investigating why the iOS beta release jobs were being cancelled — the
question that turned out to be about the `Android AdHoc Build` and was answered in
[Story 16.61](16-61-pin-jdk-17-for-android-adhoc-build.md) instead. The iOS cancellations were a
**second, unrelated** thing.

### The observation

Three iOS jobs, on two different workflows, all cancelled at **exactly 15 minutes and 1-2 seconds**:

| job                              | workflow                               | started  | cancelled |
| -------------------------------- | -------------------------------------- | -------- | --------- |
| `Build iOS TestFlight (RC)`      | `beta-releases.yml` (rc.24, attempt 1) | 17:03:00 | 17:18:02  |
| `iOS + Apple Watch → TestFlight` | `nightly-builds.yml`                   | 19:28:55 | 19:43:56  |
| `Build iOS TestFlight (RC)`      | `beta-releases.yml` (rc.24, attempt 2) | 20:45:47 | 21:00:48  |

The precision is what makes it look like a timeout: three independent jobs, all landing on
15m01s-15m02s. But **no iOS job in this repository sets `timeout-minutes`**, and the Fastfile
sets no timeout either — so there was nothing in the repository that could produce a 15-minute
boundary.

Two other facts ruled out the obvious explanations:

- The **Android** job of the same Nightly run, on the same runners, ran for **35 minutes** and
  succeeded. A platform-wide stall would have taken it out too.
- The `iOS AdHoc Build` (`ios-release.yml`), same day, same `macos-latest` label, **succeeded**
  in 25 minutes.

So the boundary was not the repository's, and it was not the image's. It was the **macOS arm64
runner pool**.

### The cause, from the annotations that survive cancellation

The `check-runs/<job_id>/annotations` endpoint keeps the reason after GitHub has discarded the
steps and the logs. All three jobs carry the same two annotations:

```
[failure] The job was not acquired by Runner of type hosted even after multiple attempts
[notice]  Due to capacity constraints, jobs targeting macOS arm64 runners may experience
          longer queue times.
```

**The job was never acquired.** It waited in the queue, GitHub tried to place it on a hosted
macOS arm64 runner repeatedly, and eventually gave up. The 15 minutes is how long that took, not
how long the build ran.

The control confirms the reading: the **successful** iOS AdHoc job of the same day carries the
`notice` about capacity but **not** the `failure` about not being acquired. The annotation
distinguishes the two cases.

### The exclusion of fastlane is PROVEN, not inferred

The annotations already rule out fastlane, because a job that never ran a step cannot have
run fastlane. But that argument is indirect, so the exclusion was checked directly against
the **pinned** `fastlane 2.235.0` (`Gemfile.lock:76`) — the version this repository actually
builds with:

| where                                                     | what it sets                                                                                                                               | verdict                             |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- | ---- | -------------------------- |
| `gym/lib/gym/`                                            | **zero** occurrences of `timeout` — no `ConfigItem` for it, and `build_command_generator.rb` emits no `--timeout` flag                     | gym runs `xcodebuild` **unbounded** |
| `gym/lib/gym/runner.rb:118-126`                           | calls `FastlaneCore::CommandExecutor.execute(command:, print_all:, print_command:, error:)` — that function has **no** `timeout` parameter | no bound                            |
| `spaceship/lib/spaceship/connect_api/api_client.rb:35-36` | `timeout:` and `open_timeout:` = `SPACESHIP_TIMEOUT                                                                                        |                                     | 300` | **300 s (5 min)**, not 900 |
| `spaceship/lib/spaceship/client.rb:206-207`               | same 300 s default for the web-session client                                                                                              | 300 s                               |
| `pilot/lib/pilot/options.rb:341`                          | `wait_processing_timeout_duration` is `optional: true` with **no `default_value`**                                                         | unbounded by default                |
| `fastlane_core/lib/fastlane_core/build_watcher.rb:14,183` | `timeout_duration: nil` default; the watcher returns immediately when nil                                                                  | unbounded                           |
| the Fastfile                                              | sets no timeout; `latest_testflight_build_number` inherits spaceship's 300 s                                                               | —                                   |

A grep for `\b900\b` across `gym/`, `pilot/`, `spaceship/connect_api/` and `fastlane_core/`
returns only App Preview screenshot pixel dimensions and an unrelated issue URL.

**There is no 15-minute bound anywhere in the iOS path.** The one long timeout that does
exist is `app_store_connect_api_key`'s `duration`, capped at **1200 s (20 min)** — and that
is a JWT token lifetime, not a request timeout.

The nearest thing to a 900 s default is historical and harmless: fastlane 1.95.0's
`fastlane_core/lib/fastlane_core/project.rb:278-279` had `xcode_list_timeout` =
`FASTLANE_XCODE_LIST_TIMEOUT || 10` — **ten seconds**, for `xcodebuild -list`, not the
archive build. It was later removed from master entirely.

### The signature that distinguishes "never acquired" from every other cancellation

Read from the jobs API for the three cancelled jobs and for the successful iOS AdHoc job of
the same day:

| signal                       | the 3 cancelled macOS jobs               | the successful iOS AdHoc job |
| ---------------------------- | ---------------------------------------- | ---------------------------- |
| `runner_name`                | `""`                                     | `GitHub Actions 1000002820`  |
| `steps`                      | `[]` — **zero**                          | 16                           |
| `created_at` vs `started_at` | **identical** — queued, never dispatched | distinct                     |
| log archive                  | `BlobNotFound`                           | available                    |
| `cancelled_by`               | `null`                                   | —                            |

Each alternative reading is excluded by a different one of those:

| reading                  | what would have shown             | what actually showed                                                                                                                                       |
| ------------------------ | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a **step** timed out     | a failed step, and logs           | zero steps, no logs                                                                                                                                        |
| a **job** timed out      | cancellation at `timeout-minutes` | the nightly job's `timeout-minutes` is **90** (5400 s); it died at 900 s. Beta's is unset → the 360-minute default. Neither is 15 minutes.                 |
| a **manual** cancel      | `cancelled_by` naming an actor    | `null`                                                                                                                                                     |
| a **concurrency** cancel | a competing run in the same group | the nightly group is `cancel-in-progress: false` and no competing run existed; the beta group's only other run (`46698518639`, Store Upload) was `skipped` |

**The 15 minutes is GitHub's hosted-runner acquisition limit**: GitHub tried to hand the job
to a hosted macOS arm64 runner repeatedly, got no takers, and gave up. It is queue time.

### This is a known platform behaviour, with public prior art

The same fingerprint is on record, independently, for other projects:

- **`actions/runner#4833`** — _"Hosted macOS jobs never acquire a runner and cancel after 15
  minutes"_ (open, 2 Nov 2026). The reporter lists this exact signature: `conclusion:
cancelled`, `runner_name: ""`, zero executed steps, no job logs, cancellation after about
  15 minutes. A commenter quotes GitHub Support: _"I've verified that a recent incident
  temporarily affected macOS hosted-runner capacity."_ The workarounds in that thread are
  pinning a different runner label (`macos-14`, or cross-compiling on `macos-15-intel`).
  <https://github.com/actions/runner/issues/4833>
- **`github/docs#46930`** — _"Document whether timeout-minutes includes runner queue time, and
  the 'not acquired' cancellation"_ (closed as completed, moved to an internal issue). The
  same author hit this signature with `timeout-minutes: 15` and observed a job with a
  **90-minute** timeout cancelled the same way after about 28 minutes — which is what rules
  out the timeout reading.
  <https://github.com/github/docs/issues/46930>
- **`jm2/kisakcod#838`** — the same conclusion, read from the annotations rather than
  inferred: _"This is GitHub-hosted macOS arm64 capacity, not our workflow logic: after
  multiple acquisition attempts GitHub gives up, marks the job `cancelled`/`failure`."_
  <https://github.com/jm2/kisakcod/issues/838>
- **Community discussions** #211885, #212069, #212075 — the same pattern on `macos-latest`
  ARM64, all cancelled with zero steps after about 15 minutes.
  <https://github.com/orgs/community/discussions/211885>

**No fastlane issue mentions** `Build iOS TestFlight (RC)` or the nightly's iOS job. The
fastlane hang reports that do exist (`#29571`, `#29547`, `#18606`) are real but irrelevant:
all of them involve a **running** job with logs, which is the opposite of what happened here.

**One thing not established:** GitHub's public status page shows **no** Actions incident on
2026-12-01 (the nearest entry is _"Intermittent Issues with Release Downloads"_ at 18:47Z,
resolved, and unrelated). The capacity shortfall appears to have been **unannounced** —
consistent with the November 2026 precedent, where it was only surfaced through a Support
ticket. `githubstatus.com` is not a reliable detector for this class of outage.

### What this changes

Nothing about the mitigation, and that is the point: the re-run is still the answer, and it
is still safe because of Story 16.62. What the evidence adds is that **the diagnosis can be
reproduced on demand** rather than argued from a duration, and that a maintainer hitting
this again will find the explanation and the fingerprint already written down.

### What this is NOT

- **Not a fastlane or App Store Connect problem.** The job never ran a single Fastlane step.
- **Not a timeout.** Nothing in the repository sets a 15-minute bound on these jobs.
- **Not a concurrency cancellation.** `cancelled_by` is `null` on the runs, and the workflows'
  `concurrency` groups did not match across `beta-releases.yml` and `nightly-builds.yml`.
- **Not a code defect.** There is nothing to fix in this repository.

### Why it happened on that day, and why it was three jobs

The annotation says _"due to capacity constraints"_ — the hosted macOS arm64 pool was saturated.
It hit **only 1 December**, and only two of the runs in the visible history carry it. The
repository's own `macos-latest` label did not change; the pool behind it was busy. The three
victims were the three iOS jobs that happened to be queued in that window, across two workflows
that run independently.

### The mitigation is a re-run, and it is safe **because of** Story 16.62

Re-running is the right response — but until
[Story 16.62](16-62-serialise-ios-uploads-to-app-store-connect.md) landed, a re-run was not
safe: the three iOS upload pipelines read one App Store Connect build number, so a re-run that
overlapped another upload would be **refused by Apple**. That is why
`docs/cicd.md` says _"Re-run the refused run"_ with the caveat that a fresh lookup numbers past
the upload that won — which only holds if the other upload has already finished.

Story 16.62 puts the three upload jobs in one concurrency group, so a re-run now **queues**
rather than colliding. The two changes are the same story from two sides: 16.62 makes the
re-run safe, and this story explains when it is needed.

## Acceptance criteria

- [x] **AC1 — the 15-minute boundary is shown not to come from the repository.** No iOS job sets
      `timeout-minutes`, the Fastfile sets no timeout, the Android job of the same run ran 35
      minutes successfully, and the iOS AdHoc job succeeded in 25 minutes the same day.
- [x] **AC2 — the cause is read from a source that survives cancellation.** The
      `check-runs/<job_id>/annotations` endpoint reports _"The job was not acquired by Runner of
      type hosted even after multiple attempts"_ and _"Due to capacity constraints, jobs
      targeting macOS arm64 runners may experience longer queue times"_ on all three jobs.
- [x] **AC3 — the reading is controlled.** The successful iOS job of the same day carries the
      capacity `notice` but **not** the not-acquired `failure`, so the annotation distinguishes
      the two cases.
- [x] **AC4 — the alternatives are ruled out explicitly.** Not fastlane, not App Store Connect, not
      a timeout, not a concurrency cancellation (`cancelled_by` is `null`), not a code defect.
- [x] **AC5 — the symptom is documented where a maintainer will find it**, in the Troubleshooting
      section of `docs/cicd.md`, so the next occurrence is recognised instead of re-investigated.
- [x] **AC6 — the safe response is stated, with its dependency.** Re-run, and note that the re-run
      is safe **because** Story 16.62 serialises the three upload jobs.

## Verification

- The annotations above were read from the live API for all three job ids
  (`142825178974`, `142926871213`, `142978964939`) and for the successful control job
  (`141954402895`).
- The fastlane exclusion was checked against the **pinned** `fastlane 2.235.0` source
  (`Gemfile.lock:76`) — `gym/lib/gym/` for timeout options, `gym/lib/gym/runner.rb:118-126`
  and `fastlane_core/lib/fastlane_core/command_executor.rb` for the absence of a bound,
  `spaceship/lib/spaceship/connect_api/api_client.rb:35-36` and
  `spaceship/lib/spaceship/client.rb:206-207` for the 300 s default,
  `pilot/lib/pilot/options.rb:341` and `fastlane_core/lib/fastlane_core/build_watcher.rb:14`
  for the unbounded default.
- The signature table was read from the jobs API for the three cancelled jobs
  (`runner_name`, `steps`, `created_at`/`started_at`, log archive) and for the successful
  control job.
- The prior art was checked against the public record: `actions/runner#4833`,
  `github/docs#46930`, `jm2/kisakcod#838` and the community discussions
  (#211885, #212069, #212075). No fastlane issue mentions this repository's job names.
- `yarn format:check`, `yarn typecheck`, `yarn lint` — green (documentation only).

## Notes

This story documents a **platform** condition. It fixes nothing, deliberately: there is no defect
in the repository to fix, and pinning a runner image or a label would not remove a capacity
constraint — it would move it, or strand the pipeline on an ageing image. The one thing that was
missing was the knowledge of what the failure means, and that is what this story records.
