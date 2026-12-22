module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/src/tests/**/*.test.js'],
  testPathIgnorePatterns: ['/node_modules/', 'mongo\\.live\\.test\\.js$'],
  setupFiles: ['<rootDir>/src/tests/setupEnv.js'],
  verbose: true,
  forceExit: true
};
