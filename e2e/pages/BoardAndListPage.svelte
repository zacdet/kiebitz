<script lang="ts">
  // For tests only: a board with a very long list, as the review and the analysis board have it. Until
  // one of them uses this, no page of the app does.
  import { Chess } from 'chessops/chess';
  import Board from '../../src/board/Board.svelte';
  import BoardAndList from '../../src/parts/BoardAndList.svelte';
  import GreyButton from '../../src/parts/GreyButton.svelte';

  const hasBar = location.hash === '#bar';
  let clicks = $state(0);
</script>

{#snippet bar()}<div class="bar"></div>{/snippet}

<!-- Where the app has its tabs. They cover what is behind them, so everything has to end above. -->
<nav><button>A tab</button></nav>
<div class="page look">
  <BoardAndList {...hasBar && { bar }}>
    {#snippet board()}
      <Board position={Chess.default()} onmove={() => {}} />
    {/snippet}
    {#snippet tools()}
      <p role="status">Clicks: {clicks}</p>
      <GreyButton onclick={() => clicks++}>A tool</GreyButton>
    {/snippet}
    {#snippet list()}
      <ol>
        {#each { length: 200 }, i}
          <li><button onclick={() => clicks++}>Row {i + 1}</button></li>
        {/each}
      </ol>
    {/snippet}
  </BoardAndList>
</div>

<style>
  /* As in App.svelte */
  .page {
    margin: var(--header) clamp(0.5rem, 50vw - 17.75rem, 1rem) 0;
    container-type: inline-size;
  }

  nav {
    position: fixed;
    inset: 0 0 auto;
    height: var(--header);
    background: var(--box);
  }

  @media (width < 35rem) {
    nav {
      inset: auto 0 0;
      height: var(--tabs);
    }
  }

  .bar {
    height: 100%;
    background: var(--pale);
  }

  ol {
    padding: 0;
    margin: 0;
    list-style: none;
  }

  li button {
    min-height: 1.75rem;
  }
</style>
