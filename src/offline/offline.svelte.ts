import { commit } from '../version';

/** Whether the app works without the internet from now on. */
export const offline = $state({ ready: false });

/** Has the browser keep the whole app. Without that, it works as well, but only online. */
export async function keepApp(): Promise<void> {
  // Only the service worker can tell, and one that is gone does not answer.
  offline.ready = false;
  // Without HTTPS there is none.
  if (!('serviceWorker' in navigator)) return;
  const { serviceWorker } = navigator;
  // Some people do not let websites keep anything. Then nothing ever gets ready.
  const nothing = () => undefined;
  // This also looks for a new version, and may take until all of that has arrived. So nobody waits
  // for it: the service worker from the last visit can answer at once.
  void serviceWorker.register('./sw.js').catch(nothing);
  const registration = await serviceWorker.ready.catch(nothing);
  if (!registration?.active) return;
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = ({ data }) => (offline.ready = data);
  registration.active.postMessage(commit, [port2]);
}
