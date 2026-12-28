import type { Pages } from '../page';
import MixedPage from './MixedPage.svelte';
import TestPage from './TestPage.svelte';

export default { '#mixed': MixedPage, '#test': TestPage } satisfies Pages;
