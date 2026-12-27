"""Unpacks exported saves into a folder, one readable JSON file each.

Usage: python -I tools/import_saves.py <export file> <target folder>
The export is one JSON object per line with id and data (a database listing). Existing files are never overwritten by an older save.
"""
import base64, gzip, json, re, sys
from pathlib import Path

source, target = Path(sys.argv[1]), Path(sys.argv[2])
target.mkdir(parents=True, exist_ok=True)
for line in source.read_text(encoding='utf-8').splitlines():
    if not line.strip().startswith('{'):
        continue
    row = json.loads(line)
    data = row.get('data')
    if not isinstance(data, dict) or 'save' not in data:
        continue
    code = data['save']
    text = gzip.decompress(base64.b64decode(code[4:])).decode() if code.startswith('CF1:') else code
    save = json.loads(text)
    name = re.sub(r'[^\w.-]', '_', str(row.get('id', 'save'))) + '.json'
    path = target / name
    if path.exists() and json.loads(path.read_text(encoding='utf-8'))['at'] >= data['at']:
        print('unchanged', name)
        continue
    path.write_text(json.dumps({'at': data['at'], 'save': save}, ensure_ascii=False), encoding='utf-8', newline='\n')
    print('saved', name, data['at'], 'version', save['v'], 'buildings', len(save['factory']['list']), 'technologies', len(save['factory']['tech']), 'goal', save['goal'], 'minutes', round(save['played'] / 60))
