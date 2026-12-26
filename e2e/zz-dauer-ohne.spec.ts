import { test } from '@playwright/test';
import { measure } from './support/zz-dauer';

test.use({ trace: 'off' });
measure(['ohne Mitschnitt', { width: 1280, height: 720 }, undefined, 2]);
measure(['ohne Mitschnitt, kleines Fenster', { width: 400, height: 520 }, undefined, 2]);
measure(['ohne Mitschnitt, ein Bild', { width: 1280, height: 720 }, undefined, 1]);
