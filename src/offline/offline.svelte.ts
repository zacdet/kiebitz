import { commit } from '../version';

/** Whether the app works without the internet from now on. */
export const offline = $state({ ready: false });

/** Has the browser keep the whole app. Without that, it works as well, but only online. */
export async function keepApp(): Promise<void> {
  // Some browsers have none, for example Firefox in a private window. Others may not allow it.
  if (!('serviceWorker' in navigator)) return;
  const allowed = await navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  if (!allowed) return;
  const { active } = await navigator.serviceWorker.ready;
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = ({ data }) => (offline.ready = data);
  active!.postMessage(commit, [port2]);
}
