/**
 * A time zone in which it is between 11 and 12 in the morning right now. The browser tests run in
 * it, so that no day ends while they do: to them, “today” stays today.
 */
export function zoneWhereItIsLateMorning(now = new Date()): string {
  const ahead = 11 - now.getUTCHours();
  // In these names, a minus means that the clocks are ahead of UTC.
  return ahead < 0 ? `Etc/GMT+${-ahead}` : `Etc/GMT-${ahead}`;
}
