<script lang="ts">
  import TryOutBoard from '../board/TryOutBoard.svelte';
  import de from '../i18n/de/home';
  import en from '../i18n/en/home';
  import { texts } from '../i18n/language.svelte';
  import { isWebsite } from '../platform';
  import Reminder from '../progress/Reminder.svelte';
  import type { Result } from '../progress/result';
  import Solved from '../progress/Solved.svelte';

  const t = $derived(texts({ de, en }));

  let results = $state.raw<Result[]>();
</script>

<TryOutBoard />
<nav>
  <a class="primary" href="#puzzle">{t.solve}</a>
  <a class="quiet" href="#progress"><Solved bind:results /></a>
  <a class="quiet" href="#sources">{t.sources}</a>
</nav>
{#if isWebsite && results}<Reminder hasProgress={results.length > 0} />{/if}

<style>
  nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 3rem;
    margin-top: 0.5rem;
  }

  .quiet {
    display: grid;
    align-content: center;
    min-height: 2.75rem;
    color: var(--quiet);
  }
</style>
