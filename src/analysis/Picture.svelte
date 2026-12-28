<script lang="ts">
  import type { Area, Excerpt } from '../image';
  import de from '../i18n/de/picture';
  import en from '../i18n/en/picture';
  import { texts } from '../i18n/language.svelte';

  interface Props {
    excerpt: Excerpt;
    /** Where boards are, in points of the whole picture. Each of them gets a frame. */
    boards?: Area[];
    /** Where to look. It gets a circle, like a square on the board. */
    look?: Area | undefined;
    /** If there is one, somebody can choose one of the boards, or draw a frame around another one. */
    onframe?: ((frame: Area) => void) | undefined;
  }

  let { excerpt, boards = [], look, onframe }: Props = $props();

  const t = $derived(texts({ de, en }));

  /** Where that is on what there is to see, as a part of it. */
  function place({ x, y, width, height }: Area): string {
    const { area } = excerpt;
    return Object.entries({
      left: (x - area.x) / area.width,
      top: (y - area.y) / area.height,
      width: width / area.width,
      height: height / area.height,
    })
      .map(([side, part]) => `${side}: ${100 * part}%`)
      .join('; ');
  }

  let element: HTMLElement;

  /** The frame that somebody is drawing: from a corner to wherever the mouse or the finger is. */
  let drawn = $state.raw<Area>();
  let corner: { x: number; y: number; pointer: number } | undefined;

  /** No board on the page is smaller than so many pixels. Up to there, it may still be a tap. */
  const SMALLEST = 16;

  function begin({ isPrimary, button, clientX: x, clientY: y, pointerId }: PointerEvent) {
    if (onframe && isPrimary && button === 0) corner = { x, y, pointer: pointerId };
  }

  function proceed(event: PointerEvent) {
    if (!corner || event.pointerId !== corner.pointer) return;
    const [across, down] = [event.clientX - corner.x, event.clientY - corner.y];
    // A board is as wide as it is high.
    const side = Math.max(Math.abs(across), Math.abs(down));
    if (!drawn && side < SMALLEST) return;
    // From now on it is no tap, not even on the frame of a board.
    element.setPointerCapture(event.pointerId);
    const box = element.getBoundingClientRect();
    const scale = excerpt.area.width / box.width;
    drawn = {
      x: excerpt.area.x + (corner.x - box.left - (across < 0 ? side : 0)) * scale,
      y: excerpt.area.y + (corner.y - box.top - (down < 0 ? side : 0)) * scale,
      width: side * scale,
      height: side * scale,
    };
  }

  /** Somebody lets go, if it is the same mouse or finger. With a cancelled one, nothing comes of it. */
  function end({ type, pointerId }: PointerEvent) {
    if (pointerId !== corner?.pointer) return;
    const frame = drawn;
    corner = undefined;
    drawn = undefined;
    if (frame && type === 'pointerup') onframe?.(frame);
  }
</script>

<!-- They may leave the picture before they let go. -->
<svelte:window onpointermove={proceed} onpointerup={end} onpointercancel={end} />

<!-- As large as there is room for it, but always whole -->
<div class="room">
  <!-- Whoever has neither a mouse nor a finger can set up the position instead. -->
  <div
    class={{ picture: true, open: onframe }}
    role="group"
    aria-label={t.yours}
    style:--ratio={excerpt.area.width / excerpt.area.height}
    bind:this={element}
    onpointerdown={begin}
  >
    <!-- On a canvas, WebKit would need 25 MB more for it. -->
    <img src={excerpt.address} alt="" />
    {#each boards as board, i (board)}
      {#if onframe}
        <button
          class="frame"
          style={place(board)}
          aria-label={t.board.replace('{n}', `${i + 1}`)}
          onclick={() => onframe(board)}
        ></button>
      {:else}
        <div class="frame" style={place(board)}></div>
      {/if}
    {/each}
    {#if drawn}<div class="frame" style={place(drawn)}></div>{/if}
    {#if look}<div class="circle" style={place(look)}></div>{/if}
  </div>
</div>

<style>
  .room {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    container-type: size;
  }

  .picture {
    position: relative;
    width: min(100cqw, 100cqh * var(--ratio));
    aspect-ratio: var(--ratio);
    overflow: hidden;
    /* Otherwise its edge could not be seen where it has the colour of the page. */
    outline: 1px solid var(--pale);
    forced-color-adjust: none;
    /* It is drawn a moment later than the page around it. Without a layer of its own, WebKit would
       draw that page a second time as well, and need 30 MB more for it. */
    will-change: transform;
  }

  .open {
    cursor: crosshair;
    /* Otherwise a finger would scroll the page instead of drawing. */
    touch-action: none;
    user-select: none;
  }

  img {
    display: block;
    width: 100%;
    height: 100%;
    /* Otherwise the browser would drag the picture away instead of letting somebody draw. */
    pointer-events: none;
  }

  /* Blue is where the player has to look, as on the board. The white makes it stand out from every
     picture. */
  .frame,
  .circle {
    position: absolute;
    box-sizing: border-box;
    min-height: 0;
    padding: 0;
    border: 2px solid #003088;
    border-radius: 0;
    outline: 2px solid #fff;
    background: none;
  }

  .circle {
    border-radius: 50%;
    pointer-events: none;
  }

  button.frame:hover {
    background: rgb(0 48 136 / 15%);
  }

  button.frame:focus-visible {
    outline: 4px solid var(--focus);
  }
</style>
