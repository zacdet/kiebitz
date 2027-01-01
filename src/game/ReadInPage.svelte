<script lang="ts">
  import Loaded from '../exercise/Loaded.svelte';
  import PageName from '../frame/PageName.svelte';
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { texts } from '../i18n/language.svelte';

  const t = $derived(texts({ de, en }));
</script>

<!-- Its list has to be a child of the page itself, see `LongList.svelte`. -->
<div class="column">
  <PageName name={t.readIn} back="play" />
</div>
<!-- What reads a file only comes when somebody opens the page. -->
<Loaded load={() => import('./ReadIn.svelte')} failed={t.pageNotLoaded} isCode>
  {#snippet children({ default: ReadIn })}
    <ReadIn />
  {/snippet}
</Loaded>
