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
