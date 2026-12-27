<script lang="ts">
  import ExercisePage from './ExercisePage.svelte';
  import { exercises } from './exercises';
  import MistakesPage from './MistakesPage.svelte';
  import Overview from './Overview.svelte';

  interface Props {
    /**
     * What to practise: the key of an exercise, or "mistakes". Otherwise the player has to choose, and
     * the name of an area leads to its exercises.
     */
    part?: string;
  }

  let { part }: Props = $props();

  const exercise = $derived(exercises.find(({ key }) => key === part));
</script>

{#if part === 'mistakes'}
  <MistakesPage />
{:else if exercise}
  {#key exercise}<ExercisePage {exercise} />{/key}
{:else}
  <Overview area={part} />
{/if}
