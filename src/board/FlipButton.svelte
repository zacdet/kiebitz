<script lang="ts">
  import type { Color } from 'chessops/types';
  import { opposite } from 'chessops/util';
  import de from '../i18n/de/board';
  import en from '../i18n/en/board';
  import { texts } from '../i18n/language.svelte';
  import IconButton from './IconButton.svelte';

  interface Props {
    /** The side at the bottom of the board. */
    orientation: Color;
  }

  let { orientation = $bindable() }: Props = $props();

  const t = $derived(texts({ de, en }));
</script>

<IconButton
  label={t.flip}
  command="flip"
  icon="M8 20V5M4 9l4-4 4 4M16 4v15M12 15l4 4 4-4"
  onclick={() => (orientation = opposite(orientation))}
/>
