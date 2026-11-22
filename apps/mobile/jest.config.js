/** Jest for the Expo app (jest-expo preset). pnpm keeps packages under node_modules/.pnpm, so the
 * React Native / Expo packages that ship untranspiled code are matched with or without that prefix. */
module.exports = {
  preset: 'jest-expo',
  // Tests live under src/ only: expo-router would treat a test file inside app/ as a screen.
  testMatch: ['<rootDir>/src/**/*.test.{ts,tsx}'],
  transformIgnorePatterns: [
    'node_modules/(?!(?:\\.pnpm/[^/]+/node_modules/)?((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|expo-.*|react-navigation|@react-navigation/.*|react-native-svg|standard-navigation))',
  ],
};
