import { defineConfig } from '@playwright/test';
import size from './playwright.size.config';

/** Takes the pictures for the README. */
export default defineConfig({ ...size, testMatch: 'images.spec.ts' });
