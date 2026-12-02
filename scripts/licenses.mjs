import {readBuildVersion} from './build-version.mjs';
import {withSourceMedia} from './source-media.mjs';
import {publicTarFlags} from './public-tar.mjs';
import { readFile, writeFile, mkdir, copyFile, readdir, rename } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const licenses = resolve(root, 'licenses');
await mkdir(resolve(licenses, 'notices'), { recursive: true });
await copyFile(resolve(root, 'node_modules/@mercuryworkshop/wisp-js/LICENSE'), resolve(licenses, 'AGPL-3.0.txt'));
await copyFile(resolve(root, 'node_modules/@fontsource/jetbrains-mono/LICENSE'), resolve(licenses, 'OFL.txt'));
const lock = JSON.parse(await readFile(resolve(root, 'package-lock.json'), 'utf8'));
let notices = '# VOID III — component notices\n\nCreated by JAKZL. Original application source is provided under AGPL-3.0-only.\n\nSF Pro is a system font and is not bundled or redistributed. Inter, JetBrains Mono, Geist, Manrope, DM Sans, IBM Plex Sans, Roboto, and Open Sans are locally served under the SIL Open Font License 1.1. Each family retains its own copyright and license notice in public/assets/fonts.\n\nDependency packages are unmodified. Their notices, package metadata, and source maps are retained. The source download includes the installed packages and the upstream source archives for the proxy and WASM runtimes.\n\n';
for (const [path, info] of Object.entries(lock.packages)) {
  if (!path.startsWith('node_modules/')) continue;
  let pkg;
  try { pkg = JSON.parse(await readFile(resolve(root, path, 'package.json'), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT' && info.optional) continue; throw error; }
  const author = typeof pkg.author === 'string' ? pkg.author : pkg.author?.name;
  const repository = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
  const license = pkg.license || info.license || 'See package source notices';
  notices += `- **${pkg.name} ${pkg.version}** — ${license}${author ? `; ${author}` : ''}${info.dev ? ' (development / testing)' : ''}\n`;
  if (repository) notices += `  Source: ${repository.replace(/^git\+/, '').replace(/\.git$/, '')}\n`;
  const entries = await readdir(resolve(root, path));
  for (const filename of entries.filter(name => /^(?:license|copying|notice|copyright)/i.test(name))) {
    const target = `${pkg.name.replaceAll('/', '__').replace('@', '')}__${filename}`;
    try { await copyFile(resolve(root, path, filename), resolve(licenses, 'notices', target)); notices += `  Notice: notices/${target}\n`; } catch {}
  }
}
notices += '\nBundled upstream source:\n\n- Scramjet core 2.0.67-alpha.2, controller 0.0.14, and utils: MercuryWorkshop/scramjet commit c26bfc6d7f7c7f4dac52ce182a2ceab90e851823.\n- Epoxy transport 3.0.1: MercuryWorkshop/epoxy-transport commit 9836b02d727b3fc515dff47b753b08d3940b917a.\n- Epoxy TLS package 2.1.19-1: MercuryWorkshop/epoxy-tls commit 0c11678d72a636c3a4bc723db87e03e7b888eaf9.\n\nBuild instructions for upstream WASM components are in their archived repositories. Runtime JavaScript source is also available in the unchanged package source maps.\n';
await writeFile(resolve(licenses, 'dependencies.md'), notices);
const archive = resolve(licenses, 'void-iii-source.tar.gz');
const temporary = archive + '.tmp';
const result = await withSourceMedia(root, await readBuildVersion(root), media => spawnSync('tar', [...publicTarFlags, '--exclude=licenses/standalone/source.tar.gz','--exclude=licenses/void-iii-source.tar.gz', '--exclude=licenses/void-iii-source.tar.gz.tmp', '--exclude=.DS_Store', '-czf', temporary,
  'public', 'engine', 'server', 'scripts', 'tests', 'docs', 'licenses', 'node_modules', 'package.json', 'package-lock.json', 'README.md', 'LICENSE', '.gitignore', ...media], { cwd: root, stdio: 'inherit' }));
if (result.status !== 0) throw new Error('Source archive could not be generated');
await rename(temporary, archive);
console.log('License notices and complete source archive generated.');
