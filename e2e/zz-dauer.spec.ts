import { measure } from './support/zz-dauer';

measure(['wie jetzt', { width: 1280, height: 720 }, undefined, 2]);
measure(['einfache Pixel', { width: 1280, height: 720 }, 1, 2]);
measure(['kleines Fenster', { width: 400, height: 520 }, undefined, 2]);
measure(['kleines Fenster, einfache Pixel', { width: 400, height: 520 }, 1, 2]);
measure(['ein Bild statt zwei', { width: 1280, height: 720 }, undefined, 1]);
measure(['wie jetzt, noch einmal', { width: 1280, height: 720 }, undefined, 2]);
