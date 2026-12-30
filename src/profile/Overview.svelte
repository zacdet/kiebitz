<script lang="ts">
  import Loaded from '../exercise/Loaded.svelte';
  import { measuredAreas } from '../exercise/puzzle';
  import PageName from '../frame/PageName.svelte';
  import deElo from '../i18n/de/elo';
  import deGame from '../i18n/de/game';
  import de from '../i18n/de/profile';
  import enElo from '../i18n/en/elo';
  import enGame from '../i18n/en/game';
  import en from '../i18n/en/profile';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '../progress';
  import { answerOr } from '../progress/patience';
  import type { NewResult } from '../progress/result';
  import Solved from '../progress/Solved.svelte';
  import { eloOf, type Elo } from '../rating/elo';
  import { describeElo } from '../rating/elo-wording';
  import Meaning from '../rating/Meaning.svelte';
  import { assess, trailOf } from '../rating/rating';
  import { scaleFor } from '../rating/scale';
  import Scale from '../rating/Scale.svelte';
  import { textOf } from '../rating/text';
  import { strategyMisfit, strategyRatings } from '../session/round';
  import { barsOf, isCompared, isWeaker, type Bar } from './bars';
  import type { Listed } from './following.svelte';
  import { withNames } from './load';
  import { hasOpening } from './own-openings';
  import Trail from './Trail.svelte';

  const t = $derived(texts({ de, en }));
  const eloTexts = $derived(texts({ de: deElo, en: enElo }));
  const gameTexts = $derived(texts({ de: deGame, en: enGame }));

  const areas = [...measuredAreas, 'strategy'] as const;

  function lookAt(results: NewResult[]) {
    const profile = assess(results);
    return { overall: profile.overall, trail: trailOf(results), bars: barsOf(profile) };
  }

  let player = $state.raw<ReturnType<typeof lookAt>>();
  let list = $state.raw<Listed>({ games: [], isAll: true });
  let elo = $state.raw<Elo>();
  let notKept = $state(false);

  /** Has a new look at the results and games. Meanwhile, more may have come from another window. */
  async function refresh() {
    const listing = progress.games.list().then((latest) => {
      list = latest;
      elo = eloOf(latest.games);
    });
    const results = await progress.resultsKeptOrNot();
    // The Elo comes together with the rest, so that nothing moves. If the games hang, it comes later.
    await answerOr(listing, undefined);
    player = lookAt(results);
    ({ notKept } = progress);
  }

  void refresh();

  /** What there is to say about an area of a player with this rating, if anything. */
  function noteOn(
    area: (typeof areas)[number],
    { boxes, word }: Bar,
    rating: number,
  ): string | undefined {
    if (area !== 'strategy') return word && t[word];
    // It stays empty for a player whom its puzzles do not suit, and nobody could guess that.
    const misfit = boxes === 0 ? strategyMisfit(rating) : undefined;
    if (misfit === 'hard') return `${t.fromRating} ${strategyRatings.from}`;
    if (misfit === 'easy') return `${t.upToRating} ${strategyRatings.to}`;
    return t.ownScale;
  }
</script>

<svelte:window onfocus={refresh} />

<div class="top">
  <PageName name={t.profile} />
  <!-- Whoever wants to save all this finds that there as well. -->
  <a href="#progress"><Solved /></a>
</div>
{#if player}
  {const { overall, trail, bars } = $derived(player)}
  {const { start, fits } = $derived(scaleFor(overall))}
  {#if notKept}<p role="alert">{t.notKept}</p>{/if}
  {#if !list.isAll}<p role="alert">{gameTexts.notRead}</p>{/if}
  {#if elo?.count}
    {const { number, about } = $derived(describeElo(elo, eloTexts))}
    <dl class="overall">
      <dt>{eloTexts.elo}</dt>
      <dd>{number}</dd>
      <dd class="about">{about}</dd>
    </dl>
  {/if}
  <dl class="overall">
    <!-- Next to an Elo, it has to say where it comes from. -->
    <dt>{elo?.count ? eloTexts.rating : t.rating}</dt>
    <dd>{textOf(overall)}</dd>
  </dl>
  <div aria-hidden="true"><Scale estimate={overall} {start} board /></div>
  {#if trail.length > 1}<Trail {trail} scaleStart={start} />{/if}
  {#if fits}<Meaning />{/if}
  {#if overall.count > 0}
    <p class="legend">
      <span class="pale">{t.pale}</span>
      <span class="average">{t.average}</span>
    </p>
  {:else}
    <p>{t.notYet}</p>
    <p><a class="primary" href="#test">{t.toTest}</a></p>
  {/if}
  <dl class="areas">
    {#each areas as area (area)}
      {const { boxes, word } = $derived(bars[area])}
      {const note = $derived(noteOn(area, bars[area], overall.rating))}
      <div class={[area, word, { compared: overall.count > 0 && isCompared(area) }]}>
        <dt>
          {#if isWeaker(word)}<a href="#practice/{area}">{t[area]}</a>{:else}{t[area]}{/if}
        </dt>
        <dd class="bar">
          <div class="boxes" role="img" aria-label={boxes > 0 ? `${boxes} ${t.of} 5` : t.empty}>
            {#each { length: 5 }, i}<span class={{ filled: i < boxes }}></span>{/each}
          </div>
        </dd>
        {#if note}<dd class="note">{note}</dd>{/if}
      </div>
    {/each}
    <!-- Puzzles say nothing about it. -->
    <div class="opening">
      <dt>{t.opening}</dt>
      <dd>
        {#snippet waiting()}<p class="note">{t.fromGames}</p>{/snippet}
        {#if list.games.some(hasOpening)}
          <Loaded
            load={() => withNames(import('./OwnOpenings.svelte'))}
            failed={t.openingsNotLoaded}
            isCode
            {waiting}
          >
            {#snippet children({ View, openings })}<View {...list} {openings} />{/snippet}
          </Loaded>
        {:else}
          {@render waiting()}
        {/if}
      </dd>
    </div>
  </dl>
{/if}

<style>
  [role='alert'] {
    margin: 0;
    color: var(--wrong);
  }

  dl,
  dd {
    margin: 0;
  }

  /* With large letters, the numbers have a line of their own. */
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 1rem;
  }

  .top a {
    margin-left: auto;
    text-align: right;
    color: var(--quiet);
  }

  .overall {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    margin: 0.25rem 0;
  }

  .overall dt {
    color: var(--quiet);
  }

  .overall dd {
    font-size: 1.5rem;
    font-variant-numeric: tabular-nums;
  }

  /* It takes the whole width below the number. */
  .overall .about {
    flex-basis: 100%;
    font-size: 0.875rem;
    color: var(--quiet);
  }

  .primary {
    display: inline-block;
  }

  .legend,
  .areas > div {
    display: grid;
    /* With a large font, half of the width has to do for the boxes. */
    grid-template-columns: minmax(0, 1fr) min(7.25rem, 50%);
    align-items: center;
  }

  .legend {
    margin: 0.75rem 0 0;
    font-size: 0.875rem;
    color: var(--quiet);
  }

  /* In the dark, it is the darker boxes that are pale. So there is one to compare with. */
  .pale::before {
    content: '';
    display: inline-block;
    width: 0.75em;
    aspect-ratio: 1;
    margin-right: 0.375em;
    background: var(--pale);
    forced-color-adjust: none;
  }

  /* Over the third box */
  .average {
    justify-self: center;
  }

  .areas > div {
    position: relative;
    align-content: center;
    min-height: 2.625rem;
    /* What is said about an area belongs to its name, not to the next one. */
    line-height: 1.2;
    hyphens: auto;
    overflow-wrap: break-word;
  }

  dt a {
    color: inherit;
  }

  /* The whole row leads there. */
  dt a::after {
    content: '';
    position: absolute;
    inset: 0;
  }

  .bar {
    grid-area: 1 / 2 / span 2;
  }

  /* How pale they are says something, so no system may replace that. */
  .boxes {
    position: relative;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 0.25rem;
    forced-color-adjust: none;
  }

  .boxes span {
    aspect-ratio: 1;
    border: 1px solid var(--tone, var(--pale));
  }

  .boxes .filled {
    background: var(--tone, var(--pale));
  }

  .probablyWeaker,
  .probablyStronger {
    --tone: var(--quiet);
  }

  .weakness,
  .strength {
    --tone: var(--ink);
  }

  /* The average runs through the third box of the areas that are compared, from row to row. It is
     long enough for any row, and every row cuts it off at its edge. */
  .compared {
    overflow: clip;
  }

  .compared .boxes::before,
  .compared .boxes::after {
    content: '';
    position: absolute;
    left: calc(50% - 0.5px);
    height: 100vh;
    border-left: 1px solid var(--quiet);
  }

  .compared .boxes::before {
    bottom: 100%;
  }

  .compared .boxes::after {
    top: 100%;
  }

  /* It begins below its name and ends in the last box. */
  .tactics .boxes::before {
    height: 0.5625rem;
  }

  .endgame .boxes::after {
    content: none;
  }

  .note {
    margin: 0;
    font-size: 0.875rem;
    color: var(--quiet);
  }

  .weakness .note,
  .strength .note {
    font-weight: 600;
    color: var(--ink);
  }

  .strategy,
  .opening {
    margin-top: 1rem;
  }

  /* There, it is not boxes that stand for a number, but a list. When that comes, the name stays where
     it is. */
  .areas > .opening {
    display: block;
    align-content: start;
  }
</style>
