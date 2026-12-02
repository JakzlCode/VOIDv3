import {execFileSync} from 'node:child_process';

// Use neutral owner records in downloadable archives on GNU tar and bsdtar.
export const publicTarFlags = execFileSync('tar',['--version'],{encoding:'utf8'}).includes('bsdtar')
  ? ['--uid','0','--gid','0','--uname','root','--gname','root','--no-mac-metadata','--no-xattrs','--no-acls','--no-fflags']
  : ['--owner=0','--group=0','--numeric-owner'];
