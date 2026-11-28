"""Compare every published metric, end to end, with the standalone Python download."""
import base64
import csv
import io
import json
import math
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

from metric_catalog import load_portal

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'downloads'))
import fusion_metrics as downloaded

# Transfer original grayscale bytes, including NaN/Infinity semantics in the result.
RUN_JS = """
const {measure} = require('./assets/metrics-core.js');
const input = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const planes = input.planes.map(p=>Uint8Array.from(Buffer.from(p,'base64')));
const values = measure(planes,input.w,input.h);
console.log(JSON.stringify(values,(_,v)=>typeof v==='number'&&!Number.isFinite(v)?String(v):v));
"""


def compare(name, planes, records):
    h,w = planes[0].shape
    payload = dict(w=w,h=h,planes=[base64.b64encode(p.tobytes()).decode('ascii') for p in planes])
    raw = subprocess.check_output(['node','-e',RUN_JS], text=True, cwd=ROOT, input=json.dumps(payload))
    js = json.loads(raw)
    py = downloaded.single_metrics(*planes) if len(planes)==1 else downloaded.fusion_metrics(*planes)
    py = {key.lower():v for key,v in py.items()}
    keys = {m['id'].lower() for m in records if m['group']==('single' if len(planes)==1 else 'fusion')}
    assert set(py)==set(js)==keys, (name,'catalog and implementations differ',keys^set(py),keys^set(js))
    for code,value in py.items():
        actual = js[code]
        if value is None:
            assert actual is None, (name,code,'expected undefined',actual)
        elif math.isinf(value):
            assert actual==('Infinity' if value>0 else '-Infinity'), (name,code,actual)
        else:
            assert isinstance(actual,(float,int)) and math.isclose(actual,value,rel_tol=1e-8,abs_tol=1e-8), (name,code,actual,value)
    return len(keys)


def main():
    records = load_portal()['metrics']
    count = 0
    for name in ('tno','entrance'):
        planes = [downloaded.load_gray(ROOT/'assets/metric-samples'/f'{name}-{role}.png') for role in ('ir','vis','fused')]
        count += compare(name,[planes[-1]],records) + compare(name,planes,records)
    for label,size in [('single pixel',(1,1)),('odd flat',(17,31)),('odd textured',(165,193))]:
        rng = np.random.default_rng(754)
        a,b,f = [rng.integers(0,256,size=size,dtype=np.uint8) for _ in range(3)]
        if label=='odd flat':
            a.fill(0); b.fill(255); f.fill(50)
        count += compare(label,[f],records) + compare(label,[a,b,f],records)
    print(f'PASS: {count} cross-language metric comparisons on the farm, entrance and three analytic/odd-size fixtures.')
    # An inexpensive thin image exceeds the long-edge cap without exhausting CI memory.
    with tempfile.TemporaryDirectory() as tmp:
        paths = [str(Path(tmp)/(role+'.png')) for role in ('ir','vis','fused')]
        rng = np.random.default_rng(29)
        for path in paths:
            Image.fromarray(rng.integers(0,256,size=(3,8193),dtype=np.uint8)).save(path)
        args = [sys.executable,str(ROOT/'downloads/fusion_metrics.py'),'--ir',paths[0],'--vis',paths[1],paths[2]]
        def result(extra):
            return next(csv.DictReader(io.StringIO(subprocess.check_output(args+extra,text=True))))
        normal, full = result([]), result(['--full-size'])
        for key in ('FMI-DCT','FMI-WAVELET','QCB','QCV'):
            assert normal[key]=='NA' and math.isfinite(float(full[key])), (key,normal[key],full[key])
        assert normal['MSE']==full['MSE']
    print('PASS: default transform limits and optional full-resolution CLI measurements.')


if __name__=='__main__':
    main()
