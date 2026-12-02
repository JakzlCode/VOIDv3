import { animateDialog } from '../motion.js';
import { escapeHtml } from '../utils.js';
export function showModal({title,body,confirm='Apply',cancel='Cancel',danger=false,checkbox=null,explicit=false}) {
  const previous=document.activeElement;
  const dialog=document.createElement('dialog');dialog.className='modal';
  const id=`modal-${crypto.randomUUID()}`;
  dialog.setAttribute('aria-labelledby',id);
  dialog.innerHTML=`<form method="dialog"><h2 id="${id}">${escapeHtml(title)}</h2><div class="modal-body">${body}</div>${checkbox?`<label class="modal-checkbox"><input type="checkbox" data-modal-checkbox${checkbox.checked?' checked':''}><span>${escapeHtml(checkbox.label)}</span></label>`:''}<div class="dialog-actions">${cancel?`<button value="cancel" class="quiet-button" autofocus>${escapeHtml(cancel)}</button>`:''}<button type="${explicit?'button':'submit'}" value="confirm" class="${danger?'danger-button':'primary-button'}"${cancel||explicit?'':' autofocus'}>${escapeHtml(confirm)}</button></div></form>`;
  if(checkbox)dialog.querySelector('[data-modal-checkbox]').addEventListener('change',event=>checkbox.onChange?.(event.target.checked));
  if(explicit)dialog.querySelector('[value=confirm]').onclick=()=>dialog.close('confirm');
  document.body.append(dialog);animateDialog(dialog);dialog.showModal();
  if(explicit&&!cancel){const heading=dialog.querySelector('h2');heading.tabIndex=-1;heading.focus();}
  dialog.addEventListener('close',()=>{const active=document.activeElement;
    const restore=active===document.body||active?.closest?.('dialog')===dialog;
    dialog.remove();
    const parent=previous?.closest?.('dialog');
    if(restore&&previous?.isConnected&&(!document.querySelector('dialog[open]:modal')||parent?.matches(':modal')))previous.focus({preventScroll:true});},{once:true});
  return new Promise(resolve=>{
    dialog.addEventListener('void-dialog-close',event=>resolve(event.detail==='confirm'),{once:true});
    dialog.addEventListener('close',()=>resolve(false),{once:true});
  });
}
