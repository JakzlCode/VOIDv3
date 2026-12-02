const modifierCodes=new Set(['ControlLeft','ControlRight','AltLeft','AltRight','MetaLeft','MetaRight','ShiftLeft','ShiftRight']);
const keyPattern=/^(Key[A-Z]|Digit[0-9]|F(?:[1-9]|1[0-2])|Arrow(?:Left|Right|Up|Down)|Tab|Escape|Enter|Space|Comma|Period|Slash|Backslash|Semicolon|Quote|BracketLeft|BracketRight|Minus|Equal|Backquote|Home|End|PageUp|PageDown|Delete|Backspace)$/;
export function detectPlatform(nav=typeof navigator==='undefined'?{}:navigator) {
  const name=nav.userAgentData?.platform||nav.platform||nav.userAgent||'';
  return /Mac|iPhone|iPad/i.test(name)?'mac':/Win/i.test(name)?'windows':'linux';
}
export function keyBinding(event) {
  if(event.isComposing||event.getModifierState?.('AltGraph')||modifierCodes.has(event.code)||!keyPattern.test(event.code))return null;
  return [event.ctrlKey&&'Control',event.altKey&&'Alt',event.shiftKey&&'Shift',event.metaKey&&'Meta',event.code].filter(Boolean).join('+');
}
export function validBinding(binding,optional=false) {
  if(binding===null)return true;
  if(typeof binding!=='string')return false;
  const pieces=binding.split('+'),code=pieces.pop(),modifiers=['Control','Alt','Shift','Meta'].filter(item=>pieces.includes(item));
  if(!keyPattern.test(code)||pieces.join('+')!==modifiers.join('+'))return false;
  return modifiers.some(item=>item!=='Shift')||/^F\d+$/.test(code)||optional;
}
export function legacyShortcuts(mac=false) {
  const mod=mac?'Meta':'Control';
  return {newTab:`${mod}+KeyT`,closeTab:`${mod}+KeyW`,reopenTab:mac?'Shift+Meta+KeyT':'Control+Shift+KeyT',address:`${mod}+KeyL`,reload:`${mod}+KeyR`,nextTab:'Control+Tab',previousTab:'Control+Shift+Tab',settings:`${mod}+Comma`,back:'Alt+ArrowLeft',forward:'Alt+ArrowRight',panic:null,...Object.fromEntries(Array.from({length:9},(_,i)=>[`tab${i+1}`,`${mod}+Digit${i+1}`]))};
}
export function previousShortcutDefaults() {
  return {newTab:'Alt+KeyT',closeTab:'Alt+KeyW',reopenTab:'Alt+Shift+KeyT',address:'Alt+KeyL',reload:'Alt+KeyR',nextTab:'Alt+Shift+ArrowRight',previousTab:'Alt+Shift+ArrowLeft',settings:'Alt+Comma',home:'Alt+KeyH',back:'Alt+BracketLeft',forward:'Alt+BracketRight',panic:null,...Object.fromEntries(Array.from({length:9},(_,i)=>[`tab${i+1}`,`Alt+Digit${i+1}`]))};
}
export function shortcutDefaults(){return Object.fromEntries(shortcutActions.map(([id])=>[id,id==='duplicateTab'?'Alt+KeyD':null]));}
// Duplicate Tab has a default. The remaining shortcuts can be opted into with a preset.
export const shortcutPresetLabel=(mac=false)=>`Apply ${mac?'Option':'Alt'}-Based Shortcuts`;
export function presetShortcuts(){
 return Object.fromEntries(Object.entries(previousShortcutDefaults()).filter(([action])=>!['address','home','panic'].includes(action)));
}
export function shortcutPresetPlan(current,preset){
 const next={...current,...Object.fromEntries(Object.entries(preset).filter(([id])=>id!=='panic'))},conflicts=[];
 for(const [action,binding]of Object.entries(next)){const other=shortcutConflict(next,action,binding);if(other&&!conflicts.some(pair=>pair.includes(action)&&pair.includes(other)))conflicts.push([action,other]);}
 return {next,conflicts,changed:Object.keys(next).filter(id=>next[id]!==current[id])};
}
export const shortcutActions=[['newTab','New tab'],['closeTab','Close tab'],['reopenTab','Reopen closed tab'],['duplicateTab','Duplicate Tab'],['address','Focus address bar'],['reload','Reload page'],['nextTab','Next tab'],['previousTab','Previous tab'],['settings','Open Settings'],['home','Open Home'],['back','Back'],['forward','Forward'],['panic','Panic key'],...Array.from({length:9},(_,i)=>[`tab${i+1}`,`Switch to Tab ${i+1}`])];
export function shortcutConflict(bindings,action,candidate){return candidate?Object.entries(bindings).find(([id,value])=>id!==action&&value===candidate)?.[0]||null:null;}
export function formatBinding(binding,mac=false) {
  if(!binding)return 'Not set';
  const labels={Control:mac?'Control':'Ctrl',Meta:mac?'Command':'Super',Alt:mac?'Option':'Alt',Shift:'Shift',Comma:',',Period:'.',Slash:'/',Backslash:'\\',Semicolon:';',Quote:"'",BracketLeft:'[',BracketRight:']',Minus:'−',Equal:'=',Backquote:'`',ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Space:'Space'};
  return binding.split('+').map(part=>labels[part]||part.replace(/^(Key|Digit)/,'')).join(' + ');
}
export function reservedBinding(binding){return !!binding&&(/(?:Control|Meta).*\+(Key[TLWRNQ]|Digit[1-9])$/.test(binding)||/(^|\+)F(1|5|11|12)$/.test(binding)||/\+Tab$/.test(binding)||binding==='Alt+KeyD');}
export function editableTarget(target){return !!(target?.isContentEditable||target?.closest?.('input,textarea,[contenteditable]:not([contenteditable="false"])'));}
export function editingEvent(event){return editableTarget(event.target)||event.composedPath?.().some(editableTarget)||false;}
export function typingBinding(binding){return !!binding&&!/(?:^|\+)(?:Control|Alt|Meta)(?:\+|$)/.test(binding)&&!/^F\d+$/.test(binding.split('+').at(-1));}
export function preserveTextEditing(event) {
  if(event.getModifierState?.('AltGraph')||event.isComposing)return true;
  if(!editableTarget(event.target))return false;
  if((event.ctrlKey||event.metaKey)&&!event.altKey&&/^Key[ACVXYZ]$/.test(event.code))return true;
  // Option-generated characters and dead keys must remain usable in text fields.
  if(event.altKey&&!event.ctrlKey&&!event.metaKey&&(event.key==='Dead'||event.key?.length===1&&!/^[a-z0-9,.[\]\/\\]$/i.test(event.key)))return true;
  return false;
}

export function shortcutTab(tabs,action){return /^tab[1-9]$/.test(action)?tabs[Number(action.slice(3))-1]:undefined;}
