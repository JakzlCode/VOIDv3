import {releasePopupSize} from './popup-size.js';
import {registerPopover} from './popovers.js';
import { icon } from '../icons.js';
import { show,hide } from '../motion.js';

const refreshInterval = 400;
const measured = value => Number.isSafeInteger(value) && value >= 0;
const fields = [
  ['active', 'Active', 'pending'],
  ['queued', 'Queued', 'pending'],
  ['completed', 'Completed', 'ready'],
  ['resourceFailures', 'Resource failures', 'failed'],
];

export function recentScriptResponses(snapshot) {
  if (!Array.isArray(snapshot?.scriptResponses)) return [];
  return snapshot.scriptResponses.slice(-20).reverse().flatMap(entry => {
    if (!Number.isInteger(entry?.status) || entry.status < 100 || entry.status > 599) return [];
    let destination = entry.url === '[embedded script]' ? 'Embedded script' : 'Script';
    try {
      const url = new URL(entry.url);
      if (url.protocol === 'https:' || url.protocol === 'http:') destination = url.hostname;
    } catch {}
    const time = measured(entry.at) && entry.at <= 8.64e15 ? entry.at : null;
    const mime = typeof entry.mime === 'string' && /^[\w.+-]{1,70}\/[\w.+-]{1,70}$/.test(entry.mime) ? entry.mime : '';
    const kind = entry.kind === 'module' ? 'Module script' : entry.kind === 'classic' ? 'Classic script' : '';
    return [{ destination, status: entry.status, time, mime, kind }];
  });
}

function responseRow({ destination, status, time, mime, kind }) {
  const row = document.createElement('li');
  const details = document.createElement('details');
  const header = document.createElement(time !== null || kind || mime ? 'summary' : 'div');
  header.className = 'request-response';
  header.dataset.state = status >= 400 ? 'failed' : 'ready';
  const name = document.createElement('span');
  name.textContent = name.title = destination;
  const result = document.createElement('span');
  result.textContent = `HTTP ${status}`;
  header.append(name, result);
  if (header.tagName === 'SUMMARY') {
    const description = document.createElement('p');
    description.textContent = [kind, mime, time === null ? '' : new Date(time).toLocaleTimeString()].filter(Boolean).join(' · ');
    details.append(header, description);
    row.append(details);
  } else row.append(header);
  return row;
}

export class RequestMonitor {
  constructor(button, counts, readSnapshot) {
    this.button = button;
    this.counts = counts;
    this.readSnapshot = readSnapshot;
    this.rows = new Map();
    this.scope = '';

    const panel = this.panel = document.createElement('section');
    panel.id = 'request-monitor';
    panel.className = 'request-monitor';
    panel.setAttribute('data-scroll-area', '');
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', 'request-monitor-title');
    if (panel.showPopover) panel.setAttribute('popover', 'manual');
    button.insertAdjacentElement('afterend', panel);
    button.onclick = () => this.session ? this.close(true) : this.open();
  }

  buildPanel() {
    const panel = this.panel;
    panel.innerHTML = `
      <header><h2 id="request-monitor-title">Request Activity</h2><button type="button" class="icon-button" aria-label="Close Request Activity">${icon('close')}</button></header>
      <div class="request-monitor-content" data-scroll-area><dl class="request-summary">${fields.map(([key, label, state]) => `<div data-state="${state}"><dt>${label}</dt><dd data-count="${key}"></dd></div>`).join('')}</dl>
      <details data-request-scheduler hidden><summary>Request scheduling</summary><p class="control-note" data-scheduler-summary></p><ul data-scheduler-samples></ul></details>
      <h3>Recent script responses · current tab</h3>
      <p class="request-monitor-empty"></p>
      <ol class="request-responses" data-scroll-area aria-label="Recent script responses"></ol></div>`;
    this.schedulerDetails = panel.querySelector('[data-request-scheduler]');
    this.schedulerSummary = panel.querySelector('[data-scheduler-summary]');
    this.schedulerSamples = panel.querySelector('[data-scheduler-samples]');
    this.schedulerDetails.ontoggle = () => {if(this.schedulerDetails.open)this.refreshSoon(0);};
    this.closeButton = panel.querySelector('button');
    this.list = panel.querySelector('ol');
    this.empty = panel.querySelector('.request-monitor-empty');
    this.countFields = Object.fromEntries(fields.map(([key]) => [key, panel.querySelector(`[data-count="${key}"]`)]));
    this.closeButton.onclick = () => this.close(true);
  }

  open() {
    if (!this.closeButton) this.buildPanel();
    const controller = new AbortController();
    const options = { signal: controller.signal };
    this.session = { controller };
    releasePopupSize(this.panel);
    show(this.panel,'menu',true);
    this.panel.showPopover?.();
    this.button.setAttribute('aria-expanded', 'true');
    this.renderCounts();
    this.renderResponses([], 'Reading diagnostics…');
    this.position();
    this.closeButton.focus({ preventScroll: true });

    this.releasePopover=registerPopover(this.panel,this.button,restore=>this.close(restore));
    window.addEventListener('resize', () => this.position(), options);
    this.refreshSoon(0);
  }

  close(restoreFocus) {
    if (!this.session) return;
    this.session.controller.abort();
    this.releasePopover?.();this.releasePopover=null;
    clearTimeout(this.refreshTimer);
    this.refreshTimer = null;
    this.session = null;
    this.resourceFailures = null;
    this.schedulerDetails.hidden = true;
    const animation=hide(this.panel,'menu',true);
    this.button.setAttribute('aria-expanded', 'false');
    const finish=()=>{
      if(this.session||!this.panel.hidden)return;
      this.panel.hidePopover?.();
      this.renderResponses([]);
    };
    if(animation)animation.finished.then(finish,()=>{});else finish();
    if (restoreFocus) this.button.focus({ preventScroll: true });
  }

  position() {
    const anchor = this.button.getBoundingClientRect();
    const width = this.panel.offsetWidth;
    this.panel.style.left = `${Math.max(8, Math.min(anchor.left, innerWidth - width - 8))}px`;
    this.panel.style.bottom = `${Math.max(8, innerHeight - anchor.top + 6)}px`;
    this.panel.style.maxHeight = `${Math.max(0, anchor.top - 14)}px`;
  }

  update(scope, requestEvent = false) {
    const scopeChanged = scope !== this.scope;
    this.scope = scope;
    if (!this.session) return;
    this.renderCounts();
    if (scopeChanged) this.renderResponses([], 'Reading diagnostics…');
    if (scopeChanged || requestEvent) this.refreshSoon();
  }

  renderCounts() {
    for (const [key, element] of Object.entries(this.countFields)) {
      const value = key === 'resourceFailures' ? this.resourceFailures : this.counts[key];
      const text = measured(value) ? value.toLocaleString() : '—';
      if (element.textContent !== text) element.textContent = text;
      element.title = measured(value) ? '' : 'Unavailable';
    }
  }

  refreshSoon(delay = refreshInterval) {
    if (!this.session) return;
    this.session.refreshNeeded = true;
    if (this.refreshTimer != null || this.inFlight) return;
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = null;
      void this.refresh();
    }, delay);
  }

  async refresh() {
    const session = this.session, scope = this.scope;
    if (!session) return;
    this.inFlight = true;
    session.refreshNeeded = false;
    try {
      const snapshot = await this.readSnapshot();
      if (session !== this.session || scope !== this.scope) return;
      this.renderScheduler(snapshot?.scheduler);
      this.resourceFailures = snapshot?.transportTimings?.resourceFailures;
      this.renderCounts();
      const available = Array.isArray(snapshot?.scriptResponses);
      const responses = scope && available ? recentScriptResponses(snapshot) : [];
      this.renderResponses(responses, available ? 'No recent script responses.' : 'Script response details are unavailable.');
    } catch {
      if (session === this.session && scope === this.scope) {
        this.renderScheduler(null);
        this.resourceFailures = null;
        this.renderCounts();
        this.renderResponses([], 'Request diagnostics are unavailable.');
      }
    } finally {
      this.inFlight = false;
      if (this.session?.refreshNeeded) this.refreshSoon();
    }
  }

  renderScheduler(info) {
    this.schedulerDetails.hidden = !info;
    if (!info || !this.schedulerDetails.open) return;
    const ms = value => Number.isFinite(value) ? Math.round(value) + ' ms' : '—';
    const summary = [
      (info.adaptive ? 'Adaptive' : 'Fixed') + ' · ' + info.limit + ' slots · ceiling ' + info.maximum,
      'Queued in selected tab ' + info.foreground + ' · other ' + info.background,
      'Waiting for origin capacity ' + info.originBlocked + ' · waiting for relay ' + info.waitingForRelay,
      'Queue wait (mean / median / p95) ' + [info.meanWait, info.p50Wait, info.p95Wait].map(ms).join(' / '),
      'Failures ' + info.failures + ' · timeouts ' + info.timeouts,
    ].join('. ');
    if(this.schedulerSummary.textContent !== summary)this.schedulerSummary.textContent = summary;
    const labels = info.samples.map(s => s.priority + ' · queue ' + ms(s.queuedMs) + ' · headers ' + ms(s.headersMs) + ' · body ' + ms(s.bodyMs));
    const signature = JSON.stringify(labels);
    if (signature === this.sampleSignature) return;
    this.sampleSignature = signature;
    this.schedulerSamples.replaceChildren(...labels.map(label => {
      const item = document.createElement('li'); item.textContent = label; return item;
    }));
  }

  renderResponses(responses, message = '') {
    const next = new Map(), occurrences = new Map();
    responses.forEach((response, index) => {
      const signature = JSON.stringify(response);
      const occurrence = (occurrences.get(signature) || 0) + 1;
      occurrences.set(signature, occurrence);
      const key = signature + ':' + occurrence;
      const row = this.rows.get(key) || responseRow(response);
      if (this.list.children[index] !== row) this.list.insertBefore(row, this.list.children[index] || null);
      next.set(key, row);
    });
    for (const [key, row] of this.rows) {
      if (next.has(key)) continue;
      if (row.contains(document.activeElement)) this.closeButton.focus({ preventScroll: true });
      row.remove();
    }
    this.rows = next;
    this.list.hidden = !responses.length;
    this.empty.hidden = !!responses.length;
    this.empty.textContent = message;
  }
}
