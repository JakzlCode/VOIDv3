# VOID III standalone source

JAKZL created VOID III. SupremeWaffle42 develops the upcoming Rust backend. This build uses JavaScript and libcurl.js/WebAssembly. Its version is recorded in `package.json`.

## Build and test

Install Node.js 22.13 or newer, npm, tar and xz. Run these commands from the extracted source directory.

```sh
npm ci
npx playwright install chromium
npm test
npm run build:candidate -- --latest
```

Open the resulting `latest.html` in a browser. See [standalone documentation](docs/standalone.md) for runtime details.

## Credits and licenses

JAKZL's original application code carries AGPL-3.0-only. See [LICENSE](LICENSE), [standalone component notices](licenses/standalone/NOTICE.txt) and [dependency notices](licenses/dependencies.md). The source includes the libcurl.js and Wisp client archives. The hosted distribution also provides its Scramjet and Epoxy sources. Nautilus OS's GUST inspired the standalone architecture. The scrollbar credits cbolson and the Chromium authors. Font licenses accompany each bundled family.
