import type { Pages } from '../page';
import GamePage from './GamePage.svelte';
import GamesPage from './GamesPage.svelte';
import ReadInPage from './ReadInPage.svelte';

export default {
  '#play': GamePage,
  '#games': GamesPage,
  '#read-in': ReadInPage,
} satisfies Pages;
