<script lang="ts">
  import { Chess } from 'chessops/chess';
  import { demos } from '../../content/demos';
  import Board from '../board/Board.svelte';
  import EmptyBoard from '../board/EmptyBoard.svelte';
  import { Playback } from '../exercise/demo';
  import { openSupply } from '../exercise/load';
  import { Supply } from '../exercise/supply';
  import PageName from '../frame/PageName.svelte';
  import { pastBlunders } from '../game';
  import deFrame from '../i18n/de/frame';
  import de from '../i18n/de/home';
  import dePractice from '../i18n/de/practice';
  import enFrame from '../i18n/en/frame';
  import en from '../i18n/en/home';
  import enPractice from '../i18n/en/practice';
  import { texts } from '../i18n/language.svelte';
  import OfflineReady from '../offline/OfflineReady.svelte';
  import BoardAndText from '../parts/BoardAndText.svelte';
  import MainButton from '../parts/MainButton.svelte';
  import { isWebsite } from '../platform';
  import { progress } from '../progress';
  import type { Recorded } from '../progress/progress';
  import Reminder from '../progress/Reminder.svelte';
  import { suggest, type Suggestion } from './suggestion';
  import { wordingFor } from './wording';

  const t = $derived(texts({ de, en }));
  const names = $derived(texts({ de: dePractice, en: enPractice }));
  const tabNames = $derived(texts({ de: deFrame, en: enFrame }));

  let results = $state.raw<Recorded[]>();
  let suggestion = $state.raw<Suggestion>();
  let notKept = $state(false);

  /**
   * How long the app looks for the games and for the mistakes that are due, in milliseconds. If the
   * storage or the internet is that slow, nobody waits for them, and the next suggestion comes.
   */
  const PATIENCE = 2000;

  /** What there is to know about games, unless there may be some that nobody can read right now. */
  async function look() {
    const { games, isAll } = await progress.games.list();
    if (!isAll) return undefined;
    const attempts = await progress.games.attempts();
    return progress.games.notRead ? undefined : { games, attempts };
  }

  /** Has a new look at the results. Meanwhile, more may have come from another window. */
  async function refresh() {
    const latest = (results = await progress.resultsKeptOrNot());
    notKept = progress.notKept;
    // Whether the last move of a game is kept may take longer to find out.
    void progress.games.catchUp().then(() => (notKept = progress.notKept));
    const now = Date.now();
    const tooLate = new Promise<undefined>((done) => setTimeout(done, PATIENCE));
    const found = suggest(latest, now, openSupply(), look, (played) => pastBlunders.look(played));
    const next =
      (await Promise.race([found, tooLate])) ?? (await suggest(latest, now, new Supply([])));
    if (results === latest) suggestion = next;
  }

  void refresh();

  /** The exercise that is next, if it is one. It says which picture is on the board. */
  const exercise = $derived(suggestion?.kind === 'exercise' ? suggestion.exercise : undefined);
  /** The first step of its example, or else the starting position */
  const picture = $derived(exercise && Playback.of(demos[exercise]));
</script>

<svelte:window onfocus={refresh} />

<PageName name={tabNames.start} isHidden />
<div class="look">
  <BoardAndText below={{ wide: 7.375, narrow: 12.4, phone: 12.5 }}>
    {#snippet board()}
      {#if suggestion}
        <!-- It is only a picture. Another one is another board, so no piece glides to its place. -->
        {#key exercise}
          <div inert>
            <Board
              position={picture?.line.position ?? Chess.default()}
              lastMove={picture?.line.lastMove}
              marks={picture?.marks}
              canMove={false}
              onmove={() => {}}
            />
          </div>
        {/key}
      {:else}
        <EmptyBoard />
      {/if}
    {/snippet}
    {#snippet text()}
      {#if suggestion}
        {const { name, action, address, why } = $derived(wordingFor(suggestion, t, names))}
        <div class="around">
          <div class="next">
            <div>
              <h2 id="next">{name}</h2>
              <p id="why">{why}</p>
            </div>
            <MainButton href={address} labelledby="action next" describedby="why">
              <span id="action">{action}</span>
            </MainButton>
          </div>
        </div>
      {/if}
      <div class="end">
        <div class="news">
          {#if notKept}
            <p role="alert">{t.notKept}</p>
          {:else if isWebsite && results}
            <Reminder hasResults={results.length > 0} />
          {/if}
        </div>
        <div class="last">
          <OfflineReady />
          <a href="#sources">{t.sources}</a>
        </div>
      </div>
    {/snippet}
  </BoardAndText>
</div>

<style>
  .next {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem 1.25rem;
    margin-top: 0.75rem;
  }

  /* The button stands beside both lines, unless there is too little room for them. */
  .next > div {
    flex: 1 1 18rem;
    min-width: 0;
  }

  @media (width < 35rem) {
    .next {
      margin-top: 0.375rem;
    }

    .next > div {
      flex-basis: 100%;
    }
  }

  /* Where the button is below, it stays in its place when another suggestion has a shorter reason. */
  .around {
    --line-of-reason: 1.4em;
    container-type: inline-size;
  }

  @container (width < 36rem) {
    .next > div {
      min-height: calc(1.375rem + 2 * var(--line-of-reason));
    }
  }

  h2 {
    margin: 0;
    font-size: 1.0625rem;
    line-height: 1.375rem;
  }

  #why {
    line-height: var(--line-of-reason);
  }

  p {
    margin: 0;
    color: var(--quiet);
  }

  /* It is at the lower end, and what comes later grows upwards. So nothing else moves. */
  .end {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    align-items: last baseline;
    column-gap: 1.25rem;
    padding: 0.125rem 0;
    margin-top: auto;
    font-size: var(--small);
    line-height: 1rem;
    color: var(--quiet);
  }

  /* It takes all that is left, so the link stays at the edge, also in a line of its own. */
  .news {
    flex: 9999 1 18rem;
  }

  .last {
    display: flex;
    flex: 1 1 auto;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
    min-height: 1.5rem;
  }

  /* Where there is too little room beside each other, this has the whole line. */
  @media (width < 35rem) {
    .last {
      flex: 1 0 100%;
    }
  }

  [role='alert'] {
    color: var(--wrong);
  }

  .end a {
    margin-left: auto;
    color: inherit;
  }

  @media (pointer: coarse) {
    .end a {
      /* In front of the reminder, whose link reaches down here */
      position: relative;
      z-index: 1;
      min-width: 2.75rem;
      line-height: 2.75rem;
      text-align: end;
    }
  }
</style>
