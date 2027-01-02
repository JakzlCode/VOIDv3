import { spawnSync } from 'node:child_process';
import { versionModule } from './build-version.mjs';

export function validateSourceBuildVersion(tar, version) {
  const read = path => {
    const file = spawnSync('tar', ['-xOf', '-', path], { input: tar });
    if (file.status !== 0) throw new Error(`Source archive is missing ${path}.`);
    return file.stdout.toString('utf8');
  };
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  if (pkg.version !== version || lock.version !== version || lock.packages?.['']?.version !== version || read('public/version.js') !== versionModule(version,pkg.buildRevision)) {
    throw new Error('Downloadable source metadata does not match the build version.');
  }
}
