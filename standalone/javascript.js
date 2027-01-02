import {parse,tokenizer} from 'acorn';import {ancestor,fullAncestor,base as walkBase} from 'acorn-walk';
// acorn-walk 8.3 visits the specifier but omits the newer options expression.
const moduleVisitors={...walkBase,ImportExpression(node,state,visit){
 visit(node.source,state,'Expression');if(node.options)visit(node.options,state,'Expression');
}};
export function rewriteJavaScript(source,base,{module=false,resolveImport,onDiagnostic,playerDocument=false,onModuleImports}={}) {
 const isolatedPlayer=playerDocument&&source.includes('window.top')&&/^https:\/\/(?:www\.|m\.)?youtube\.com\//i.test(base);
 if(!onModuleImports&&!isolatedPlayer&&!/location|history|\bimport\b|\bexport\b/.test(source))return source;
 let ast;try{ast=parse(source,{ecmaVersion:'latest',sourceType:module?'module':'script',allowReturnOutsideFunction:true,allowAwaitOutsideFunction:true});}catch(error){onDiagnostic?.({kind:'rewrite',message:'The parser could not transform this script; its original source was retained.',line:error.loc?.line});return source;}
 if(module)onModuleImports?.(dependencies(ast));
 const edits=[],imports=[],scopes=new WeakSet();
 const bindsLocation=pattern=>{if(!pattern)return false;switch(pattern.type){case'Identifier':return pattern.name==='location';case'ObjectPattern':return pattern.properties.some(property=>bindsLocation(property.value||property.argument));case'ArrayPattern':return pattern.elements.some(bindsLocation);case'AssignmentPattern':return bindsLocation(pattern.left);case'RestElement':return bindsLocation(pattern.argument);default:return false;}};
 const isFunction=node=>/^(?:FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(node.type);
 const bind=(parents,predicate)=>{for(let i=parents.length-2;i>=0;i--)if(predicate(parents[i])||parents[i].type==='Program'){scopes.add(parents[i]);break;}};
 // Only unqualified location references require this binding walk.
 if(source.includes('location')||source.includes('\\u'))fullAncestor(ast,(node,_,parents)=>{
  if(node.type==='VariableDeclarator'&&bindsLocation(node.id)){const declaration=parents.at(-2);bind(parents,n=>declaration.kind==='var'?isFunction(n):/^(?:BlockStatement|ForStatement|ForInStatement|ForOfStatement|SwitchStatement)$/.test(n.type));}
  if(isFunction(node)){if(node.params.some(bindsLocation)||node.type==='FunctionExpression'&&bindsLocation(node.id))scopes.add(node);if(node.type==='FunctionDeclaration'&&bindsLocation(node.id))bind(parents,n=>n.type==='BlockStatement'||isFunction(n));}
  if(/^Import.*Specifier$/.test(node.type)&&bindsLocation(node.local))scopes.add(parents[0]);
  if(node.type==='CatchClause'&&bindsLocation(node.param))scopes.add(node);
  if(/^Class/.test(node.type)&&bindsLocation(node.id)){scopes.add(node);if(node.type==='ClassDeclaration')bind(parents,n=>n.type==='BlockStatement');}
 },moduleVisitors);
 const shadowed=parents=>parents.some(node=>scopes.has(node));
 ancestor(ast,{
  // A page may choose a window to share player state with other scripts.
  // The host's cross-origin WindowProxy cannot serve as that object. Keep
  // the fallback inside this tab without changing frame checks or messaging.
  ConditionalExpression(node,_,parents){
   if(!isolatedPlayer||node.consequent.name!=='window'||parents.at(-3)?.type!=='VariableDeclarator')return;
   const last=node.alternate,outer=parents.at(-2);
   if(last.type!=='MemberExpression'||last.computed||last.object.name!=='window'||last.property.name!=='top')return;
   if(outer?.type!=='ConditionalExpression'||outer.alternate!==node||outer.consequent.name!=='window')return;
   if(!/^window\s*===\s*window\.top$/.test(source.slice(outer.test.start,outer.test.end)))return;
   edits.push([last.start,last.end,'window']);
  },
  MemberExpression(node){const field=node.computed?node.property.value:node.property.name;
   if(node.object.type==='Super'||(field!=='location'&&field!=='history'))return;
   const receiver=field==='history'?'globalThis.__voidHistoryReceiver(':'globalThis.__voidReceiver(';
   const sequence=node.object.type==='SequenceExpression';edits.push([node.object.start,node.object.start,sequence?receiver+'(':receiver]);let optional=false;for(let part=node.object;part;part=part.type==='MemberExpression'?part.object:part.type==='CallExpression'?part.callee:null)if(part.optional)optional=true;
   const end=sequence?'))':')';if(optional&&!node.optional)edits.push([node.object.end,node.property.start,end+(node.computed?'?.[':'?.')]);else edits.push([node.object.end,node.object.end,end]);
  },
  Property(node,_,parents){if(node.shorthand&&node.value.type==='Identifier'&&node.value.name==='location'&&!shadowed(parents))edits.push([node.start,node.end,'location:globalThis.__voidLocation']);},
  Identifier(node,_,parents){if(node.name!=='location'||shadowed(parents))return;const parent=parents.at(-2);if(parent.type==='MemberExpression'&&!parent.computed&&parent.property===node||['Property','MethodDefinition','PropertyDefinition'].includes(parent.type)&&!parent.computed&&parent.key===node||parent.type==='Property'&&parent.shorthand)return;edits.push([node.start,node.end,'globalThis.__voidLocation']);},
  VariablePattern(node,_,parents){if(node.name==='location'&&!shadowed(parents)&&parents.at(-2).type==='AssignmentExpression')edits.push([node.start,node.end,'globalThis.__voidLocation']);},
  MetaProperty(node){if(node.meta.name==='import'&&node.property.name==='meta')edits.push([node.start,node.end,`globalThis.__voidMeta(${JSON.stringify(base)},import.meta)`]);},
  ImportDeclaration(node){imports.push(node.source);},ExportNamedDeclaration(node){if(node.source)imports.push(node.source);},ExportAllDeclaration(node){imports.push(node.source);},
  ImportExpression(node){
   // Keep both argument expressions (including grouping, comments and attributes).
   const prefix=node.start+6;
   const opening=tokenizer(source.slice(prefix,node.source.start),{ecmaVersion:'latest'}).getToken();
   edits.push([node.start,prefix+opening.end,`globalThis.__voidImportFrom(${JSON.stringify(base)},`]);
  },
 },moduleVisitors);
 for(const item of imports)if(resolveImport)edits.push([item.start,item.end,JSON.stringify(resolveImport(item.value,base))]);
 if(!edits.length)return source;
 edits.sort((a,b)=>b[0]-a[0]||b[1]-a[1]);
 let boundary=source.length;
 const parts=[];
 for(const [start,end,text] of edits){
   if(end>boundary)continue;
   parts.push(source.slice(end,boundary),text);
   boundary=start;
 }
 parts.push(source.slice(0,boundary));
 return parts.reverse().join('');
}
export function moduleSpecifiers(source,onDiagnostic){try{const ast=parse(source,{ecmaVersion:'latest',sourceType:'module'});return dependencies(ast);}catch(error){onDiagnostic?.({kind:'module',message:'The module dependency list could not be parsed.',line:error.loc?.line});return[];}}

function dependencies(ast){return ast.body.filter(n=>['ImportDeclaration','ExportNamedDeclaration','ExportAllDeclaration'].includes(n.type)&&n.source).map(n=>n.source.value);}
