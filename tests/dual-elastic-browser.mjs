// Dual modes were intentionally removed; exercise the restored Stage 6-2 Settings.
if(process.env.VOID_DUAL_REPORT&&!process.env.VOID_STAGE6_SETTINGS_REPORT)process.env.VOID_STAGE6_SETTINGS_REPORT=process.env.VOID_DUAL_REPORT;
await import('./stage6-2-settings-browser.mjs');
