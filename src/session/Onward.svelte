<!-- Where to go from the end of a round. The start page knows what is next. -->
<script lang="ts">
  import de from '../i18n/de/session';
  import en from '../i18n/en/session';
  import { texts } from '../i18n/language.svelte';

  interface Props {
    /** Begins another round of the same kind, if there is one. */
    onagain?: () => void;
    /** Another page the player may want to see first. */
    elsewhere: { address: string; name: string };
  }

  let { onagain, elsewhere }: Props = $props();

  const t = $derived(texts({ de, en }));
</script>

<div>
  <a class="primary" href="#start">{t.onward}</a>
  {#if onagain}<button class="quiet" onclick={onagain}>{t.again}</button>{/if}
  <a class="quiet" href={elsewhere.address}>{elsewhere.name}</a>
</div>

<style>
  div {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    /* On a phone, all three fit side by side only like this. */
    column-gap: min(1.5rem, 4vw);
    margin-top: 1.5rem;
  }

  .quiet {
    line-height: 2.75rem;
    text-decoration: underline;
    color: var(--quiet);
  }
</style>
