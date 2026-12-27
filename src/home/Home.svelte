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
<div>
  <nav>
    <a class="primary" href="#mixed">{t.mixed}</a>
    <a class="quiet" href="#practice">{t.practise}</a>
    <a class="quiet" href="#puzzle">{t.solve}</a>
    <a class="quiet" href="#profile">{t.profile}</a>
    <a class="quiet" href="#progress"><Solved bind:results /></a>
    <a class="quiet" href="#sources">{t.sources}</a>
  </nav>
  {#if isWebsite && results}<Reminder hasProgress={results.length > 0} />{/if}
</div>

<style>
  /* As wide as the board, unless a low window makes that very small. In such a narrow column, the
     links would take so many rows that even the smallest board leaves no room for them. */
  div {
    --width: max(100%, min(24rem, 100vw - 2rem));
    width: var(--width);
    margin-left: calc((100% - var(--width)) / 2);
  }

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
