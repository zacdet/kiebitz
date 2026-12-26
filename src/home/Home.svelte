<script lang="ts">
  import TryOutBoard from '../board/TryOutBoard.svelte';
  import de from '../i18n/de/home';
  import en from '../i18n/en/home';
  import { texts } from '../i18n/language.svelte';

  const t = $derived(texts({ de, en }));
</script>

<TryOutBoard />
<nav>
  <a class="primary" href="#puzzle">{t.solve}</a>
  <a class="quiet" href="#sources">{t.sources}</a>
</nav>

<style>
  nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 3rem;
    margin-top: 0.5rem;
  }

  .quiet {
    line-height: 2.75rem;
    color: var(--quiet);
  }
</style>
