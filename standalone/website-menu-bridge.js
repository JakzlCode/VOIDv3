import { frameMenuPoint } from './context-menu.js';
import { destination } from './url.js';

const safeAddress = value => {
  if (!value || !/^https?:\/\//i.test(value)) return null;
  try { return destination(value); } catch { return null; }
};

export class WebsiteMenuBridge {
  constructor(proxy) { this.proxy = proxy; }

  activeContext(context) {
    const { proxy } = this, { page } = context;
    if (proxy.activeId !== page.id || proxy.pages.get(page.id) !== page || page.frame.hidden || page.controller.signal.aborted || proxy.element.ownerDocument?.fullscreenElement) return false;
    for (let frame = context; frame; frame = frame.parent) {
      if (frame.documentId !== page.documentId || frame.signal.aborted || !frame.menuReady || !frame.menuProof || !frame.window || proxy.renderer.contexts.get(frame.token) !== frame) return false;
      if (!frame.parent) return frame === page.context;
    }
    return false;
  }

  enabled(context) {
    return this.proxy.preferences.contextMenuBehavior==='everywhere'&&this.activeContext(context);
  }

  sync(page) {
    if (this.pending && !this.enabled(this.pending.source)) this.pending = null;
    for (const context of this.proxy.renderer.contexts.values()) {
      if (page && context.page !== page) continue;
      const dismiss=this.activeContext(context);
      const enabled=dismiss&&this.proxy.preferences.contextMenuBehavior==='everywhere';
      if(enabled===(context.menuEnabled===true)&&dismiss===(context.menuDismiss===true))continue;
      context.menuEnabled=enabled;context.menuDismiss=dismiss;
      this.proxy.post(context,{type:'context-menu-enabled',enabled,dismiss});
    }
  }

  receive(context, message) {
    if(message.contextProof!==context.menuProof||!this.activeContext(context))return;
    if (message.type === 'context-menu-dismiss') {
      this.pending = null;
      this.proxy.emit('context-menu-dismiss', { id: context.page.id });
    } else if(!this.enabled(context))return;
    else if (message.type === 'context-menu') {
      // At most one bounded request may be awaiting ancestor coordinates.
      this.pending = { source: context, details: message, limit: performance.now() + 350 };
      this.project(context, message);
    } else if (this.pending?.receiver === context && this.pending.ticket === message.ticket) {
      this.project(context, message);
    }
  }

  project(context, point) {
    const pending = this.pending;
    if (!pending || performance.now() > pending.limit || !this.enabled(pending.source)) { this.pending = null; return; }
    if (context.parent) {
      const ticket = crypto.randomUUID();
      Object.assign(pending, { receiver: context.parent, ticket });
      this.proxy.post(context.parent, { type: 'context-menu-position', child: context.token, ticket, x: point.x, y: point.y });
      return;
    }
    this.pending = null;
    const { page } = context, { element } = this.proxy;
    const local = frameMenuPoint(page.frame, point.x, point.y);
    const viewport = page.frame.ownerDocument.defaultView;
    if (!local || local.x < 0 || local.y < 0 || local.x > viewport.innerWidth || local.y > viewport.innerHeight) return;
    const position = frameMenuPoint(element, local.x / viewport.innerWidth, local.y / viewport.innerHeight);
    if (!position || position.x < 0 || position.y < 0 || position.x > innerWidth || position.y > innerHeight) return;
    const { link, image, text } = pending.details;
    this.proxy.emit('website-context-menu', {
      id: page.id, ...position, link: safeAddress(link), image: safeAddress(image), text: text?.trim() || '',
      isCurrent: () => this.enabled(pending.source), focusPage: () => page.frame.focus({ preventScroll: true }),
    });
  }
}
