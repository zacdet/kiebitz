<script lang="ts" module>
  import type { FromGames } from '../game/past-blunders';
  import type { Recorded } from '../progress/progress';

  /** A round that is over. */
  export interface Over {
    round: string;
    /** All results there are, not only its own. */
    results: Recorded[];
    /** What the games say by then, if the round has to do with them. */
    fromGames?: FromGames;
    /** Begins another one. */
    again: () => void;
  }
</script>

<script lang="ts">
  import { onDestroy, untrack, type Snippet } from 'svelte';
  import type { Demo } from '../exercise/demo';
  import Loaded from '../exercise/Loaded.svelte';
  import { beginPage } from '../page';
  import { progress } from '../progress';
  import { newId } from '../progress/id';
  import Flow from './Flow.svelte';
  import { isFrom } from './played';
  import type { Round } from './round';

  interface Props {
    /** Makes a round with this id. There may be nothing to play at the moment. */
    begin: (id: string) => Round | Promise<Round | undefined>;
    /** What it is about, if the player may know. */
    about?: string;
    /** An example of that. */
    demo?: Demo;
    /** Looks through the games of the player. Only for rounds with blunders that come from there. */
    lookThrough?: () => Promise<FromGames>;
    /** What to show when the round is over. */
    children: Snippet<[Over]>;
    /** What to show if there is nothing to play. */
    nothing?: Snippet;
  }

  let { begin, about, demo, lookThrough, children, nothing }: Props = $props();

  let id = $state(newId());
  /** The results, as soon as the round is over. */
  let over = $state.raw(untrack(() => lastOne()));

  /** What the browser remembers: which round is over, and how many results it had. */
  type Remembered = { round: string; count: number };

  /**
   * The browser remembers for this page which round is over. So what came of it is still there when
   * the page is loaded again, unless some of its results could not be kept: without them, it would
   * be wrong. If there is none, a new round begins, even if another was not finished.
   */
  async function lastOne(): Promise<Over | undefined> {
    const remembered: Remembered | null = history.state;
    if (!remembered) return undefined;
    const [results, fromGames] = await Promise.all([progress.resultsKeptOrNot(), lookThrough?.()]);
    const { round, count } = remembered;
    const done = [...results, ...(fromGames?.attempts ?? [])].filter(isFrom(round));
    return done.length === count ? { round, results, fromGames, again } : undefined;
  }

  /** As soon as the last result is there, and not only when the player goes on. */
  function remember(count: number) {
    history.replaceState({ round: id, count } satisfies Remembered, '');
  }

  let left = false;
  onDestroy(() => (left = true));

  async function finish(results: Recorded[]) {
    const fromGames = await lookThrough?.();
    if (left) return;
    over = Promise.resolve({ round: id, results, fromGames, again });
    beginPage();
  }

  function again() {
    history.replaceState(null, '');
    id = newId();
    over = Promise.resolve(undefined);
    beginPage();
  }
</script>

{#await over then over}
  {#if over}
    {@render children(over)}
  {:else}
    <Loaded load={async () => begin(id)}>
      {#snippet children(round)}
        {#if round}
          <Flow {round} {about} {demo} onlast={remember} onover={finish} />
        {:else}
          {@render nothing?.()}
        {/if}
      {/snippet}
    </Loaded>
  {/if}
{/await}
