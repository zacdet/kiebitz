<script lang="ts" generics="T">
  import { untrack, type Snippet } from 'svelte';
  import de from '../i18n/de/exercise';
  import en from '../i18n/en/exercise';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import { isOutdated } from '../version';

  interface Props {
    /** Gets the puzzles, or what else it takes. If that fails, the player can have it tried again. */
    load: () => Promise<T>;
    /** What to say if that fails, unless it is about puzzles. */
    failed?: string;
    /** It gets code. Many browsers do not ask for that again on the same page once it has failed. */
    isCode?: boolean;
    /** What to show until then. Otherwise, an empty board keeps the place of the one that comes. */
    waiting?: Snippet;
    /** What to show with that. */
    children: Snippet<[T]>;
  }

  let { load, failed, isCode, waiting, children }: Props = $props();

  const t = $derived(texts({ de, en }));

  let loading = $state.raw(untrack(() => load()));

  /** Tries it again. A page that has been open for long may need the new version for that. */
  async function retry(): Promise<T> {
    // The files of an old version may be gone from the server.
    if (isCode || (await isOutdated())) {
      // A result that could not be kept so far would be gone with this page, so it gets another
      // chance first.
      await progress.catchUp();
      location.reload();
      // Until the new page is there, this one just waits.
      await new Promise(() => {});
    }
    return load();
  }
</script>

{#await loading}
  {#if waiting}{@render waiting()}{:else}<div></div>{/if}
{:then loaded}
  {@render children(loaded)}
{:catch}
  <p role="alert">{failed ?? t.notLoaded}</p>
  <button class="primary" onclick={() => (loading = retry())}>{t.retry}</button>
{/await}

<style>
  /* An empty board, where the one with the puzzle is going to be */
  div {
    width: calc(100% - var(--beside));
    aspect-ratio: 1;
    background: url('../board/squares.svg') 0 0 / 25% 25%;
  }

  /* With large letters, the text needs a second line on a phone. */
  button,
  button:hover:enabled {
    padding-block: 0.75rem;
    line-height: 1.25;
    white-space: normal;
  }
</style>
