/**
 * Stop the Sentry Android Gradle plugin listing the app's dependencies in the APK and sending
 * build telemetry, as `watch-android/app/build.gradle.kts` does. Sentry's Expo plugin has no
 * option for either.
 *
 * ⚠️ List it BEFORE `@sentry/react-native` in `app.json`: the last-registered mod runs first, and
 * this one edits the `sentry { }` block that plugin writes.
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const SETTINGS = '      includeDependenciesReport = false\n      telemetry = false\n';

const withSentryAndroidPrivacy = (config) =>
  withAppBuildGradle(config, (props) => {
    const { contents } = props.modResults;
    if (contents.includes(SETTINGS)) {
      return props;
    }
    const updated = contents.replace(/^\s*sentry \{\n/m, (block) => block + SETTINGS);
    if (updated === contents) {
      throw new Error(
        'No `sentry { }` block in android/app/build.gradle. Check that ' +
          './plugins/with-sentry-android-privacy is listed BEFORE @sentry/react-native in app.json.'
      );
    }
    props.modResults.contents = updated;
    return props;
  });

module.exports = withSentryAndroidPrivacy;
