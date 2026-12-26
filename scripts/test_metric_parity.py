"""Verify browser outputs against numeric fixtures from an independent implementation."""
import argparse
import base64
import importlib.util
import json
import math
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image

from metric_catalog import SAMPLE_SCORES, load_portal, sample_fingerprint, sample_payload

ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT = ROOT / 'scripts/fixtures/metric-results.json'
RUN_JS = """
const {measure,fusedStatistics} = require('./assets/metrics-core.js');
const input = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const planes = input.planes.map(p=>Uint8Array.from(Buffer.from(p,'base64')));
const parts = {};
const values = measure(planes,input.w,input.h,parts);
if (input.includeStats) Object.assign(values,fusedStatistics(planes[2],input.w,input.h));
console.log(JSON.stringify({values,parts},(_,v)=>typeof v==='number'&&!Number.isFinite(v)?String(v):v));
"""


def scenes():
    for name in ('tno','entrance'):
        planes = []
        for role in ('ir','vis','fused'):
            with Image.open(ROOT/'assets/metric-samples'/f'{name}-{role}.png') as im:
                planes.append(np.array(im.convert('L')))
        yield name, planes
        # The farm PNG already is its rounded mean. All other selectable
        # TNO variants have their own F and must never reuse another score.
        a,b=planes[:2]
        if name=='entrance':
            mean=((a.astype(np.uint16)+b+1)//2).astype(np.uint8)
            yield name+'-mean',[a,b,mean]
        yield name+'-max',[a,b,np.maximum(a,b)]
    for name,shape in [('single pixel',(1,1)),('odd flat',(17,31)),('odd textured',(165,193))]:
        rng = np.random.default_rng(754)
        a,b,f = [rng.integers(0,256,size=shape,dtype=np.uint8) for _ in range(3)]
        if name=='odd flat':
            a.fill(0); b.fill(255); f.fill(50)
        yield name, [a,b,f]

    # Combinatorial independence and a nearly independent 2-by-2 contingency table.
    axes = np.indices((2,3,5),dtype=np.uint8)*32
    yield 'independent levels', [plane.reshape(5,6) for plane in axes]
    counts = [1000,1001,1001,1002]
    a = np.repeat(np.array([0,0,128,128],dtype=np.uint8),counts).reshape(77,52)
    f = np.repeat(np.array([0,128,0,128],dtype=np.uint8),counts).reshape(77,52)
    yield 'weak dependence', [a,np.zeros_like(a),f]

    # Sparse vertical and horizontal edges expose window, orientation and border mistakes.
    y,x = np.indices((65,73))
    a = np.where(x >= 64, 205, 18).astype(np.uint8)
    b = np.where(y >= 13, 142, 24).astype(np.uint8)
    yield 'directional edges', [a, b, np.maximum(a,b)]
    # Identical, low-contrast data exercises exact zero errors and nondegenerate texture.
    f = (125 + ((3*x + 5*y) % 7)).astype(np.uint8)
    yield 'identical low contrast', [f, f, f]


def compare(name, planes, expected, keys, include_stats=False):
    h,w = planes[0].shape
    payload = dict(w=w,h=h,includeStats=include_stats,planes=[base64.b64encode(p.tobytes()).decode('ascii') for p in planes])
    raw = subprocess.check_output(['node','-e',RUN_JS], text=True, cwd=ROOT, input=json.dumps(payload))
    result = json.loads(raw)
    actual, parts = result['values'], result['parts']
    assert_scores(name, actual, expected, keys)
    assert set(parts) == ({'mi','nmi','vif','qabf','ssim','ms-ssim','cc','mae','mse','rmse','psnr'} if len(planes)==3 else set())
    assert all(len(pair)==2 for pair in parts.values())
    return actual, parts


def assert_scores(name, actual, expected, keys):
    assert set(expected)==set(actual)==keys, (name,'catalog and implementations differ',keys^set(expected),keys^set(actual))
    for key,want in expected.items():
        got = actual[key]
        if want is None or isinstance(want,str):
            assert got == want, (name,key,want,got)
        else:
            tolerance = 1e-25 if key in {'mi','qmi','qte','joint-mi','cmi-ir','cmi-vis'} and abs(want)<1e-12 else 1e-8
            assert isinstance(got,(int,float)) and math.isclose(got,want,rel_tol=1e-8,abs_tol=tolerance), (name,key,want,got)


def canonical(value):
    if value is None: return None
    if math.isinf(value): return 'Infinity' if value>0 else '-Infinity'
    if not math.isfinite(value): raise ValueError('Unexpected non-finite reference value')
    return float(value)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--update-from', type=Path, metavar='REFERENCE', help='refresh fixtures using a local, independently verified Python implementation')
    parser.add_argument('--refresh-samples', action='store_true', help='save the verified JS scores for all fixed TNO examples and fusion methods')
    args = parser.parse_args()
    reference = None
    if args.update_from:
        spec = importlib.util.spec_from_file_location('metric_reference',args.update_from)
        reference = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(reference)
    expected = {} if reference else json.loads(SNAPSHOT.read_text())
    records = load_portal()['metrics']
    count = scene_count = 0
    finite_ids = set()
    samples = {}
    sources = {}
    cache = json.loads(sample_payload())
    cached = cache['samples']
    extra_stats = {'en','sd','sf','ag'}
    for scene,frames in scenes():
        scene_count += 1
        derived = scene in {'tno-max','entrance-mean','entrance-max'}
        if scene=='tno':
            mean = (frames[0].astype(np.uint16) + frames[1] + 1) // 2
            assert np.array_equal(frames[2], mean), 'The farm fusion sample must be the rounded mean'
        for group,planes in [('single',frames[-1:]),('fusion',frames)]:
            if derived and group=='single':
                continue
            name = f'{scene}/{group}'
            if reference:
                fn = reference.single_metrics if group=='single' else reference.fusion_metrics
                expected[name] = {key.lower():canonical(value) for key,value in fn(*planes).items()}
                if derived:
                    expected[name].update({key.lower():canonical(value) for key,value in
                                           reference.single_metrics(planes[2]).items() if key.lower() in extra_stats})
            keys = {row['id'].lower() for row in records if row['group']==group}
            if derived:
                keys |= extra_stats
            actual, parts = compare(name,planes,expected[name],keys,derived)
            if derived or scene in ('tno','entrance'):
                samples[name] = actual
                if parts:
                    sources[name] = parts
                if cached and not args.refresh_samples:
                    assert_scores(name+'/cached', cached[name], actual, keys)
                    if parts:
                        for index in (0,1):
                            column = {k:v[index] for k,v in cache['sources'][name].items()}
                            expected_column = {k:v[index] for k,v in parts.items()}
                            assert_scores(name+f'/source{index}', column, expected_column, set(parts))
            finite_ids.update(key for key, value in expected[name].items()
                              if isinstance(value, (int, float)) and math.isfinite(value))
            count += len(keys)
    untested = {row['id'].lower() for row in records} - finite_ids
    if untested:
        raise AssertionError(f'Metrics without a finite reference value: {sorted(untested)}')
    if reference:
        SNAPSHOT.parent.mkdir(exist_ok=True)
        SNAPSHOT.write_text(json.dumps(expected,sort_keys=True,indent=2,allow_nan=False)+'\n')
    if args.refresh_samples:
        cache = {'version': sample_fingerprint(), 'samples': samples, 'sources': sources}
        SAMPLE_SCORES.write_text(json.dumps(cache, sort_keys=True, indent=2, allow_nan=False)+'\n')
    elif not reference:
        assert cached.keys()==samples.keys(), 'Sample data missing or stale. Run with --refresh-samples after verifying the implementation.'
        assert cache['sources'].keys()==sources.keys(), 'Cached per-source results are missing or stale.'
    print(f'PASS: {count} independent metric comparisons across {scene_count} scenes.')


if __name__=='__main__':
    main()
