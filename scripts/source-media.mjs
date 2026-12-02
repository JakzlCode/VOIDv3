import {cp, mkdtemp, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {writeReadmeBuild} from './readme-build.mjs';

// The source download includes the README and media. Its badge describes the
// source edition, since embedding the final download size would be circular.
export async function withSourceMedia(root, version, createArchive) {
  const directory = await mkdtemp(join(tmpdir(), 'void-source-media-'));
  try {
    await cp(join(root, '.github/media'), join(directory, '.github/media'), {recursive:true});
    await writeReadmeBuild(directory, version);
    return createArchive(['-C', directory, '.github/media']);
  } finally {
    await rm(directory, {recursive:true, force:true});
  }
}
