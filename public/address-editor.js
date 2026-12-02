import {addressDisplay} from './address-display.js';

export class AddressEditor {
  constructor(input){
    this.input=input;
    this.display=input.parentElement.querySelector('.address-display');
    this.value='';
    this.editing=false;
    input.addEventListener('pointerdown',event=>{
      this.pointerStart={x:event.clientX,y:event.clientY};
      this.selectOnClick=input.ownerDocument.activeElement!==input&&!event.shiftKey&&event.button===0;
    });
    input.addEventListener('focus',()=>{
      this.editing=true;this.paint();
      if(!this.pointerStart)input.select();
    });
    input.addEventListener('click',event=>{
      if(this.selectOnClick&&this.pointerStart&&Math.hypot(event.clientX-this.pointerStart.x,event.clientY-this.pointerStart.y)<5)input.select();
      this.selectOnClick=false;this.pointerStart=null;
    });
    input.addEventListener('pointercancel',()=>{this.selectOnClick=false;this.pointerStart=null;});
    input.addEventListener('blur',()=>{
      this.selectOnClick=false;this.pointerStart=null;this.editing=false;this.paint();
    });
    input.addEventListener('input',()=>{this.editing=true;this.selectOnClick=false;});
  }
  sync(value,full=this.full){
    this.value=value;this.full=full;this.paint();
  }
  paint(){
    if(this.editing)return;
    if(this.input.value!==this.value)this.input.value=this.value;
    if(!this.display)return;
    const {prefix='',primary,suffix=''}=addressDisplay(this.value,this.full);
    const parts=[prefix,primary,suffix];
    for(const [index,node] of [...this.display.children].entries())if(node.textContent!==parts[index])node.textContent=parts[index];
    this.display.hidden=!this.value;
  }
  submit(){const value=this.input.value;this.editing=false;this.input.blur();return value;}
  cancel(value){this.editing=false;this.input.blur();this.sync(value);}
  focus(){this.input.focus();this.input.select();}
}
