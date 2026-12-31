import { resolve } from 'node:path';
import { named, pathOf } from '../../src/image/screenshots.test-support';
import analysis from '../../src/i18n/en/analysis';
import texts from '../../src/i18n/en/picture';
import setUp from '../../src/i18n/en/setup';
import { expect, test, type App } from './app';

/** The ways in which a picture gets into the app. */
const ways: Record<string, (app: App, file: string) => Promise<void>> = {
  chosen: async (app, file) => {
    await app.pickNext(file);
    await app.click(texts.open);
  },
  pasted: (app, file) => app.paste(file),
  dropped: async (app, file) => expect(await app.drop(file)).toBe(true),
};

for (const [how, bring] of Object.entries(ways)) {
  test(`a picture that is ${how} leads to its position, and on to the best moves`, async ({
    mac,
  }) => {
    const shot = named('first/light-6');
    const app = await mac.openStartPage();
    await app.goTo('analyse');
    await app.shows(analysis.bestForWhite);
    await bring(app, resolve(pathOf(shot)));
    await app.shows(setUp.noTurn);
    await app.click('Black to move');
    await app.click(setUp.done);
    await app.shows('White is winning');
    await app.playerOf('white').sees(shot.fen!);
  });
}

test('whoever closes the dialog again stays on the analysis board', async ({ mac }) => {
  const app = await mac.openStartPage();
  await app.goTo('analyse');
  await app.click(texts.open);
  await expect.poll(() => app.dialogs).toEqual(['open']);
  await app.shows(analysis.bestForWhite);
});
