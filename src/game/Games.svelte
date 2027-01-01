<script lang="ts">
  import { dateWriter } from '../i18n/date';
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { language, texts } from '../i18n/language.svelte';
  import GameRow from './GameRow.svelte';
  import LongList from './LongList.svelte';
  import type { Summary } from './summary';
  import { rowOf } from './wording';

  interface Props {
    games: readonly Summary[];
    /** What else there is to say about each of them */
    notes?: readonly string[];
  }

  let { games, notes }: Props = $props();

  const t = $derived(texts({ de, en }));
  const writeDate = $derived(dateWriter(language.current));
</script>

<LongList items={games} key={({ id }) => id} isBox>
  {#snippet row(game, i)}
    <GameRow
      href="#games/{game.id}"
      {...rowOf(game, t, writeDate, notes?.[i])}
      isFirst={i === 0}
      isLast={i === games.length - 1}
    />
  {/snippet}
</LongList>
