<script lang="ts">
  import de from '../i18n/de/sources';
  import en from '../i18n/en/sources';
  import { texts } from '../i18n/language.svelte';
  import { sources } from './sources';

  const t = $derived(texts({ de, en }));
</script>

<h2>{t.sources}</h2>
{#each sources as { title, groups } (title)}
  <h3>{t[title]}</h3>
  <dl>
    {#each groups as { topic, works } (topic)}
      <div>
        <dt>{t[topic]}</dt>
        {#each works as work (work)}
          <dd>
            {#if 'text' in work}
              {t[work.text]}
            {:else}
              {#if work.url}<a href={work.url}>{work.name}</a>{:else}{work.name}{/if}
              <span>{[work.by, work.license].filter(Boolean).join(', ')}</span>
            {/if}
          </dd>
        {/each}
      </div>
    {/each}
  </dl>
{/each}

<style>
  h3 {
    margin: 2rem 0 0;
    font-size: 1.125rem;
  }

  dl {
    margin: 0;
  }

  dl:last-child {
    margin-bottom: 2rem;
  }

  div {
    margin-top: 0.75rem;
  }

  dt,
  span {
    color: var(--quiet);
  }

  dd {
    margin: 0.25rem 0 0;
  }

  a {
    color: inherit;
  }
</style>
