// Mutation testing (StrykerJS) for the points and permission rules: the
// redemption and rewards domain and use-cases, their role policies, and the
// adapters whose transactions enforce the rules. Run: npm run test:mutation.
// Not part of CI (it takes minutes); the score goes in the PR of a change to
// these rules. The build fails below the `break` threshold.
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
const config = {
  testRunner: 'vitest',
  plugins: ['@stryker-mutator/vitest-runner'],
  vitest: { configFile: 'vitest.config.mts' },
  coverageAnalysis: 'perTest',
  mutate: [
    'lib/core/redemption/**/*.ts',
    'lib/core/rewards/**/*.ts',
    'lib/infra/redemption/*.ts',
    'lib/infra/rewards/*.ts',
    '!**/*.test.ts',
    '!**/testing/**',
  ],
  reporters: ['clear-text', 'progress', 'html', 'json'],
  htmlReporter: { fileName: 'reports/mutation/index.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
  thresholds: { high: 90, low: 80, break: 80 },
  tempDirName: '.stryker-tmp',
  cleanTempDir: 'always',
}

export default config
