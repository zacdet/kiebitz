<script lang="ts">
  // Nothing to do here, but svelte-check only knows components with a script.
</script>

<!-- It keeps the place of a board that is not there yet. -->
<div></div>

<style>
  div {
    width: calc(100% - var(--beside));
    aspect-ratio: 1;
    background: url('./squares.svg') 0 0 / 25% 25%;
  }
</style>
