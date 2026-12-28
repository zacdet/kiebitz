<script lang="ts">
  import de from '../i18n/de/sources';
  import en from '../i18n/en/sources';
  import { language, texts } from '../i18n/language.svelte';
  import { commit, date } from '../version';
  import LicenseText from './LicenseText.svelte';
  import { sources } from './sources';

  /** Where the code of the app is. */
  const code = 'https://github.com/zacdet/freibauer';

  const t = $derived(texts({ de, en }));
  const day = $derived(new Date(date).toLocaleDateString(language.current, { dateStyle: 'long' }));
</script>

<h2>{t.sources}</h2>
{#each sources as { title, isOutside, groups } (title)}
  <h3>{t[title]}</h3>
  {#if isOutside}<p>{t.outside}</p>{/if}
  <dl>
    {#each groups as { topic, works } (topic)}
      <div>
        <dt>{t[topic]}</dt>
        {#each works as work (work)}
          <dd>
            {#if 'text' in work}
              {t[work.text]}
              <span>{work.license}</span>
            {:else}
              {const { name, url, by, license, note } = $derived(work)}
              {#if url}<a href={url}>{name}</a>{:else}{name}{/if}
              {#if isOutside}
                <span>
                  {by && `${by}, `}<a href="https://spdx.org/licenses/{license}.html">{license}</a>
                </span>
              {:else}
                <span>{[by, license].filter(Boolean).join(', ')}</span>
                {#if note}<p>{t[note]}</p>{/if}
                <!-- The text has to go along with the work, unless that is free for any use. -->
                {#if license && license !== 'CC0-1.0'}<LicenseText {work} />{/if}
              {/if}
            {/if}
          </dd>
        {/each}
      </div>
    {/each}
  </dl>
{/each}
<h3>Freibauer</h3>
<dl>
  <div>
    <dt>{commit ? t.version : t.code}</dt>
    <dd>
      {#if commit}
        <a href="{code}/tree/{commit}">{commit.slice(0, 7)}</a>
        <span>{day}, GPL-3.0-or-later</span>
      {:else}
        <!-- The code came without its history, for example from an archive. -->
        <a href={code}>zacdet/freibauer</a>
        <span>GPL-3.0-or-later</span>
      {/if}
    </dd>
  </div>
</dl>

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

  p {
    margin: 0;
  }

  a {
    color: inherit;
  }
</style>
