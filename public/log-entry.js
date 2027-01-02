const messageParts = /(?<url>(?:https?|wss?):\/\/[^\s<>"']+)|\bHTTP\s+(?<status>[1-5]\d\d)\b|\b(?<method>GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS|CONNECT|TRACE)\b/g;

function part(parent, name, value) {
  const span = document.createElement('span');
  span.className = 'log-' + name;
  span.textContent = value;
  parent.append(span);
}

function statusPart(parent, value, code) {
  part(parent, 'http', value);
  parent.lastChild.dataset.status = code >= 400 ? 'error' : code >= 300 ? 'redirect' : code >= 200 ? 'success' : 'info';
}

export function paintLogEntry(button, row) {
  if (button.childElementCount) {
    button.querySelector('.log-count').textContent = row.count > 1 ? '×' + row.count : '';
    return;
  }
  const time = document.createElement('time');
  time.dateTime = row.time;
  time.title = row.time;
  time.textContent = row.time.slice(11, 19);
  part(time, 'fraction', row.time.slice(19, 23));
  button.append(time);
  part(button, 'severity', row.level);
  part(button, 'source', row.source);
  part(button, 'count', row.count > 1 ? '×' + row.count : '');
  if (row.origin) part(button, 'origin', row.origin.replace(/^(https?|wss?):\/\//, ''));

  const message = document.createElement('span');
  message.className = 'log-message';
  const text = row.message.split('\n', 1)[0].slice(0, 220);
  let end = 0, hasStatus = false;
  for (const match of text.matchAll(messageParts)) {
    message.append(text.slice(end, match.index));
    const {url, status, method} = match.groups;
    if (url) part(message, 'url', url);
    else if (status) {
      statusPart(message, match[0], Number(status));
      hasStatus = true;
    } else if (method) part(message, 'method', method);
    end = match.index + match[0].length;
  }
  message.append(text.slice(end));
  button.append(message);
  if (Number.isInteger(row.status) && !hasStatus) statusPart(button, String(row.status), row.status);
  if (Number.isFinite(row.ms)) {
    part(button, 'duration', row.ms + ' ms');
    button.lastChild.title = row.timing ? 'Request execution' : 'Duration';
  }
}

export function paintLogDetail(pre, text) {
  let end = 0;
  for (const match of text.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|\b(?:true|false|null|\d+(?:\.\d+)?)\b/g)) {
    pre.append(text.slice(end, match.index));
    part(pre, match[1] ? 'detail-key' : match[0][0] === '"' ? 'detail-string' : 'detail-value', match[0]);
    end = match.index + match[0].length;
  }
  pre.append(text.slice(end));
}
