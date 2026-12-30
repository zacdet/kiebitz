<script lang="ts">
  import type { Chess } from 'chessops/chess';
  import { parseBoardFen } from 'chessops/fen';
  import type { Color } from 'chessops/types';
  import IconButton from '../board/IconButton.svelte';
  import PageName from '../frame/PageName.svelte';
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
  import type { Setting } from './flaw';
  import Layout from './Layout.svelte';
  import Picture from './Picture.svelte';
  import SetUp from './SetUp.svelte';
  import { addStep, currentStep, goToFirst, replaceStep } from './steps';

  interface Props {
    /** What somebody has brought. It may be no picture at all. */
    file: File;
    /** What there is to begin with for whoever would rather set up the position by hand. */
    first: Setting;
    /** The side at the bottom of the board. In the end, it is the same as on the picture. */
    orientation: Color;
    /** All as in SetUp.svelte */
    from: string;
    onfinish: (position: Chess) => void;
    oncancel: () => void;
    onleave: () => void;
  }

  let {
    file,
    first,
    orientation = $bindable(),
    from,
    onfinish,
    oncancel,
    onleave,
  }: Props = $props();

  const t = $derived(texts({ de, en }));
  const boardTexts = $derived(texts({ de: deBoard, en: enBoard }));
  const setUpTexts = $derived(texts({ de: deSetUp, en: enSetUp }));
  const exerciseTexts = $derived(texts({ de: deExercise, en: enExercise }));

  type Kind<K> = Extract<Answer, { kind: K }>;

  /** The picture, as soon as it is open. */
  let opened = $state.raw<Kind<'opened'>>();
  /** What has come of it, unless the app is still looking. */
  let result = $state.raw<Exclude<Answer, Kind<'opened'>>>();

  /** Where somebody has said that the board is, and what the app had found by itself before that. */
  let frame = $state.raw<Area>();
  let before = $state.raw<typeof result>();

  /** Somebody sets up the position by hand, with the picture next to it. */
  let isByHand = $state(false);

  /** Whoever sets it up by hand still gets the picture next to it, even without waiting for that. */
  const goesOn = $derived(!result && !(isByHand && opened));

  $effect(() => {
    if (!goesOn) return;
    const reading = new AbortController();
    readFile(file, frame, reading.signal, (answer) => {
      if (answer.kind === 'opened') opened = answer;
      else show(answer);
    });
    return () => reading.abort();
  });

  /** The side at the bottom of the picture. */
  let below = $state<Color>('white');

  function show(answer: typeof result) {
    result = answer;
    if (answer?.kind !== 'read' || answer.reading.kind !== 'board') return;
    below = answer.reading.below;
    // Whoever has said where the board is can go back and say something else.
    if (before) addStep('pieces');
    beginPage();
  }

  function look(at: Area) {
    before ??= result;
    result = undefined;
    frame = at;
  }

  function setUpByHand() {
    isByHand = true;
    below = orientation;
    addStep('pieces');
    beginPage();
  }

  /** Unless the board has come by itself, the way back from there leads to the picture. */
  function goBack() {
    // The way through the history may also have led out of all of it at once.
    if (!currentStep()) return oncancel();
    if (isByHand) isByHand = false;
    else if (before) {
      result = before;
      before = undefined;
      frame = undefined;
    } else return oncancel();
    beginPage();
  }

  function finish(position: Chess) {
    orientation = below;
    onfinish(position);
  }

  const found = $derived(result?.kind === 'read' ? result.reading : undefined);

  /** All frames on the picture. If one of several boards is none, the others are still there. */
  const boards = $derived.by(() => {
    if (!result) return frame ? [frame] : [];
    const first = before ?? result;
    if (!found || first.kind !== 'read' || first.reading.kind !== 'several') return [];
    return first.reading.boards.filter((board) => board !== frame);
  });

  /** What SetUp.svelte begins with, once it is its turn. */
  const next = $derived.by(() => {
    if (isByHand) return { first, picture: opened && { excerpt: opened.excerpt } };
    if (result?.kind !== 'read' || result.reading.kind !== 'board') return undefined;
    const { reading, excerpt } = result;
    const board = parseBoardFen(reading.fen).unwrap();
    return { first: { board }, picture: { excerpt: excerpt!, reading } };
  });

  const words = $derived.by(() => {
    if (!result) return t.searching;
    if (result.kind !== 'read') return t[result.kind];
    return found?.kind === 'several' ? t.severalBoards : t.noBoard;
  });

  // This is always the first step. If somebody has been setting up a position, it takes the place of
  // all of that.
  const address = location.hash;
  if (!currentStep()) addStep('picture');
  else if (!goToFirst()) replaceStep('picture');

  /** The way through the history has led here, or out of here, unless it has led to another page. */
  function arrive() {
    // From there on, SetUp.svelte takes care of that.
    if (location.hash !== address || next) return;
    if (!currentStep()) oncancel();
    else if (!goToFirst()) replaceStep('picture');
  }

  function cancel() {
    oncancel();
    history.back();
  }
</script>

<svelte:window onpopstate={arrive} />

{#if next}
  <SetUp
    {...next}
    bind:orientation={below}
    from={isByHand || before ? t.fromPicture : from}
    onfinish={finish}
    oncancel={goBack}
    {onleave}
  />
{:else}
  <PageName name={t.fromPicture} back={{ name: from, go: cancel }} toFirst={onleave} isHidden />
  <Layout>
    {#snippet board()}
      <!-- It stands where the board is going to be, and is as large. -->
      <div class="place">
        {#if opened}
          <Picture
            excerpt={opened.excerpt}
            {boards}
            onframe={result?.kind === 'read' ? look : undefined}
          />
        {/if}
      </div>
    {/snippet}
    {#snippet rest()}
      <p role="status" aria-busy={!result}>{words}</p>
      <div class="buttons">
        {#if result?.kind === 'notLoaded'}
          <button class="primary" onclick={() => (result = undefined)}>
            {exerciseTexts.retry}
          </button>
        {/if}
        <button data-command="setUp" onclick={setUpByHand}>{setUpTexts.setUp}</button>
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
