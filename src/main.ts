import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';
import { keepApp } from './offline/offline.svelte';
import { isWebsite } from './platform';

mount(App, { target: document.getElementById('app')! });

// Only a build has a service worker. It may take what it needs once the page has everything.
if (isWebsite && import.meta.env.PROD) addEventListener('load', keepApp);
