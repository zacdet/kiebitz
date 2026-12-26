<script lang="ts">
  import de from '../i18n/de/progress';
  import en from '../i18n/en/progress';
  import { texts } from '../i18n/language.svelte';
  import { progress } from '.';
  import type { Flaw } from './result';
  import Solved from './Solved.svelte';

  const t = $derived(texts({ de, en }));

  let numbers: Solved;
  let outcome = $state.raw<{ added: number } | { failed: Flaw | 'failed' }>();

  const message = $derived.by(() => {
    if (!outcome) return '';
    if ('failed' in outcome) return t[outcome.failed];
    return outcome.added ? `${t.added}: ${outcome.added}` : t.nothingNew;
  });

  /** Shows what comes of a click. */
  async function show(action: Promise<typeof outcome | void>) {
    outcome = undefined;
    try {
      outcome = (await action) ?? undefined;
    } catch {
      outcome = { failed: 'failed' };
    }
    await numbers.refresh();
  }
</script>

<h2>{t.progress}</h2>
<p><Solved bind:this={numbers} /></p>
<p>{t.onlyHere}</p>
<button class="primary" onclick={() => show(progress.save())}>{t.save}</button>
<button onclick={() => show(progress.readIn())}>{t.readIn}</button>
<p role="status">{message}</p>

<style>
  h2 {
    margin: 0.5rem 0 0;
    font-size: 1.5rem;
  }

  button {
    height: 2.75rem;
    padding: 0 1rem;
  }
</style>
