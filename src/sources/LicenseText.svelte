<script lang="ts">
  import de from '../i18n/de/sources';
  import en from '../i18n/en/sources';
  import { texts } from '../i18n/language.svelte';
  import { licenseText } from './license';
  import type { Work } from './sources';

  interface Props {
    work: Work;
  }

  const { work }: Props = $props();
  const t = $derived(texts({ de, en }));

  let text = $state.raw<Promise<string>>();
</script>

<!-- They are long, so each is loaded only when someone wants to read it. -->
<details ontoggle={({ currentTarget }) => currentTarget.open && (text = licenseText(work))}>
  <summary>{t.licenseText}</summary>
  {#if text}
    {#await text then text}
      <pre>{text}</pre>
    {:catch}
      <p role="alert">{t.notLoaded}</p>
    {/await}
  {/if}
</details>

<style>
  summary {
    width: fit-content;
    padding: 0.25rem 0;
    color: var(--quiet);
    cursor: pointer;
  }

  @media (pointer: coarse) {
    summary {
      line-height: 2.75rem;
      padding: 0;
    }
  }

  [role='alert'] {
    margin: 0.25rem 0;
    color: var(--wrong);
  }

  pre {
    max-height: 60vh;
    padding: 1rem;
    margin: 0.25rem 0 1rem;
    overflow: auto;
    border-radius: 0.375rem;
    font-size: var(--small);
    white-space: pre-wrap;
    background: var(--press);
  }
</style>
