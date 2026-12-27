<script lang="ts">
  import de from '../i18n/de/progress';
  import en from '../i18n/en/progress';
  import { texts } from '../i18n/language.svelte';
  import { isWebsite } from '../platform';
  import { progress } from '.';
  import { remindInAWeek } from './reminder';
  import type { Flaw } from './result';
  import Solved from './Solved.svelte';

  const t = $derived(texts({ de, en }));

  let numbers: Solved | undefined;
  let feedback = $state.raw<{ added: number } | { failed: Flaw | 'error' }>();

  const message = $derived.by(() => {
    if (!feedback) return '';
    if ('failed' in feedback) return t[feedback.failed];
    return feedback.added ? `${t.added}: ${feedback.added}` : t.nothingNew;
  });

  async function save() {
    await progress.save();
    remindInAWeek();
  }

  /** Shows what comes of a click. */
  async function show(action: Promise<typeof feedback | void>) {
    feedback = undefined;
    try {
      feedback = (await action) ?? undefined;
    } catch {
      feedback = { failed: 'error' };
    }
    // The player may have left the page meanwhile.
    await numbers?.refresh();
  }
</script>

<h2>{t.progress}</h2>
<p><Solved bind:this={numbers} /></p>
<p>{isWebsite ? t.inBrowser : t.onMac} {t.readingIn}</p>
<button class="primary" onclick={() => show(save())}>{t.save}</button>
<button onclick={() => show(progress.readIn())}>{t.readIn}</button>
<p role="status">{message}</p>

<style>
  button {
    height: 2.75rem;
    padding: 0 1rem;
  }
</style>
