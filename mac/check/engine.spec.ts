import { setTimeout as wait } from 'node:timers/promises';
import { test } from './app';
import { playUpTo, repeatKnown } from './known-moves';

test('wrong moves get reply and reason, even after a break of 90 seconds', async ({ mac }) => {
  // Most of it is waiting.
  test.slow();
  const app = await mac.start();
  const [before, after] = await repeatKnown(mac, app);
  const first = await playUpTo(app, before!);
  await first.playIt();
  await first.seesReply();
  await first.seesReason();
  await app.click('Next puzzle');

  // The engine is running by now. It has to come back together with the player.
  const second = await playUpTo(app, after!);
  const pause = wait(90_000);
  await app.cover(true);
  await pause;
  await app.cover(false);
  await second.playIt();
  await second.seesReply();
  await second.seesReason();
});
