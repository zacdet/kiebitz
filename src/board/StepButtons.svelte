<script lang="ts" generics="T">
  import type { Snippet } from 'svelte';

  interface Step {
    /** Pressing it does the same as the button, wherever the player is on the page. */
    key: string;
    label: string;
    /** Drawn with a line, 24 units wide and high. */
    icon: string;
    to: T;
  }

  interface Props {
    steps: Step[];
    /** Where the player is. A step that does not lead anywhere else is not possible. */
    at: T;
    /** More buttons, to the right of these. */
    children?: Snippet;
  }

  let { steps, at = $bindable(), children }: Props = $props();

  function onkeydown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const step = steps.find(({ key }) => key === event.key);
    if (!step) return;
    // The page must not scroll as well.
    event.preventDefault();
    at = step.to;
  }
</script>

<svelte:window {onkeydown} />

<div>
  {#each steps as { key, label, icon, to } (key)}
    <button aria-label={label} title={label} disabled={to === at} onclick={() => (at = to)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>
    </button>
  {/each}
  {@render children?.()}
</div>

<style>
  /* On a phone with large letters, all of them together get as narrow as the page. */
  div {
    display: flex;
    min-width: 0;
    margin-right: -0.5rem;
  }

  div :global(button) {
    width: 2.75rem;
    min-width: 0;
    height: 2.75rem;
    padding: 0.5rem;
  }

  div :global(path) {
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
