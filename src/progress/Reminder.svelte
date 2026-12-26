<script lang="ts">
  import de from '../i18n/de/reminder';
  import en from '../i18n/en/reminder';
  import { texts } from '../i18n/language.svelte';
  import { takeReminder } from './reminder';

  interface Props {
    hasProgress: boolean;
  }

  const { hasProgress }: Props = $props();
  const t = $derived(texts({ de, en }));
</script>

<!-- App.svelte makes room below the board for whatever has this class. -->
{#await takeReminder(hasProgress) then reminder}
  {#if reminder === 'save'}
    <p class="reminder">{t.mayBeDeleted} <a href="#progress">{t.save}</a></p>
  {:else if reminder === 'readIn'}
    <p class="reminder">{t.practisedBefore} <a href="#progress">{t.readIn}</a></p>
  {/if}
{:catch}
  <!-- Whoever forbids the website to keep anything gets no reminders. -->
{/await}

<style>
  p {
    margin: 0.5rem 0 0;
    color: var(--quiet);
  }

  a {
    color: var(--ink);
  }
</style>
