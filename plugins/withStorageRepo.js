// The storage library brings its Android part in its own folder rather than
// from the web, and the build has to be told to look there.
const { withProjectBuildGradle } = require('expo/config-plugins');

const LINE = 'maven { url = uri("$rootDir/../node_modules/@react-native-async-storage/async-storage/android/local_repo") }';

module.exports = config => withProjectBuildGradle(config, c => {
  const file = c.modResults.contents;
  if (file.includes('async-storage/android/local_repo')) return c;
  const changed = file.replace(/allprojects\s*\{\s*repositories\s*\{/, m => `${m}\n    ${LINE}`);
  if (changed === file) throw new Error('withStorageRepo: no place found for the storage library in android/build.gradle');
  c.modResults.contents = changed;
  return c;
});
