<script lang="ts">
  import { Recorder } from '../progress/recorder.svelte';
  import { loadPuzzles } from './load';
  import Loaded from './Loaded.svelte';
  import { fromEasyToHard } from './order';
  import PuzzleBoard from './PuzzleBoard.svelte';

  /** It outlasts the puzzle that caused a warning, so it has no place in `PuzzleBoard`. */
  const recorder = new Recorder();

  let current = $state(0);
</script>

<Loaded load={() => loadPuzzles().then(fromEasyToHard)}>
  {#snippet children(puzzles)}
    {#key current}
      <PuzzleBoard
        puzzle={puzzles[current % puzzles.length]!}
        notKept={recorder.notKept}
        onresult={(attempt) => recorder.record({ kind: 'free', ...attempt })}
        onnext={() => current++}
      />
    {/key}
  {/snippet}
</Loaded>
