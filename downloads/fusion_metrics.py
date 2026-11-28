#!/usr/bin/env python3
"""MMIFusion full-resolution 8-bit image metrics. Install: pip install pillow numpy
Single image(s): python fusion_metrics.py image.png [other.png ...]
Fusion output(s): python fusion_metrics.py --ir IR.png --vis VIS.png fused.png [other_fused.png ...]
Transparent pixels over white, population covariance. Undefined values are NA.
Fusion aggregation and valid sizes are specified separately for each measure.
Sources and conventions: https://mmifusion.github.io/metrics.html
"""
import argparse
import csv
import sys

import numpy as np
from PIL import Image, ImageOps

import numpy as np


def single_extra_texture(gray):
    """16 gray levels; symmetric co-occurrence matrix pooled over four offsets."""
    quantized = gray.astype(np.uint16) // 16
    oriented = [
        (quantized[:, :-1], quantized[:, 1:]),
        (quantized[:-1], quantized[1:]),
        (quantized[:-1, :-1], quantized[1:, 1:]),
        (quantized[:-1, 1:], quantized[1:, :-1]),
    ]
    matrix = np.zeros(256, dtype=np.int64)
    for first, second in oriented:
        matrix += np.bincount((16 * first + second).ravel(), minlength=256)
    matrix = matrix.reshape(16, 16)
    mass = 2 * matrix.sum()
    if not mass:
        return dict.fromkeys(('GLCM-CON', 'GLCM-HOM', 'GLCM-ASM', 'GLCM-COR', 'GLCM-EN'))
    probability = (matrix + matrix.T) / mass
    i, j = np.indices(probability.shape)
    d2 = (i - j) ** 2
    mean = np.sum(probability * i)
    variance = np.sum(probability * (i - mean) ** 2)
    positive = probability[probability > 0]
    correlation = np.sum(probability * (i - mean) * (j - mean)) / variance if variance else None
    return {'GLCM-CON': np.sum(probability * d2),
            'GLCM-HOM': np.sum(probability / (1 + d2)),
            'GLCM-ASM': np.sum(probability ** 2),
            'GLCM-COR': float(np.clip(correlation, -1, 1)) if correlation is not None else None,
            'GLCM-EN': -np.sum(positive * np.log2(positive))}


def single_extra_measure(gray):
    """Extra statistics for a single 8-bit gray image. Undefined values are None."""
    gray = np.asarray(gray)
    if gray.ndim != 2 or gray.size == 0 or gray.dtype != np.uint8:
        raise ValueError('Expected a nonempty 2D uint8 grayscale image')
    height, width = gray.shape
    levels = np.arange(256)
    probabilities = np.bincount(gray.ravel(), minlength=256) / gray.size
    mean = np.dot(levels, probabilities)
    delta = levels - mean
    m2 = np.dot(delta ** 2, probabilities)
    quantiles = np.quantile(gray, [.25, .5, .75])
    med = quantiles[1]

    # Between-class variance for all thresholds that separate two nonempty classes.
    # Integer cumulative counts avoid rounding near the last occupied gray level.
    counts = np.bincount(gray.ravel(), minlength=256)
    below = counts.cumsum()
    sums = (levels * counts).cumsum()
    valid = (below > 0) & (below < gray.size)
    w0 = below[valid] / gray.size
    if valid.any():
        mean0 = sums[valid] / below[valid]
        mean1 = (sums[-1] - sums[valid]) / (gray.size - below[valid])
        between = np.max(w0 * (1 - w0) * (mean0 - mean1) ** 2)
    else:
        between = 0.
    low, high = int(gray.min()), int(gray.max())
    result = {'MED': med, 'IQR': quantiles[2] - quantiles[0],
              'MAD': np.median(np.abs(gray - med)),
              'SKEW': np.dot(delta ** 3, probabilities) / m2 ** 1.5 if m2 else None,
              'KURT': np.dot(delta ** 4, probabilities) / m2 ** 2 - 3 if m2 else None,
              'HIST-U': np.sum(probabilities ** 2), 'OTSU-ETA': min(1., between / m2) if m2 else 0.,
              'MIC': (high - low) / (high + low) if high + low else None}
    rows, cols = height // 8, width // 8
    if rows and cols:
        blocks = gray[:rows * 8, :cols * 8].reshape(rows, 8, cols, 8)
        maxima = blocks.max(axis=(1, 3)).astype(float)
        minima = blocks.min(axis=(1, 3)).astype(float)
        result['EME'] = 20 * np.log((maxima + 1) / (minima + 1)).mean()
    else:
        result['EME'] = None

    image = gray.astype(np.int32)
    result['TV'] = (np.abs(np.diff(image, axis=0)).sum() + np.abs(np.diff(image, axis=1)).sum()) / gray.size
    result['BREN'] = np.mean((image[:, 2:] - image[:, :-2]) ** 2) if width >= 3 else None
    if min(height, width) < 3:
        result.update(dict.fromkeys(('TEN', 'LAP-VAR', 'SML', 'IMMER', 'LBP-EN')))
    else:
        nw, n, ne = image[:-2, :-2], image[:-2, 1:-1], image[:-2, 2:]
        w, c, e = image[1:-1, :-2], image[1:-1, 1:-1], image[1:-1, 2:]
        sw, s, se = image[2:, :-2], image[2:, 1:-1], image[2:, 2:]
        gx, gy = ne + 2*e + se - nw - 2*w - sw, sw + 2*s + se - nw - 2*n - ne
        result['TEN'] = np.mean(gx*gx + gy*gy)
        xx, yy = w - 2*c + e, n - 2*c + s
        result['LAP-VAR'] = (xx + yy).var()
        result['SML'] = np.mean(np.abs(xx) + np.abs(yy))
        mask_response = nw + ne + sw + se + 4*c - 2*(n + s + e + w)
        result['IMMER'] = np.sqrt(np.pi / 2) * np.mean(np.abs(mask_response)) / 6
        codes = np.zeros(c.shape, dtype=np.uint8)
        for bit, neighbor in enumerate((nw, n, ne, e, se, s, sw, w)):
            codes |= (neighbor >= c).astype(np.uint8) << bit
        frequencies = np.bincount(codes.ravel())
        p = frequencies[frequencies > 0] / codes.size
        result['LBP-EN'] = -np.sum(p * np.log2(p))
    result.update(single_extra_texture(gray))
    return result

# Browser-compatible 8-bit source-aware measures.
import numpy as np


def fusion_histogram_measures(a, b, f):
    """Quantize using native 8-bit levels. Use matched (same-position) samples."""
    n = a.size
    hists = [np.bincount(x.ravel(), minlength=256) / n for x in (a, b, f)]

    def joint(x, y):
        ids = x.ravel().astype(np.int32) * 256 + y.ravel()
        return np.bincount(ids, minlength=65536).reshape(256, 256) / n

    def shannon(p):
        values = p[p > 0]
        return -np.sum(values * np.log2(values))

    def tsallis(p, x, y):
        i, j = np.nonzero(p)
        v = p[i, j]
        return max(0., (np.sum(v * (v / (x[i] * y[j])) ** .85) - 1) / .85)

    ha, hb, hf = hists
    A, B, F = map(shannon, hists)
    af, bf, ab = joint(a, f), joint(b, f), joint(a, b)
    ia, ib, iab = max(0., A+F-shannon(af)), max(0., B+F-shannon(bf)), max(0., A+B-shannon(ab))
    eigen = np.linalg.eigvalsh([[1, iab/8, ia/8], [iab/8, 1, ib/8], [ia/8, ib/8, 1]]) / 3
    result = {
        'QMI': 2*(ia/(A+F)+ib/(B+F)) if A+F and B+F else None,
        'QTE': tsallis(af, ha, hf) + tsallis(bf, hb, hf),
        'QNCIE': 1-shannon(np.maximum(eigen, 0))/8 if np.min(eigen) >= -1e-12 else None,
        'VI': max(0., (A+B+2*F-2*(ia+ib))/2),
        'FS': 2-abs(ia/(ia+ib)-.5) if ia+ib > 1e-12 else None
    }
    def distances(p):
        m = (p+hf)/2
        def kl(x):
            ids = x > 0
            return np.sum(x[ids] * np.log2(x[ids]/m[ids]))
        return np.array([np.minimum(p, hf).sum(), np.sqrt(.5*np.sum((np.sqrt(p)-np.sqrt(hf))**2)),
                         np.sqrt(max(0., (kl(p)+kl(hf))/2)), np.sum(np.abs(np.cumsum(p-hf)))])
    result.update(zip(('HIST-I', 'HELL', 'JS-D', 'W1'), (distances(ha)+distances(hb))/2))
    return result


def fusion_structural(a, b, f):
    """Aggregate valid, overlapping 8×8 windows in strips to bound temporary memory."""
    h, w = f.shape
    if min(h, w) < 8:
        return dict(QS=None, QC=None, QY=None, QW=None)
    def smooth(x):
        s = np.pad(x, ((1, 0), (1, 0))).cumsum(1).cumsum(0)
        return (s[8:, 8:]-s[:-8, 8:]-s[8:, :-8]+s[:-8, :-8]) / 64

    def uqi(x, y, vx, vy, c):
        den1, den2 = x*x+y*y, vx+vy
        return (np.divide(2*x*y, den1, out=np.ones_like(x), where=den1>0) *
                np.divide(2*c, den2, out=np.ones_like(x), where=den2>1e-8))

    def ssim(x, y, vx, vy, c):
        return (2*x*y+6.5025)*(2*c+58.5225)/((x*x+y*y+6.5025)*(vx+vy+58.5225))

    sums = np.zeros(5)
    for start in range(0, h-7, 96):
        i = slice(start, min(h, start+96+7))
        aa, bb, ff = a[i], b[i], f[i]
        ma, mb, mf = map(smooth, (aa, bb, ff))
        va, vb, vf = (np.maximum(0., smooth(x*x)-m*m) for x, m in ((aa, ma), (bb, mb), (ff, mf)))
        af, bf, ab = smooth(aa*ff)-ma*mf, smooth(bb*ff)-mb*mf, smooth(aa*bb)-ma*mb
        lam = np.divide(va, va+vb, out=np.full_like(va, .5), where=va+vb>1e-8)
        qa, qb = uqi(ma, mf, va, vf, af), uqi(mb, mf, vb, vf, bf)
        qs = lam*qa+(1-lam)*qb
        mix = np.clip(np.divide(af, af+bf, out=np.full_like(af, .5), where=np.abs(af+bf)>1e-8), 0, 1)
        sa, sb = ssim(ma, mf, va, vf, af), ssim(mb, mf, vb, vf, bf)
        redundancy = ssim(ma, mb, va, vb, ab) >= .75
        weight = np.maximum(va, vb)
        weight[weight <= 1e-8] = 0
        sums += [qs.sum(), (mix*qa+(1-mix)*qb).sum(),
                 np.where(redundancy, lam*sa+(1-lam)*sb, np.maximum(sa, sb)).sum(),
                 (weight*qs).sum(), weight.sum()]
    qs, qc, qy = sums[:3]/((h-7)*(w-7))
    return dict(QS=qs, QC=qc, QY=qy, QW=sums[3]/sums[4] if sums[4] else None)


def fusion_derivatives(x, mid):
    gx = x[:-2, 2:]+mid*x[1:-1, 2:]+x[2:, 2:] - x[:-2, :-2]-mid*x[1:-1, :-2]-x[2:, :-2]
    gy = x[2:, :-2]+mid*x[2:, 1:-1]+x[2:, 2:] - x[:-2, :-2]-mid*x[:-2, 1:-1]-x[:-2, 2:]
    return gx, gy


def fusion_edges(a, b, f, qw):
    if min(f.shape) < 3:
        return dict(QE=None, LABF=None, NABF=None)
    g, angles = [], []
    for img in (a, b, f):
        dx, dy = fusion_derivatives(img, 2)
        g.append(np.hypot(dx, dy))
        angles.append(np.arctan2(dy, dx))
    edges = fusion_structural(*g)['QW'] if qw is not None else None
    weight_sum, residual = 0., np.zeros_like(g[2])
    for k in (0, 1):
        source, fused = g[k], g[2]
        max_g = np.maximum(source, fused)
        ratio = np.divide(np.minimum(source, fused), max_g, out=np.zeros_like(max_g), where=max_g>0)
        angle = np.abs(angles[k]-angles[2]) % np.pi
        match = 1-2*np.minimum(angle, np.pi-angle)/np.pi
        quality = np.sqrt((.9999/(1+np.exp(-19*(ratio-.5))))*(.9995/(1+np.exp(-22*(match-.5)))))
        weight = np.where(source >= 2, source**1.5, .001)
        weight_sum += weight.sum()
        residual += weight*(1-quality)
    stronger = g[2] > np.maximum(g[0], g[1])
    return dict(QE=qw*edges if edges is not None else None,
                LABF=residual[~stronger].sum()/weight_sum, NABF=residual[stronger].sum()/weight_sum)


def fusion_relative_frequency(a, b, f):
    df, dr = 0., 0.
    for before, after, weight in (
        ((slice(None), slice(1, None)), (slice(None), slice(None, -1)), 1),
        ((slice(1, None), slice(None)), (slice(None, -1), slice(None)), 1),
        ((slice(1, None), slice(1, None)), (slice(None, -1), slice(None, -1)), 2**-.5),
        ((slice(1, None), slice(None, -1)), (slice(None, -1), slice(1, None)), 2**-.5)):
        da, db, dz = ((x[before]-x[after])**2 for x in (a, b, f))
        dr += weight*np.maximum(da, db).sum()
        df += weight*dz.sum()
    return np.sqrt(df/dr)-1 if dr else None


def fusion_gmsd(a, b, f):
    h, w = f.shape
    h, w = h//2, w//2
    if min(h, w) < 3 or (h-2)*(w-2) < 2:
        return None
    def gradient(img):
        pooled = img[:2*h, :2*w].reshape(h, 2, w, 2).mean(axis=(1, 3))
        return np.hypot(*fusion_derivatives(pooled, 1))/3
    gf = gradient(f)
    return np.mean([np.std((2*g*gf+170)/(g*g+gf*gf+170), ddof=1) for g in map(gradient, (a, b))])


def fusion_extra_measure(a, b, f):
    """Compute 23 paired 8-bit grayscale intensity, structural and edge measures."""
    if a.shape != b.shape or b.shape != f.shape or f.ndim != 2 or not f.size:
        raise ValueError('IR, VIS and fused images must share a nonempty two-dimensional shape')
    if any(x.dtype != np.uint8 for x in (a, b, f)):
        raise ValueError('These metrics require uint8 gray levels')
    result = fusion_histogram_measures(a, b, f)
    a, b, f = (x.astype(np.float64) for x in (a, b, f))
    def concord(x):
        d = x.var()+f.var()+(x.mean()-f.mean())**2
        return np.clip(2*np.mean((x-x.mean())*(f-f.mean()))/d, -1, 1) if d else None
    def nrmse(x):
        norm = np.sum(x*x)
        return np.sqrt(np.sum((x-f)**2)/norm) if norm else None
    cs, ns = [concord(x) for x in (a, b)], [nrmse(x) for x in (a, b)]
    errors = np.concatenate([np.abs(a-f).ravel(), np.abs(b-f).ravel()])
    medae, p95ae = np.quantile(errors, [.5, .95])
    result.update(CCC=None if None in cs else np.mean(cs), BIAS=f.mean()-(a.mean()+b.mean())/2,
                  MAXAE=errors.max(), MEDAE=medae, P95AE=p95ae, NRMSE=None if None in ns else np.mean(ns))
    windows = fusion_structural(a, b, f)
    result.update(fusion_edges(a, b, f, windows.pop('QW')), **windows)
    result.update(QSF=fusion_relative_frequency(a, b, f), GMSD=fusion_gmsd(a, b, f))
    return result

METRIC_IDS = {'single': ['EN', 'MEAN', 'MED', 'IQR', 'MAD', 'SKEW', 'KURT', 'HIST-U', 'SD', 'DR', 'CLIP', 'MIC', 'OTSU-ETA', 'EME', 'SF', 'AG', 'TV', 'LBP-EN', 'GLCM-CON', 'GLCM-HOM', 'GLCM-ASM', 'GLCM-COR', 'GLCM-EN', 'EI', 'TEN', 'LAP-VAR', 'SML', 'BREN', 'IMMER'], 'fusion': ['MI', 'NMI', 'QMI', 'QTE', 'QNCIE', 'VI', 'FS', 'CC', 'SCD', 'SSIM', 'UIQI', 'Qw', 'VIFp', 'MS-SSIM', 'QS', 'QE', 'QY', 'QC', 'CCC', 'Qabf', 'QSF', 'GMSD', 'LABF', 'NABF', 'MAE', 'MSE', 'RMSE', 'PSNR', 'BIAS', 'MAXAE', 'MEDAE', 'P95AE', 'NRMSE', 'HIST-I', 'HELL', 'JS-D', 'W1']}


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
                **single_extra_measure(gray))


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


def fusion_metrics(ir, vis, fused):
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
                **fusion_extra_measure(ir,vis,fused))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('images', nargs='+')
    parser.add_argument('--ir')
    parser.add_argument('--vis')
    args = parser.parse_args()
    if bool(args.ir) != bool(args.vis):
        parser.error('supply both --ir and --vis')
    ir, vis = (load_gray(args.ir),load_gray(args.vis)) if args.ir else (None,None)
    writer = csv.writer(sys.stdout)
    for i, filename in enumerate(args.images):
        f = load_gray(filename)
        values = single_metrics(f) if ir is None else fusion_metrics(ir,vis,f)
        ids = METRIC_IDS['single' if ir is None else 'fusion']
        by_key = {key.lower(): value for key, value in values.items()}
        if i==0:
            writer.writerow(['file','width','height',*ids])
        row = [by_key[key.lower()] for key in ids]
        writer.writerow([filename,f.shape[1],f.shape[0],*('NA' if v is None else v for v in row)])
