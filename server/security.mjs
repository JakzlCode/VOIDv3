import { lookup } from 'node:dns/promises';
import ipaddr from 'ipaddr.js';

export function isPublicAddress(address) {
  if (!ipaddr.isValid(address)) return false;
  const parsed = ipaddr.process(address);
  return parsed.range() === 'unicast';
}

export async function resolvePublicHost(hostname) {
  const addresses = await lookup(hostname, { all: true, order: 'ipv4first' });
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new Error('Destination is not a public web address');
  }
  return addresses[0].address;
}

export function validHost(header, port) {
  return header === `localhost:${port}` || header === `127.0.0.1:${port}`;
}

export function validUpgrade(request, enginePort) {
  return request.url === '/wisp/' && validHost(request.headers.host, enginePort)
    && [`http://localhost:${enginePort}`, `http://127.0.0.1:${enginePort}`].includes(request.headers.origin);
}
