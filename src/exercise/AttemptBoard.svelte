<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import Board from '../board/Board.svelte';
  import Controls from '../board/Controls.svelte';
  import deAftermath from '../i18n/de/aftermath';
  import de from '../i18n/de/exercise';
  import enAftermath from '../i18n/en/aftermath';
  import en from '../i18n/en/exercise';
  import { texts } from '../i18n/language.svelte';
  import GreyButton from '../parts/GreyButton.svelte';
  import MainButton from '../parts/MainButton.svelte';
  import { beginPage } from '../page';
  import type { Ask } from '../why/ask';
  import Why from '../why/Why.svelte';
  import type { Attempt } from './attempt';
  import ChoiceButtons from './ChoiceButtons.svelte';
  import type { Demo } from './demo';
  import DemoBoard from './DemoBoard.svelte';
  import { Solving, type Made } from './solving';
  import Stage from './Stage.svelte';

  interface Props {
    /** The attempt before its first move. It never changes: another one needs another board. */
    begun: Attempt;
    /** The way to ask the engine about a move. */
    ask: Ask;
    /** What it is about, if the player may know that beforehand. */
    about?: string;
    /** An example of that. The player can ask for it until there is a result. */
    demo?: Demo;
    /** Whether there is something that could not be kept so far, from this attempt or another. */
    notKept: boolean;
    /** Whether the outcome of the round comes next, and not another puzzle. */
    last?: boolean;
    onresult: (made: Made) => void;
    onnext: () => void;
  }

  let { begun, ask, about, demo, notKept, last = false, onresult, onnext }: Props = $props();

  const t = $derived(texts({ de, en }));
  const aftermathTexts = $derived(texts({ de: deAftermath, en: enAftermath }));

  let attempt = $state.raw(untrack(() => begun));
  let orientation = $state(untrack(() => attempt.player));

  const solving = new Solving(
    untrack(() => attempt),
    untrack(() => ask),
    { onchange: (next) => (attempt = next), onresult: (made) => onresult(made) },
  );

  onMount(() => {
    solving.start();
    return () => solving.end();
  });

  const status = $derived.by(() => {
    const { cost, solved, status, why } = attempt;
    if (cost) return aftermathTexts[cost];
    if (status === 'find') return attempt.player === 'white' ? t.findForWhite : t.findForBlack;
    if (status !== 'solution') return t[status];
    if (why?.gain) return solved ? t[why.gain] : `${t.solution}: ${t[why.gain]}`;
    return solved ? t.solved : t.solution;
  });

  /** What stands in the place of the reason as long as there is nothing to explain. */
  const before = $derived.by(() => {
    if (attempt.awaitsReason) return t.checksReason;
    return attempt.shows ? aftermathTexts[attempt.shows] : about;
  });

  /** The next puzzle begins at the top, also if the page has gone to the reason of this one. */
  function goToNext() {
    beginPage();
    onnext();
  }

  let reasonBox = $state<HTMLElement>();
  /** The reason that the page has shown last, where the page was then, and whether it went there. */
  let shown: { reason: string; at: number; went: boolean } | undefined;

  // With very large letters, not everything has room. Then the page goes to the reason as soon as it
  // is there, and back when the player goes on. Whoever scrolls away meanwhile, such as to see the
  // board again, stays there, even if the reason becomes more exact.
  $effect(() => {
    if (!reasonBox) return;
    const stayed = shown?.at === scrollY;
    if (attempt.why) {
      const reason = reasonBox.textContent.trim();
      if (!reason || reason === shown?.reason || (shown && !stayed)) return;
      const before = scrollY;
      reasonBox.scrollIntoView({ block: 'nearest' });
      shown = { reason, at: scrollY, went: shown?.went || scrollY !== before };
    } else {
      if (shown?.went && stayed) scrollTo(0, 0);
      shown = undefined;
    }
  });

  /** Whether the player looks at the demo. The puzzle waits until that is over. */
  let showsDemo = $state(false);

  function showDemo() {
    showsDemo = true;
    solving.leave();
    beginPage();
  }

  function goOn() {
    showsDemo = false;
    solving.comeBack();
    beginPage();
  }
</script>

{#if demo && showsDemo}
  <DemoBoard {demo} {about} onleave={goOn} />
{/if}
<!-- It stays there even behind the demo, and with it whatever the player has drawn. -->
<div hidden={showsDemo}>
  <Stage isShort={attempt.after === 'solution'}>
    {#snippet board()}
      <!-- The solution waits for a player who draws. -->
      <Board
        position={attempt.line.position}
        lastMove={attempt.line.lastMove}
        {orientation}
        canMove={attempt.canMove}
        marks={attempt.marks}
        onmove={(move) => solving.play(move)}
        ondraw={() => solving.draw()}
      />
    {/snippet}
    {#snippet message()}
      <div class={{ tight: notKept }}>
        <p
          role="status"
          class={{
            right:
              attempt.status === 'found' ||
              (attempt.solved === true && attempt.status !== 'blunder'),
            wrong: attempt.status === 'failed',
          }}
        >
          {status}
        </p>
        {#if notKept}<p role="alert">{t.notKept}</p>{/if}
      </div>
    {/snippet}
    {#snippet next()}
      <!-- It has its place from the start, so that nothing moves when it comes. -->
      <div class={{ none: attempt.solved === undefined }}>
        <MainButton onclick={goToNext}>{last ? t.outcome : t.next}</MainButton>
      </div>
    {/snippet}
    {#snippet reason()}
      <div class="reason" bind:this={reasonBox}><Why why={attempt.why} {before} /></div>
    {/snippet}
    {#snippet choices()}
      <!-- The example can only be asked for as long as nothing else can. -->
      <div class="choices">
        <ChoiceButtons
          choices={attempt.choices}
          onownmove={() => solving.replay()}
          onhint={() => solving.hint()}
          onreveal={() => solving.reveal()}
        />
        {#if demo && attempt.solved === undefined}
          <div class="demo"><GreyButton onclick={showDemo}>{t.demo}</GreyButton></div>
        {/if}
      </div>
    {/snippet}
    {#snippet steps()}
      <!-- Behind the demo, it must not get the keys. -->
      {#if !showsDemo}
        <Controls
          bind:line={() => attempt.line, (line) => solving.browse(line)}
          onward={attempt.onward}
          bind:orientation
        />
      {/if}
    {/snippet}
  </Stage>
</div>

<style>
  p {
    margin: 0;
  }

  [role='status'] {
    font-size: 0.9375rem;
    font-weight: 600;
  }

  /* So that the warning has room below two lines of text */
  .tight p {
    font-size: 0.75rem;
    line-height: 0.875rem;
  }

  /* The signs that the board shows as well, but only for a moment */
  .right::before {
    content: '✓ ';
    color: var(--right);
  }

  .wrong::before {
    content: '✗ ';
    color: var(--wrong);
  }

  [role='alert'] {
    color: var(--wrong);
  }

  .none {
    visibility: hidden;
  }

  .choices {
    display: grid;
  }

  .choices > :global(*) {
    grid-area: 1 / 1;
  }

  .demo {
    justify-self: start;
  }
</style>
