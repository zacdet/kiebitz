/** Which puzzle of a round is on the board. The top of the page shows it all the time. */
export const counter = $state<{ current: { place: number; length: number } | undefined }>({
  current: undefined,
});
