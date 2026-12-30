import type { Pages } from '../page';
import MixedPage from './MixedPage.svelte';
import TestPage from './TestPage.svelte';

export default {
  '#mixed': { tab: 'practise', page: MixedPage },
  '#test': { tab: 'practise', page: TestPage },
} satisfies Pages;
