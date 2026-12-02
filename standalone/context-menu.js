export function frameMenuPoint(frame, x, y) {
  const rect = frame.getBoundingClientRect();
  if (!frame.isConnected || !rect.width || !rect.height || !frame.offsetWidth || !frame.offsetHeight) return null;
  const style = frame.ownerDocument.defaultView.getComputedStyle(frame);
  const left = parseFloat(style.paddingLeft) || 0, top = parseFloat(style.paddingTop) || 0;
  const width = frame.clientWidth - left - (parseFloat(style.paddingRight) || 0);
  const height = frame.clientHeight - top - (parseFloat(style.paddingBottom) || 0);
  if (width <= 0 || height <= 0) return null;
  return {
    x: rect.left + (frame.clientLeft + left + x * width) * rect.width / frame.offsetWidth,
    y: rect.top + (frame.clientTop + top + y * height) * rect.height / frame.offsetHeight,
  };
}

// Serialized into the opaque page with the existing renderer runtime.
export function pageContextMenu(send, originalImage, findFrame, project) {
  let lifecycle,clicks;
  const listen = addEventListener.bind(window), unlisten = removeEventListener.bind(window);
  const listenToDocument = document.addEventListener.bind(document);
  const later = setTimeout.bind(window), Controller = AbortController;
  const editable = node => node?.isContentEditable || node?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
  function show(event) {
    if (event.defaultPrevented || event.cancelBubble || !event.cancelable || event.shiftKey) return;
    const target = event.composedPath()[0];
    if (editable(target) || !target?.closest || document.fullscreenElement) return;
    const link = target.closest('a[href], area[href]')?.href;
    const image = target.closest('img');
    const selection = getSelection();
    const text = selection && !editable(selection.anchorNode?.parentElement) && !editable(selection.focusNode?.parentElement) && selection.containsNode(target, true)
      ? selection.toString().trim().slice(0, 2000) : '';
    const x = event.clientX / innerWidth, y = event.clientY / innerHeight;
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return;
    event.preventDefault();
    send('context-menu', { x, y, link: link?.slice(0, 8192), image: image ? originalImage(image)?.slice(0, 8192) : undefined, text });
  }
  function stage(event) {
    if (!event.isTrusted || event.defaultPrevented) return;
    // Run after page handlers already registered on window, too. If a handler
    // stops propagation, abandon the request and clean up the unused tail.
    const tail = next => { if (event === next) show(next); };
    listen('contextmenu', tail, { once: true, signal: lifecycle.signal });
    later(() => unlisten('contextmenu', tail), 0);
  }
  function update(enabled,dismiss=enabled) {
    if(!!clicks!==dismiss){
      clicks?.abort();clicks=null;
      if(dismiss){
        clicks=new Controller();
        listen('pointerdown',event=>{if(event.isTrusted)send('context-menu-dismiss');},{capture:true,signal:clicks.signal});
      }
    }
    if (!!lifecycle === enabled) return;
    if (!enabled) { lifecycle?.abort(); lifecycle = null; return; }
    lifecycle = new Controller();
    const signal = lifecycle.signal;
    listenToDocument('contextmenu', stage, { capture: true, signal });
  }
  listen('pagehide', event => { if (event.isTrusted) update(false); });
  listen('pageshow', event => { if (event.isTrusted && event.persisted) send('visible'); });
  return {
    update,
    position(message) {
      if (!lifecycle) return;
      const frame = findFrame(message.child);
      const point = frame && project(frame, message.x, message.y);
      if (point && point.x >= 0 && point.x <= innerWidth && point.y >= 0 && point.y <= innerHeight) {
        send('context-menu-position', { ticket: message.ticket, x: point.x / innerWidth, y: point.y / innerHeight });
      }
    },
  };
}

export function validMenuPoint(message) {
  return [message.x, message.y].every(value => Number.isFinite(value) && value >= 0 && value <= 1);
}
