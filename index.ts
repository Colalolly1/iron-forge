import { registerRootComponent } from 'expo';

import App from './App';
import { defineBackgroundSync } from './src/sync/phone';

// Before any screen: Android can start the app's code just for this.
defineBackgroundSync();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
