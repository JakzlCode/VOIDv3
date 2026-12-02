// The scrolling acceptance target is now the original Stage 6-2 implementation.
if(process.env.VOID_ANCHORED_REPORT&&!process.env.VOID_STAGE6_RESTORE_REPORT)process.env.VOID_STAGE6_RESTORE_REPORT=process.env.VOID_ANCHORED_REPORT;
if(process.env.VOID_CURVED_REPORT&&!process.env.VOID_STAGE6_RESTORE_REPORT)process.env.VOID_STAGE6_RESTORE_REPORT=process.env.VOID_CURVED_REPORT;
await import('./stage6-2-scroll-browser.mjs');
