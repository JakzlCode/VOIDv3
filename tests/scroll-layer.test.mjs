import test from 'node:test';
import assert from 'node:assert/strict';
import {attachScrollLayer,revealScrollLayer,hideScrollLayer,setScrollReady} from '../public/scroll-layer.js';

function fixture(popup=false){
 const body={children:[],append(node){this.children.push(node);node.parentElement=this;}};
 const owner={id:'settings-panel',dataset:{},children:[],ownerDocument:{body},closest(){return popup?this:null;},prepend(node){this.children.unshift(node);node.parentElement=this;}};
 const attributes=new Map();
 const layer={dataset:{},hidden:false,open:false,calls:0,setAttribute(key,value){attributes.set(key,value);},matches(){return this.open;},getBoundingClientRect(){return this.hidden?{width:0,height:0}:{width:300,height:500};},showPopover(){this.calls++;this.open=true;},hidePopover(){this.open=false;}};
 return {owner,layer,body,attributes};
}
test('ordinary panels mount outside clipping ancestors and do not require popovers',()=>{
 const {owner,layer,body,attributes}=fixture();layer.showPopover=()=>assert.fail('An ordinary Settings scrollbar must not use the popover API');
 assert.equal(attachScrollLayer(owner,layer),false);assert.equal(layer.hidden,true);assert.equal(layer.dataset.scrollOwner,owner.id);assert.equal(body.children[0],layer);assert.equal(owner.children.length,0);assert.equal(attributes.has('popover'),false);
 assert.equal(revealScrollLayer(layer,false),true);assert.equal(layer.hidden,false);
});
test('popup layers retain their owning DOM and focus/outside-click boundary',()=>{
 const {owner,layer,body,attributes}=fixture(true);assert.equal(attachScrollLayer(owner,layer),true);assert.equal(owner.children[0],layer);assert.equal(body.children.length,0);assert.equal(attributes.get('popover'),'manual');
 assert.equal(revealScrollLayer(layer,true),true);assert.equal(revealScrollLayer(layer,true),true);assert.equal(layer.calls,1);hideScrollLayer(layer,true);assert.equal(layer.open,false);assert.equal(layer.hidden,true);
});
test('a rejected popover never leaves the native scrollbar marked as replaced',()=>{
 const {owner,layer}=fixture(true);attachScrollLayer(owner,layer);setScrollReady(owner,false);layer.showPopover=()=>{throw new Error('Popover unavailable');};
 if(revealScrollLayer(layer,true))setScrollReady(owner,true);
 assert.equal(owner.dataset.scrollReady,'false');assert.equal(layer.hidden,true);
});
test('unsupported popover APIs preserve popup fallback while ordinary panels still render',()=>{
 const a=fixture(),b=fixture(true);a.layer.showPopover=undefined;b.layer.showPopover=undefined;attachScrollLayer(a.owner,a.layer);attachScrollLayer(b.owner,b.layer);
 assert.equal(revealScrollLayer(a.layer,false),true);assert.equal(revealScrollLayer(b.layer,true),false);assert.equal(b.layer.hidden,true);
});
test('zero-size layers are rejected rather than suppressing native scrolling',()=>{
 for(const top of [false,true]){const {owner,layer}=fixture(top);attachScrollLayer(owner,layer);layer.getBoundingClientRect=()=>({width:0,height:500});assert.equal(revealScrollLayer(layer,top),false);assert.equal(layer.hidden,true);}
});
test('ready state changes only after a successful reveal and can restore native rendering',()=>{
 const {owner,layer}=fixture();attachScrollLayer(owner,layer);assert.equal(setScrollReady(owner,false),true);assert.equal(owner.dataset.scrollReady,'false');
 assert(revealScrollLayer(layer,false));assert.equal(setScrollReady(owner,true),true);assert.equal(setScrollReady(owner,true),false);hideScrollLayer(layer,false);assert.equal(setScrollReady(owner,false),true);
});

test('website layers can opt into a top-layer overlay without changing ordinary interface mounting',()=>{
 const {owner,layer,body,attributes}=fixture();assert.equal(attachScrollLayer(owner,layer,true),true);assert.equal(owner.children[0],layer);assert.equal(body.children.length,0);assert.equal(attributes.get('popover'),'manual');assert(revealScrollLayer(layer,true));
});
