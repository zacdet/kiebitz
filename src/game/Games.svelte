<script lang="ts">
  import { dateWriter } from '../i18n/date';
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { language, texts } from '../i18n/language.svelte';
  import LongList from './LongList.svelte';
  import Row from './Row.svelte';
  import type { Summary } from './summary';
  import { describeEnd, describeOpponent, describeTime, type RowLine } from './wording';

  interface Props {
    games: readonly Summary[];
    /** What else there is to say about each of them */
    notes?: readonly string[];
  }

  let { games, notes }: Props = $props();

  const t = $derived(texts({ de, en }));
  const writeDate = $derived(dateWriter(language.current));

  /** Against whom it was and how it has ended, when and with what, and what else there is to say. */
  const linesFor = (game: Summary, note?: string): RowLine[] => [
    [describeOpponent(game.beginning, t), describeEnd(game, t)],
    [describeTime(game, writeDate), t[game.beginning.player]],
    ...(note ? [[note] satisfies RowLine] : []),
  ];
</script>

<LongList items={games} key={({ id }) => id}>
  {#snippet row(game, i)}
    <Row href="#games/{game.id}" lines={linesFor(game, notes?.[i])} />
  {/snippet}
</LongList>
