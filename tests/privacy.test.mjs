import test from 'node:test';
import assert from 'node:assert/strict';
import {migrateSettings} from '../public/settings.js';
import {normalizeTabAppearance} from '../public/tab-identity.js';
import {panicConfigurationError} from '../public/privacy.js';
test('privacy migration preserves existing bindings and data without enabling panic',()=>{
 const value=migrateSettings({version:3,shortcuts:{panic:'F8'},panic:{url:'https://example.com/',closeOthers:true},appearance:{theme:'midnight'},searchEngine:'brave'});
 assert.equal(value.shortcuts.panic,'F8');assert.equal(value.panic.enabled,false);assert.equal(value.panic.closeOthers,true);assert.equal(value.panic.url,'https://example.com/');assert.equal(value.appearance.theme,'midnight');assert.equal(value.searchEngine,'brave');assert.equal(value.tabAppearance.title,'VOID III');assert.deepEqual(migrateSettings(value),value);
});
test('panic cannot run an invalid destination or an unassigned shortcut',()=>{
 for(const url of ['javascript:alert(1)','file://server/path','https://user:secret@example.com'])assert.match(panicConfigurationError({action:'navigate',url},'F8'),/HTTP/);
 assert.match(panicConfigurationError({action:'home'},null),/shortcut/);assert.equal(panicConfigurationError({action:'home'},'F8'),'');
 const cleared=migrateSettings({shortcuts:{panic:null},panic:{enabled:true,action:'home'}});assert.equal(cleared.panic.enabled,false);
});
test('imported host-tab icons accept only bounded static PNG data',()=>{
 for(const upload of ['https://example.com/a.png','data:image/svg+xml,<svg onload="alert(1)"/>','data:image/png;base64,'+'A'.repeat(100001)]){const value=normalizeTabAppearance({preset:'custom',title:'Work\u0000space',icon:'upload',upload});assert.equal(value.upload,null);assert.equal(value.icon,'default');assert.equal(value.title,'Workspace');}
 assert.equal(normalizeTabAppearance(null).title,'VOID III');
});
