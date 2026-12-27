<script lang="ts">
  import TryOutBoard from '../board/TryOutBoard.svelte';
  import de from '../i18n/de/home';
  import en from '../i18n/en/home';
  import { texts } from '../i18n/language.svelte';
  import Solved from '../progress/Solved.svelte';

  const t = $derived(texts({ de, en }));
</script>

<TryOutBoard />
<nav>
  <a class="primary" href="#mixed">{t.mixed}</a>
  <a class="quiet" href="#puzzle">{t.solve}</a>
  <a class="quiet" href="#profile">{t.profile}</a>
  <a class="quiet" href="#progress"><Solved /></a>
  <a class="quiet" href="#sources">{t.sources}</a>
</nav>

<style>
  /* One row, or two on a narrow screen */
  nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    /* A low window has no room for a second row. Where letters are wide, the links move closer. */
    gap: 0.5rem 0.375rem;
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
