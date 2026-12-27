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
  <a class="primary" href="#mixed">{t.mixed}</a>
  <a class="quiet" href="#practice">{t.practise}</a>
  <a class="quiet" href="#puzzle">{t.solve}</a>
  <a class="quiet" href="#progress"><Solved bind:results /></a>
  <a class="quiet" href="#sources">{t.sources}</a>
</nav>
{#if isWebsite && results}<Reminder hasProgress={results.length > 0} />{/if}

<style>
  /* One row, or more where they do not fit. App.svelte makes room for them. */
  nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    min-height: 3rem;
    margin-top: 0.5rem;
  }

  .quiet {
    display: grid;
    align-content: center;
    min-height: 2.75rem;
    white-space: nowrap;
    color: var(--quiet);
  }
</style>
