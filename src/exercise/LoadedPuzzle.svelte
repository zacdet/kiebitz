<!-- What needs puzzles. Until they are there, an empty board is where theirs is going to be, and if they
     do not come, the page says so below it. -->
<script lang="ts" generics="T">
  import type { ComponentProps } from 'svelte';
  import EmptyBoard from '../board/EmptyBoard.svelte';
  import de from '../i18n/de/exercise';
  import en from '../i18n/en/exercise';
  import { texts } from '../i18n/language.svelte';
  import MainButton from '../parts/MainButton.svelte';
  import Loaded from './Loaded.svelte';
  import Stage from './Stage.svelte';

  interface Props extends Pick<ComponentProps<typeof Loaded<T>>, 'load' | 'children'> {
    /** As in `Stage.svelte` */
    isShort?: boolean;
  }

  let { load, children, isShort }: Props = $props();

  const t = $derived(texts({ de, en }));
</script>

{#snippet board()}<EmptyBoard />{/snippet}

<Loaded {load} {children}>
  {#snippet waiting()}<Stage {board} {isShort} />{/snippet}
  {#snippet failing(text, retry)}
    <Stage {board} {isShort}>
      {#snippet message()}<p role="alert">{text}</p>{/snippet}
      {#snippet next()}<MainButton onclick={retry}>{t.retry}</MainButton>{/snippet}
    </Stage>
  {/snippet}
</Loaded>

<style>
  p {
    margin: 0;
  }
</style>
