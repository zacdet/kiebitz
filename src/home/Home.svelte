<script lang="ts">
  import TryOutBoard from '../board/TryOutBoard.svelte';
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
</script>

<svelte:window onfocus={refresh} />

<PageName name={tabNames.start} isHidden />
<TryOutBoard />
<div class="below">
  <!-- There is room for it from the start, so nothing moves when it comes. -->
  <div class="next">
    {#if suggestion}
      {const { name, address, why } = $derived(wordingFor(suggestion, t, names))}
      <a class="primary" href={address} aria-describedby="why">{name}</a>
      <p id="why">{why}</p>
    {/if}
  </div>
  <div class="more">
    <a href="#puzzle">{names.solve}</a>
    <a href="#sources">{t.sources}</a>
    <OfflineReady />
  </div>
  {#if notKept}
    <p role="alert">{t.notKept}</p>
  {:else if isWebsite && results}
    <Reminder hasResults={results.length > 0} />
  {/if}
</div>

<style>
  /* As wide as the board, unless a low window makes that very small. In such a narrow column, the
     texts would take so many lines that even the smallest board leaves no room for them. */
  .below {
    --width: max(100%, min(42rem, 100vw - 2rem));
    width: var(--width);
    margin-left: calc((100% - var(--width)) / 2);
    text-align: center;
    container-type: inline-size;
  }

  .next {
    display: grid;
    align-content: start;
    justify-items: center;
    gap: 0.25rem;
    min-height: calc(2.75rem + 0.25rem + 2 * 1.4em);
    margin-top: 0.5rem;
  }

  @container (width >= 36rem) {
    .next {
      min-height: calc(2.75rem + 0.25rem + 1.4em);
    }
  }

  /* As high with one line as with two */
  .primary {
    display: grid;
    align-content: center;
    box-sizing: border-box;
    min-width: min(20rem, 100%);
    min-height: 2.75rem;
    line-height: 1.2;
    white-space: normal;
  }

  p {
    margin: 0;
    /* No word stands alone in a second line. */
    text-wrap: balance;
    color: var(--quiet);
  }

  [role='alert'] {
    margin-top: 0.5rem;
    color: var(--wrong);
  }

  /* With large letters they need more than one line, and those are about equally long. */
  .more {
    line-height: 2.75rem;
    text-wrap: balance;
    color: var(--quiet);
  }

  .more a {
    display: inline-block;
    margin: 0 0.5rem;
    white-space: nowrap;
    color: inherit;
  }
</style>
