<script lang="ts">
  import Loaded from '../exercise/Loaded.svelte';
  import PageName from '../frame/PageName.svelte';
  import deExercise from '../i18n/de/exercise';
  import de from '../i18n/de/profile';
  import enExercise from '../i18n/en/exercise';
  import en from '../i18n/en/profile';
  import { texts } from '../i18n/language.svelte';
  import EmptyBoard from '../board/EmptyBoard.svelte';
  import BoardAndList from '../parts/BoardAndList.svelte';
  import MainButton from '../parts/MainButton.svelte';
  import { withNames } from './load';
  import Overview from './Overview.svelte';

  interface Props {
    /** The opening to show, as in "white/Sicilian%20Defense". Otherwise, there is all the rest. */
    part?: string;
  }

  let { part }: Props = $props();

  const t = $derived(texts({ de, en }));
  const exerciseTexts = $derived(texts({ de: deExercise, en: enExercise }));
</script>

{#if part}
  <PageName name={t.opening} back="profile" isHidden />
  <div class="look">
    <Loaded
      load={() => withNames(import('./OpeningView.svelte'))}
      failed={t.openingsNotLoaded}
      isCode
    >
      {#snippet waiting()}
        <BoardAndList>
          {#snippet board()}<EmptyBoard />{/snippet}
          {#snippet tools()}{/snippet}
          {#snippet list()}{/snippet}
        </BoardAndList>
      {/snippet}
      {#snippet failing(text, retry)}
        <p role="alert">{text}</p>
        <MainButton onclick={retry}>{exerciseTexts.retry}</MainButton>
      {/snippet}
      {#snippet children({ View, openings })}<View {part} {openings} />{/snippet}
    </Loaded>
  </div>
{:else}
  <Overview />
{/if}

<style>
  [role='alert'] {
    margin: 0.5rem 0;
    color: var(--wrong);
  }
</style>
