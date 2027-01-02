// These are application transfer slots. libcurl separately limits physical connections.
export const requestBudget=Object.freeze({
 minimum:4,initial:24,maximum:32,experimental:64,perOrigin:12,documentStart:16,
 connections:64,cachedConnections:24,hostConnections:6,
 queueEntries:2048,queuedBodyBytes:128*1024*1024,bufferPressure:32*1024*1024,
});
export function schedulingConfig(value){
 const maximum=value?.maximum;
 return {maximum:Number.isInteger(maximum)?Math.max(requestBudget.minimum,Math.min(requestBudget.experimental,maximum)):requestBudget.maximum,adaptive:value?.adaptive!==false};
}

// Browser hints can be rounded for privacy. Never use this to change a saved limit.
export function recommendedMaximum(device=globalThis.navigator){
 const cores=device?.hardwareConcurrency, memory=device?.deviceMemory;
 if(!Number.isFinite(cores)||cores<=0||!Number.isFinite(memory)||memory<=0)return 24;
 if(cores<=2||memory<=2)return 12;
 if(cores<=4||memory<=4)return 20;
 return cores>=8&&memory>=8?32:24;
}
