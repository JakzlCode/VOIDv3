export const quickSettingsOrder=['theme','accent','searchEngine','showBookmarks','tabsOrientation','density','motion'];
export function normalizeQuickSettingsOrder(value){
 const known=Array.isArray(value)?value.slice(0,32).filter(id=>quickSettingsOrder.includes(id)):[];
 return [...new Set([...known,...quickSettingsOrder])];
}
