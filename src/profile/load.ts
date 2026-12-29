/**
 * Gets what shows the openings of the player, together with their names. Most pages do without both,
 * so they are not there from the start.
 */
export async function withNames<T>(view: Promise<{ default: T }>) {
  const [{ default: View }, openings] = await Promise.all([
    view,
    import('../openings/load').then(({ loadOpenings }) => loadOpenings()),
  ]);
  return { View, openings };
}
