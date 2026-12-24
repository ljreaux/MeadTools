// Sentry's wrapper around Expo's default Metro config adds a debug ID to each
// bundle, so crash reports match the source maps uploaded for that build or
// update. Expo's default config already handles the npm workspace.
const { getSentryExpoConfig } = require("@sentry/react-native/metro");

module.exports = getSentryExpoConfig(__dirname);
