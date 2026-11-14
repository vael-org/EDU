// Expo's default config detects the pnpm monorepo (watch folders, symlinks) since SDK 52.
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
