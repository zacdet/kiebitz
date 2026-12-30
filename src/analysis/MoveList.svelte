<script lang="ts">
  import type { Line } from '../board/line';
  import de from '../i18n/de/analysis';
  import deNames from '../i18n/de/why';
  import en from '../i18n/en/analysis';
  import enNames from '../i18n/en/why';
  import { texts } from '../i18n/language.svelte';
  import Notation from './Notation.svelte';
  import { spoken, writeDown } from './notation';

  interface Props {
    /** All of its moves are there, and the last one on the board stands out. */
    line: Line;
    /** After so many of them, somebody has left the game and gone on with moves of their own. */
    parting?: number | undefined;
    /** The player wants to see the position after so many of them. */
    onchoose: (ply: number) => void;
    /** What there is to say about a move: the sign behind it, and what that means. */
    remark?: (ply: number) => { sign: string; words: string } | undefined;
  }

  let { line, parting = Infinity, onchoose, remark }: Props = $props();

  const t = $derived(texts({ de, en }));
  const names = $derived(texts({ de: deNames, en: enNames }));
</script>

<ol aria-label={t.moves}>
  {#each writeDown(line, parting) as { number, moves } (number)}
    {const isOwn = $derived(moves[0]!.ply > parting)}
    <li class={{ own: isOwn, black: number.endsWith('…') }}>
      <span>{number}</span>
      {#each moves as { ply, san } (ply)}
        {const said = $derived(remark?.(ply))}
        <button
          aria-label={[spoken(san, t, names), isOwn && t.ownMove, said?.words]
            .filter(Boolean)
            .join(', ')}
          aria-current={ply === line.ply || undefined}
          onclick={() => onchoose(ply)}
        >
          <Notation {san} />{said?.sign}
        </button>
      {/each}
    </li>
  {/each}
</ol>

<style>
  ol {
    padding: 0;
    margin: 0;
    list-style: none;
    color: var(--quiet);
  }

  /* One line for each turn, with White at the left and Black at the right. With very large letters, a
     move goes to the next line. */
  li {
    --number: 2.25em;
    --least: 5em;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
  }

  span {
    flex: 0 0 var(--number);
    font-variant-numeric: tabular-nums;
  }

  .own {
    border-bottom: 2px solid var(--range);
  }

  button {
    flex: 1 1 var(--least);
    max-width: max(var(--least), (100% - var(--number)) / 2);
    min-height: 1.5rem;
    padding: 0 0.375rem;
    border-radius: 0.4375rem;
    text-align: left;
    color: var(--ink);
  }

  .black button {
    margin-left: auto;
  }

  ol button[aria-current] {
    font-weight: 600;
    background: var(--press);
  }

  @media (pointer: coarse) {
    button {
      min-height: 2.75rem;
    }
  }

  /* As on the analysis board: there, a system that replaces the colours takes away the ground. */
  @media (forced-colors: active) {
    ol button[aria-current] {
      color: Canvas;
      background: CanvasText;
      outline-color: Canvas;
      outline-offset: -4px;
      forced-color-adjust: none;
    }
  }
</style>
