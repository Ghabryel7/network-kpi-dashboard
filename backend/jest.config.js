/**
 * SURF DASHBOARD - JEST CONFIGURATION
 * Configuração para testing framework com coverage de 80%
 * Conforme especificado no ULTRATHINK_OPTIMIZATION_REPORT
 */

module.exports = {
  // Environment
  testEnvironment: 'node',

  // Test files pattern
  testMatch: [
    '**/tests/**/*.test.js',
    '**/?(*.)+(spec|test).js'
  ],

  // Coverage configuration
  collectCoverage: true,
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html', 'json'],

  // Coverage thresholds - Meta: 80% conforme relatório
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 75,
      lines: 80,
      statements: 80
    }
  },

  // Files to collect coverage from
  collectCoverageFrom: [
    'services/**/*.js',
    'routes/**/*.js',
    'config/**/*.js',
    'middleware/**/*.js',
    '!**/node_modules/**',
    '!**/tests/**',
    '!**/coverage/**',
    '!server.js' // Exclude main server file for now
  ],

  // Test setup
  setupFilesAfterEnv: ['<rootDir>/tests/setup.js'],

  // Timeout for tests
  testTimeout: 30000,

  // Handle ES modules
  moduleFileExtensions: ['js', 'json'],

  // Ignore patterns
  testPathIgnorePatterns: [
    '/node_modules/',
    '/coverage/',
    '/dist/',
    '/logs/'
  ],

  // Verbose output
  verbose: true,

  // Detect open handles (for proper cleanup)
  detectOpenHandles: true,
  forceExit: true,

  // Coverage exclusions for specific files
  coveragePathIgnorePatterns: [
    '/node_modules/',
    '/tests/',
    '/scripts/',
    '/logs/'
  ]
};