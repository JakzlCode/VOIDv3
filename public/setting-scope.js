export function scopeMarkup(markup,prefix=''){
 return prefix?markup.replace(/\b(id|for|aria-controls)="([^"]+)"/g,(_,attribute,value)=>`${attribute}="${prefix}${value}"`):markup;
}
export function scopeSelector(selector,prefix=''){
 return prefix?selector.replace(/#([\w-]+)/g,(_,id)=>`#${prefix}${id}`):selector;
}
