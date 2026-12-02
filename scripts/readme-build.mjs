import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

// Keep distribution metadata outside the embedded source archive: the size of a
// standalone cannot depend on a copy of its own final byte count.
export async function writeReadmeBuild(root, version, bytes) {
  if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(version) || (bytes !== undefined && (!Number.isSafeInteger(bytes) || bytes <= 0)))
    throw new Error('Invalid README build metadata');
  const label = 'v' + version + ' · ' + (bytes === undefined ? 'Source archive' : bytes.toLocaleString('en-US') + ' bytes');
  const directory = join(root, '.github', 'media');
  await mkdir(directory, {recursive:true});
  await writeFile(join(directory, 'build.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="248" height="24" role="img" aria-label="'+label+'"><title>'+label+'</title><rect width="248" height="24" rx="5" fill="#372949"/><text x="124" y="16" text-anchor="middle" font-family="system-ui,sans-serif" font-size="12" fill="#f5efff">'+label+'</text></svg>\n');
}
