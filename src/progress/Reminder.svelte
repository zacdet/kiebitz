<script lang="ts">
  import de from '../i18n/de/reminder';
  import en from '../i18n/en/reminder';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '.';
  import { takeReminder } from './reminder';

  interface Props {
    /** Whether the player has solved anything here. If not, they may still have played a game. */
    hasResults: boolean;
  }

  const { hasResults }: Props = $props();
  const t = $derived(texts({ de, en }));

  const hasProgress = async (hasResults: boolean) =>
    hasResults || (await progress.games.list()).games.length > 0;
</script>

{#await hasProgress(hasResults).then(takeReminder) then reminder}
  {#if reminder === 'save'}
    <p>{t.mayBeDeleted} <a href="#progress">{t.save}</a></p>
  {:else if reminder === 'readIn'}
    <p>{t.practisedBefore} <a href="#progress">{t.readIn}</a></p>
  {/if}
{:catch}
  <!-- Whoever forbids the website to keep anything gets no reminders. -->
{/await}

<style>
  p {
    margin: 0;
    color: var(--quiet);
  }

  a {
    color: var(--ink);
  }

  /* For a finger, a line is too low. So whatever is above and below the link belongs to it as well. */
  @media (pointer: coarse) {
    a {
      display: inline-block;
      position: relative;
    }

    a::after {
      content: '';
      position: absolute;
      inset: -0.9375rem 0;
    }
  }
</style>
