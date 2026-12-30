import type { Pages } from '../page';
import ProfilePage from './ProfilePage.svelte';

export default { '#profile': { tab: 'profile', page: ProfilePage } } satisfies Pages;
