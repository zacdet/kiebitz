<script lang="ts">
  // For tests only. Exercises will steer the board like this: all of the page comes out of one
  // state, which is replaced as a whole with every change.
  import { Chess } from 'chessops/chess';
  import { parseFen } from 'chessops/fen';
  import type { NormalMove } from 'chessops/types';
  import Board from '../../src/board/Board.svelte';
  import { Line } from '../../src/board/line';
  import type { Program } from './program';

  const fen = new URLSearchParams(location.search).get('fen')!;

  let exercise = $state.raw<(Program & { line: Line }) | undefined>({
    line: Line.from(Chess.fromSetup(parseFen(fen).unwrap()).unwrap()),
    canMove: true,
    marks: [],
    hint: false,
    answer: 'play',
  });

  // This is what the tests call. Without changes to make, the page goes on without the board.
  Object.assign(window, {
    steer: (changes?: Partial<Program>) => {
      exercise = exercise && changes && { ...exercise, ...changes };
    },
  });

  function onmove(move: NormalMove) {
    if (!exercise || exercise.answer === 'leave') exercise = undefined;
    else if (exercise.answer === 'play') exercise = { ...exercise, line: exercise.line.play(move) };
    else exercise = { ...exercise, marks: [{ kind: 'wrong', square: move.to }] };
  }
</script>

{#if exercise}
  {#if exercise.hint}<p>A hint</p>{/if}
  <Board
    position={exercise.line.position}
    lastMove={exercise.line.lastMove}
    canMove={exercise.canMove}
    marks={exercise.marks}
    {onmove}
  />
{/if}

<style>
  p {
    height: 5rem;
    margin: 0;
  }
</style>
