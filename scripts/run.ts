/**
 * Runs a script that uses parts of the app: `node scripts/run.ts scripts/why-cases.ts`. The app
 * names the files it imports without their endings, and Node alone does not find them that way.
 */
import { runnerImport } from 'vite';

await runnerImport(process.argv[2]!, { configFile: false, logLevel: 'error' });
