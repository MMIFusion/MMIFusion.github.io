"""Independent cross-check against scikit-image and NumPy, without saved score fixtures."""
import base64
import json
from pathlib import Path
import subprocess

import numpy as np
from scipy.ndimage import gaussian_filter, sobel
from scipy.signal import convolve2d
from skimage.measure import shannon_entropy
from skimage.metrics import mean_squared_error, structural_similarity

ROOT = Path(__file__).resolve().parents[1]
ENGINE = """
const fs=require('node:fs'), core=require('./assets/metrics-core.js');
const {planes,width,height}=JSON.parse(fs.readFileSync(0,'utf8'));
const [a,b,f]=planes.map(p=>Uint8Array.from(Buffer.from(p,'base64')));
const parts={};
const output={...core.measureBase([a,b,f],width,height,parts),...core.measureBase([f],width,height)};
for(const [name,pair] of Object.entries(parts))pair.forEach((v,i)=>output[name+'_'+i]=v);
console.log(JSON.stringify(output,(_,v)=>typeof v==='number'&&!Number.isFinite(v)?String(v):v));
"""


def vif_source(src, fused):
    """用完整二维卷积交叉检查浏览器的分行卷积和抽样相位。"""
    x, y = src.astype(float), fused.astype(float)
    num = den = 0.
    for width in (17, 9, 5, 3):
        pos = np.arange(width) - width//2
        g = np.exp(-np.square(pos) / (2*(width/5)**2))
        window = np.outer(g, g) / g.sum()**2
        def local(u):
            return convolve2d(u, window, mode='valid')
        if width < 17:
            x, y = local(x)[::2, ::2], local(y)[::2, ::2]
        mx, my = local(x), local(y)
        # 直接对中心化后的窗口求矩，避免在高亮平坦区相减两个大数。
        def offsets(im,mean):
            return np.lib.stride_tricks.sliding_window_view(im,window.shape)-mean[:,:,None,None]
        dx,dy = offsets(x,mx),offsets(y,my)
        def moment(a,b):
            return np.einsum('ijkl,ijkl,kl->ij',a,b,window)
        vx,vy,cov = moment(dx,dx),moment(dy,dy),moment(dx,dy)
        den += np.log1p(vx[vx>=1e-10]/2).sum()
        mask = (vx>=1e-10) & (vy>=1e-10) & (cov>0)
        gain = cov[mask]/(vx[mask]+1e-10)
        residual = np.maximum(1e-10, vy[mask]-gain*cov[mask])
        num += np.log1p(gain**2*vx[mask]/(residual+2)).sum()
    return num/den if den else None


def edge_source(src, fused):
    def edges(im):
        y,x = [sobel(im.astype(float),axis=i)[1:-1,1:-1] for i in (0,1)]
        return np.hypot(x,y),np.arctan2(y,x)
    g,theta = edges(src)
    if not np.any(g):
        return None,0.
    gf,other = edges(fused)
    strength = np.minimum(g,gf)/np.maximum(np.maximum(g,gf),1e-15)
    normal = 1 - 2*np.abs((theta-other+np.pi/2)%np.pi-np.pi/2)/np.pi
    q = .9994/(1+np.exp(-15*(strength-.5))) * .9879/(1+np.exp(-22*(normal-.8)))
    return np.average(q,weights=g),g.sum()


def multi_scale(src, fused):
    if min(src.shape)<161:
        return None
    x,y = src.astype(float),fused.astype(float)
    product = 1.
    def smooth(im):
        return gaussian_filter(im,1.5,truncate=3.5)[5:-5,5:-5]
    def down(im):
        r,c = im.shape
        pad = np.pad(im,((0,r%2),(0,c%2)),mode='edge')
        return pad.reshape((r+1)//2,2,(c+1)//2,2).mean(axis=(1,3))
    for i,power in enumerate((.0448,.2856,.3001,.2363,.1333)):
        if i==4:
            value = structural_similarity(x,y,data_range=255,gaussian_weights=True,
                                          sigma=1.5,win_size=11,use_sample_covariance=False)
        else:
            mx,my = smooth(x),smooth(y)
            value = np.mean((2*(smooth(x*y)-mx*my)+7.65**2)/
                            (smooth(x*x)+smooth(y*y)-mx**2-my**2+7.65**2))
            x,y=down(x),down(y)
        product *= np.clip(value,0.,1.)**power
    return product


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
    def corr(x, y):
        return np.corrcoef(x.ravel(), y.ravel())[0, 1] if np.ptp(x) and np.ptp(y) else None
    def combine(x, y, weight=1):
        return None if x is None or y is None else (x+y)*weight
    visual = [vif_source(x,f) for x in (a,b)]
    v = combine(*visual)
    joint = [shannon_entropy((x.astype(np.uint16)<<8) | f) for x in (a,b)]
    marginal = [shannon_entropy(x)+shannon_entropy(f) for x in (a,b)]
    errors = np.abs(differences)
    gy, gx = np.gradient(pixels)
    scores = dict(en=shannon_entropy(f), sd=pixels.std(ddof=0),
                mean=pixels.mean(), med=np.median(pixels), dr=np.ptp(pixels),
                mad=np.median(np.abs(pixels-np.median(pixels))),
                iqr=np.percentile(pixels,75)-np.percentile(pixels,25),
                ag=np.mean(np.hypot(gx,gy))/np.sqrt(2),
                ei=np.hypot(sobel(pixels,axis=0),sobel(pixels,axis=1))[1:-1,1:-1].mean(),
                clip=100*np.mean((pixels==0)|(pixels==255)),
                bias=np.mean(differences),maxae=errors.max(),medae=np.median(errors),p95ae=np.percentile(errors,95),
                cc=combine(corr(a, pixels),corr(b, pixels),.5),
                scd=combine(corr(a,differences[1]),corr(b,differences[0])),
                nmi=np.mean(np.divide(marginal,joint)) if min(joint)>0 else None,
                qmi=2*np.sum(1-np.divide(joint,marginal)) if min(marginal)>0 else None,
                vif=v, vifp=v/2 if v is not None else None,
                sf=np.sqrt(np.mean(np.diff(pixels, axis=0)**2) + np.mean(np.diff(pixels, axis=1)**2)),
                ssim=(ssim(a) + ssim(b)) / 2, mi=mi(a) + mi(b),
                mse=mse, rmse=np.sqrt(mse), mae=sum(np.mean(np.abs(d)) for d in differences)/2,
                psnr='Infinity' if mse == 0 else 10*np.log10(255**2/mse))
    weighted = total = 0.
    for i,source in enumerate((a,b)):
        edge,weight = edge_source(source,f)
        weighted += (edge or 0.)*weight
        total += weight
        error = mean_squared_error(source,f)
        parts = dict(mi=mi(source),nmi=marginal[i]/joint[i] if joint[i] else None,
                     vif=visual[i],cc=corr(source,pixels),ssim=ssim(source),qabf=edge,
                     mae=errors[i].mean(),mse=error,rmse=np.sqrt(error),
                     psnr=20*np.log10(255/np.sqrt(error)) if error else 'Infinity')
        parts['ms-ssim'] = multi_scale(source,f)
        scores.update({key+'_'+str(i):value for key,value in parts.items()})
    scores['qabf'] = weighted/total if total else None
    scores['ms-ssim'] = combine(scores['ms-ssim_0'],scores['ms-ssim_1'],.5)
    return scores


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
              'flat extremes':(noise*0,noise*0+255,noise*0+128),
              'identical black':(noise*0,)*3, 'inverse':(noise,255-noise,noise),
              'smallest VIF':(noise[:41,:42],step[:41,:42],mix[:41,:42])}
    x,y = np.indices((165,193))
    edge = np.where(2*x+y>160,212,17).astype(np.uint8)
    other = rng.integers(0,256,edge.shape,dtype=np.uint8)
    scenes['odd five scales']=(edge,other,np.maximum(edge,other))
    scenes['one featureless source']=(edge*0,edge,edge)
    cases=0
    for name,planes in scenes.items():
        h,w = planes[0].shape
        raw=subprocess.check_output(['node','-e',ENGINE],cwd=ROOT,text=True,input=json.dumps(
            dict(width=w,height=h,planes=[base64.b64encode(p.tobytes()).decode() for p in planes])))
        scores=json.loads(raw)
        for key,expected in references(*planes).items():
            actual=scores[key]
            match=actual==expected if expected is None or isinstance(expected,str) else (
                isinstance(actual,(int,float)) and np.isclose(actual,expected,atol=2e-10,rtol=2e-10))
            assert match,(name,key,actual,expected)
            cases+=1
    print(f'PASS: {cases} independent scikit-image / NumPy score comparisons, including perfect identity and flat sources.')


if __name__=='__main__':
    main()
