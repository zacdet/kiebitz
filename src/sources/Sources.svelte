<script lang="ts">
  import PageName from '../frame/PageName.svelte';
  import de from '../i18n/de/sources';
  import en from '../i18n/en/sources';
  import { language, texts } from '../i18n/language.svelte';
  import Box from '../parts/Box.svelte';
  import { commit, date } from '../version';
  import LicenseText from './LicenseText.svelte';
  import { sources } from './sources';

  /** Where the code of the app is. */
  const code = 'https://github.com/zacdet/freibauer';

  const t = $derived(texts({ de, en }));
  const day = $derived(new Date(date).toLocaleDateString(language.current, { dateStyle: 'long' }));
</script>

<div class="look">
  <PageName name={t.sources} back="profile" />
  {#each sources as { title, isOutside, groups } (title)}
    <Box ofTerms label={t[title]} note={isOutside ? t.outside : undefined}>
      {#each groups as { topic, works } (topic)}
        <div class="row">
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
                    {by && `${by}, `}<a href="https://spdx.org/licenses/{license}.html">
                      {license}
                    </a>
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
    </Box>
  {/each}
  <Box ofTerms label="Freibauer">
    <div class="row">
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
  </Box>
</div>

<style>
  /* As wide as the profile */
  .look {
    max-width: 38.5rem;
    padding-bottom: 1.75rem;
    margin: auto;
  }

  .row {
    padding: 0.5rem 0.875rem;
  }

  /* The line between two rows ends where their text does, as in every other box. */
  .row:not(:first-child) {
    background: linear-gradient(var(--line), var(--line)) no-repeat 0.875rem 0 /
      calc(100% - 1.75rem) 1px;
  }

  dt {
    font-size: var(--small);
  }

  dt,
  span {
    color: var(--quiet);
  }

  dd {
    margin: 0.125rem 0 0;
    overflow-wrap: anywhere;
  }

  p {
    margin: 0;
  }

  a {
    color: inherit;
  }

  /* A finger needs more than the height of a line. */
  @media (pointer: coarse) {
    a {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 2.75rem;
      min-height: 2.75rem;
    }

    /* Beside a link of that height, a long list of names would have gaps between its lines. */
    span {
      display: block;
    }
  }

  @media (forced-colors: active) {
    .row:not(:first-child) {
      border-top: 1px solid;
    }
  }
</style>
