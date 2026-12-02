"""Account for physical bytes in the HTML; nested image bytes are reported separately."""
import base64, collections, hashlib, io, json, re, struct, sys, tarfile
from pathlib import Path
from urllib.parse import unquote_to_bytes
path = Path(sys.argv[1])
html = path.read_bytes()
module = re.search(rb'<script type="module">([\s\S]*?)</script>', html)
css = re.search(rb'<style>([\s\S]*?)</style>', html)
regions = {'module':len(module[1]), 'css':len(css[1])}
regions['markup_and_inert_data'] = len(html)-sum(regions.values())
resources = {}
totals = collections.Counter()
decoded = collections.Counter()
archive = []
def add(data, mime, size, position):
    if mime.startswith('image/'): group='images'
    elif mime.startswith('font/'): group='fonts'
    elif data.startswith(b'\0asm'): group='wasm'
    elif mime in ('application/gzip','application/x-xz'): group='source'
    elif mime=='text/plain': group='notices'
    else: group='other'
    totals[group]+=size
    decoded[group]+=len(data)
    key=hashlib.sha256(data).hexdigest()
    item=resources.setdefault(key,dict(mime=mime,bytes=len(data),encodedBytes=0,occurrences=0,locations=[]))
    item['encodedBytes']+=size; item['occurrences']+=1
    item['locations'].append('module' if module.start(1)<=position<module.end(1) else 'css' if css.start(1)<=position<css.end(1) else 'markup')
    if data.startswith(b'\x89PNG'): item['dimensions']=struct.unpack('>II',data[16:24])
    if mime=='image/svg+xml':
        nested=re.search(rb'data:image/png;base64,([\w+/=]+)',data)
        if nested: item['embeddedPngSHA256']=hashlib.sha256(base64.b64decode(nested[1])).hexdigest()
    if group=='source':
        with tarfile.open(fileobj=io.BytesIO(data)) as tar:
            archive.extend(dict(name=m.name,bytes=m.size) for m in tar if m.isfile())
for match in re.finditer(rb'data:([\w.+/-]+)(?:;charset=[-\w]+)?;base64,([A-Za-z0-9+/=]+(?:\\u[0-9a-f]{4}[A-Za-z0-9+/=]*)*)',html):
    try: data=base64.b64decode(re.sub(rb'\\u([0-9a-f]{4})',lambda m:bytes([int(m[1],16)]),match[2]),validate=True)
    except ValueError: continue
    add(data,match[1].decode(),len(match[0]),match.start())
# The optimized initial SVG hrefs include their PNG data in URL-escaped XML.
for match in re.finditer(rb'href="(data:image/svg\+xml,([^"]+))"',html):
    add(unquote_to_bytes(match[2]),'image/svg+xml',len(match[1]),match.start())
report=dict(path=str(path),bytes=len(html),sha256=hashlib.sha256(html).hexdigest(),regions=regions,encoded=totals,decodedOccurrenceBytes=decoded,
 resources=dict(sorted(resources.items(),key=lambda x:-x[1]['encodedBytes'])),archiveFiles=archive)
Path(sys.argv[2]).write_text(json.dumps(report,indent=2)+'\n')
print(regions,dict(totals))
