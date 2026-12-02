import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validateStandaloneOutput } from './standalone-output.mjs';

export async function updateLatestCandidate(root, candidate, { version, sha256 }) {
  if (!version || !sha256) throw new Error('A validated candidate version and SHA-256 are required.');
  const bytes = await readFile(candidate);
  validateStandaloneOutput(bytes.toString('utf8'), version);
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw new Error('Candidate does not match its validated SHA-256.');
  const destination = join(root, 'latest.html');
  const staging = await mkdtemp(join(root, '.latest-candidate-'));
  try {
    const copy = join(staging, 'latest.html');
    await writeFile(copy, bytes);
    if (!(await readFile(copy)).equals(bytes)) throw new Error('Staged latest.html does not match its candidate.');
    await rename(copy, destination);
    const [latest, designated] = await Promise.all([readFile(destination), readFile(candidate)]);
    if (!latest.equals(designated) || !latest.equals(bytes)) throw new Error('Published latest.html does not match its validated candidate.');
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  return destination;
}
