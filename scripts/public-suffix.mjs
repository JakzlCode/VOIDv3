// Generate only from the checked-in, licensed snapshot; no build-time network.
import {readFile,writeFile} from 'node:fs/promises';
import {domainToASCII} from 'node:url';
const input=await readFile(new URL('../licenses/standalone/public-suffix-list.dat',import.meta.url),'utf8');
const rules=input.split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('//')).map(s=>{const prefix=s.startsWith('!')?'!':s.startsWith('*.')?'*.':'';const rule=domainToASCII(s.slice(prefix.length));if(!rule)throw new Error('Invalid rule: '+s);return prefix+rule;});
await writeFile(new URL('../standalone/public-suffix-rules.js',import.meta.url),'/*! Public Suffix List contributors; MPL-2.0. Derived from the bundled 2026-10-31 snapshot. See licenses/standalone/public-suffix-list-NOTICE.txt. */\nexport const suffixRules='+JSON.stringify(rules.join('\n'))+';\n');
console.log('Generated '+rules.length+' suffix rules.');
