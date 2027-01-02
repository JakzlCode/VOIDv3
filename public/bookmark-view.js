import {settings} from './settings.js';
import {arrangeContextMenu,menuAction as action} from './context-menu-settings.js';
import {editBookmark,removeBookmark} from './components/bookmark-editor.js';
import { escapeHtml } from './utils.js';
import { icon } from './icons.js';
import { openMenu } from './components/menu.js';
import {reconcileChildren} from './motion.js';
import {bookmarkIconSource} from './bookmarks.js';
export function renderBookmarkItems(host,items,empty='',{addButton=false}={}){reconcileChildren(host,(items.length?bookmarkMarkup(items):empty)+(addButton?`<button type="button" class="add-bookmark-button" data-add-bookmark data-bookmark-key="@add" aria-label="Add Bookmark">${icon('plus')}<span>Add Bookmark</span></button>`:''),'data-bookmark-key');}
const failedIcons=new Set();
export function bookmarkIcon(item){const src=bookmarkIconSource(item);return src&&!failedIcons.has(src)?`<img class="bookmark-icon" src="${escapeHtml(src)}" width="16" height="16" alt="" referrerpolicy="no-referrer">`:icon('bookmark');}
export function bookmarkMarkup(items){return items.map(item=>`<a class="bookmark" href="${escapeHtml(item.url)}" data-bookmark="${escapeHtml(item.id)}" data-bookmark-key="${escapeHtml(item.id)}" draggable="true" title="${escapeHtml(item.url)}">${bookmarkIcon(item)}<span>${escapeHtml(item.title)}</span></a>`).join('');}
export function bindBookmarks(root,{bookmarks,open,copy,toast,manage,toggleBar}) {
  let dragged;root.addEventListener('error',event=>{const image=event.target;if(image.matches?.('.bookmark-icon')){failedIcons.add(image.getAttribute('src'));const template=document.createElement('template');template.innerHTML=icon('bookmark');image.replaceWith(template.content);}},true);
  const move=(id,index)=>{try{bookmarks.move(id,index);}catch(error){toast(error.message);}};
  const remove=id=>removeBookmark({bookmarks,item:bookmarks.items.find(item=>item.id===id),toast});
  const add=anchor=>editBookmark({bookmarks,anchor,toast});
  const section=anchor=>[action('addBookmark',()=>add(anchor)),action('manageBookmarks',manage)];
  root.addEventListener('click',event=>{const button=event.target.closest('[data-add-bookmark]');if(button){event.preventDefault();add(button);return;}const link=event.target.closest('[data-bookmark]');if(link){event.preventDefault();const item=bookmarks.items.find(item=>item.id===link.dataset.bookmark);if(item)open(item.url,event.metaKey||event.ctrlKey);}});
  root.addEventListener('dragstart',event=>{const link=event.target.closest('[data-bookmark]');if(link){dragged=link.dataset.bookmark;event.dataTransfer.setData('text/uri-list',link.href);event.dataTransfer.setData('text/plain',link.href);event.dataTransfer.effectAllowed='copyMove';}});
  root.addEventListener('dragover',event=>{if(dragged&&event.target.closest('[data-bookmark]')){event.preventDefault();event.dataTransfer.dropEffect='move';}});
  root.addEventListener('drop',event=>{const target=event.target.closest('[data-bookmark]');if(target&&dragged){event.preventDefault();move(dragged,bookmarks.items.findIndex(item=>item.id===target.dataset.bookmark));}dragged=null;});
  root.addEventListener('dragend',()=>{dragged=null;});
  root.addEventListener('keydown',event=>{const link=event.target.closest('[data-bookmark]');if(link&&event.altKey&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();event.stopPropagation();const id=link.dataset.bookmark;const index=bookmarks.items.findIndex(item=>item.id===id);move(id,index+(['ArrowLeft','ArrowUp'].includes(event.key)?-1:1));root.querySelector(`[data-bookmark="${CSS.escape(id)}"]`)?.focus();}});
  const itemMenu=(item,event,anchor)=>{
    const index=bookmarks.items.indexOf(item);
    const items=[
      action('openBookmark',()=>open(item.url)),action('newBookmarkTab',()=>open(item.url,true)),
      action('editBookmark',()=>editBookmark({bookmarks,item,anchor,toast})),action('copyBookmark',()=>copy(item.url)),
      action('bookmarkEarlier',()=>move(item.id,index-1),{disabled:index===0}),
      action('bookmarkLater',()=>move(item.id,index+1),{disabled:index===bookmarks.items.length-1}),
      action('removeBookmark',()=>remove(item.id)),...section(anchor),
    ];
    return openMenu({x:event.clientX,y:event.clientY,label:'Bookmark menu',anchor,items:arrangeContextMenu('bookmark',items,settings.contextMenuLayout)});
  };
  return {item:itemMenu,barItems:anchor=>[...section(anchor),action('hideBookmarks',toggleBar)]};
}
