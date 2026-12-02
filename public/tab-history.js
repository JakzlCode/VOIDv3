import {webDestination} from './utils.js';

// Rehydrate addresses only. Document IDs, history state and in-flight work belong
// to the original frame and cannot be reused in another tab.
export function tabHistory(history,index,current){
 if(!Array.isArray(history)||!Number.isInteger(index)||index<0||index>=history.length)return null;
 const start=Math.max(0,index-49),addresses=history.slice(start,index+51).map(webDestination);
 if(addresses.some(url=>!url)||addresses[index-start]!==webDestination(current))return null;
 return {addresses,index:index-start};
}
