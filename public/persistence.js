const prefix = 'void-iii:';
const isolatedTabs=globalThis.__VOID_ISOLATE_TABS__===true;
delete globalThis.__VOID_ISOLATE_TABS__;
const temporary = new Map(Object.entries(globalThis.__VOID_INITIAL_STORAGE__||{}).map(([key,value])=>[key,JSON.stringify(value)]));
delete globalThis.__VOID_INITIAL_STORAGE__;
export const storage = {
  read(key, fallback) { try { return JSON.parse(temporary.has(key) ? temporary.get(key) : isolatedTabs&&key==='tabs'?null:localStorage.getItem(prefix + key)) ?? fallback; } catch { return fallback; } },
  write(key, value) { let text;try {text=JSON.stringify(value);if(isolatedTabs&&key==='tabs'){temporary.set(key,text);return false;}localStorage.setItem(prefix + key,text);temporary.delete(key);return true;}catch{if(text!==undefined)temporary.set(key,text);return false;} },
  remove(key) { temporary.delete(key);if(isolatedTabs&&key==='tabs')return;try { localStorage.removeItem(prefix + key); } catch {} },
  available() { try {const key=prefix+'storage-check-'+crypto.randomUUID();localStorage.setItem(key,'1');localStorage.removeItem(key);return true;}catch{return false;} },
};
