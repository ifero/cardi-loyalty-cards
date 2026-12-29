---
title: 'Universal links and Android App Links'
type: 'feature'
created: '2026-12-26'
status: 'in-review'
baseline_commit: '3abb2a78b0d0b86b457cc3d46a6fd4f7f1a4f301'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/project-context.md'
  - '{project-root}/docs/adr-2026-11-04-share-page-hosting.md'
  - '{project-root}/docs/cicd.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A recipient with the app installed who taps `https://cardiapp.eu/card/#<token>` still sees the web page. Opening the app needs domain-root verification files on OVHcloud and native entitlements in the app. Because `runtimeVersion.policy` is `appVersion`, the app side needs a new native binary and cannot ship as an OTA update.

**Approach:** Publish `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` from the `cardiapp.eu` root through the Story 18.9 allow-list, with the ADR's `.htaccess` `ForceType` block and content-type checks. Add `ios.associatedDomains` and Android `intentFilters` for `cardiapp.eu` in `app.json`. Verify warm tap, cold-start tap, a messaging-app tap, the not-installed fallback, the custom-scheme path and the older-app-version fallback on real devices, against a new native build.

## Boundaries & Constraints

**Decisions:**

- AASA declares appID `7KU8K25XK5.com.iferoporefi.myloyaltycards` and path `/card/*`; `assetlinks.json` names package `com.iferoporefi.myloyaltycards` with the release SHA-256 fingerprints, never the public debug key.
- `app.json` keeps `"scheme": "cardi"`; universal/app links are additive, and 18.5's custom-scheme path keeps working.
- A new native binary is required (`app.json:213-215`); the SDK 58 native build carries the entitlement. No OTA.
- `.well-known/` files go in `SITE_OPTIONAL_FILES` (dotfiles listed explicitly; absent from older refs so a rollback keeps live copies). `.htaccess` keeps its redirect rules and gains the ADR `ForceType application/json` block for the AASA.
- If OVHcloud ignores `mod_mime` in `.htaccess`, follow the ADR escalation: support ticket first; Starter only if support confirms and ifero decides; otherwise the hosting route goes back to ifero.

**Always:**

- Verify on real iOS and Android hardware with a new native build, in light and dark, and keep 18.5's route and its `/card/#<token>` handling. A share link with added query parameters still imports; a share-page URL without a token opens the import screen's damaged-link page.
- An older app version without the entitlement gets the web page, and its "Open in app" button still works.
- Update `test/site-allow-list.test.ts` and `docs/cicd.md`. No Sentry uptime monitor for the AASA: the plan has none left (ifero, 2026-12-29); the deploy's own verify step checks both files instead.

**Never:**

- Ship this as an OTA update or change `runtimeVersion.policy`.
- Remove or alter the existing `.htaccess` HTTPS/`www` redirect rules.
- Break the `cardi://` custom-scheme path or publish anything outside the allow-list.
- Commit, push, or change `docs/sprint-artifacts/sprint-status.yaml` or any other tracker file: the orchestrator owns all three.

## I/O & Edge-Case Matrix

| Scenario                  | Input / State                                      | Expected Output / Behavior                                               | Error Handling                                          |
| ------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------- |
| Warm / cold-start tap     | Share link tapped with the app running or closed   | App opens the import preview; no browser                                 | N/A                                                     |
| Messaging-app tap         | Link tapped inside WhatsApp/Telegram/etc.          | App opens the import preview                                             | N/A                                                     |
| App not installed         | Link tapped on a phone without the app             | Browser opens `https://cardiapp.eu/card/`                                | N/A                                                     |
| Older app version         | App predates the associated-domain entitlement     | Browser shows the web page; its "Open in app" button still opens the app | N/A                                                     |
| Custom scheme             | `cardi://card/import#<token>`                      | Still opens the app on the import preview                                | N/A                                                     |
| Parameters added          | `https://cardiapp.eu/card/?x=1#<token>`            | App opens the import preview                                             | N/A                                                     |
| Token lost                | `https://cardiapp.eu/card/` with the app installed | App opens the import screen's "This link looks damaged" page             | N/A                                                     |
| AASA and assetlinks fetch | `curl -sI` on both `/.well-known/` paths           | 200, `content-type: application/json`, no redirect                       | Fails the story; do not ship the entitlement without it |
| Rollback deploy           | Dispatch with an older `ref` lacking `.well-known` | Deploy succeeds; live `.well-known` files stay in place                  | N/A                                                     |

</frozen-after-approval>

## Code Map

- `app.json:8` -- `"scheme": "cardi"`; `:13` -- `bundleIdentifier`; `:15` -- `appleTeamId`; `:213-215` -- `runtimeVersion.policy: appVersion`. Add `ios.associatedDomains: ["applinks:cardiapp.eu"]` and `android.intentFilters` (VIEW, autoVerify, https, host `cardiapp.eu`, path `/card/`); `app.config.ts` extends these keys.
- `docs/.well-known/apple-app-site-association` (new, extensionless JSON), `docs/.well-known/assetlinks.json` (new).
- `docs/.htaccess` -- existing rewrite rules plus the ADR `ForceType application/json` block; `test/site-allow-list.test.ts` pins the rule list.
- `.github/workflows/site-deploy.yml:21-27` -- push path filter; `:58-63` -- allow-list env values.
- `test/site-allow-list.test.ts:141-142` -- allow-list pins; `:203-212` -- link checks; `:223-235` -- exact `.htaccess` rules.
- `docs/cicd.md:299-311` -- allow-list table; `:317` -- deletion scope; `:336` -- uptime monitors.
- `docs/adr-2026-11-04-share-page-hosting.md:68-76` -- row 4/5 checks and `.htaccess` snippet; `:98` -- dotfile/deletion rules.
- `scripts/check-android-signing-parity.mjs`, `scripts/lib/signing-fingerprints.mjs` -- read a signed artifact's SHA-256; `fastlane/Fastfile:411-414` -- release signing via `ANDROID_KEYSTORE_*`.
- Release fingerprint (upload key, read from the parity check in the `beta-releases.yml` run 46698518816 log): `EADACC6C6EEDE8CC8CEDAC33847C25A6C8BAD28140792778B9368D99FC7E1E07`. `assetlinks.json` wants uppercase hex in colon-separated pairs.
- Debug fingerprint: `android/app/debug.keystore` (the Expo template's, which `android/app/build.gradle` signs debug builds with): `FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C`. Not `~/.android/debug.keystore`.
- `.github/workflows/site-deploy.yml` stage step (`cp "$src/$f" "_site/$f"`) and upload step (`put ... -o "$f"`) assume root-level files: `.well-known/*` needs its parent directory created in `_site/` and on the host. `mkdir -p -f <dir>` in lftp 4.9.3 succeeds whether or not the directory exists. Never `mirror --delete` it: OVHcloud may keep its own files there.
- `app/+native-intent.tsx`, `core/sharing/share-url.ts` (18.5) -- the HTTPS `/card/#<token>` handler these links reach.

## Tasks & Acceptance

**Execution:**

- [x] `docs/.well-known/apple-app-site-association`, `docs/.well-known/assetlinks.json` (new) -- AASA content per the AC; assetlinks with the release fingerprint (from a release-signed artifact via the signing-parity tool).
- [x] `docs/.htaccess` -- add the ADR `ForceType` block; leave redirect rules untouched.
- [x] `.github/workflows/site-deploy.yml`, `test/site-allow-list.test.ts` -- allow-list the two dotfiles as optional files and their push paths; update pins and `.htaccess` assertion.
- [x] `app.json` -- `ios.associatedDomains` and Android `intentFilters`; run prebuild and build a new native binary on both platforms.
- [x] `.github/workflows/site-deploy.yml` verify step -- when staged, fetch both `/.well-known/` files and fail unless each is 200 with no redirect, `content-type: application/json`, and byte-identical to the staged copy.
- [x] `docs/cicd.md` -- allow-list table, deletion scope, verify step, where each fingerprint comes from, and that the AASA has no uptime monitor (correct the line that says 18.10 adds one).
- [ ] Verification -- the two `curl -sI` checks and the real-device matrix, including an older app version and the not-installed fallback.

**Acceptance Criteria:**

- Given `curl -sI https://cardiapp.eu/.well-known/apple-app-site-association`, then 200, `content-type: application/json`, no redirect, declaring appID `7KU8K25XK5.com.iferoporefi.myloyaltycards` and path `/card/*`.
- Given `curl -sI https://cardiapp.eu/.well-known/assetlinks.json`, then 200, `content-type: application/json`, no redirect, with the release SHA-256 fingerprints for `com.iferoporefi.myloyaltycards`, and not the debug one.
- Given a new native build on real iOS and Android devices, when a share link is tapped warm, cold, or from a messaging app, then the app opens on the import preview.
- Given a phone without the app, then the web page opens; on an older app version the web page opens and its "Open in app" button still works.
- Given `cardi://card/import#<token>`, then the 18.5 path still works.
- Given `app.json`, then `ios.associatedDomains` and Android `intentFilters` are present for `cardiapp.eu` and `runtimeVersion.policy` is unchanged.

## Implementation Notes

### Verified

- The workflow's own upload script ran against a real SFTP server process (macOS `sftp-server`), with `.well-known/` present and absent: both files arrive, and a foreign file already there survives.

### Device check (2026-12-29, final code, Release builds)

Screenshots are in the session scratchpad, outside the repository.

- **Android, `pixel8_api37` emulator (API 37, R8 release).** The domain was approved by hand (`pm set-app-links-user-selection`), because the site files are not live yet. All passed, no crash: share link cold and in dark; `?fbclid=1` added, cold and warm; no token, cold, warm and dark ("This link looks damaged"); `cardi://card/import#<token>`. `/card/` resolves to the app, `/cards` stays with Chrome.
- **iOS, iPhone 17 Pro simulator (Release).** `cardi://card/import#<token>` opens the preview, and without a token the damaged-link page, in dark. The generated entitlements hold `applinks:cardiapp.eu`.
- **Unchecked, needs the live files or real hardware:** HTTPS links on iOS (the simulator cannot associate a domain whose AASA is not live), automatic domain verification on Android, a tap inside a messaging app, the not-installed and older-version fallbacks, iOS in light theme.

### Review loops

- Code review: round 1 APPROVED.
- QA review: round 1 APPROVED.
- Final gates on the same tree: typecheck, lint and format clean; 248 suites, 5149 tests pass.

### Found, not fixed

- After the damaged-link page, a valid link opened in the same session shows the import preview without its "Import card" header title (Story 18.5 screen).
- A shared EAN-13 with a wrong check digit shows an empty grey box instead of a barcode (Story 18.5 preview; seen on iOS with the 18.2 fixture `1234567890123`).

### Going to the human

- **Play App Signing: supplied.** ifero read three SHA-256 values in the Play Console on 2026-12-29: the upload key and two others (`B1:62:CA:53…`, `E9:6D:D2:15…`). All are in `assetlinks.json`. Which certificate each of the two names was not stated; a Play-installed build settles it (`adb shell pm get-app-links`).

## Spec Change Log

- 2026-12-29, ifero, after review round 1: (1) fix the link handler for added parameters and lost tokens, instead of leaving it unchanged; (2) drop the debug fingerprint, whose key is public. Frozen lines, matrix, criteria and epics.md changed to match. Android filter narrowed from `pathPrefix /card` to `path /card/`, so it cannot claim `/cards` or the page's own assets.
- 2026-12-29, ifero ("inizia ma senza monitor, non ne ho più a disposizione"): the Sentry uptime monitor is out of scope. The frozen `Always` line and its task were changed to match; the deploy verify step covers both files at deploy time.

## Review Triage Log

| Layer                                 | Finding                                                                                | Verdict | Route      | Evidence                                                                                                       |
| ------------------------------------- | -------------------------------------------------------------------------------------- | ------- | ---------- | -------------------------------------------------------------------------------------------------------------- |
| project-conventions                   | app.json and assetlinks parsed as implicit any                                         | low     | patch      | Other suites type the parsed value; typed both.                                                                |
| project-conventions                   | Two test titles out of date                                                            | low     | patch      | Renamed.                                                                                                       |
| project-conventions, blind, edge-case | Android `pathPrefix /card` claims `/cards` and the page's assets; iOS claims `/card/*` | medium  | patch      | `pathPrefix` is a raw prefix. Narrowed to `path /card/`, the only form `buildShareUrl` makes.                  |
| blind, edge-case, verification-gap    | Share-page URL without a token, or with a query, ends on the unmatched route           | high    | intent_gap | Reproduced with expo-router's own resolver. The frozen block forbade the fix; ifero approved it on 2026-12-29. |
| blind, edge-case                      | Debug fingerprint in production assetlinks is a public key                             | medium  | intent_gap | It is the Expo template keystore. ifero dropped it on 2026-12-29.                                              |
| blind, edge-case                      | Play app signing fingerprint missing                                                   | high    | patch      | Supplied by ifero on 2026-12-29 and added.                                                                     |
| blind, verification-gap               | Fingerprints checked by shape only                                                     | medium  | patch      | The test now pins the exact list.                                                                              |
| blind                                 | Symlinked `.well-known` bypasses the stage guard                                       | low     | patch      | `-L` tests the last component only; the parent is checked too, with a test.                                    |
| blind                                 | Rollback to a 18.9-18.10 ref drops the AASA content type under a green deploy          | low     | reject     | Real, already documented in cicd.md; a check on unstaged files is more than a direct correction.               |
| blind                                 | If OVHcloud ignores `ForceType` every deploy is red, undocumented                      | medium  | patch      | Failure mode and escalation added to cicd.md.                                                                  |
| blind                                 | A 404 prints curl's error, not the step's own message                                  | low     | reject     | The step still fails loudly, and curl names the 404.                                                           |
| blind                                 | Verify failure tests cover the AASA only                                               | low     | reject     | Both files go through the same loop body; the success test covers both.                                        |
| blind                                 | No order for the App ID and match steps                                                | medium  | patch      | cicd.md now says to do both before merging, with commands.                                                     |
| blind                                 | Apple's CDN and device checks undocumented                                             | low     | patch      | Added to cicd.md.                                                                                              |
| blind                                 | `/card/` answers 404 today                                                             | false   | reject     | Expected: Story 18.8 (PR #374) is not merged, and the site deploys from main.                                  |
| blind                                 | Test title claims OTA separation it does not check                                     | low     | patch      | Renamed.                                                                                                       |
| blind                                 | Tests hard-code host and path                                                          | low     | patch      | Derived from `SHARE_BASE_URL`.                                                                                 |
| verification-gap                      | No test for the claimed URLs that are not exact share links                            | high    | patch      | Cases added to share-intent.test.ts with the approved behaviour.                                               |

## Verification

**Commands:**

- `yarn typecheck` -- expected: exit 0
- `yarn lint` -- expected: exit 0
- `yarn format:check` -- expected: exit 0
- `yarn test` -- expected: all suites pass, including `test/site-allow-list.test.ts`
- `curl -sI https://cardiapp.eu/.well-known/apple-app-site-association` -- expected: `HTTP/2 200`, `content-type: application/json`, no redirect
- `curl -sI https://cardiapp.eu/.well-known/assetlinks.json` -- expected: `HTTP/2 200`, `content-type: application/json`, no redirect

**Manual checks (if no CLI):**

- Real-device matrix on iOS and Android with a fresh native build: warm tap, cold-start tap, messaging-app tap, app not installed, older app version, custom-scheme path. Not OTA-eligible.
