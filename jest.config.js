/**
 * Jest Configuration
 * Story 2.2: Add Card Manually - Testing Setup
 */

module.exports = {
  preset: '@react-native/jest-preset',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  transformIgnorePatterns: [
    'node_modules/(?!(react-native|@react-native|react-native-unistyles|react-native-nitro-modules|react-native-edge-to-edge|expo|expo-asset|expo-constants|expo-file-system|expo-font|expo-linking|expo-sqlite|@expo|expo-modules-core|expo-haptics|expo-status-bar|burnt|zod|@hookform|react-hook-form|@react-native-picker|@formatjs)/)'
  ],
  // ORDER IS SIGNIFICANT. Jest applies only the FIRST pattern that matches a
  // request, so `\.svg$` MUST precede the `^@/` alias. With the alias first, an
  // `@/assets/…foo.svg` import never reached `svgMock.js`: it resolved to the real
  // file and the react-native preset's asset transformer handed back a plain
  // `{ testUri }` OBJECT. That is correct for a `.png` consumed as an `<Image>`
  // source, but wrong for an SVG, which `react-native-svg-transformer` turns into
  // a React COMPONENT at runtime — so tests silently disagreed with the app. It
  // also made `BrandLogo`'s `typeof source === 'function'` discriminator
  // impossible to satisfy from real data, hiding its SVG branch from every test.
  // `.png` still lands on the alias and still yields an asset object, unchanged.
  moduleNameMapper: {
    '\\.svg$': '<rootDir>/__mocks__/svgMock.js',
    '^@/(.*)$': '<rootDir>/$1',
    '^@bwip-js/react-native$': '<rootDir>/__mocks__/@bwip-js/react-native.js',
    // Story 22.2: the app imports each lucide icon from its own module
    // (`lucide-react-native/icons/<name>`). The package's `exports` map sends the
    // `react-native` condition (the preset's `customExportConditions`) to an ESM
    // `.mjs` file, which Jest cannot parse untransformed; this points it at the
    // CommonJS build of the same icon, published alongside, so tests render the real
    // icon.
    '^lucide-react-native/icons/(.*)$':
      '<rootDir>/node_modules/lucide-react-native/dist/cjs/icons/$1.js',
    // Expo SDK 58's expo-asset (via expo-status-bar) imports this exports-only subpath of
    // react-native; the preset's generic `^react-native($|/.*)` mapper rewrites it to a file
    // path that does not exist. Our entries are consulted before the preset's.
    '^react-native/unstable-internals-do-not-use$':
      '<rootDir>/node_modules/react-native/src/unstable-internals-do-not-use.js'
  },
  testMatch: ['**/*.test.[jt]s?(x)'],
  // Nested Claude Code worktrees (.claude/worktrees/*) are full repo copies. Left
  // visible they duplicate every `__mocks__/` and module in the tree, so Jest's Haste
  // map warns `duplicate manual mock found: svgMock` and discovery balloons from ~170
  // test files to ~2100 — this checkout would run other branches' suites as its own.
  //
  // The `<rootDir>` anchor is load-bearing. Both options are regexes matched against
  // ABSOLUTE paths, so a bare `/.claude/` also matched the path of the worktree Jest was
  // running *inside* — every test path under `.claude/worktrees/<branch>/` was ignored,
  // giving "No tests found" and exit 1, which made `.husky/pre-push` (it runs `yarn test`)
  // impossible to pass from a worktree and pushed developers toward the forbidden
  // `--no-verify`. Anchored, the patterns exclude only a `.claude/` nested *under this
  // rootDir*, wherever the checkout itself happens to live.
  testPathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/.claude/',
    'babel.config.test.js',
    'targets/watch/'
  ],
  modulePathIgnorePatterns: ['<rootDir>/.claude/'],
  collectCoverageFrom: [
    'features/**/*.{ts,tsx}',
    'core/**/*.{ts,tsx}',
    'shared/**/*.{ts,tsx}',
    '!**/*.d.ts',
    '!**/index.ts',
    // shared/-scoped excludes (Story 16.13) — kept off the global glob so
    // core/features accounting is unchanged:
    '!shared/types/**', // type-only modules; erased at compile (as with !**/*.d.ts)
    '!shared/theme/spacing.ts' // pure re-export of tokens.generated; no logic/branches of its own to cover
  ],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80
    }
  },
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],

  transform: {
    '^.+\\.(js|jsx|ts|tsx)$': ['babel-jest', { configFile: './babel.config.test.js' }]
  }
};
