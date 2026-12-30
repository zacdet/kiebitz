<!-- What a button says now, and room for whatever else it may say later. So it always keeps its width,
     and the button beside it keeps its place. -->
<script lang="ts">
  interface Props {
    text: string;
    others: readonly string[];
  }

  let { text, others }: Props = $props();
</script>

<span>
  <span>{text}</span>
  {#each others as other (other)}<i data-name={other} aria-hidden="true"></i>{/each}
</span>

<style>
  span {
    display: grid;
    align-items: center;
  }

  /* All of them in the same place */
  span > * {
    grid-area: 1 / 1;
  }

  i {
    font-style: normal;
    visibility: hidden;
  }

  i::after {
    content: attr(data-name);
  }
</style>
