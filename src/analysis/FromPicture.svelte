<script lang="ts">
  import type { Chess } from 'chessops/chess';
  import { parseBoardFen } from 'chessops/fen';
  import type { Color } from 'chessops/types';
  import IconButton from '../board/IconButton.svelte';
  import deBoard from '../i18n/de/board';
  import deExercise from '../i18n/de/exercise';
  import de from '../i18n/de/picture';
  import deSetUp from '../i18n/de/setup';
  import enBoard from '../i18n/en/board';
  import enExercise from '../i18n/en/exercise';
  import en from '../i18n/en/picture';
  import enSetUp from '../i18n/en/setup';
  import { texts } from '../i18n/language.svelte';
  import { readFile, type Answer, type Area } from '../image';
  import { beginPage } from '../page';
  import Layout from './Layout.svelte';
  import Picture from './Picture.svelte';
  import SetUp from './SetUp.svelte';

  interface Props {
    /** What somebody has brought. It may be no picture at all. */
    file: File;
    /** The side at the bottom of the board. In the end, it is the same as on the picture. */
    orientation: Color;
    /** Both as in SetUp.svelte */
    onfinish: (position: Chess) => void;
    oncancel: () => void;
    /** Somebody would rather set up the position without the picture. */
    onsetup: () => void;
  }

  let { file, orientation = $bindable(), onfinish, oncancel, onsetup }: Props = $props();

  const t = $derived(texts({ de, en }));
  const boardTexts = $derived(texts({ de: deBoard, en: enBoard }));
  const setUpTexts = $derived(texts({ de: deSetUp, en: enSetUp }));
  const exerciseTexts = $derived(texts({ de: deExercise, en: enExercise }));

  type Kind<K> = Extract<Answer, { kind: K }>;

  /** The picture, as soon as it is open. */
  let opened = $state.raw<Kind<'opened'>>();
  /** What has come of it, unless the app is still looking. */
  let result = $state.raw<Exclude<Answer, Kind<'opened'>>>();

  /** Where somebody has said that the board is. */
  let frame = $state.raw<Area>();
  /** Goes up whenever the app shall look once more. */
  let attempt = $state(0);

  $effect(() => {
    void attempt;
    const goesOn = new AbortController();
    readFile(file, frame, goesOn.signal, (answer) => {
      if (answer.kind === 'opened') opened = answer;
      else show(answer);
    });
    return () => goesOn.abort();
  });

  /** The side at the bottom of the picture. */
  let below = $state<Color>('white');

  function show(answer: typeof result) {
    result = answer;
    if (answer?.kind !== 'read' || answer.reading.kind !== 'board') return;
    below = answer.reading.below;
    beginPage();
  }

  function finish(position: Chess) {
    orientation = below;
    onfinish(position);
  }

  function look(at: Area | undefined) {
    result = undefined;
    frame = at;
    attempt++;
  }

  const found = $derived(result?.kind === 'read' ? result.reading : undefined);

  const words = $derived.by(() => {
    if (!result) return t.searching;
    if (result.kind !== 'read') return t[result.kind];
    return found?.kind === 'several' ? t.severalBoards : t.noBoard;
  });

  // This has a place in the history, like setting up a position, which then takes the same one.
  const address = location.hash;
  // The question about castling had one of its own, on top of that of the pieces.
  if (history.state === 'question') history.back();
  else if (history.state) history.replaceState('picture', '');
  else history.pushState('picture', '');

  /** The way through the history has led out of here, unless it has led to another page. */
  function arrive({ state }: PopStateEvent) {
    // With a board, SetUp.svelte takes care of that.
    if (location.hash !== address || found?.kind === 'board') return;
    if (state === 'pieces') history.replaceState('picture', '');
    else if (!state) oncancel();
  }

  function cancel() {
    oncancel();
    history.back();
  }
</script>

<svelte:window onpopstate={arrive} />

{#if result?.kind === 'read' && found?.kind === 'board'}
  <SetUp
    first={{ board: parseBoardFen(found.fen).unwrap() }}
    picture={{ ...found, excerpt: result.excerpt! }}
    bind:orientation={below}
    onfinish={finish}
    {oncancel}
  />
{:else}
  <Layout>
    {#snippet board()}
      <!-- It stands where the board is going to be, and is as large. -->
      <div class="place">
        {#if opened}
          <Picture
            excerpt={opened.excerpt}
            boards={found?.kind === 'several' ? found.boards : frame && !result ? [frame] : []}
            onframe={result?.kind === 'read' ? look : undefined}
          />
        {/if}
      </div>
    {/snippet}
    {#snippet rest()}
      <p role="status" aria-busy={!result}>{words}</p>
      <div class="buttons">
        {#if result?.kind === 'notLoaded'}
          <button class="primary" onclick={() => look(frame)}>{exerciseTexts.retry}</button>
        {/if}
        <button onclick={onsetup}>{setUpTexts.setUp}</button>
        <div class="end">
          <IconButton label={boardTexts.cancel} icon="M6 6l12 12M18 6L6 18" onclick={cancel} />
        </div>
      </div>
    {/snippet}
  </Layout>
{/if}

<style>
  .place {
    aspect-ratio: 1;
  }

  /* As high as the longest of the sentences, so that nothing below it ever moves */
  p {
    min-height: 2lh;
    margin: 0;
  }

  [aria-busy='true'] {
    color: var(--quiet);
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    margin-right: -0.5rem;
  }

  .buttons > button:not(.primary) {
    min-height: 2.75rem;
    padding: 0 0.5rem;
    font-size: 0.875rem;
    line-height: 1.2;
    color: var(--ink);
    background: var(--press);
  }

  /* As on the analysis board, where it says why */
  @media (forced-colors: active) {
    .buttons > button:not(.primary) {
      border: 1px solid;
    }
  }

  .end {
    margin-left: auto;
  }
</style>
