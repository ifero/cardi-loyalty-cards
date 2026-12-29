let mockAction;

jest.mock('expo/config-plugins', () => ({
  withAppBuildGradle: (config, action) => {
    mockAction = action;
    return config;
  }
}));

const withSentryAndroidPrivacy = require('./with-sentry-android-privacy');

const run = (contents) => {
  withSentryAndroidPrivacy({});
  return mockAction({ modResults: { contents } }).modResults.contents;
};

describe('withSentryAndroidPrivacy', () => {
  it('turns off the dependency report and telemetry, once', () => {
    const once = run('android {}\n\n  sentry {\n      includeProguardMapping = true\n  }');

    expect(once).toContain(
      'sentry {\n      includeDependenciesReport = false\n      telemetry = false\n      includeProguardMapping = true'
    );
    expect(run(once)).toBe(once);
  });

  it('throws when the block is missing, naming the ordering as the likely cause', () => {
    expect(() => run('android {}')).toThrow(/BEFORE @sentry\/react-native/);
  });
});
