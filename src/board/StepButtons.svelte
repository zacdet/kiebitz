<script lang="ts" generics="T">
  import type { Snippet } from 'svelte';
  import type { Command } from '../progress/mac-shell';
  import IconButton from './IconButton.svelte';

  interface Step {
    /** Pressing it does the same as the button, wherever the player is on the page. */
    key: string;
    label: string;
    /** Drawn with a line, 24 units wide and high. */
    icon: string;
    to: T;
    command?: Command;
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
  {#each steps as { key, label, icon, to, command } (key)}
    <IconButton {label} {icon} {command} disabled={to === at} onclick={() => (at = to)} />
  {/each}
  {@render children?.()}
</div>

<style>
  /* One group, as wide as its buttons. On a phone with large letters, all of them together get as narrow
     as the page. */
  div {
    display: flex;
    align-self: center;
    width: fit-content;
    min-width: 0;
    max-width: 100%;
    border-radius: 99rem;
    background: var(--fill);
  }

  @media (forced-colors: active) {
    div {
      outline: 1px solid;
    }
  }
</style>
