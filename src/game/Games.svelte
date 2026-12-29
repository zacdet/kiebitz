<script lang="ts">
  import de from '../i18n/de/game';
  import en from '../i18n/en/game';
  import { language, texts } from '../i18n/language.svelte';
  import Row from './Row.svelte';
  import type { Summary } from './summary';
  import { describeEnd, type RowLine } from './wording';

  interface Props {
    games: readonly Summary[];
    /** What else there is to say about each of them */
    notes?: readonly string[];
  }

  let { games, notes }: Props = $props();

  const t = $derived(texts({ de, en }));
  const when = $derived(
    new Intl.DateTimeFormat(language.current, { dateStyle: 'medium', timeStyle: 'short' }),
  );

  /**
   * So many of them have a row. In a large window, a long page takes a lot of memory, even where
   * nobody looks at it.
   */
  let shown = $state(20);

  /** Doubles the rows as soon as less than a quarter of them is left below those that one can see. */
  function goOn(last: HTMLElement) {
    const ahead = `0px 0px ${(shown / 4) * last.offsetHeight}px`;
    const observer = new IntersectionObserver(
      (changes) => {
        if (changes.some(({ isIntersecting }) => isIntersecting)) shown *= 2;
      },
      // What scrolls is either the page or only the part of it with the list.
      { rootMargin: ahead, scrollMargin: ahead },
    );
    observer.observe(last);
    return () => observer.disconnect();
  }

  /** Against whom it was and how it has ended, when and with what, and what else there is to say. */
  function linesFor(game: Summary, note?: string): RowLine[] {
    const { opponent, player } = game.beginning;
    const lines: RowLine[] = [
      [`${t.opponent} ${opponent.number}`, describeEnd(game, t)],
      [when.format(game.time), t[player]],
    ];
    if (note) lines.push([note]);
    return lines;
  }
</script>

<ul>
  <!-- Whoever has the list read out hears how many there are, although most of them are not here
       yet. -->
  {#each games.slice(0, shown) as game, i (game.id)}
    <li aria-setsize={games.length} aria-posinset={i + 1} {@attach i === shown - 1 && goOn}>
      <Row href="#games/{game.id}" lines={linesFor(game, notes?.[i])} />
    </li>
  {/each}
</ul>

<style>
  ul {
    padding: 0;
    margin: 0.5rem 0;
    list-style: none;
  }
</style>
