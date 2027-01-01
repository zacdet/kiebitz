<!-- One out of a few that stand side by side. Which one is chosen shows, but never in colour. -->
<script lang="ts" generics="T extends string | number">
  interface Props {
    /** What the choice is about, for screen readers */
    name: string;
    /**
     * What a label does not say by itself, screen readers get as its name. If it is in another
     * language than the page, they have to know in which one.
     */
    options: readonly { value: T; label: string; name?: string; lang?: string }[];
    value: T | undefined;
    onchoose: (value: T) => void;
    /** Nothing can be chosen at the moment. The keyboard stays where it is. */
    disabled?: boolean;
  }

  let { name, options, value, onchoose, disabled = false }: Props = $props();
</script>

<div role="group" aria-label={name}>
  {#each options as option (option.value)}
    <button
      lang={option.lang}
      aria-label={option.name}
      aria-pressed={option.value === value}
      aria-disabled={disabled || undefined}
      onclick={() => disabled || onchoose(option.value)}
    >
      <span data-name={option.label}>{option.label}</span>
    </button>
  {/each}
</div>

<style>
  /* With large letters, they need more than one line. */
  div {
    display: flex;
    flex-wrap: wrap;
    padding: 0.125rem;
    border-radius: 0.9375rem;
    background: var(--fill);
  }

  button {
    /* Whoever wants only so many of them in a line sets `--share`. */
    flex: 1 1 var(--share, auto);
    min-height: 1.625rem;
    /* As in GreyButton.svelte */
    padding: 0 var(--side, 0.75rem);
    border-radius: 0.8125rem;
    color: var(--ink);
  }

  /* Nobody knows how long the name of a player is. */
  span {
    overflow-wrap: anywhere;
  }

  /* The chosen one is bold. All of them have the room for that from the start, so nothing moves. */
  span::after {
    content: attr(data-name);
    display: block;
    height: 0;
    font-weight: 600;
    visibility: hidden;
  }

  button:active:enabled {
    background: var(--down);
  }

  [aria-pressed='true'],
  [aria-pressed='true']:is(:hover, :active):enabled {
    font-weight: 600;
    background: var(--chosen);
    box-shadow: 0 0 2px rgb(0 0 0 / 20%);
  }

  [aria-disabled='true'] {
    opacity: 0.35;
    cursor: default;
  }

  [aria-disabled='true'][aria-pressed='false']:is(:hover, :active):enabled {
    background: none;
  }

  @media (pointer: coarse) {
    div {
      border-radius: 1.5rem;
    }

    button {
      min-width: 2.75rem;
      min-height: 2.75rem;
      border-radius: 1.375rem;
    }
  }

  /* As with the tabs */
  @media (forced-colors: active) {
    div {
      outline: 1px solid;
    }

    [aria-pressed='true'],
    [aria-pressed='true']:is(:hover, :active):enabled {
      color: Canvas;
      background: CanvasText;
      outline-color: Canvas;
      outline-offset: -4px;
      forced-color-adjust: none;
    }
  }
</style>
