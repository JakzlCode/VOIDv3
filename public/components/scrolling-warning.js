import {settings,updateSettings} from '../settings.js';
import {showModal} from './modal.js';

export async function showScrollingWarning({modal=showModal}={}){
  if(settings.scrollingWarningDismissed)return false;
  let doNotShowAgain=false;
  const understood=await modal({
    title:'Elastic Scrolling Warning',
    body:'<p>Elastic scrolling with custom scrollbars is currently bugged when using a touchpad. Mouse scrolling works normally. We’re fixing the touchpad issue as soon as possible.</p>',
    confirm:'I understand',cancel:null,explicit:true,
    checkbox:{label:'Do not show again',onChange:checked=>{doNotShowAgain=checked;}},
  });
  if(understood&&doNotShowAgain)updateSettings({scrollingWarningDismissed:true});
  return understood;
}
