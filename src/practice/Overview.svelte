<script lang="ts">
  import PageName from '../frame/PageName.svelte';
  import { pastBlunders } from '../game';
  import type { FromGames } from '../game/past-blunders';
  import de from '../i18n/de/practice';
  import en from '../i18n/en/practice';
  import { texts } from '../i18n/language.svelte';
  import Box from '../parts/Box.svelte';
  import BoxRow from '../parts/BoxRow.svelte';
  import { progress } from '../progress';
  import type { Recorded } from '../progress/progress';
  import { assess } from '../rating/rating';
  import { testSoFar } from '../session/placement';
  import { strategyMisfit } from '../session/round';
  import { exercises } from './exercises';
  import { dueNow, mistakes } from './mistakes';
  import { standing } from './standing';
  import Standing from './Standing.svelte';

  interface Props {
    /** The area whose exercises the player has come for, if any. */
    area?: string;
  }

  let { area: wanted }: Props = $props();

  const t = $derived(texts({ de, en }));

  const areas = Map.groupBy(exercises, ({ area }) => area);
  /** Below its box, everything that was practice has ended. */
  const lastArea = [...areas.keys()].at(-1);

  let results = $state.raw<Recorded[]>();
  let fromGames = $state.raw<FromGames>();
  let now = $state.raw(new Date());
  let notKept = $state(false);

  /** Has a new look at everything. Meanwhile, more may have come from another window. */
  async function refresh() {
    const looking = pastBlunders.look();
    results = await progress.resultsKeptOrNot();
    now = new Date();
    notKept = progress.notKept;
    // Only the mistakes have to wait for the games.
    fromGames = await looking;
  }

  void refresh();

  const show = (section: HTMLElement) => section.scrollIntoView();
</script>

<svelte:window onfocus={refresh} />

<PageName name={t.practise} isHidden />
<div class="look">
  {#if results}
    {const due = $derived(fromGames && dueNow(mistakes(results, fromGames), now.getTime()).length)}
    {const misfit = $derived(strategyMisfit(assess(results).overall.rating))}
    {const test = $derived(testSoFar(results))}
    {#if notKept}
      <p role="alert">{t.notKept}</p>
    {/if}
    <Box>
      {#if !test?.isOver}
        <BoxRow
          href="#test"
          small={test
            ? `${t.goOnWith} ${test.done + 1} ${t.of} ${test.round.length}`
            : t.findsRating}
        >
          {t.test}
        </BoxRow>
      {/if}
      <BoxRow href="#mixed" small={t.allKinds}>{t.mixed}</BoxRow>
      <BoxRow
        href={due ? '#practice/mistakes' : undefined}
        small={t.comesAgain}
        count={{ number: due, of: t.due }}
      >
        {t.mistakes}
      </BoxRow>
      <BoxRow href="#puzzle" small={t.oneByOne}>{t.solve}</BoxRow>
    </Box>
    {#each areas as [area, exercises] (area)}
      <Box
        label={t[area]}
        note={area === 'strategy' && misfit
          ? t[misfit]
          : area === lastArea
            ? t.changesNothing
            : undefined}
        {@attach area === wanted && show}
      >
        {#each exercises as { key } (key)}
          <BoxRow href="#practice/{key}">
            <Standing name={t[key]} standing={standing(key, results)} {now} isInList />
          </BoxRow>
        {/each}
      </Box>
    {/each}
  {/if}
</div>

<style>
  /* In a wider list, a name and its numbers would be too far apart. */
  .look {
    max-width: 38.5rem;
    padding-bottom: 1.75rem;
    margin: auto;
  }

  [role='alert'] {
    margin: 0.5rem 0.875rem;
    color: var(--wrong);
  }
</style>
