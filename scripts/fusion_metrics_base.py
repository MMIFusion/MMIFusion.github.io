#!/usr/bin/env python3
"""MMIFusion full-resolution 8-bit image metrics. Install: pip install pillow numpy
Single image(s): python fusion_metrics.py image.png [other.png ...]
Fusion output(s): python fusion_metrics.py --ir IR.png --vis VIS.png fused.png [other_fused.png ...]
Add --full-size to evaluate memory-intensive full-image transform metrics beyond browser limits.
Transparent pixels over white, population covariance. Undefined values are NA.
Fusion aggregation and valid sizes are specified separately for each measure.
Sources and conventions: https://mmifusion.github.io/metrics.html
"""
import argparse
import csv
import sys

import numpy as np
from PIL import Image, ImageOps

# Generated extension functions are inserted here by scripts/metric_catalog.py.


def load_gray(path):
    with Image.open(path) as image:
        rgba = np.asarray(ImageOps.exif_transpose(image).convert('RGBA'), dtype=np.float64)
    alpha = rgba[:, :, 3] / 255
    white = 255 * (1 - alpha)
    r, g, b = (rgba[:, :, k] * alpha + white for k in range(3))
    return np.floor(.299*r + .587*g + .114*b + .5).clip(0, 255).astype(np.uint8)


def entropy(values, bins):
    counts = np.bincount(values.ravel(), minlength=bins)
    probs = counts[counts > 0] / values.size
    return float(-np.sum(probs * np.log2(probs)))


def sobel(image):
    gx = (image[:-2, 2:] + 2*image[1:-1, 2:] + image[2:, 2:]
          - image[:-2, :-2] - 2*image[1:-1, :-2] - image[2:, :-2])
    gy = (image[2:, :-2] + 2*image[2:, 1:-1] + image[2:, 2:]
          - image[:-2, :-2] - 2*image[:-2, 1:-1] - image[:-2, 2:])
    return np.hypot(gx, gy), np.arctan2(gy, gx)


def single_metrics(gray):
    image = gray.astype(np.float64)
    dx, dy = np.diff(image, axis=1), np.diff(image, axis=0)
    rf = np.mean(dx**2) if dx.size else 0
    cf = np.mean(dy**2) if dy.size else 0
    ag = np.mean(np.hypot(dx[1:, :], dy[:, 1:]) / np.sqrt(2)) if min(gray.shape) >= 2 else None
    ei = np.mean(sobel(image)[0]) if min(gray.shape) >= 3 else None
    return dict(EN=entropy(gray, 256), SD=image.std(), SF=np.sqrt(rf+cf), AG=ag, EI=ei,
                MEAN=image.mean(), DR=image.max()-image.min(), CLIP=100*np.mean((gray==0) | (gray==255)),
                **single_extra_measure(gray), **single_spatial_measure(gray))


def evaluate(path):
    """Original three-metric Python API, with its original return shape."""
    g = load_gray(path)
    r = single_metrics(g)
    return [str(path), g.shape[1], g.shape[0], r['EN'], r['SD'], r['SF']]


def covcorr(x, y):
    xc, yc = x-x.mean(), y-y.mean()
    scale = np.sqrt(np.sum(xc**2)*np.sum(yc**2))
    return np.clip(np.sum(xc*yc)/scale, -1, 1) if scale else None


def pair_average(a, b):
    return None if a is None or b is None else (a+b)/2


def window_mean(x, size=8):
    integral = np.pad(x, ((1,0),(1,0))).cumsum(axis=1).cumsum(axis=0)
    return (integral[size:,size:] - integral[:-size,size:] -
            integral[size:,:-size] + integral[:-size,:-size]) / size**2


def structures(a, b, f):
    if min(a.shape) < 8:
        return dict(SSIM=None, UIQI=None, Qw=None)
    mf = window_mean(f)
    vf = window_mean(f*f) - mf*mf
    def local(source):
        mu = window_mean(source)
        var = window_mean(source*source) - mu*mu
        cov = window_mean(source*f) - mu*mf
        means, variances = mu*mu+mf*mf, var+vf
        uiqi = (np.divide(2*mu*mf, means, out=np.ones_like(mu), where=means>0) *
                np.divide(2*cov, variances, out=np.ones_like(mu), where=variances>0))
        c1, c2 = (.01*255)**2, (.03*255)**2
        ssim = (2*mu*mf+c1)*(2*cov+c2)/((means+c1)*(variances+c2))
        return var, uiqi, np.mean(ssim)
    va, qa, sa = local(a)
    vb, qb, sb = local(b)
    saliency = np.maximum(va, vb)
    local_q = np.divide(va*qa+vb*qb, va+vb, out=np.zeros_like(va), where=saliency>0)
    qw = np.sum(saliency*local_q)/saliency.sum() if saliency.sum() else None
    return dict(SSIM=(sa+sb)/2, UIQI=(qa.mean()+qb.mean())/2, Qw=qw)


def qabf(a, b, f):
    if min(f.shape) < 3:
        return None
    magf, anglef = sobel(f)
    def edge(src):
        mag, angle = sobel(src)
        largest = np.maximum(mag, magf)
        strength = np.divide(np.minimum(mag,magf), largest, out=np.zeros_like(mag), where=largest>0)
        difference = np.abs(angle-anglef) % np.pi
        orientation = 1-2*np.minimum(difference, np.pi-difference)/np.pi
        qa = .9879/(1+np.exp(-22*(orientation-.8)))
        qg = .9994/(1+np.exp(-15*(strength-.5)))
        return (mag*qa*qg).sum(), mag.sum()
    p, u = edge(a)
    q, v = edge(b)
    return (p+q)/(u+v) if u+v else None


def gaussian(x, g):
    """Separable convolution, valid pixels only."""
    k = len(g)
    width = x.shape[1]-k+1
    horizontal = sum(weight*x[:,i:i+width] for i,weight in enumerate(g))
    height = x.shape[0]-k+1
    return sum(weight*horizontal[i:i+height,:] for i,weight in enumerate(g))


def multiscale_ssim(a, b):
    """Five valid Gaussian scales, symmetric odd-size padding before 2×2 pooling."""
    if min(a.shape) < 161:
        return None
    k = np.exp(-0.5*(np.arange(-5,6)/1.5)**2)
    k /= k.sum()
    weights = (.0448, .2856, .3001, .2363, .1333)
    c1, c2 = (.01*255)**2, (.03*255)**2
    def half(im):
        h,w = im.shape
        padded = np.pad(im, ((0,h%2),(0,w%2)), mode='edge')
        return padded.reshape((h+1)//2,2,(w+1)//2,2).mean(axis=(1,3))
    score = 1.
    for j, weight in enumerate(weights):
        ma, mb = gaussian(a,k), gaussian(b,k)
        var = np.maximum(0,gaussian(a*a,k)-ma*ma) + np.maximum(0,gaussian(b*b,k)-mb*mb)
        cs = (2*(gaussian(a*b,k)-ma*mb)+c2)/(var+c2)
        if j == len(weights)-1:
            cs *= (2*ma*mb+c1)/(ma*ma+mb*mb+c1)
        else:
            a,b=half(a),half(b)
        score *= np.clip(cs.mean(),0,1)**weight
    return score


def vifp(source, fused):
    if min(source.shape) < 41:
        return None
    numerator, denominator = 0., 0.
    for k in (17,9,5,3):
        kernel = np.exp(-.5*((np.arange(k)-(k-1)/2)/(k/5))**2)
        kernel /= kernel.sum()
        if k!=17:
            source = gaussian(source,kernel)[::2,::2]
            fused = gaussian(fused,kernel)[::2,::2]
        mu, mv = gaussian(source,kernel), gaussian(fused,kernel)
        vu = np.maximum(0,gaussian(source*source,kernel)-mu*mu)
        vv = np.maximum(0,gaussian(fused*fused,kernel)-mv*mv)
        cov = gaussian(source*fused,kernel)-mu*mv
        valid = vu>=1e-10
        denominator += np.sum(np.log1p(vu[valid]/2))
        mask = valid & (vv>=1e-10) & (cov>0)
        gain = cov[mask]/(vu[mask]+1e-10)
        residual = np.maximum(1e-10,vv[mask]-gain*cov[mask])
        numerator += np.sum(np.log1p(gain*gain*vu[mask]/(residual+2)))
    return numerator/denominator if denominator else None


def joint_source_information(ir, vis, fused):
    a,b,f = ((plane >> 3).astype(np.int32) for plane in (ir,vis,fused))
    ab = 32*a+b
    h_ab, h_abf = entropy(ab,1024), entropy(32*ab+f,32768)
    return {'JOINT-MI':max(0,h_ab+entropy(f,32)-h_abf),
            'CMI-IR':max(0,h_ab+entropy(32*b+f,1024)-entropy(b,32)-h_abf),
            'CMI-VIS':max(0,h_ab+entropy(32*a+f,1024)-entropy(a,32)-h_abf)}


def fusion_metrics(ir, vis, fused, *, allow_large_fft=False):
    if ir.shape != fused.shape or vis.shape != fused.shape:
        raise ValueError('IR, VIS and fused images must have identical dimensions')
    a, b, f = (x.astype(np.float64) for x in (ir, vis, fused))
    en_a, en_b, en_f = (entropy(x,256) for x in (ir,vis,fused))
    joint_a, joint_b = (entropy(x.astype(np.int32)*256+fused,65536) for x in (ir,vis))
    nmi = pair_average((en_a+en_f)/joint_a if joint_a else None,(en_b+en_f)/joint_b if joint_b else None)
    scd = pair_average(covcorr(a,f-b),covcorr(b,f-a))
    mse = (np.mean((a-f)**2)+np.mean((b-f)**2))/2
    return dict(MI=max(0,en_a+en_f-joint_a)+max(0,en_b+en_f-joint_b),NMI=nmi,
                CC=pair_average(covcorr(a,f),covcorr(b,f)),SCD=2*scd if scd is not None else None,
                Qabf=qabf(a,b,f),**structures(a,b,f),VIFp=pair_average(vifp(a,f),vifp(b,f)),
                MAE=(np.abs(a-f).mean()+np.abs(b-f).mean())/2,MSE=mse,RMSE=np.sqrt(mse),
                PSNR=10*np.log10(255**2/mse) if mse else float('inf'),
                **{'MS-SSIM':pair_average(multiscale_ssim(a,f),multiscale_ssim(b,f))},
                **joint_source_information(ir,vis,fused),
                **fusion_extra_measure(ir,vis,fused),
                **fusion_perceptual_measure(ir,vis,fused,allow_large_fft=allow_large_fft))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('images', nargs='+')
    parser.add_argument('--ir')
    parser.add_argument('--vis')
    parser.add_argument('--full-size',action='store_true',help='compute full-image transform metrics above the default size limit (requires more memory)')
    args = parser.parse_args()
    if bool(args.ir) != bool(args.vis):
        parser.error('supply both --ir and --vis')
    ir, vis = (load_gray(args.ir),load_gray(args.vis)) if args.ir else (None,None)
    writer = csv.writer(sys.stdout)
    for i, filename in enumerate(args.images):
        f = load_gray(filename)
        values = single_metrics(f) if ir is None else fusion_metrics(ir,vis,f,allow_large_fft=args.full_size)
        ids = METRIC_IDS['single' if ir is None else 'fusion']
        by_key = {key.lower(): value for key, value in values.items()}
        if i==0:
            writer.writerow(['file','width','height',*ids])
        row = [by_key[key.lower()] for key in ids]
        writer.writerow([filename,f.shape[1],f.shape[0],*('NA' if v is None else v for v in row)])
