<script lang="ts">
  // For tests only: the parts of `src/parts/` in all their states, also those that no page of the app
  // needs yet. The board with its text is not among them.
  import Box from '../../src/parts/Box.svelte';
  import BoxRow from '../../src/parts/BoxRow.svelte';
  import Choice from '../../src/parts/Choice.svelte';
  import GreyButton from '../../src/parts/GreyButton.svelte';
  import MainButton from '../../src/parts/MainButton.svelte';
  import { pressMain } from '../../src/parts/main-button';
  import type { Parts } from './parts-state';

  let now = $state.raw<Parts>({
    disabled: false,
    hidden: false,
    covered: false,
    dialog: false,
    second: false,
  });
  let clicks = $state(0);
  let others = $state(0);
  let side = $state('White');
  let isDeleting = $state(false);

  // This is what the tests call.
  Object.assign(window, {
    change: (changes: Partial<Parts>) => (now = { ...now, ...changes }),
  });
</script>

<!-- As in App.svelte -->
<svelte:window onkeydown={pressMain} />

<main>
  <p role="status">Main {clicks}, others {others}</p>
  <!-- Like the board, where nobody chooses a piece with the keyboard. Further down, a click on it
       would scroll the main button out of sight. -->
  <div class="piece">A piece</div>
  <div class="around" hidden={now.hidden}>
    <MainButton disabled={now.disabled} onclick={() => clicks++}>Go on</MainButton>
    {#if now.covered}<div class="cover"></div>{/if}
  </div>
  {#if now.second}<MainButton onclick={() => clicks++}>Go on differently</MainButton>{/if}
  <GreyButton onclick={() => others++}>Look back</GreyButton>
  <GreyButton pressed={isDeleting} onclick={() => (isDeleting = !isDeleting)}>Delete</GreyButton>
  <GreyButton disabled onclick={() => others++}>Not now</GreyButton>
  <Choice
    name="Side"
    options={['White', 'Black'].map((value) => ({ value, label: value }))}
    value={side}
    onchoose={(value) => (side = value)}
  />
  <Choice
    name="Fixed"
    options={[
      { value: 'One', label: 'One' },
      { value: 'Two', label: 'Two', name: 'Two, in other words' },
    ]}
    value="One"
    disabled
    onchoose={() => others++}
  />
  <Box label="Rows" note="A sentence about them">
    <BoxRow href="#row" small="More about it" count={{ number: 15, of: 'Due' }}>A link</BoxRow>
    <BoxRow leadsOn onclick={() => others++}>An answer</BoxRow>
    <BoxRow>Only a text</BoxRow>
    <BoxRow pressed={isDeleting} onclick={() => others++}>A button</BoxRow>
  </Box>
  <Box ofTerms>
    <div>
      <dt>A term</dt>
      <dd>What it is</dd>
    </div>
  </Box>
  <a href="#link">A link</a>
  <input aria-label="A field" />
  <input type="range" aria-label="A slider" />
  {#if now.dialog}<div role="dialog" aria-label="Choose a piece"></div>{/if}
</main>

<style>
  main {
    display: grid;
    justify-items: start;
    gap: 0.5rem;
    padding: 1rem;
  }

  .around {
    position: relative;
  }

  .cover {
    position: absolute;
    inset: 0;
    background: var(--ground);
  }
</style>
