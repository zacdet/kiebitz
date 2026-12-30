<script lang="ts">
  import type { Snippet } from 'svelte';
  import de from '../i18n/de/practice';
  import en from '../i18n/en/practice';
  import { texts } from '../i18n/language.svelte';
  import Box from '../parts/Box.svelte';
  import BoxRow from '../parts/BoxRow.svelte';
  import { progress } from '../progress';
  import { doneIn } from '../session/played';
  import RoundEnd from '../session/RoundEnd.svelte';
  import type { Over } from '../session/RoundPage.svelte';

  interface Props {
    over: Over;
    /** Whether there is anything left for another round. */
    more: boolean;
    /** How things stand now: at this exercise, or with the mistakes that are due. */
    children: Snippet;
  }

  let { over, more, children }: Props = $props();

  const t = $derived(texts({ de, en }));

  const done = $derived(doneIn(over.round, over.results, over.fromGames?.attempts));
  const solved = $derived(done.filter(({ solved }) => solved).length);
</script>

<RoundEnd
  done={{ solved, count: done.length }}
  notKept={progress.notKept}
  onagain={more ? over.again : undefined}
  elsewhere={{ address: '#practice', name: t.all }}
>
  <Box><BoxRow>{@render children()}</BoxRow></Box>
</RoundEnd>
