<script lang="ts">
  import { opposite } from 'chessops/util';
  import deGame from '../i18n/de/game';
  import de from '../i18n/de/review';
  import dePhases from '../i18n/de/why';
  import enGame from '../i18n/en/game';
  import en from '../i18n/en/review';
  import enPhases from '../i18n/en/why';
  import { texts } from '../i18n/language.svelte';
  import type { Beginning } from '../game/entry';
  import { describeOpponent } from '../game/wording';
  import type { Scene } from './reviewing';

  interface Props {
    /** Who has played. */
    beginning: Beginning;
    scene: Scene;
    /** How much of a hundred something is, in words. */
    percent: (share: number) => string;
  }

  let { beginning, scene, percent }: Props = $props();

  const t = $derived(texts({ de, en }));
  const gameTexts = $derived(texts({ de: deGame, en: enGame }));
  const phases = $derived(texts({ de: dePhases, en: enPhases }));

  const { player } = $derived(beginning);
  const { accuracy, counters } = $derived(scene.review);
  const isBusy = $derived(!scene.isComplete && !scene.hasFailed);
  const sides = $derived([player, opposite(player)]);

  const shares = $derived([
    { part: 'game', name: t.accuracy },
    { part: 'opening', name: phases.opening },
    { part: 'middlegame', name: phases.middlegame },
    { part: 'endgame', name: phases.endgame },
  ] as const);
  const counts = $derived([
    { slip: 'inaccuracy', name: t.inaccuracies },
    { slip: 'mistake', name: t.mistakes },
    { slip: 'blunder', name: t.blunders },
  ] as const);
</script>

<table aria-busy={isBusy}>
  <thead>
    <tr>
      <td>{isBusy ? t.busy : scene.isComplete ? '' : t.incomplete}</td>
      <th scope="col">{t.you}</th>
      <th scope="col" class={{ name: beginning.source }}>
        {describeOpponent(beginning, gameTexts)}
      </th>
    </tr>
  </thead>
  <tbody>
    {#each shares as { part, name } (part)}
      <tr class={{ part: part !== 'game' }}>
        <th scope="row">{name}</th>
        {#each sides as side (side)}
          {const share = $derived(accuracy[side][part])}
          <td>{share === undefined ? '–' : percent(share)}</td>
        {/each}
      </tr>
    {/each}
  </tbody>
  <tbody>
    {#each counts as { slip, name } (slip)}
      <tr>
        <th scope="row">{name}</th>
        {#each sides as side (side)}<td>{counters[side][slip]}</td>{/each}
      </tr>
    {/each}
  </tbody>
</table>

<style>
  table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }

  th,
  td {
    padding: 0.125rem 0 0.125rem 0.75rem;
    font-weight: 400;
    text-align: right;
  }

  th:first-child,
  td:first-child {
    padding-left: 0;
    text-align: left;
  }

  thead,
  .part {
    color: var(--quiet);
  }

  /* Nobody knows how long the name of somebody from elsewhere is. */
  .name {
    overflow-wrap: anywhere;
  }

  .part th {
    padding-left: 1rem;
  }

  tbody + tbody tr:first-child > * {
    padding-top: 0.5rem;
  }

  /* In a narrow column, and on a phone with large letters, the words need all the room that the numbers leave. */
  @container (width < 15rem) {
    table {
      font-size: 0.875em;
      table-layout: fixed;
    }

    thead td {
      width: 45%;
    }

    th,
    td {
      padding-left: 0.25rem;
    }

    .part th {
      padding-left: 0.5rem;
    }
  }

  /* As long as the engine is at work on them, all of them may change. */
  [aria-busy='true'] td {
    color: var(--quiet);
  }
</style>
