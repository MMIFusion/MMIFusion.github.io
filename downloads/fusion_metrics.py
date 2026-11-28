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

import numpy as np


def spatial_entropy(counts):
    positive = counts[counts > 0]
    if not positive.size:
        return None
    probabilities = positive / positive.sum()
    return float(-np.dot(probabilities, np.log2(probabilities)))


def spatial_gradients(gray):
    boundary = interior = nb = ni = 0
    blur = []
    for plane in (gray, gray.T):
        height, width = plane.shape
        if width < 2:
            continue
        slope = remaining = 0.
        step = max(1, 180000 // width)
        for y in range(0, height, step):
            slab = plane[y:y+step].astype(np.int32)
            diff = np.diff(slab, axis=1)
            square = diff ** 2
            grid = square[:, 7::8]
            b = int(grid.sum())
            boundary += b
            nb += grid.size
            interior += int(square.sum()) - b
            ni += square.size - grid.size
            if width >= 10:
                before = np.abs(diff[:, 4:-4])
                # Difference between adjacent nine-tap box means, valid footprint.
                after = np.abs(slab[:, 9:] - slab[:, :-9]) / 9
                slope += before.sum()
                remaining += np.minimum(before,after).sum()
        if slope:
            blur.append(float(remaining/slope))
    height, width = gray.shape
    xx = yy = xy = 0
    hist = np.zeros(18)
    step = max(1, 180000 // width)
    if width >= 3:
        for y in range(1, height-1, step):
            end = min(y+step,height-1)
            slab = gray[y-1:end+1].astype(np.int32)
            dx = slab[1:-1,2:] - slab[1:-1,:-2]
            dy = slab[2:,1:-1] - slab[:-2,1:-1]
            xx += (dx*dx).sum()
            xy += (dx*dy).sum()
            yy += (dy*dy).sum()
            angles = np.mod(np.arctan2(dy.astype(float),dx),np.pi)
            bins = np.floor(angles*(18/np.pi)).astype(np.intp) % 18
            hist += np.bincount(bins.ravel(),np.hypot(dx,dy).astype(float).ravel(),minlength=18)
    return {'BLUR-9': max(blur) if blur else None,
            'BEF-8': 3*max(0,boundary/nb-interior/ni)/np.log2(min(gray.shape)) if min(gray.shape)>=8 and nb and ni else None,
            'COHER': min(1.,np.hypot(float(xx-yy),2.*xy)/(xx+yy)) if xx+yy else None,
            'ORI-EN': spatial_entropy(hist)}


def spatial_runs(gray):
    if min(gray.shape) < 2:
        return {'GLRLM-SRE': None, 'GLRLM-LRE': None}
    q = gray // 16
    if q.shape[0] > q.shape[1]:
        q = q.T
    count, long_sum, short_sum = 0, 0., 0.
    def close(lengths):
        nonlocal count,long_sum,short_sum
        length = lengths.astype(float)
        squares = length * length
        count += length.size
        long_sum += squares.sum()
        short_sum += (1/squares).sum()
    height,width = q.shape
    for row in q:
        cuts = np.flatnonzero(row[1:] != row[:-1]) + 1
        close(np.diff(np.r_[0,cuts,width]))
    # Transport run lengths from the preceding row, retiring each finished run once.
    for shift in (-1,0,1):
        prev_slice = slice(max(0,-shift),width-max(0,shift))
        next_slice = slice(max(0,shift),width-max(0,-shift))
        lengths = np.ones(width,dtype=np.int32)
        for y in range(1,height):
            match = q[y,next_slice] == q[y-1,prev_slice]
            active = lengths[prev_slice]
            close(active[~match])
            if shift:
                close(lengths[:1] if shift < 0 else lengths[-1:])
            updated = np.ones_like(lengths)
            updated[next_slice] = np.where(match,active+1,1)
            lengths = updated
        close(lengths)
    return {'GLRLM-SRE': short_sum/count, 'GLRLM-LRE': long_sum/count}


def spatial_wavelets(gray):
    h,w = gray.shape
    hh = np.zeros(511,dtype=np.int64)
    fine = coarse = 0.
    # Plane pairs for noise and complete 4×4 squares for a common two-level domain.
    step = max(4, (180000 // w // 4)*4)
    for y in range(0,h-h%2,step):
        p = gray[y:min(h-h%2,y+step),:w-w%2].astype(np.int32)
        a,b,c,d = p[::2,::2],p[::2,1::2],p[1::2,::2],p[1::2,1::2]
        diag = a-b-c+d
        hh += np.bincount(np.abs(diag).ravel(),minlength=511)
        usable = np.s_[:2*(a.shape[0]//2), :2*(a.shape[1]//2)]
        detail = (a+b-c-d)**2 + (a-b+c-d)**2 + diag**2
        fine += detail[usable].sum() / 4
        approx = (a+b+c+d)[usable] / 2
        aa,bb,cc,dd = approx[::2,::2],approx[::2,1::2],approx[1::2,::2],approx[1::2,1::2]
        coarse += np.sum((aa+bb-cc-dd)**2 + (aa-bb+cc-dd)**2 + (aa-bb-cc+dd)**2) / 4
    n = hh.sum()
    sigma = None
    if n:
        middle = np.searchsorted(hh.cumsum(),[(n-1)//2,n//2],side='right')
        sigma = middle.mean() / (2*0.6744897501960817)
    return {'HAAR-FINE':fine/(fine+coarse) if fine+coarse else None,'HH-MAD':sigma}


def spatial_blocks(gray):
    height,width = gray.shape
    n = (height//8)*(width//8)
    if not n:
        return dict.fromkeys(('DCT-EN','DCT-HF','RMS-8','EN-8'))
    k = np.arange(8)
    basis = np.cos(np.pi/16*np.outer(k,2*k+1))*.5
    basis[0] /= np.sqrt(2)
    energy = np.zeros((8,8))
    rms = entropy = 0.
    terms = np.zeros(65)
    p = np.arange(1,65)/64
    terms[1:] = -p*np.log2(p)
    for y in range(0,height-7,8):
        for x in range(0,width-7,8*512):
            slab = gray[y:y+8,x:min(width-width%8,x+8*512)]
            blocks = slab.reshape(8,-1,8).transpose(1,0,2)
            # Subtract a constant per block to eliminate DC leakage in flat tiles.
            centered = blocks.astype(float)-blocks[:,:1,:1]
            dct = basis @ centered @ basis.T
            energy += (dct**2).sum(axis=0)
            rms += centered.std(axis=(1,2)).sum()
            groups = blocks + np.arange(blocks.shape[0])[:,None,None]*256
            frequencies = np.bincount(groups.ravel(), minlength=blocks.shape[0]*256)
            entropy += terms[frequencies].sum()
    energy[0,0] = 0
    total = energy.sum()
    high = energy[k[:,None]+k >= 8].sum()
    return {'DCT-EN': spatial_entropy(energy),'DCT-HF': high/total if total else None,
            'RMS-8': rms/n,'EN-8': entropy/n}


def single_spatial_measure(gray):
    """Twelve spatial and transform statistics for a 2-D uint8 image."""
    gray = np.asarray(gray)
    if gray.ndim!=2 or gray.size==0 or gray.dtype!=np.uint8:
        raise ValueError('Expected a nonempty 2D uint8 grayscale image')
    return {**spatial_gradients(gray),**spatial_runs(gray),
            **spatial_wavelets(gray),**spatial_blocks(gray)}

"""Perceptual and feature-information measures for registered 8-bit planes."""
import numpy as np


def perceptual_phase_covariance(x, y):
    """Local normalized mutual information from two corresponding sets of 3×3 features."""
    def marginals(raw):
        delta = raw - raw.min(axis=1, keepdims=True)
        total = delta.sum(axis=1, keepdims=True)
        p = np.divide(delta,total,out=np.full_like(delta,1/9),where=total>0)
        coords = np.arange(9)
        mu = p @ coords
        sd = np.sqrt(np.maximum(0,p @ (coords*coords) - mu*mu))
        return p, np.cumsum(p,axis=1), sd

    def entropy_terms(v):
        return -v*np.log2(np.where(v!=0,np.abs(v),1))
    p,P,sx = marginals(x)
    q,Q,sy = marginals(y)
    dp,dq = p-1/9,q-1/9
    z = np.sqrt(np.sum(dp**2,axis=1)*np.sum(dq**2,axis=1))
    c = np.divide(np.sum(dp*dq,axis=1),z,out=np.zeros_like(z),where=z>0)
    upper = np.minimum(P[:,:,None],Q[:,None,:])
    lower = np.maximum(0,P[:,:,None]+Q[:,None,:]-1)
    extreme = np.where(c[:,None,None]>=0,upper,lower)
    cov = np.sum(extreme-P[:,:,None]*Q[:,None,:],axis=(1,2))
    mix = np.divide(c*sx*sy,cov,out=np.zeros_like(c),where=np.abs(cov)>1e-14)
    independent = p[:,:,None]*q[:,None,:]
    bounded = np.diff(np.diff(np.pad(extreme,((0,0),(1,0),(1,0))),axis=1),axis=2)
    joint = independent + mix[:,None,None]*(bounded-independent)
    marginal = np.sum(entropy_terms(p)+entropy_terms(q),axis=1)
    score = np.divide(2*(marginal-np.sum(entropy_terms(joint),axis=(1,2))),marginal,
                      out=np.zeros_like(c),where=marginal>0)
    return np.where(np.all(x==y,axis=1),1,score)


def perceptual_fmi(planes):
    if min(planes[0].shape)<3: return None
    windows = [np.lib.stride_tricks.sliding_window_view(p,(3,3)) for p in planes]
    h,w = windows[0].shape[:2]
    total = 0.
    for y in range(0,h,24):
        for x in range(0,w,40):
            a,b,f = [v[y:y+24,x:x+40].swapaxes(-1,-2).reshape(-1,9).astype(float) for v in windows]
            total += np.sum(perceptual_phase_covariance(a,f))+np.sum(perceptual_phase_covariance(b,f))
    return total/(2*h*w)


def perceptual_dct(image):
    out = image.astype(float)
    for axis in (1,0):
        temp = np.moveaxis(out,axis,-1)
        n = temp.shape[-1]
        order = np.r_[np.arange(0,n,2),np.arange(1,n,2)[::-1]]
        phase = np.exp(-1j*np.pi*np.arange(n)/(2*n))
        scale = np.full(n,np.sqrt(2/n)); scale[0]=np.sqrt(1/n)
        temp = np.real(np.fft.fft(temp[...,order],axis=-1)*phase)*scale
        out = np.moveaxis(temp,-1,axis)
    return np.floor(out*1e8+.5)/1e8



def perceptual_meyer_tiles(p):
    """One discrete Meyer level, symmetric extension, then [cA,cH;cV,cD]."""
    half=np.array([-1.009999956941423e-12, 8.519459636796214e-09, -1.111944952595278e-08, -1.0798819539621958e-08, 6.066975741351135e-08, -1.0866516536735883e-07, 8.200680650386481e-08, 1.1783004497663934e-07, -5.506340565252278e-07, 1.1307947017916706e-06, -1.489549216497156e-06, 7.367572885903746e-07, 3.20544191334478e-06, -1.6312699734552807e-05, 6.554305930575149e-05, -0.0006011502343516092, -0.002704672124643725, 0.002202534100911002, 0.006045814097323304, -0.006387718318497156, -0.011061496392513451, 0.015270015130934803, 0.017423434103729693, -0.03213079399021176, -0.024348745906078023, 0.0637390243228016, 0.030655091960824263, -0.13284520043622938, -0.035087555656258346, 0.44459300275757724, 0.7445855923188063])
    lo=np.r_[0.,half,half[-2::-1]]
    hi=lo[::-1]*np.where(np.arange(62)%2,1,-1)
    def split(x,axis):
        x=np.moveaxis(x,axis,-1)
        n=x.shape[-1]; count=(n+61)//2
        # Pad 60 at the leading edge so output k reads input 2k+1-j.
        padded=np.pad(x,[(0,0),(60,61)],mode='symmetric')
        low=sum(weight*padded[...,61-j:61-j+2*count:2] for j,weight in enumerate(lo))
        high=sum(weight*padded[...,61-j:61-j+2*count:2] for j,weight in enumerate(hi))
        return np.moveaxis(low,-1,axis),np.moveaxis(high,-1,axis)
    ll,hl=split(p.astype(float),1)
    approx,horiz=split(ll,0);vert,detail=split(hl,0)
    tiled=np.block([[approx,horiz],[vert,detail]])
    lo,hi=tiled.min(),tiled.max()
    return np.floor((tiled-lo)/(hi-lo)*1e12+.5)/1e12 if hi>lo else np.ones_like(tiled)


def perceptual_haar(planes):
    def features(p):
        p = np.pad(p.astype(float),((0,p.shape[0]%2),(0,p.shape[1]%2)))
        p = (p[::2,::2]+p[1::2,::2]+p[::2,1::2]+p[1::2,1::2])/4
        h,w = p.shape
        for direction in (0,1):
            bands = []
            for side in (2,4,8):
                half=side//2
                buf=np.pad(p,half)
                integral=np.pad(buf,((1,0),(1,0))).cumsum(axis=0).cumsum(axis=1)
                def box(top,left,bottom,right):
                    return (integral[bottom:bottom+h,right:right+w]-integral[top:top+h,right:right+w]-
                            integral[bottom:bottom+h,left:left+w]+integral[top:top+h,left:left+w])
                whole=box(1,1,side+1,side+1)
                part=box(1,1,side+1,half+1) if direction else box(1,1,half+1,side+1)
                bands.append(np.abs(2*part-whole)/side)
            yield bands
    total=np.zeros(2); weights=np.zeros(2)
    for a,b,f in zip(*(features(p) for p in planes)):
        for k,src in enumerate((a,b)):
            sim=sum((2*u*v+30)/(u*u+v*v+30) for u,v in zip(src[:2],f[:2]))/2
            weight=np.maximum(src[2],f[2])
            weights[k]+=weight.sum();total[k]+=np.sum(weight/(1+np.exp(-4.2*sim)))
    if (weights==0).any():return None
    s=total/weights
    return float(np.mean((np.log(s/(1-s))/4.2)**2))


def perceptual_blur(p,k,same=False):
    if same:
        side=len(k)//2
        p=np.pad(p,side)
    h,w=p.shape;n=len(k)
    a=sum(v*p[:,j:j+w-n+1] for j,v in enumerate(k))
    return sum(v*a[j:j+h-n+1] for j,v in enumerate(k))


def perceptual_viff(planes):
    if min(planes[0].shape)<41:return None
    a,b,f=[p.astype(float) for p in planes]
    noise=.005*255**2
    score=0.
    for level,weight in enumerate((1,0,.15,1)):
        n=(16>>level)+1
        k=np.exp(-.5*((np.arange(n)-(n-1)/2)/(n/5))**2);k/=k.sum()
        if level: a,b,f=[perceptual_blur(p,k)[::2,::2] for p in (a,b,f)]
        if not weight:continue
        mf=perceptual_blur(f,k); vf=np.maximum(0,perceptual_blur(f*f,k)-mf*mf)
        def model(p):
            m=perceptual_blur(p,k);v=perceptual_blur(p*p,k)-m*m
            c=perceptual_blur(p*f,k)-m*mf
            v=np.where(v<1e-10,0,v);g=np.where((v>0)&(vf>=1e-10),np.maximum(0,c/(v+1e-10)),0)
            r=np.maximum(1e-10,vf-g*c)
            return g,np.log1p(g*g*v/(r+noise))/np.log(10)+1e-7,np.log1p(v/noise)/np.log(10)+1e-7
        ga,na,da=model(a);gb,nb,db=model(b)
        mix=(ga < gb-1e-10).astype(float)
        score+=weight*np.sum(mix*na+(1-mix)*nb)/np.sum(mix*da+(1-mix)*db)
    return score/2.15


def perceptual_csf(planes):
    if any(p.min()==p.max() and p.max()!=0 for p in planes):return None,None
    a,b,f=[np.floor((p.astype(float)-float(p.min()))*255/(float(p.max())-float(p.min()))+.5) if p.max()!=0 else np.zeros_like(p,dtype=float) for p in planes]
    h,w=f.shape
    x=np.arange(w);y=np.arange(h)
    r=np.hypot(np.minimum(y,h-y)[:,None],np.minimum(x,w-x)[None,:])
    cb=np.exp(-(r/(15*15.387))**2)-.7622*np.exp(-(r/(15*1.3456))**2)
    r=r/4
    cv=2.6*(.0192+.144*r)*np.exp(-(.144*r)**1.1)
    def contrast(p):
        filtered=np.fft.ifft2(np.fft.fft2(p)*cb).real
        def bl(s):
            k=np.exp(-.5*(np.arange(-15,16)/s)**2)/(s*np.sqrt(2*np.pi))
            return perceptual_blur(filtered,k,same=True)
        small,large=bl(2),bl(4)
        c=np.abs(np.divide(small,large,out=np.ones_like(small),where=large!=0)-1)
        return np.divide(c**3,c*c+.0001,out=np.zeros_like(c),where=c>1e-12)
    ca,cb_map,cf=[contrast(p) for p in (a,b,f)]
    def match(p):
        hi=np.maximum(p,cf)
        return np.divide(np.minimum(p,cf),hi,out=np.ones_like(hi),where=hi!=0)
    aa=ca**2;bb=cb_map**2;mask=aa+bb>1e-24
    qcb=np.mean((aa*match(ca)+bb*match(cb_map))[mask]/(aa+bb)[mask]) if mask.any() else None
    def blocks(p):
        padded=np.pad(p,((0,(-h)%16),(0,(-w)%16)))
        return np.sum(padded.reshape((h+15)//16,16,(w+15)//16,16),axis=(1,3))
    numerator=0.;denominator=0.
    for p in (a,b):
        pad=np.pad(p,1)
        dx=pad[:-2,2:]+2*pad[1:-1,2:]+pad[2:,2:]-pad[:-2,:-2]-2*pad[1:-1,:-2]-pad[2:,:-2]
        dy=pad[2:,:-2]+2*pad[2:,1:-1]+pad[2:,2:]-pad[:-2,:-2]-2*pad[:-2,1:-1]-pad[:-2,2:]
        activity=blocks((dx*dx+dy*dy)**2.5)
        error=np.fft.ifft2(np.fft.fft2(p-f)*cv).real
        numerator+=np.sum(activity*blocks(error*error)/256);denominator+=activity.sum()
    return qcb,numerator/denominator if denominator else None


def fusion_perceptual_measure(a,b,f,allow_large_fft=False):
    planes=(a,b,f)
    has_patch=min(a.shape)>=3
    fft_fits=allow_large_fft or (a.size<=2073600 and max(a.shape)<=8192)
    qcb,qcv=perceptual_csf(planes) if fft_fits else (None,None)
    return {'FMI-PIXEL':perceptual_fmi(planes),
            'FMI-GRAD':perceptual_fmi([np.gradient(p.astype(float),axis=1) for p in planes]) if has_patch else None,
            'FMI-DCT':perceptual_fmi([perceptual_dct(p) for p in planes]) if has_patch and fft_fits else None,
            'FMI-WAVELET':perceptual_fmi([perceptual_meyer_tiles(p) for p in planes]) if has_patch and fft_fits else None,
            'HaarPSI':perceptual_haar(planes),'VIFF':perceptual_viff(planes),'QCB':qcb,'QCV':qcv}

METRIC_IDS = {'single': ['EN', 'MEAN', 'MED', 'IQR', 'MAD', 'SKEW', 'KURT', 'HIST-U', 'EN-8', 'SD', 'DR', 'CLIP', 'MIC', 'OTSU-ETA', 'EME', 'RMS-8', 'SF', 'AG', 'TV', 'LBP-EN', 'GLCM-CON', 'GLCM-HOM', 'GLCM-ASM', 'GLCM-COR', 'GLCM-EN', 'COHER', 'ORI-EN', 'GLRLM-SRE', 'GLRLM-LRE', 'DCT-EN', 'DCT-HF', 'HAAR-FINE', 'EI', 'TEN', 'LAP-VAR', 'SML', 'BREN', 'IMMER', 'BLUR-9', 'BEF-8', 'HH-MAD'], 'fusion': ['MI', 'NMI', 'JOINT-MI', 'CMI-IR', 'CMI-VIS', 'QMI', 'QTE', 'QNCIE', 'VI', 'FS', 'FMI-PIXEL', 'FMI-GRAD', 'FMI-DCT', 'FMI-WAVELET', 'CC', 'SCD', 'SSIM', 'UIQI', 'Qw', 'VIFp', 'MS-SSIM', 'QS', 'QE', 'QY', 'QC', 'CCC', 'HaarPSI', 'VIFF', 'QCB', 'QCV', 'Qabf', 'QSF', 'GMSD', 'LABF', 'NABF', 'MAE', 'MSE', 'RMSE', 'PSNR', 'BIAS', 'MAXAE', 'MEDAE', 'P95AE', 'NRMSE', 'HIST-I', 'HELL', 'JS-D', 'W1']}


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
