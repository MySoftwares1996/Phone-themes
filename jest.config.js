// Quick logic and render tests (run with: bash scripts/check.sh). Not in package.json on purpose: the app's
// scripts are part of the native fingerprint, and changing them would cut installed phones off from OTA updates.
module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/tests/**/*.test.{ts,tsx}'],
  setupFilesAfterEnv: ['<rootDir>/tests/setup.ts'],
  moduleNameMapper: { '^@expo/vector-icons(/.*)?$': '<rootDir>/tests/stubs/icons.tsx' },
};
