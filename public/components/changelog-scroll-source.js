// The standalone builder embeds the same stylesheet as text.
export default function scrollbarStyles(){
 const sheet=[...document.styleSheets].find(sheet=>sheet.href?.endsWith('/scrolling.css'));
 return sheet?Array.from(sheet.cssRules,rule=>rule.cssText).join('\n'):'';
}
