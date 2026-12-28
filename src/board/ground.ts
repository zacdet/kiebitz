import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Config } from '@lichess-org/chessground/config';

/** Puts a board of Chessground into an element. */
export function openGround(element: HTMLElement, config: Config): Api {
  const ground = Chessground(element, config);
  // It remembers where it is on the screen and does not notice when something pushes it away.
  const forget = () => ground.state.dom.bounds.clear();
  element.addEventListener('mousedown', forget, { capture: true });
  element.addEventListener('touchstart', forget, { capture: true, passive: true });
  // Where the system asks for less movement, pieces jump instead of gliding. Chessground looks this
  // up before every move, so whoever changes the setting sees it from the next one on.
  const glides = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
  Object.defineProperty(ground.state.animation, 'enabled', { get: glides });
  return ground;
}

/** Takes it away again. */
export function closeGround(ground: Api): void {
  // Whatever the player is about to move or draw would otherwise be followed for ever.
  ground.state.draggable.current = undefined;
  ground.state.drawable.current = undefined;
  ground.destroy();
}
