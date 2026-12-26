<script lang="ts">
  import de from '../i18n/de/exercise';
  import en from '../i18n/en/exercise';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import type { Result } from '../progress/result';
  import { loadPuzzles } from './load';
  import { fromEasyToHard } from './order';
  import { area, type Puzzle } from './puzzle';
  import PuzzleBoard from './PuzzleBoard.svelte';

  const t = $derived(texts({ de, en }));

  const load = () => loadPuzzles().then(fromEasyToHard);

  let loading = $state.raw(load());
  let current = $state(0);
  /** It stays until everything is kept, whichever puzzle is on the board by then. */
  let notKept = $state(progress.notKept);

  /** Nobody waits for this. The player goes on while it is written. */
  async function record(puzzle: Puzzle, result: Pick<Result, 'solved' | 'duration'>) {
    const { id, rating, deviation } = puzzle;
    await progress.record({
      kind: 'free',
      puzzle: { id, rating, deviation, area: area(puzzle) },
      ...result,
    });
    notKept = progress.notKept;
  }
</script>

{#await loading then puzzles}
  {#key current}
    {const puzzle = $derived(puzzles[current % puzzles.length]!)}
    <PuzzleBoard
      {puzzle}
      {notKept}
      onresult={(result) => record(puzzle, result)}
      onnext={() => current++}
    />
  {/key}
{:catch}
  <p role="alert">{t.notLoaded}</p>
  <button class="primary" onclick={() => (loading = load())}>{t.retry}</button>
{/await}
