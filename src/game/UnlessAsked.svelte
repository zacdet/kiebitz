<!-- The main button, but in grey as long as the app asks whether the player is sure. Then Enter must not
     answer that with something else, and a click still can. It has the same size, so nothing moves. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import GreyButton from '../parts/GreyButton.svelte';
  import MainButton from '../parts/MainButton.svelte';

  interface Props {
    isAsking: boolean;
    onclick: () => void;
    children: Snippet;
  }

  let { isAsking, onclick, children }: Props = $props();
</script>

{#if isAsking}
  <span><GreyButton {onclick}>{@render children()}</GreyButton></span>
{:else}
  <MainButton {onclick}>{@render children()}</MainButton>
{/if}

<style>
  /* As in `MainButton.svelte` */
  span {
    --side: min(1rem, 5vw);
    font-weight: 500;
  }
</style>
