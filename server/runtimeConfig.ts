/** Must be the first server import: ESM dependencies capture configuration at load time. */
import dotenv from 'dotenv';
import { existsSync } from 'node:fs';
dotenv.config({ path: process.env.DOTENV_CONFIG_PATH });

// `npm start` is production even when a copied development .env says otherwise.
if (process.env.npm_lifecycle_event === 'start') process.env.NODE_ENV = 'production';

export function isProductionRuntime(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === 'production' || env.npm_lifecycle_event === 'start' || env.VERCEL === '1';
}

export function assertProductionBuild(indexHtmlPath: string): void {
  if (!existsSync(indexHtmlPath)) {
    throw new Error('Production build missing. Run npm run build before npm start.');
  }
}
