<script lang="ts">
  import de from '../i18n/de/exercise';
  import en from '../i18n/en/exercise';
  import { texts } from '../i18n/language.svelte';
  import { loadPuzzles } from './load';
  import { fromEasyToHard } from './order';
  import PuzzleBoard from './PuzzleBoard.svelte';

  const t = $derived(texts({ de, en }));

  const load = () => loadPuzzles().then(fromEasyToHard);

  let loading = $state.raw(load());
  let current = $state(0);
</script>

{#await loading then puzzles}
  {#key current}
    <PuzzleBoard puzzle={puzzles[current % puzzles.length]!} onnext={() => current++} />
  {/key}
{:catch}
  <p role="alert">{t.notLoaded}</p>
  <button class="primary" onclick={() => (loading = load())}>{t.retry}</button>
{/await}
