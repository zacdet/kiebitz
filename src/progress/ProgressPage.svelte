<script lang="ts">
  import PageName from '../frame/PageName.svelte';
  import de from '../i18n/de/progress';
  import en from '../i18n/en/progress';
  import { texts } from '../i18n/language.svelte';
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

<PageName name={t.progress} back="profile" />
<p><Solved bind:this={numbers} /></p>
<p>{isWebsite ? t.inBrowser : t.onMac} {t.readingIn}</p>
<button class="primary" onclick={() => show(save())}>{t.save}</button>
<button onclick={() => show(progress.readIn(() => (feedback = 'reading')))}>{t.readIn}</button>
<p role="status">{message}</p>

<style>
  [role='status'] {
    white-space: pre-line;
  }

  button {
    height: 2.75rem;
    padding: 0 1rem;
  }
</style>
