import type { Pages } from '../page';
import GamePage from './GamePage.svelte';
import GamesPage from './GamesPage.svelte';

export default { '#play': GamePage, '#games': GamesPage } satisfies Pages;
