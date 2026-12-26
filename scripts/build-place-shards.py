"""Rebuild public/places shards: one row per English place name, prefix shards for village search.
Usage: python3 scripts/build-place-shards.py <source_dir> <out_dir>"""
import json, glob, os, sys, unicodedata, collections
src, out = sys.argv[1], sys.argv[2]
def norm(v):
    v = unicodedata.normalize('NFD', v.strip().lower())
    return ''.join(c for c in v if not ('\u0300' <= c <= '\u036f'))
def key(q, n): return '-'.join(format(ord(c), 'x') for c in list(norm(q))[:n])
rows = {}
for f in glob.glob(os.path.join(src, '*.json')):
    for r in json.load(open(f)):
        k = norm(r[1])
        if k not in rows or r[7] > rows[k][7]: rows[k] = r
# "Srirampur" for our members is the Naspur mandal (Mancherial) town, not the Peddapalli village the source keeps.
if 'srirampur' in rows and rows['srirampur'][0] == '12685005':
    rows['srirampur (peddapalli)'] = [*rows['srirampur'][:1], 'Srirampur (Peddapalli)', *rows['srirampur'][2:]]
rows['srirampur'] = ['g1-srirampur-mancherial', 'Srirampur', 'శ్రీరాంపూర్', 'Telangana', 18.8573, 79.493, ['Srirampur'], 300000]
top = sorted(rows.values(), key=lambda r: -r[7])[:120]
shards = collections.defaultdict(list)
for r in sorted(rows.values(), key=lambda r: -r[7]):
    names = []
    for n in [r[1]]:
        if n and norm(n) not in [norm(x) for x in names]: names.append(n)
    names = names[:4]
    row = [r[0], r[1], r[2], r[3], round(r[4], 4), round(r[5], 4), names, r[7]]
    for k in {key(n, d) for n in names for d in (2, 3, 4) if len(norm(n)) >= d}:
        shards[k].append(row)
os.makedirs(out, exist_ok=True)
# Complete two-letter lists ensure every English prefix match remains available.
written = 0
for k, v in shards.items():
    depth = k.count('-') + 1
    if depth == 4 and len(shards[k.rsplit('-', 1)[0]]) <= 400: continue
    limit = {2: 100000, 3: 400, 4: 100000}[depth]
    json.dump(v[:limit], open(os.path.join(out, k + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    written += 1
print('written', written)
json.dump(top, open(os.path.join(out, 'top.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(rows), 'places', len(shards), 'shards')
