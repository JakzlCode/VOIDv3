import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright';
export function browserPath() {
  if (process.env.VOID_BROWSER_PATH) return process.env.VOID_BROWSER_PATH;
  if (existsSync(chromium.executablePath())) return chromium.executablePath();
  const cache = `${homedir()}/Library/Caches/ms-playwright`;
  if (existsSync(cache)) for (const dir of readdirSync(cache).filter(name => name.startsWith('chromium-')).reverse()) {
    const path = `${cache}/${dir}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
    if (existsSync(path)) return path;
  }
  throw new Error('Install a test browser with npx playwright install chromium, or set VOID_BROWSER_PATH.');
}
