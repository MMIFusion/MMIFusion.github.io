"""Independent cross-check against scikit-image and NumPy, without saved score fixtures."""
import base64
import json
from pathlib import Path
import subprocess

import numpy as np
from skimage.measure import shannon_entropy
from skimage.metrics import mean_squared_error, structural_similarity

ROOT = Path(__file__).resolve().parents[1]
ENGINE = """
const fs=require('node:fs'), core=require('./assets/metrics-core.js');
const {planes,width,height}=JSON.parse(fs.readFileSync(0,'utf8'));
const [a,b,f]=planes.map(p=>Uint8Array.from(Buffer.from(p,'base64')));
const output={...core.measureBase([a,b,f],width,height),...core.measureBase([f],width,height)};
console.log(JSON.stringify(output,(_,v)=>typeof v==='number'&&!Number.isFinite(v)?String(v):v));
"""


def references(a, b, f):
    # The site uses native resolution, an 11x11 Gaussian window, population
    # moments, 8-bit range and the mean of two source-reference SSIM values.
    def ssim(x):
        return structural_similarity(x, f, data_range=255, gaussian_weights=True,
                                     sigma=1.5, win_size=11, use_sample_covariance=False)
    def mi(x):
        joint = (x.astype(np.uint16) << 8) | f.astype(np.uint16)
        return shannon_entropy(x) + shannon_entropy(f) - shannon_entropy(joint)
    mse = (mean_squared_error(a, f) + mean_squared_error(b, f)) / 2
    pixels = f.astype(np.float64)
    differences = [pixels - x.astype(np.float64) for x in (a, b)]
    return dict(en=shannon_entropy(f), sd=pixels.std(ddof=0),
                sf=np.sqrt(np.mean(np.diff(pixels, axis=0)**2) + np.mean(np.diff(pixels, axis=1)**2)),
                ssim=(ssim(a) + ssim(b)) / 2, mi=mi(a) + mi(b),
                mse=mse, rmse=np.sqrt(mse), mae=sum(np.mean(np.abs(d)) for d in differences)/2,
                psnr='Infinity' if mse == 0 else 10*np.log10(255**2/mse))


def main():
    y,x = np.indices((51,63))
    rng = np.random.default_rng(20261209)
    noise = rng.integers(0,256,x.shape,dtype=np.uint8)
    ramp = (31+2*x+y).astype(np.uint8)
    step = np.where(x+2*y>84,219,32).astype(np.uint8)
    fine = (250 + ((x + y) % 2)).astype(np.uint8)
    mix = ((ramp.astype(np.uint16)+step+1)//2).astype(np.uint8)
    scenes = {'two-source mean':(ramp,step,mix), 'source reversal':(step,ramp,mix),
              'copied input':(noise,ramp,noise), 'identity':(fine,fine,fine),
              'flat extremes':(noise*0,noise*0+255,noise*0+128)}
    cases=0
    for name,planes in scenes.items():
        h,w = planes[0].shape
        raw=subprocess.check_output(['node','-e',ENGINE],cwd=ROOT,text=True,input=json.dumps(
            dict(width=w,height=h,planes=[base64.b64encode(p.tobytes()).decode() for p in planes])))
        scores=json.loads(raw)
        for key,expected in references(*planes).items():
            actual=scores[key]
            match=actual==expected if isinstance(expected,str) else (
                isinstance(actual,(int,float)) and np.isclose(actual,expected,atol=2e-10,rtol=2e-10))
            assert match,(name,key,actual,expected)
            cases+=1
    print(f'PASS: {cases} independent scikit-image / NumPy score comparisons, including perfect identity and flat sources.')


if __name__=='__main__':
    main()
