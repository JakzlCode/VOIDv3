// These are application transfer slots. libcurl separately limits physical connections.
export const requestBudget=Object.freeze({
 minimum:4,initial:24,maximum:32,experimental:64,perOrigin:12,documentStart:16,
 connections:32,cachedConnections:24,hostConnections:6,
 queueEntries:2048,queuedBodyBytes:128*1024*1024,bufferPressure:32*1024*1024,
});
export function schedulingConfig(value){
 const maximum=value?.maximum;
 return {maximum:Number.isInteger(maximum)?Math.max(requestBudget.minimum,Math.min(requestBudget.experimental,maximum)):requestBudget.maximum,adaptive:value?.adaptive!==false};
}
