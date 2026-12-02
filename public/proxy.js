export class ProxyEngine extends EventTarget {
  constructor(element, origin) {
    super(); this.element = element; this.origin = origin; this.queue = []; this.ready = false;
    element.addEventListener('load', () => this.connect());
    element.src = origin;
  }
  connect() {
    this.port?.close(); this.ready = false;
    const channel = new MessageChannel(); this.port = channel.port1;
    this.port.onmessage = ({ data }) => {
      if (data.type === 'ready') { this.ready = true; for (const item of this.queue.splice(0)) this.port.postMessage(item); }
      this.dispatchEvent(new CustomEvent('message', { detail: data }));
    };
    this.port.start();
    this.element.contentWindow.postMessage({ type: 'void-connect' }, this.origin, [channel.port2]);
  }
  send(type, data = {}) {
    const message = { type, ...data };
    if (this.ready) this.port.postMessage(message); else this.queue.push(message);
  }
}

export async function createProxy(element){const {enginePort}=await(await fetch('/config.json')).json();return new ProxyEngine(element,`${location.protocol}//${location.hostname}:${enginePort}`);}
