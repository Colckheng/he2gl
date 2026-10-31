"""Incrementally pack relative rifle clips; publish only a complete contract."""
import argparse
import hashlib
import json
from pathlib import Path

import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from pack_3d_hd import pack_clip, source_state
from pack_3d_library import PendingClip, atomic_bytes
from relative_gait_contract import manifest, ACTIONS

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT/'references/silverwolf/model3d/relative_gait_v2'
PUBLIC = ROOT/'public'
parser = argparse.ArgumentParser()
parser.add_argument('--publish', action='store_true')
args = parser.parse_args()
data = manifest()
report_path = OUT/'atlas_validation.json'
previous = json.loads(report_path.read_text(encoding='utf8')) if report_path.exists() else {}
records, pending, errors = {}, [], []
for kind in ('run','shoot','stop'):
    for body in data['directions']:
        for move in data['directions']:
            key = f'{kind}/{body}/{move}'
            c = data['stops'][body][move] if kind == 'stop' else data['clips'][ACTIONS[kind]][body][move]
            directory = OUT/'frames'/kind/body/move
            destination = PUBLIC/c['path']
            try:
                _, fingerprint = source_state(directory, c)
                old = previous.get('records', {}).get(key)
                if old and old['sourceFingerprint'] == fingerprint and destination.exists() and hashlib.sha256(destination.read_bytes()).hexdigest() == old['sha256']:
                    record = old
                    sockets = json.loads((directory/'sockets.json').read_text())['frames']
                else:
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    record, sockets = pack_clip(key, c, directory, destination)
                    print('RELATIVE_PACKED', key, flush=True)
                records[key] = record
                c['packedFrame'] = record['packedFrame']
                c['weaponFrames'] = sockets
            except PendingClip:
                pending.append(key)
            except Exception as error:
                errors.append({'clip': key, 'error': str(error)})
report = {'complete': len(records)==192 and not errors, 'clips': len(records),
          'frames': sum(r['count'] for r in records.values()), 'bytes': sum(r['bytes'] for r in records.values()),
          'pending': pending, 'errors': errors, 'records': records}
atomic_bytes(report_path, (json.dumps(report, indent=2)+'\n').encode())
if report['complete']:
    payload = json.dumps(data, separators=(',',':')).encode()
    atomic_bytes(OUT/'manifest.json', payload+b'\n')
    if args.publish:
        atomic_bytes(PUBLIC/'assets/data/silverwolf_relative_gaits.json', payload+b'\n')
        atomic_bytes(PUBLIC/'assets/data/silverwolf_relative_gaits.js', b'globalThis.SILVERWOLF_RELATIVE_GAITS='+payload+b';\n')
        print('RELATIVE_MANIFEST_PUBLISHED', flush=True)
elif args.publish:
    raise RuntimeError('Incomplete relative library: manifest was not published')
print('RELATIVE_PACK_SUMMARY', json.dumps({k:v for k,v in report.items() if k != 'records'}), flush=True)
