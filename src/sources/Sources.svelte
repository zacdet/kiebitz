<script lang="ts">
  import de from '../i18n/de/sources';
  import en from '../i18n/en/sources';
  import { language, texts } from '../i18n/language.svelte';
  import { commit, date } from '../version';
  import LicenseText from './LicenseText.svelte';
  import { sources } from './sources';

  const t = $derived(texts({ de, en }));
  const day = $derived(new Date(date).toLocaleDateString(language.current, { dateStyle: 'long' }));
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
              {const { name, url, by, license } = $derived(work)}
              {#if url}<a href={url}>{name}</a>{:else}{name}{/if}
              <span>{[by, license].filter(Boolean).join(', ')}</span>
              <!-- The text has to go along with the work. Only what is free for any use names no maker. -->
              {#if by && license}<LicenseText {work} />{/if}
            {/if}
          </dd>
        {/each}
      </div>
    {/each}
  </dl>
{/each}
{#if commit}
  <h3>Freibauer</h3>
  <dl>
    <div>
      <dt>{t.version}</dt>
      <dd>
        <a href="https://github.com/zacdet/freibauer/tree/{commit}">{commit.slice(0, 7)}</a>
        <span>{day}, GPL-3.0-or-later</span>
      </dd>
    </div>
  </dl>
{/if}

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
