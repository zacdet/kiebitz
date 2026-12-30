import type { Pages } from '../page';
import GamePage from './GamePage.svelte';
import GamesPage from './GamesPage.svelte';
import ReadInPage from './ReadInPage.svelte';

export default {
  '#play': { tab: 'play', page: GamePage },
  '#games': { tab: 'play', page: GamesPage },
  '#read-in': { tab: 'play', page: ReadInPage },
} satisfies Pages;
