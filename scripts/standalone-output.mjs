import {parse} from 'acorn';

export function insertBeforeClosingTag(html,closingTag,content){
 if(!html.includes(closingTag))throw new Error(`Missing standalone template tag: ${closingTag}`);
 // A replacement string interprets $&, $` and $' inside JavaScript or CSS.
 // Returning the content from a callback inserts every character literally.
 return html.replace(closingTag,()=>content+closingTag);
}

export function validateStandaloneOutput(html,expectedVersion){
 const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
 if(scripts.length!==1||!/^\s*type="module"\s*$/.test(scripts[0][1]))throw new Error('The standalone application must contain one inline module.');
 let module;
 try{module=parse(scripts[0][2],{ecmaVersion:'latest',sourceType:'module'});}
 catch(error){throw new Error(`Generated standalone script is invalid at ${error.loc?.line??'unknown'}:${error.loc?.column??'unknown'}. Build stopped before replacing VOID-III.html.`);}
 const declarations=module.body.flatMap(node=>node.type==='VariableDeclaration'?node.declarations.map(declaration=>({declaration,kind:node.kind})):[]);
 const stamps=declarations.filter(({declaration})=>declaration.id.name==='voidArtifactVersion');
 const stamp=stamps[0]?.declaration.init?.value;
 if(expectedVersion||stamps.length){
  const head=html.slice(0,html.indexOf('</head>'));
  const attribute=(tag,key)=>tag.match(new RegExp(`\\s${key}\\s*=\\s*(["'])(.*?)\\1`,'i'))?.[2];
  const metas=[...head.matchAll(/<meta\b[^>]*>/gi)].map(([tag])=>tag).filter(tag=>attribute(tag,'name')==='application-version');
  if(stamps.length!==1||stamps[0].kind!=='const'||metas.length!==1||typeof stamp!=='string'||attribute(metas[0],'content')!==stamp||expectedVersion&&stamp!==expectedVersion){
   throw new Error('Standalone application version metadata does not match the build version.');
  }
 }
 return stamp;
}
