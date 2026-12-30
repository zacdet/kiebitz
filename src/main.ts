import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';
import { obey } from './frame/describe';
import { keepApp } from './offline/offline.svelte';
import { isWebsite } from './platform';

const target = document.getElementById('app');

// A browser that is too old shows something else. See public/old-browser.js.
if (target) {
  mount(App, { target });
  if (!isWebsite) window.obey = obey;

  // Only a build has a service worker. It may take what it needs once the page has everything. If
  // the back button brings the page back later, its files may be gone. So this comes again then.
  if (isWebsite && import.meta.env.PROD) addEventListener('pageshow', keepApp);
}
