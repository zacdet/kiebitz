<!-- What a page is called, and where the way back leads from there. Every page has this once from its
     beginning. A part of it that has a name of its own has it again, and as long as that is there, it
     counts instead: a game that has begun, for example. -->
<script lang="ts" module>
  import type { Tab } from '../page';

  export interface Naming {
    /** The first heading of the page, and what the document is called */
    name: string;
    /**
     * Where the arrow leads, and what it is called there: to the first page of this tab, to the page
     * with this address, or to a place without one. Without this, there is no arrow.
     */
    back?: Tab | { name: string; address: string } | { name: string; go: () => void } | undefined;
    /**
     * Whether this is where the tab leads. Then a click on it changes nothing. If it does not say, it
     * is so wherever there is no way back.
     */
    isFirst?: boolean;
    /** What a click on the tab does, unless the address of its first page is enough for that. */
    toFirst?: () => void;
  }

  /**
   * All that are there. This is no state, because an effect that ends would still see the list as it
   * was before the next page came.
   */
  const all: Naming[] = [];
  let current = $state.raw<Naming>();

  /** The one that counts. Until the first page is there, there is none. */
  export const latest = () => current;
</script>

<script lang="ts">
  interface Props extends Naming {
    /** It is only there for screen readers. */
    isHidden?: boolean;
  }

  let { isHidden = false, ...naming }: Props = $props();

  // Unlike others, this kind of effect also ends for a page that is gone again at once.
  $effect.pre(() => {
    all.push(naming);
    current = naming;
    return () => {
      all.splice(all.indexOf(naming), 1);
      current = all.at(-1);
    };
  });

  const counts = $derived(current === naming);

  $effect(() => {
    if (counts) document.title = `${naming.name} – Freibauer`;
  });
</script>

{#if counts}<h1 class={{ hidden: isHidden }}>{naming.name}</h1>{/if}

<style>
  .hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
