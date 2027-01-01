<script lang="ts">
  import PageName from '../frame/PageName.svelte';
  import de from '../i18n/de/progress';
  import en from '../i18n/en/progress';
  import { texts } from '../i18n/language.svelte';
  import Box from '../parts/Box.svelte';
  import GreyButton from '../parts/GreyButton.svelte';
  import MainButton from '../parts/MainButton.svelte';
  import { isWebsite } from '../platform';
  import { progress } from '.';
  import type { Flaw } from './flaw';
  import { remindInAWeek } from './reminder';
  import Solved from './Solved.svelte';

  const t = $derived(texts({ de, en }));

  let numbers: Solved | undefined;
  let feedback = $state.raw<
    { results: number; games: number } | { failed: Flaw | 'error' } | 'reading'
  >();

  const message = $derived.by(() => {
    if (!feedback) return '';
    if (feedback === 'reading') return t.reading;
    if ('failed' in feedback) return t[feedback.failed];
    const lines: string[] = [];
    if (feedback.results) lines.push(`${t.added}: ${feedback.results}`);
    if (feedback.games) lines.push(`${t.addedGames}: ${feedback.games}`);
    return lines.join('\n') || t.nothingNew;
  });

  async function save() {
    await progress.save();
    remindInAWeek();
  }

  /**
   * Shows what comes of a click. Whoever saves while a file is being read in has to wait for it. So
   * they go on seeing why, and then what came of that file.
   */
  async function show(action: Promise<typeof feedback | void>) {
    if (feedback !== 'reading') feedback = undefined;
    try {
      feedback = (await action) ?? feedback;
    } catch {
      feedback = { failed: 'error' };
    }
    // The player may have left the page meanwhile.
    await numbers?.refresh();
  }
</script>

<div class="look">
  <PageName name={t.progress} back="profile" />
  <Box note="{isWebsite ? t.inBrowser : t.onMac} {t.readingIn}">
    <li><Solved bind:this={numbers} /></li>
  </Box>
  <div class="buttons">
    <MainButton onclick={() => show(save())}>{t.save}</MainButton>
    <GreyButton onclick={() => show(progress.readIn(() => (feedback = 'reading')))}>
      {t.readIn}
    </GreyButton>
  </div>
  <p role="status">{message}</p>
</div>

<style>
  /* As wide as the profile */
  .look {
    max-width: 38.5rem;
    padding-bottom: 1.75rem;
    margin: auto;
  }

  li {
    padding: 0.5rem 0.875rem;
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin: 1.25rem 0.875rem 0;
  }

  [role='status'] {
    margin: 0.75rem 0.875rem 0;
    white-space: pre-line;
  }
</style>
