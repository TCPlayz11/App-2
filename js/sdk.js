import { firebaseConfig } from './config.js';

// Live mode needs the three values Firebase actually requires. Otherwise: demo mode.
export const LIVE = Boolean(firebaseConfig && firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);

export function loadSdk() {
  return LIVE ? import('./vendor/firebase.js') : import('./mock-firebase.js');
}
