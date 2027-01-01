<script lang="ts">
  import Loaded from '../exercise/Loaded.svelte';
  import PageName from '../frame/PageName.svelte';
  import de from '../i18n/de/profile';
  import en from '../i18n/en/profile';
  import { texts } from '../i18n/language.svelte';
  import EmptyBoard from '../board/EmptyBoard.svelte';
  import BoardAndList from '../parts/BoardAndList.svelte';
  import { withNames } from './load';
  import Overview from './Overview.svelte';

  interface Props {
    /** The opening to show, as in "white/Sicilian%20Defense". Otherwise, there is all the rest. */
    part?: string;
  }

  let { part }: Props = $props();

  const t = $derived(texts({ de, en }));
</script>

{#if part}
  <PageName name={t.opening} back="profile" isHidden />
  <Loaded
    load={() => withNames(import('./OpeningView.svelte'))}
    failed={t.openingsNotLoaded}
    isCode
  >
    {#snippet waiting()}
      <BoardAndList>
        {#snippet board()}<EmptyBoard />{/snippet}
      </BoardAndList>
    {/snippet}
    {#snippet children({ View, openings })}<View {part} {openings} />{/snippet}
  </Loaded>
{:else}
  <Overview />
{/if}
