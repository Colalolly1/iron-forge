// Lets the app talk to the PC on the home Wi-Fi. Android blocks plain http by
// default, and a PC at home has no web certificate, so what is sent is
// encrypted by the app itself instead (src/sync/secure.ts).
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

module.exports = config => withAndroidManifest(config, c => {
  AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults).$['android:usesCleartextTraffic'] = 'true';
  return c;
});
