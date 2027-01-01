<script lang="ts">
  import Loaded from '../exercise/Loaded.svelte';
  import { measuredAreas } from '../exercise/puzzle';
  import PageName from '../frame/PageName.svelte';
  import deElo from '../i18n/de/elo';
  import deGame from '../i18n/de/game';
  import deExercise from '../i18n/de/exercise';
  import de from '../i18n/de/profile';
  import enElo from '../i18n/en/elo';
  import enGame from '../i18n/en/game';
  import enExercise from '../i18n/en/exercise';
  import en from '../i18n/en/profile';
  import deRating from '../i18n/de/rating';
  import enRating from '../i18n/en/rating';
  import { language, languages, texts, type Language } from '../i18n/language.svelte';
  import Box from '../parts/Box.svelte';
  import BoxRow from '../parts/BoxRow.svelte';
  import Choice from '../parts/Choice.svelte';
  import GreyButton from '../parts/GreyButton.svelte';
  import MainButton from '../parts/MainButton.svelte';
  import { progress } from '../progress';
  import { answerOr } from '../progress/patience';
  import type { NewResult } from '../progress/result';
  import Solved from '../progress/Solved.svelte';
  import { eloOf, LATEST, type Elo } from '../rating/elo';
  import { describeElo } from '../rating/elo-wording';
  import { assess, trailOf } from '../rating/rating';
  import { scaleFor } from '../rating/scale';
  import Scale from '../rating/Scale.svelte';
  import { textOf } from '../rating/text';
  import { strategyMisfit, strategyRatings } from '../session/round';
  import { barsOf, isCompared, isWeaker, type Bar } from './bars';
  import type { Listed } from './following.svelte';
  import { withNames } from './load';
  import { hasOpening } from './own-openings';
  import { steady } from './steady';
  import Trail from './Trail.svelte';

  const t = $derived(texts({ de, en }));
  const exerciseTexts = $derived(texts({ de: deExercise, en: enExercise }));
  const eloTexts = $derived(texts({ de: deElo, en: enElo }));
  const gameTexts = $derived(texts({ de: deGame, en: enGame }));

  const ratingTexts = $derived(texts({ de: deRating, en: enRating }));

  const areas = [...measuredAreas, 'strategy'] as const;

  function lookAt(results: NewResult[]) {
    const profile = assess(results);
    return { overall: profile.overall, trail: trailOf(results), bars: barsOf(profile) };
  }

  let player = $state.raw<ReturnType<typeof lookAt>>();
  let list = $state.raw<Listed>({ games: [], isAll: true });
  /** Whether the games are in there by now. Until then, nobody knows if there are any. */
  let isListed = $state(false);
  let elo = $state.raw<Elo>();
  let notKept = $state(false);
  /** The rest was there before anybody knew whether there is an Elo. From then on, it has its place. */
  let isLate = $state(false);

  /** No Elo takes more room than this one. */
  const longest: Elo = { elo: 1000, error: 100, count: LATEST };

  const spoken = (Object.keys(languages) as Language[]).map((value) => ({
    value,
    label: languages[value],
    lang: value,
  }));

  /** Has a new look at the results and games. Meanwhile, more may have come from another window. */
  async function refresh() {
    const listing = progress.games.list().then((latest) => {
      list = latest;
      isListed = true;
      elo = eloOf(latest.games);
    });
    const results = await progress.resultsKeptOrNot();
    // The Elo comes together with the rest, so that nothing moves. If the games hang, it comes later.
    const isThere = await answerOr(
      listing.then(() => true),
      false,
    );
    isLate ||= !player && !isThere;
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

{#snippet eloBox(elo: Elo)}
  {const { number, about } = $derived(describeElo(elo, eloTexts))}
  <Box ofTerms>
    <div class="number">
      <dt>{eloTexts.elo}</dt>
      <dd>{number}</dd>
      <dd class="about">{about}</dd>
    </div>
  </Box>
{/snippet}

<PageName name={t.profile} isHidden />
<div class="look">
  <div class="above" {@attach steady}>
    {#if notKept}<p role="alert">{t.notKept}</p>{/if}
    {#if !list.isAll}<p role="alert">{gameTexts.notRead}</p>{/if}
    <div class={{ numbers: true, two: elo?.count || isLate }}>
      <div>
        <Box ofTerms>
          <div class="number">
            <!-- Next to an Elo, it has to say where it comes from. -->
            <dt>{elo?.count ? eloTexts.rating : t.rating}</dt>
            <!-- As long as the app is reading, it has its place. -->
            <dd>{player ? textOf(player.overall) : '\u00a0'}</dd>
            <dd class="about"><Solved /></dd>
          </div>
        </Box>
      </div>
      {#if elo?.count || isLate}
        <div>
          {#if isLate}<div class="reserved" aria-hidden="true">{@render eloBox(longest)}</div>{/if}
          {#if elo?.count}<div class="elo">{@render eloBox(elo)}</div>{/if}
        </div>
      {/if}
    </div>
    {#if player}
      {const { overall, trail, bars } = $derived(player)}
      {const { start, fits } = $derived(scaleFor(overall))}
      {#if overall.count === 0}
        <div class="begin">
          <p>{t.notYet}</p>
          <MainButton href="#test">{t.toTest}</MainButton>
        </div>
      {/if}
      <div class="way">
        <div aria-hidden="true"><Scale estimate={overall} {start} board /></div>
        {#if trail.length > 1}<Trail {trail} scaleStart={start} />{/if}
      </div>
      <!-- What the range is, wherever the whole of it is on the rank -->
      {#if fits}<p class="small">{ratingTexts.meaning}</p>{/if}
      <div class="heading">
        <h2>{t.strengths}</h2>
        {#if overall.count > 0}<span class="average">{t.average}</span>{/if}
      </div>
      <div>
        <Box ofTerms>
          {#each areas as area (area)}
            {const { boxes, word } = $derived(bars[area])}
            {const note = $derived(noteOn(area, bars[area], overall.rating))}
            <div class={['area', area, word, { compared: overall.count > 0 && isCompared(area) }]}>
              <dt>
                {#if isWeaker(word)}<a href="#practice/{area}">{t[area]}</a>{:else}{t[area]}{/if}
              </dt>
              <dd class="bar">
                <div
                  class="boxes"
                  role="img"
                  aria-label={boxes > 0 ? `${boxes} ${t.of} 5` : t.empty}
                >
                  {#each { length: 5 }, i}<span class={{ filled: i < boxes }}></span>{/each}
                </div>
              </dd>
              {#if note}<dd class="note">{note}</dd>{/if}
            </div>
          {/each}
        </Box>
      </div>
      {#if overall.count > 0}<p class="small pale">{t.pale}</p>{/if}
      <!-- Puzzles say nothing about them. -->
      <div class="heading"><h2>{t.openings}</h2></div>
      {#if list.games.some(hasOpening)}
        <Loaded
          load={() => withNames(import('./OwnOpenings.svelte'))}
          failed={t.openingsNotLoaded}
          isCode
        >
          {#snippet waiting()}<p class="small" data-waits>{t.fromGames}</p>{/snippet}
          {#snippet failing(text, retry)}
            <div class="begin">
              <p role="alert">{text}</p>
              <GreyButton onclick={retry}>{exerciseTexts.retry}</GreyButton>
            </div>
          {/snippet}
          {#snippet children({ View, openings })}<View {...list} {openings} />{/snippet}
        </Loaded>
      {:else}
        <p class="small" data-waits={isListed ? undefined : ''}>{t.fromGames}</p>
      {/if}
    {:else}
      <div data-waits></div>
    {/if}
  </div>
  <!-- It is always there, whatever the app can read or not. -->
  <Box label="Freibauer">
    <li class="language">
      <div>{t.language}</div>
      <Choice
        name={t.language}
        options={spoken}
        value={language.current}
        onchoose={(chosen) => (language.current = chosen)}
      />
    </li>
    <BoxRow href="#progress">{t.keep}</BoxRow>
    <BoxRow href="#sources">{t.sources}</BoxRow>
  </Box>
</div>

<style>
  /* As wide as the list of exercises */
  .look {
    max-width: 38.5rem;
    padding-bottom: 1.75rem;
    margin: auto;
  }

  /* As long as more is to come, the last box waits below the window, so nothing pushes it away. */
  .above:has(:global([data-waits])) {
    min-height: 100dvh;
  }

  p {
    margin: 0;
    color: var(--quiet);
  }

  [role='alert'] {
    color: var(--wrong);
  }

  .above > [role='alert'] {
    margin: 0.5rem 0.875rem;
  }

  .numbers {
    display: grid;
    gap: 0 0.75rem;
  }

  /* Both boxes are equally high. */
  .numbers > div,
  .numbers > div :global(section) {
    display: grid;
  }

  .numbers > div > :global(*) {
    grid-area: 1 / 1;
  }

  .reserved,
  .elo {
    display: grid;
  }

  .reserved {
    visibility: hidden;
  }

  @container (width >= 34rem) {
    .two {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  dd {
    margin: 0;
  }

  .number {
    padding: 0.625rem 0.875rem;
  }

  .number dt {
    color: var(--quiet);
  }

  .number dd {
    font-size: min(1.625rem, 9cqi);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
  }

  .number .about {
    margin-top: 0.125rem;
    font-size: var(--small);
    font-weight: 400;
    line-height: inherit;
    color: var(--quiet);
  }

  .begin {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    margin: 0.75rem 0.875rem 0;
  }

  .way {
    margin-top: 0.75rem;
    border-radius: 0.375rem;
    overflow: clip;
  }

  .small {
    margin: 0.4375rem 0.875rem 0;
    font-size: var(--small);
  }

  .heading,
  .area {
    --boxes: min(7.25rem, 50%);
    display: grid;
    /* With a large font, half of the width has to do for the boxes. */
    grid-template-columns: minmax(0, 1fr) var(--boxes);
    align-items: center;
    column-gap: 0.75rem;
  }

  .heading {
    align-items: end;
    margin: 1.375rem 0.875rem 0;
  }

  .heading + .small {
    margin-top: 0.125rem;
  }

  h2 {
    margin: 0;
    font-size: inherit;
    font-weight: 600;
  }

  /* Over the third box */
  .average {
    justify-self: center;
    font-size: var(--small);
    color: var(--quiet);
  }

  /* In the dark, it is the darker boxes that are pale. So there is one to compare with. */
  .pale::before {
    content: '';
    display: inline-block;
    width: 0.75em;
    aspect-ratio: 1;
    margin-right: 0.375em;
    border-radius: 0.125rem;
    background: var(--pale);
    forced-color-adjust: none;
  }

  .area {
    position: relative;
    align-content: center;
    min-height: 2.25rem;
    padding: 0.375rem 0.875rem;
    /* What is said about an area belongs to its name, not to the next one. */
    line-height: 1.2;
    hyphens: auto;
    overflow-wrap: break-word;
  }

  .area:not(:first-child) {
    background: linear-gradient(var(--line), var(--line)) no-repeat 0.875rem 0 /
      calc(100% - 1.75rem) 1px;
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
    gap: 0.1875rem;
    forced-color-adjust: none;
  }

  .boxes span {
    height: 0.625rem;
    border: 1px solid var(--tone, var(--pale));
    border-radius: 0.1875rem;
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

  /* It ends in the last box. */
  .endgame .boxes::after {
    content: none;
  }

  .note {
    font-size: var(--small);
    color: var(--quiet);
  }

  .weakness .note,
  .strength .note {
    font-weight: 600;
    color: var(--ink);
  }

  @container (width >= 34rem) {
    .area {
      grid-template-columns: minmax(0, 1fr) auto var(--boxes);
    }

    .area .bar {
      grid-area: 1 / 3;
    }
  }

  .language {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.25rem 1rem;
    padding: 0.1875rem 0.1875rem 0.1875rem 0.875rem;
  }

  @media (pointer: coarse) {
    .area {
      min-height: 2.75rem;
    }
  }

  @media (forced-colors: active) {
    .area:not(:first-child) {
      border-top: 1px solid;
    }
  }
</style>
