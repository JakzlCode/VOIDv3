import {matches} from './diagnostics.js';

// Unfiltered views read the ring directly. Filtered views keep only matching IDs.
export class LogIndex {
  constructor(history) {
    this.history = history;
    this.clear();
  }
  clear() {
    this.ids = null;
    this.start = 0;
    this.signature = '';
    this.lastSequence = 0;
  }
  update({q, level, scope, transport, tab, origin}) {
    const filters = {q:q.toLowerCase(), level, scope, transport, tab:scope === 'Tab' ? tab : undefined, origin:scope === 'Site' ? origin : undefined};
    if (!q && !level && !scope && !transport) {
      this.clear();
      return;
    }
    const signature = JSON.stringify(filters);
    if (signature !== this.signature) {
      this.clear();
      this.ids = [];
      this.signature = signature;
    }
    const first = this.history.firstId;
    while (this.start < this.ids.length && this.ids[this.start] < first) this.start++;
    if (this.start >= 4096 && this.start * 2 >= this.ids.length) {
      this.ids = this.ids.slice(this.start);
      this.start = 0;
    }
    for (const row of this.history.entries(this.lastSequence)) {
      if (matches(row, filters)) this.ids.push(row.id);
    }
    this.lastSequence = this.history.seq;
  }
  get size() {
    return this.ids ? this.ids.length - this.start : this.history.size;
  }
  at(index) {
    if (index < 0 || index >= this.size) return;
    return this.ids ? this.history.byId(this.ids[this.start + index]) : this.history.at(index);
  }
  firstAfter(id) {
    if (!this.ids) return Math.max(0, Math.min(this.size, id - this.history.firstId + 1));
    let low = this.start, high = this.ids.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (this.ids[middle] <= id) low = middle + 1;
      else high = middle;
    }
    return low - this.start;
  }
  *entries() {
    for (let index = 0; index < this.size; index++) yield this.at(index);
  }
}

// Stay within the browser's layout-coordinate limit even in very long sessions.
const maxExtent = 16_000_000;
export function logViewport(count, rowHeight, viewportHeight, padding) {
  const naturalHeight = count * rowHeight + padding * 2;
  const height = Math.min(maxExtent, naturalHeight);
  const bottom = Math.max(0, height - viewportHeight);
  const span = Math.max(0, naturalHeight - viewportHeight);
  return {
    height, bottom,
    toLogical: top => bottom ? Math.min(bottom, Math.max(0, top)) * span / bottom : 0,
    toPhysical: top => span ? Math.min(span, Math.max(0, top)) * bottom / span : 0,
  };
}

export function logJumpDuration(distance, speed) {
  return Math.min(360, Math.max(100, 100 + distance / 14) * speed);
}
